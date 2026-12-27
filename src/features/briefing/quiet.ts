// Which finished turns deserve a window. Pure: the match and the events of the turn go in, reasons come out.
import type { GameEvt } from '../../game/events';
import { rivalView } from '../../game/rivalMind';
import { RULES } from '../../game/rules';
import type { GameSession } from '../../game/session';
import { threatsTo } from '../../game/threats';
import { MAJOR_POWERS, dangerLevels } from '../../game/victory';
import type { FactionId, GameState } from '../../types/game';

/** Why a turn needs the player's eye. The two questions come with a screen of their own. */
export type LoudReason =
  | 'crisis' | 'nuclear' | 'battle' | 'zone' | 'attack' | 'sanction' | 'project'
  | 'standoff' | 'goal' | 'relations' | 'timeout' | 'trouble' | 'last';

/** Below this a resource is in trouble. Nothing can be ordered with it any more, or the government is about to fall. */
export const TROUBLE = { influencePoints: 15, economicOutput: 15, legitimacy: 25 } as const;
/** From here on one of the four defeats is close. */
const DANGER = 75;

/** World events that open a card of their own in the briefing: a sea route that stays open. */
export const isRouteNews = (evt: GameEvt): evt is GameEvt<'world'> => evt.kind === 'world' && evt.data.eventId.startsWith('route_');

/** Told by the note over the map, in a line of its own each. Good to know, and nothing that has to be read before the next order. */
export const isNoteNews = (evt: GameEvt, me: string): boolean => {
  switch (evt.kind) {
    case 'research': return evt.actor === me && evt.data.status === 'completed';
    case 'achievement': return evt.scope !== 'rival';
    case 'project': return evt.data.status === 'finished' && evt.actor !== me && evt.target !== me;
    case 'flashpoint': return evt.data.status === 'settled';
    case 'world': return isRouteNews(evt);
    default: return false;
  }
};

/** Sanctions on the player, and a relation of the player's that has sunk to crisis or worse. */
export const isColdNews = (evt: GameEvt, me: string): boolean =>
  (evt.kind === 'sanction' && evt.target === me && evt.data.status === 'imposed')
  || (evt.kind === 'tension' && (evt.actor === me || evt.target === me) && (evt.data.to === 'crisis' || evt.data.to === 'conflict') && evt.data.from !== 'conflict');

/** Shots at the player or by the player. Their page can give way to a scene or a question, and then the note has the line. */
export const isShots = (evt: GameEvt, me: string): boolean => evt.kind === 'battle' && (evt.data.attacker === me || evt.data.defender === me);

const inEvent = (evt: GameEvt, me: string): LoudReason | null => {
  const mine = evt.actor === me || evt.target === me;
  if (isNoteNews(evt, me)) return null;
  switch (evt.kind) {
    case 'battle': return isShots(evt, me) ? 'battle' : null;
    case 'capture': return mine || evt.data.previousOwner === me ? 'zone' : null;
    case 'sanction': return isColdNews(evt, me) ? 'sanction' : null;
    case 'project': return evt.data.status === 'finished' || (evt.data.status === 'lost' && mine) ? 'project' : null;
    case 'goal': return 'goal';
    case 'tension': return isColdNews(evt, me) ? 'relations' : null;
    // A standoff that has just ended. One that goes on asks a question of its own.
    case 'nuclear': return evt.importance > 2 ? 'standoff' : null;
    // Only when nobody answered. An answer had its page.
    case 'crisis_resolved': return 'timeout';
    default: return null;
  }
};

/** A rival is about to attack the player, as far as the player may know it. */
const strikesAt = (game: GameState, rival: FactionId, me: FactionId): boolean => {
  const { intent } = rivalView(game, rival);
  return intent?.kind === 'strike' && (intent.target === me || (!!intent.zoneId && game.zones[intent.zoneId]?.controller === me));
};

/**
 * Everything about this finished turn that needs the player's eye, each reason once.
 * `events` are those of End Turn itself: what the player's own orders did was told when they were given.
 */
export const loudReasons = ({ game }: GameSession, events: GameEvt[]): LoudReason[] => {
  const me = game.playerFaction;
  const { resources } = game.factions[me];
  const reasons = new Set<LoudReason>();
  if (game.activeCrisis) reasons.add('crisis');
  if (game.nuclearPrompt) reasons.add('nuclear');
  for (const evt of events) {
    const reason = inEvent(evt, me);
    if (reason && !(reason === 'standoff' && game.nuclearPrompt)) reasons.add(reason);
  }
  // A campaign against the player has the last line of the note, with the way to answer it, and a warning beside the map.
  if (threatsTo(game, me).some(t => t.level === 'danger') || MAJOR_POWERS.some(rival => rival !== me && strikesAt(game, rival, me))) reasons.add('attack');
  if ((Object.keys(TROUBLE) as (keyof typeof TROUBLE)[]).some(key => resources[key] < TROUBLE[key])
    || dangerLevels(game).some(d => d.danger >= DANGER)) reasons.add('trouble');
  if (game.turn >= RULES.maxTurns) reasons.add('last');
  return [...reasons];
};

const QUESTIONS: readonly LoudReason[] = ['crisis', 'nuclear'];
/**
 * Warnings. The note says them with the way out, and then stays until the player puts it away or gives an order. The alert beside
 * the map says them as well, so they need no window. What has a page is what cannot be undone: shots, a zone, a project, a standoff.
 */
const WARNINGS: readonly LoudReason[] = ['attack', 'sanction', 'goal', 'relations', 'trouble', 'last'];

/** Something in this turn wants an answer from the player, so the note about it does not leave by itself. */
export const hasWarning = (session: GameSession, events: GameEvt[]): boolean =>
  loudReasons(session, events).some(reason => WARNINGS.includes(reason));

/** Nothing in this turn needs the player's eye: a slip over the map tells it, and no window opens. */
export const isQuietTurn = (session: GameSession, events: GameEvt[]): boolean =>
  loudReasons(session, events).length === 0;

/** The only thing that stops the player is a question, which has a window of its own. The slip tells the rest, with any warning on it. */
export const isQuietButForQuestions = (session: GameSession, events: GameEvt[]): boolean =>
  loudReasons(session, events).every(reason => QUESTIONS.includes(reason) || WARNINGS.includes(reason));
