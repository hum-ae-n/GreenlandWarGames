// Which finished turns deserve a window. Pure: the match and the events of the turn go in, reasons come out.
import type { GameEvt } from '../../game/events';
import { rivalView } from '../../game/rivalMind';
import { RULES } from '../../game/rules';
import type { GameSession } from '../../game/session';
import { SUPPORT, campaignsAgainst } from '../../game/support';
import { threatsTo } from '../../game/threats';
import { MAJOR_POWERS, dangerLevels } from '../../game/victory';
import type { FactionId, GameState } from '../../types/game';

/** Why a turn needs the player's eye. The two questions come with a screen of their own. */
export type LoudReason =
  | 'crisis' | 'nuclear' | 'card' | 'battle' | 'zone' | 'vote' | 'attack' | 'sanction' | 'project' | 'contest'
  | 'research' | 'achievement' | 'standoff' | 'route' | 'goal' | 'relations' | 'timeout' | 'trouble' | 'last';

/** Below this a resource is in trouble. Nothing can be ordered with it any more, or the government is about to fall. */
export const TROUBLE = { influencePoints: 15, economicOutput: 15, legitimacy: 25 } as const;
/** From here on one of the four defeats is close. */
const DANGER = 75;

/** World events that open a card of their own in the briefing: a sea route that stays open. */
export const isRouteNews = (evt: GameEvt): evt is GameEvt<'world'> => evt.kind === 'world' && evt.data.eventId.startsWith('route_');

const inEvent = (evt: GameEvt, me: string): LoudReason | null => {
  const mine = evt.actor === me || evt.target === me;
  switch (evt.kind) {
    case 'battle': return evt.data.attacker === me || evt.data.defender === me ? 'battle' : null;
    case 'capture': return mine || evt.data.previousOwner === me ? 'zone' : null;
    case 'support': return evt.data.against === me && evt.data.status === 'started' ? 'vote' : null;
    case 'sanction': return evt.target === me && evt.data.status === 'imposed' ? 'sanction' : null;
    case 'project': return evt.data.status === 'finished' || (evt.data.status === 'lost' && mine) ? 'project' : null;
    case 'flashpoint': return evt.data.status === 'settled' ? 'contest' : null;
    case 'research': return evt.actor === me && evt.data.status === 'completed' ? 'research' : null;
    case 'achievement': return evt.scope !== 'rival' ? 'achievement' : null;
    case 'goal': return 'goal';
    case 'tension': return mine && (evt.data.to === 'crisis' || evt.data.to === 'conflict') && evt.data.from !== 'conflict' ? 'relations' : null;
    // A standoff that has just ended. One that goes on asks a question of its own.
    case 'nuclear': return evt.importance > 2 ? 'standoff' : null;
    // Only when nobody answered. An answer had its page.
    case 'crisis_resolved': return 'timeout';
    case 'world': return isRouteNews(evt) ? 'route' : null;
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
export const loudReasons = ({ game }: GameSession, events: GameEvt[], hasCard = false): LoudReason[] => {
  const me = game.playerFaction;
  const { resources } = game.factions[me];
  const reasons = new Set<LoudReason>();
  if (game.activeCrisis) reasons.add('crisis');
  if (game.nuclearPrompt) reasons.add('nuclear');
  if (hasCard) reasons.add('card');
  for (const evt of events) {
    const reason = inEvent(evt, me);
    if (reason && !(reason === 'standoff' && game.nuclearPrompt)) reasons.add(reason);
  }
  // The first turn on which the count can come. While it drags on, the warning beside the map is enough.
  if (campaignsAgainst(game, me).some(c => c.startedTurn + SUPPORT.warning === game.turn)) reasons.add('vote');
  if (threatsTo(game, me).some(t => t.level === 'danger') || MAJOR_POWERS.some(rival => rival !== me && strikesAt(game, rival, me))) reasons.add('attack');
  if ((Object.keys(TROUBLE) as (keyof typeof TROUBLE)[]).some(key => resources[key] < TROUBLE[key])
    || dangerLevels(game).some(d => d.danger >= DANGER)) reasons.add('trouble');
  if (game.turn >= RULES.maxTurns) reasons.add('last');
  return [...reasons];
};

const QUESTIONS: readonly LoudReason[] = ['crisis', 'nuclear'];

/** Nothing in this turn needs the player's eye: a slip over the map tells it, and no window opens. */
export const isQuietTurn = (session: GameSession, events: GameEvt[], hasCard = false): boolean =>
  loudReasons(session, events, hasCard).length === 0;

/** The only thing that stops the player is a question, which has a window of its own. The slip follows the answer. */
export const isQuietButForQuestions = (session: GameSession, events: GameEvt[], hasCard = false): boolean =>
  loudReasons(session, events, hasCard).every(reason => QUESTIONS.includes(reason));
