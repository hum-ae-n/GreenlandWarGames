import type {
  CrisisEventState, EnvironmentalEventState, FactionId, NuclearReadinessLevel, ResourceDiscoveryState,
} from '../types/game';
import type { LeaderId } from '../components/PixelArt';
import type { BattleReport, GameEvt } from '../game/events';
import type { GameSession } from '../game/session';
import { lastFinishedTurn } from '../features/news/calendar';
import { lastTurnEvents } from '../features/briefing/summary';

export type LeaderTone = 'greeting' | 'threat' | 'negotiation' | 'taunt' | 'victory' | 'defeat';

export interface LeaderLine {
  leaderId: LeaderId;
  message: string;
}

/** What a moment shows. Everything it needs is captured here when it is queued. */
export type MomentBody =
  | {
    kind: 'briefing';
    events: GameEvt[];
    /** Shown again because the match was resumed. */
    resumed?: boolean;
    leaderLine?: LeaderLine;
    /** The player has seen it and is coming back from something it pointed at. */
    read?: boolean;
  }
  | { kind: 'nuclear'; prompt: { level: NuclearReadinessLevel; cause: string } }
  | { kind: 'crisis'; crisis: CrisisEventState }
  | { kind: 'battle'; battle: BattleReport; playerFaction: FactionId }
  | { kind: 'discovery'; discovery: ResourceDiscoveryState; zoneName: string }
  | { kind: 'environment'; event: EnvironmentalEventState }
  | { kind: 'achievement'; achievementId: string }
  | { kind: 'leader'; leaderId: LeaderId; tone: LeaderTone; message: string };

export type Moment = { key: string } & MomentBody;

/** The account of the turn comes before the decisions it explains. */
const ORDER: Record<Moment['kind'], number> = {
  briefing: -1, nuclear: 0, crisis: 1, battle: 2, discovery: 3, environment: 4, achievement: 5, leader: 6,
};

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

/** The one dialog that follows a finished turn. Null before the first End Turn and after the match. */
export const briefingOf = (session: GameSession, extra: { resumed?: boolean; leaderLine?: LeaderLine } = {}): Moment | null => {
  const { game } = session;
  const turn = lastFinishedTurn(game);
  if (game.outcome || turn < 1) return null;
  return { key: `briefing:${turn}`, kind: 'briefing', events: lastTurnEvents(session), ...extra };
};

/** Decisions the match is waiting for, whether they just happened or were restored from a save. */
export const pendingDecisions = ({ game }: GameSession): Moment[] => {
  if (game.outcome) return [];
  const list: Moment[] = [];
  if (game.nuclearPrompt) {
    list.push({
      key: `nuclear:${game.turn}:${game.nuclearPrompt.level}`,
      kind: 'nuclear',
      prompt: game.nuclearPrompt,
    });
  }
  if (game.activeCrisis) {
    list.push({ key: `crisis:${game.activeCrisis.id}`, kind: 'crisis', crisis: game.activeCrisis });
  }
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
      default:
        break;
    }
  }
  return moments;
};
