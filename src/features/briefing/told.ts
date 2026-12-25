// Who tells what on the page of a finished turn. One cause has one voice: a card or a note, the row of its power, the words of a leader,
// or the outlook at the foot, and never two of them. Pure: the match and the events go in.
import { aboutLine, inThirdPerson } from '../../app/leaderLines';
import type { LeaderLine } from '../../app/moments';
import { LEADER_FACTIONS } from '../../components/PixelArt';
import type { GameEvt } from '../../game/events';
import type { GameSession } from '../../game/session';
import { cardsFor, notesFor } from './cards';
import type { BriefingCard, Note } from './cards';
import type { Hook } from './hook';
import { rivalMoves } from './rivals';
import type { RivalMove } from './rivals';

export type Item = { id: string; card: BriefingCard; note?: undefined } | { id: string; note: Note; card?: undefined };

export interface Telling {
  /** Cards and notes, the most important first. */
  items: Item[];
  moves: RivalMove[];
  /** The leader's words, with a heading only where they do not say themselves what they are about. */
  leader?: LeaderLine & { about?: string; effect?: string };
}

/** Lines shown at once. What a leader says takes the place of one. */
export const ITEMS = 3;

const wordsOf = (text: string): string[] => text.toLowerCase().match(/[\p{L}\p{N}]{4,}/gu) ?? [];

/** The heading would only repeat the line: nearly all of its words are in it already. */
const saysItself = (message: string, about: string): boolean => {
  const said = new Set(wordsOf(message));
  // "which they wanted" is "which we wanted" when they say it themselves.
  const heading = wordsOf(about).filter(word => !['they', 'them', 'their'].includes(word));
  return heading.length > 0 && heading.filter(word => said.has(word)).length / heading.length >= 0.7;
};

/** The reaction this line is the spoken form of. */
const reactionBehind = (events: GameEvt[], line: LeaderLine, about: string | undefined): GameEvt<'reaction'> | undefined => {
  const all = events.filter((e): e is GameEvt<'reaction'> => e.kind === 'reaction');
  return all.find(e => about === inThirdPerson(e.data.cause))
    ?? all.find(e => LEADER_FACTIONS[line.leaderId] === e.data.by && (about === undefined || e.data.cause.includes('finished a grand project')));
};

const campaignKey = (by: string, zoneId: string | undefined): string => `campaign:${by}:${zoneId}`;

/** What is on the page, each cause once. `hook` stands at its foot, or on the slip. */
export const tellTurn = (session: GameSession, events: GameEvt[], hook: Hook, line?: LeaderLine): Telling => {
  const about = line && aboutLine(line.message);
  const spoken = line && reactionBehind(events, line, about);
  // The outlook has the zone, the numbers and the way to it, so a card on the same campaign or offer adds nothing.
  const atFoot = (id: string): boolean => hook.kind === 'vote' && !!hook.zoneId && id.startsWith('campaign:') && id.endsWith(`:${hook.zoneId}`);
  const cards = cardsFor(session, events).filter(card => !atFoot(card.id));
  // "New offer: Stranded convoy" and "China is close to winning: Hegemony" say their subject after the colon, and so does the outlook.
  const same = (note: Note): boolean => (hook.kind === 'opportunity' ? note.title.startsWith('New offer: ') : hook.kind === 'finish' && note.icon === 'crown')
    && hook.title.includes(note.title.slice(note.title.indexOf(': ') + 2));
  const notes = notesFor(session, events).filter(note => note.id !== spoken?.id && !same(note));

  const told = new Set([...cards.map(c => c.id), ...notes.map(n => n.id), ...(spoken ? [spoken.id] : [])]);
  for (const evt of events) {
    if (evt.kind !== 'support' || !evt.zoneId) continue;
    const key = campaignKey(evt.data.by, evt.zoneId);
    if (told.has(key) || (atFoot(key) && evt.data.against === session.game.playerFaction)) told.add(evt.id);
  }
  return {
    items: [...cards.map(card => ({ id: card.id, card })), ...notes.map(note => ({ id: note.id, note }))],
    moves: rivalMoves(session, events, told),
    ...(line ? { leader: {
      ...line,
      ...(about && !saysItself(line.message, about) ? { about } : {}),
      ...(spoken?.text ? { effect: spoken.text } : {}),
    } } : {}),
  };
};
