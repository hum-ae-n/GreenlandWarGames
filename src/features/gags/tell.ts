// Which joke belongs to which turn. Nothing is stored: who speaks and what follows is worked out from the match itself.
import type { GameEvt } from '../../game/events';
import { landmarksOf } from '../../game/landmarks';
import { AMBITIONS, ambitionOf } from '../../game/rules';
import type { GameSession } from '../../game/session';
import type { FactionId } from '../../types/game';
import { FIRST_TURN } from '.';
import type { Gag } from '.';
import { lastFinishedTurn } from '../news/calendar';
import { isPublic, isUntraced } from '../news/newsworthy';
import { EARNED, STANDING, capital, namesFor } from './threads';
import type { Memory, Thread } from './threads';

/**
 * Every thread has one turn of its own in each round of this many turns. So no thread speaks twice in a row,
 * and since each round has a line of its own, nothing is ever said twice, however little of the log is left.
 */
const ROUND = STANDING.length;
/** Below this a government has other worries. */
const SHAKY = 25;

/** What the player may know, judged by the event alone, so that the answer never changes later. */
const isKnown = (evt: GameEvt): boolean => evt.scope !== 'rival' || (!isUntraced(evt) && (!!evt.seen || isPublic(evt)));

/** Who hurt the player on this turn. Null when nobody did, 'world' when nobody in particular did. */
const badNews = ({ game }: GameSession, events: GameEvt[], turn: number): Set<FactionId | 'world'> => {
  const me = game.playerFaction;
  const by = new Set<FactionId | 'world'>();
  for (const evt of events) {
    if (evt.kind === 'capture' && evt.data.previousOwner === me) by.add(evt.actor);
    if (evt.kind === 'battle' && ((evt.data.defender === me && evt.data.success) || (evt.data.attacker === me && !evt.data.success)))
      by.add(evt.data.attacker === me ? evt.data.defender : evt.data.attacker);
    if (evt.kind === 'sanction' && evt.target === me && evt.data.status === 'imposed') by.add(evt.actor);
    if (evt.kind === 'crisis_resolved' && evt.data.choiceId === 'timeout') by.add('world');
  }
  const record = game.turnHistory?.find(r => r.turn === turn);
  if (record && record.player.legitimacy < SHAKY) by.add('world');
  return by;
};

/** The event that started a thread, and how many of its lines have had their turn since. */
const startOf = (thread: Thread, log: GameEvt[], turn: number, round: number): { memory: Memory; stage: number } | null => {
  if (!thread.starts) return null;
  if (thread.after) {
    // Which of its kind this one is, is only known while the log goes back to where the first could have happened.
    if (log[0] && log[0].turn >= AMBITIONS.fromTurn) return null;
    const all = log.flatMap(evt => thread.starts!(evt) ?? []);
    const stage = all.findIndex(m => m.turn === turn - thread.after!);
    return stage < 0 ? null : { memory: all[stage], stage };
  }
  let memory: Memory | null = null;
  for (const evt of log) if ((memory = thread.starts(evt))) break;
  if (!memory) return null;
  if (thread.every) {
    // Once the oldest turns are gone, the first of its kind may be gone with them. The lines then follow the match, one further on, so none comes back.
    if (log[0].turn > 1) return (turn - FIRST_TURN) % thread.every === 0 ? { memory, stage: (turn - FIRST_TURN) / thread.every + 1 } : null;
    const since = turn - Math.max(memory.turn, FIRST_TURN);
    return since % thread.every === 0 ? { memory, stage: since / thread.every } : null;
  }
  // The oldest turns drop out of a long log. The thread may have begun with them, so it goes on where the match is.
  if (log[0].turn > 1) return { memory, stage: round };
  // This thread's turns are the ones in step with this one.
  return { memory, stage: Math.min(round, Math.floor((turn - Math.max(memory.turn, FIRST_TURN)) / ROUND)) };
};

/** The joke this finished turn has earned, or null. Pure, and the same after a reload. */
export const tellGag = (session: GameSession, events: GameEvt[]): Gag | null => {
  const { game } = session;
  const me = game.playerFaction;
  const turn = lastFinishedTurn(game);
  if (game.outcome || turn < FIRST_TURN) return null;
  const seed = Math.abs(Math.trunc(game.rng?.seed ?? 0));
  const slot = (turn - FIRST_TURN) % ROUND;
  const round = Math.floor((turn - FIRST_TURN) / ROUND);
  const log = (game.log ?? []).filter(evt => evt.turn <= turn && isKnown(evt));
  const news = events.filter(evt => evt.turn === turn);
  const bad = badNews(session, news, turn);

  const say = (thread: Thread): Gag | null => {
    if (news.some(evt => evt.kind === 'world' && thread.rests?.includes(evt.data.eventId))) return null;
    const start = startOf(thread, log, turn, round);
    if (thread.starts && !start) return null;
    const butt = start && thread.onWho ? start.memory.who : thread.butt;
    // On a bad day only somebody else's trouble is funny, and not that of whoever caused it.
    if (bad.size > 0 && (!butt || butt === me || bad.has(butt) || start?.memory.other === me)) return null;
    const lines = thread.lines[start ? start.stage : round];
    if (!lines) return null;
    const text = lines[(seed + Math.floor(seed / 8)) % lines.length](namesFor({ ...start?.memory ?? { turn, who: me }, goal: ambitionOf(game, me)?.id, total: landmarksOf(game).filter(l => l.turn <= turn).length }, me));
    // Names at the start of a sentence, wherever the sentence stands.
    return { id: `${thread.id}:${start ? start.stage : round}`, text: capital(text).replace(/([.!?] )([a-z])/g, (_, end: string, letter: string) => end + letter.toUpperCase()) };
  };
  // What has happened in this match comes first, and a joke with a day of its own before the others.
  const [own, shared] = [EARNED.filter(t => t.every || t.after), EARNED.filter(t => !t.every && !t.after)];
  for (const thread of own) {
    const gag = say(thread);
    if (gag) return gag;
  }
  return say(shared[(slot + Math.floor(seed / ROUND)) % shared.length]) ?? say(STANDING[(slot + seed) % STANDING.length]);
};
