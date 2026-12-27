import type {
  CrisisEventState, EnvironmentalEventState, FactionId, NuclearReadinessLevel, ResourceDiscoveryState,
} from '../types/game';
import type { LeaderId } from '../components/PixelArt';
import type { SceneSpec } from '../features/scenes';
import { finishLinesOf } from '../game/finishLine';
import { crisisPending } from '../game/commands/crisis';
import type { BattleReport, GameEvt } from '../game/events';
import type { GameSession } from '../game/session';
import { lastFinishedTurn } from '../features/news/calendar';
import { lastTurnEvents } from '../features/briefing/summary';

export type LeaderTone = 'greeting' | 'threat' | 'negotiation' | 'taunt' | 'victory' | 'defeat';

export interface LeaderLine {
  leaderId: LeaderId;
  message: string;
  tone: LeaderTone;
}

/** What else an order or an answer brought. It is told in the same window, never in one of its own. */
export interface Aftermath {
  achievements: string[];
  leaderLine?: LeaderLine;
}

/** An answer and everything that followed it. */
export interface Result extends Aftermath {
  /** What was asked: "Submarine contact". */
  subject: string;
  tone: 'good' | 'bad' | 'plain';
  stamp: string;
  /** The answer that was given. */
  title: string;
  details: string[];
  /** Shots were fired. The scene is there for those who want to see it. */
  battle?: BattleReport;
  /** Shots were fired, or something changed hands. */
  big: boolean;
}

/** What slides in over the map after a quiet turn or a plain answer. It never blocks anything. */
export interface Slip {
  key: string;
  /** The finished turn it tells about. Missing when the briefing already did. */
  turn?: {
    events: GameEvt[];
    leaderLine?: LeaderLine;
    /** The name of a find that came with the turn. */
    found?: string;
  };
  /** What the player's last answer brought. */
  result?: Result;
}

/** What a moment shows. Everything it needs is captured here when it is queued. */
export type MomentBody =
  /** A few seconds of film for a moment of the match. It ends by itself, and there is at most one for each turn and each order. */
  | { kind: 'scene'; scene: SceneSpec }
  /** A pact against whoever leads. It fills the screen before the briefing of that turn. */
  | { kind: 'pact' }
  /** A rival's clock has started: the first time in a match that somebody else is about to win early. */
  | { kind: 'countdown' }
  | {
    kind: 'briefing';
    events: GameEvt[];
    /** Shown again because the match was resumed. */
    resumed?: boolean;
    leaderLine?: LeaderLine;
    /** The player has seen it and is coming back from something it pointed at. */
    read?: boolean;
  }
  /**
   * `told`: the answer to the question before this one is told at the top of the page.
   * `turn`: what the finished turn brought is told there, because no page of its own came before the question.
   */
  | { kind: 'nuclear'; prompt: { level: NuclearReadinessLevel; cause: string }; told?: Result; turn?: GameEvt[] }
  | { kind: 'crisis'; crisis: CrisisEventState; told?: Result; turn?: GameEvt[] }
  /** What an answer brought. `read` when the player comes back from the scene it points at. */
  | { kind: 'result'; result: Result; read?: boolean }
  | { kind: 'battle'; battle: BattleReport; playerFaction: FactionId }
  | { kind: 'discovery'; discovery: ResourceDiscoveryState; zoneName: string }
  | { kind: 'environment'; event: EnvironmentalEventState }
  | { kind: 'achievement'; achievementId: string }
  /** The player has finished a grand project. */
  | { kind: 'project'; projectId: string; zoneName: string }
  | { kind: 'leader'; leaderId: LeaderId; tone: LeaderTone; message: string };

export type Moment = { key: string; more?: Aftermath } & MomentBody;

declare module '../types/game' {
  interface GameState {
    /** Full-screen cards the player has closed, by their key, so that each is shown once, also after a reload. */
    cardsSeen?: string[];
  }
}

/** The account of the turn comes before the decisions it explains. */
const ORDER: Record<Moment['kind'], number> = {
  result: -5, scene: -4, pact: -3, countdown: -2, briefing: -1, nuclear: 0, crisis: 1, battle: 2, discovery: 3, environment: 4, achievement: 5, project: 5, leader: 6,
};

/** Pages of one turn: they share a frame, which stays open from the first to the last. */
export const isPage = (moment: Moment): boolean => ['briefing', 'nuclear', 'crisis', 'result'].includes(moment.kind);

/** Decisions must be answered; they cannot be dismissed. */
export const isDecision = (moment: Moment): boolean =>
  moment.kind === 'nuclear' || moment.kind === 'crisis';

/** Adds moments to a waiting queue: most important kind first, otherwise in the order they happened. */
export const enqueue = (queue: Moment[], added: Moment[]): Moment[] =>
  added.length === 0
    ? queue
    : [...queue, ...added]
        .map((moment, index) => ({ moment, index }))
        .sort((a, b) => ORDER[a.moment.kind] - ORDER[b.moment.kind] || a.index - b.index)
        .map(entry => entry.moment);

/** The kinds that fill the screen with a card of their own. They announce, ask for nothing, and wait until they have been read. */
export type CardKind = 'pact' | 'countdown';
export const isCard = (moment: Moment): moment is Extract<Moment, { kind: CardKind }> =>
  moment.kind === 'pact' || moment.kind === 'countdown';

