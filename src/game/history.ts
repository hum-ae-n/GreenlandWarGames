import type { FactionId, GameState, NuclearReadinessLevel, Resources } from '../types/game';
import type { EndType, GameEvt } from './events';
import { RULES } from './rules';
import type { PointSource } from './victory';

/** One compact line of the match per resolved turn. Charts, recaps and replays read these. */
export interface TurnSummary {
  turn: number;
  /** Owner of every zone at the end of the turn. */
  owners: Record<string, FactionId | null>;
  points: Record<FactionId, number>;
  /** Where the points of each great power came from. Missing in older saves. */
  parts?: Partial<Record<FactionId, Record<PointSource, number>>>;
  /** The player's resources, rounded. */
  player: Resources;
  ice: number;
  /** Up to 6 headlines, most important first. */
  notable: string[];
}

/** The engine's memory between turns: streaks, cooldowns and what achievements need to know. */
export interface MatchTrack {
  /** Turns in a row each faction has met a goal. */
  streaks: Partial<Record<FactionId, Partial<Record<EndType, number>>>>;
  /** Economy gained or lost by each faction in the last resolved turn, before caps. */
  income: Partial<Record<FactionId, number>>;
  /** The first income counted for each faction. The economic goal measures growth from here. */
  firstIncome?: Partial<Record<FactionId, number>>;
  /** Factions that have controlled a zone at the end of a turn. */
  heldZone: FactionId[];
  /** Turn each random event last happened. */
  lastSeen: Record<string, number>;
  /** Zones the player has taken from another faction by force. */
  captured: string[];
  battlesWon: number;
  /** Factions the player has been in crisis or worse with. */
  crisisWith: FactionId[];
  /** Turns in a row the player has been at cooperation with everyone. */
  calmTurns: number;
  /** Turns in a row at DEFCON 1 without trying to back down. */
  turnsOnTheBrink: number;
  /** The player tried a back channel since the last turn was resolved. */
  talked: boolean;
  /** Readiness when the last turn ended. Shows whether someone raised it since. */
  lastReadiness: NuclearReadinessLevel;
  /** Set when the missiles fly. Nothing can undo it. */
  nuclearWar?: { cause: string };
}

declare module '../types/game' {
  interface GameState {
    turnHistory?: TurnSummary[];
    track?: MatchTrack;
  }
}

export const trackOf = (state: GameState): MatchTrack =>
  (state.track ??= {
    streaks: {},
    income: {},
    heldZone: [],
    lastSeen: {},
    captured: [],
    battlesWon: 0,
    crisisWith: [],
    calmTurns: 0,
    turnsOnTheBrink: 0,
    talked: false,
    lastReadiness: state.nuclearReadiness,
  });

/** True when the event has not happened within the cooldown. */
export const offCooldown = (state: GameState, key: string, turns: number = RULES.events.cooldownTurns): boolean => {
  const last = state.track?.lastSeen[key];
  return last === undefined || state.turn - last > turns;
};

export const startCooldown = (state: GameState, key: string): void => {
  trackOf(state).lastSeen[key] = state.turn;
};

/** Everything that has happened in the current turn: the player's commands, then the resolution so far. */
export const eventsThisTurn = (state: GameState): GameEvt[] => [
  ...(state.log ?? []).filter(e => e.turn === state.turn),
  ...(state.eventQueue ?? []),
];

const NOTABLE_LIMIT = 6;

/** Adds this turn to state.turnHistory. */
export const recordTurn = (state: GameState, parts?: TurnSummary['parts']): void => {
  const res = state.factions[state.playerFaction].resources;
  const points = {} as Record<FactionId, number>;
  (Object.keys(state.factions) as FactionId[]).forEach(id => {
    points[id] = state.factions[id].victoryPoints;
  });
  const summary: TurnSummary = {
    turn: state.turn,
    owners: Object.fromEntries(Object.values(state.zones).map(z => [z.id, z.controller])),
    points,
    ...(parts ? { parts } : {}),
    player: {
      influencePoints: Math.round(res.influencePoints),
      economicOutput: Math.round(res.economicOutput),
      icebreakerCapacity: Math.round(res.icebreakerCapacity),
      militaryReadiness: Math.round(res.militaryReadiness),
      legitimacy: Math.round(res.legitimacy),
    },
    ice: Math.round(state.globalIceExtent),
    notable: eventsThisTurn(state)
      .filter(e => e.importance >= 2)
      .sort((a, b) => b.importance - a.importance)
      .slice(0, NOTABLE_LIMIT)
      .map(e => e.title),
  };
  (state.turnHistory ??= []).push(summary);
};