const CARD_KINDS: Record<string, CardKind> = { pact_formed: 'pact', final_countdown: 'countdown' };

/** Old news: the pact is over again, or the clock has been stopped, by the time the match is resumed. */
const isStale = (kind: CardKind, session: GameSession): boolean =>
  (kind === 'pact' && !session.game.pact)
  || (kind === 'countdown' && !finishLinesOf(session).some(line => line.running && !line.mine));

/** The card that the last finished turn has brought, unless the player has seen it. A new act is news too, but it has a scene. */
export const cardOf = (session: GameSession): Moment | null => {
  const { game } = session;
  if (game.outcome) return null;
  const [news] = lastTurnEvents(session)
    .filter((evt): evt is GameEvt<'world'> => evt.kind === 'world' && evt.data.eventId in CARD_KINDS)
    .sort((a, b) => ORDER[CARD_KINDS[a.data.eventId]] - ORDER[CARD_KINDS[b.data.eventId]]);
  if (!news) return null;
  const kind = CARD_KINDS[news.data.eventId];
  const key = `card:${news.data.eventId}:${news.turn}`;
  return game.cardsSeen?.includes(key) || isStale(kind, session) ? null : { key, kind };
};

/** The dialog that follows a finished turn. Null before the first End Turn and after the match. */
export const briefingOf = (session: GameSession, extra: { resumed?: boolean; leaderLine?: LeaderLine } = {}): Moment | null => {
  const { game } = session;
  const turn = lastFinishedTurn(game);
  if (game.outcome || turn < 1) return null;
  return { key: `briefing:${turn}`, kind: 'briefing', events: lastTurnEvents(session), ...extra };
};

/** The crisis that is open, whether or not it wants an answer now. */
export const openCrisis = ({ game: { activeCrisis: crisis } }: GameSession): Moment | null =>
  crisis && { key: `crisis:${crisis.id}`, kind: 'crisis', crisis };

/** Decisions the match is waiting for, whether they just happened or were restored from a save. */
export const pendingDecisions = (session: GameSession): Moment[] => {
  const { game } = session;
  if (game.outcome) return [];
  const list: Moment[] = [];
  if (game.nuclearPrompt) {
    list.push({
      key: `nuclear:${game.turn}:${game.nuclearPrompt.level}`,
      kind: 'nuclear',
      prompt: game.nuclearPrompt,
    });
  }
  // One the player has put off waits until the next turn.
  const crisis = crisisPending(game) ? openCrisis(session) : null;
  if (crisis) list.push(crisis);
  return list;
};

const discoveryOf = (evt: GameEvt<'discovery'>, { game }: GameSession): ResourceDiscoveryState => {
  const pending = game.pendingDiscovery;
  if (pending && pending.name === evt.data.name) return pending;
  return { id: evt.id, name: evt.data.name, description: evt.text, zoneId: evt.zoneId ?? '', bonus: {} };
};

const environmentOf = (evt: GameEvt<'environment'>, { game }: GameSession): EnvironmentalEventState => {
  const pending = game.pendingEnvironmentalEvent;
  if (pending && pending.name === evt.data.name) return pending;
  return {
    id: evt.id,
    name: evt.data.name,
    description: evt.text,
    effects: evt.data.iceChange ? { globalIceMelt: -evt.data.iceChange } : {},
  };
};

/** True when the event stops the game with a dialog, so a passing message would only repeat it. */
export const getsDialog = (evt: GameEvt, player: FactionId): boolean => {
  switch (evt.kind) {
    case 'battle': return evt.data.attacker === player || evt.data.defender === player;
    case 'discovery': return evt.scope !== 'rival' && evt.importance > 1;
    case 'environment': return evt.importance > 1;
    case 'achievement': return evt.scope !== 'rival';
    case 'crisis': return true;
    // Many turns of saving end here. Rivals' projects and settled contests are told by the film and the briefing.
    case 'project': return evt.actor === player && evt.data.status === 'finished';
    default: return false;
  }
};

/** What an order of the player's stops the game for. Decisions come from pendingDecisions, a finished turn from briefingOf. */
export const momentsFromEvents = (events: GameEvt[], session: GameSession): Moment[] => {
  const { game } = session;
  const moments: Moment[] = [];
  for (const evt of events) {
    if (!getsDialog(evt, game.playerFaction)) continue;
    switch (evt.kind) {
      case 'battle':
        moments.push({ key: evt.id, kind: 'battle', battle: evt.data, playerFaction: game.playerFaction });
        break;
      case 'discovery':
        moments.push({
          key: evt.id,
          kind: 'discovery',
          discovery: discoveryOf(evt, session),
          zoneName: (evt.zoneId && game.zones[evt.zoneId]?.name) || 'The Arctic',
        });
        break;
      case 'environment':
        moments.push({ key: evt.id, kind: 'environment', event: environmentOf(evt, session) });
        break;
      case 'achievement':
        moments.push({ key: evt.id, kind: 'achievement', achievementId: evt.data.achievementId });
        break;
      case 'project':
        moments.push({
          key: evt.id,
          kind: 'project',
          projectId: evt.data.projectId,
          zoneName: (evt.zoneId && game.zones[evt.zoneId]?.name) || 'the Arctic',
        });
        break;
      default:
        break;
    }
  }
  return moments;
};
