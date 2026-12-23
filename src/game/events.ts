import type {
  FactionId, GameState, NuclearReadinessLevel, Resources, TensionLevel,
} from '../types/game';
import type { OperationType, UnitType } from './military';
import { nextId } from './rng';

export type EndType =
  | 'hegemonic' | 'economic' | 'diplomatic' | 'military' | 'scientific' | 'nobel_peace' | 'points'
  | 'nuclear_apocalypse' | 'regime_collapse' | 'total_defeat' | 'climate_catastrophe';

/** The one source of truth for how a match ended, told from the player's side. */
export interface MatchOutcome {
  result: 'victory' | 'defeat';
  type: EndType;
  winner: FactionId | null;
  runnerUp: FactionId | null;
  margin: number;
  turn: number;
}

export interface BattleLoss {
  unitId: string;
  unitType: UnitType;
  owner: FactionId;
  damage: number;
  destroyed: boolean;
}

export interface BattleReport {
  attacker: FactionId;
  defender: FactionId;
  operation: OperationType;
  zoneId: string;
  /** From the attacker's side. */
  success: boolean;
  /** True when the zone changed hands. */
  captured: boolean;
  /** Attacker's win chance shown before the battle, 0-100. */
  odds: number;
  attackerUnits: UnitType[];
  defenderUnits: UnitType[];
  losses: BattleLoss[];
  surprise?: { title: string; description: string; isPositive: boolean };
  description: string;
  worldReaction: string;
  tensionChange: number;
  legitimacyCost: number;
}

/** What each kind of event carries. Add kinds here; never reuse one for another meaning. */
export interface EventData {
  claim: { previousOwner: null };
  capture: { previousOwner: FactionId | null; fromZoneId?: string };
  build: { unitId: string; unitType: UnitType };
  move: { unitIds: string[]; unitType: UnitType; path: string[] };
  battle: BattleReport;
  zone_action: { actionId: string; delta?: Partial<Resources> };
  policy: { actionId: string; accepted: boolean; delta?: Partial<Resources> };
  intel: { lines: string[] };
  deal: { dealId?: string; dealName: string; status: 'signed' | 'refused' | 'cancelled' | 'expired' };
  sanction: { sanctionId?: string; sanctionName: string; status: 'imposed' | 'lifted' };
  tension: { with: FactionId; from: TensionLevel; to: TensionLevel };
  income: { delta: Partial<Resources> };
  crisis: { crisisId: string };
  crisis_resolved: { crisisId: string; choiceId: string; success: boolean };
  discovery: { name: string };
  environment: { name: string; iceChange: number };
  world: { eventId: string };
  research: { techId: string; status: 'started' | 'completed' | 'cancelled' };
  nuclear: { from: NuclearReadinessLevel; to: NuclearReadinessLevel; cause: string };
  achievement: { achievementId: string };
  goal: { endType: EndType; held: number; needed: number };
  end: MatchOutcome;
}

export type EventKind = keyof EventData;

/** 1 routine, 2 worth a toast, 3 worth stopping for. */
export type Importance = 1 | 2 | 3;

interface EventBase {
  id: string;
  turn: number;
  actor: FactionId | 'world';
  /** Filter used by the log: the player's own acts, a rival's acts, or the world. */
  scope: 'you' | 'rival' | 'world';
  importance: Importance;
  /** Short headline, e.g. "Russia claims Fram Strait". */
  title: string;
  /** One sentence with the numbers that changed. */
  text: string;
  zoneId?: string;
  /** The faction acted on, when there is one. */
  target?: FactionId;
}

export type GameEvt<K extends EventKind = EventKind> = {
  [P in K]: EventBase & { kind: P; data: EventData[P] };
}[K];

export interface EventInput<K extends EventKind> {
  kind: K;
  actor: FactionId | 'world';
  title: string;
  text: string;
  data: EventData[K];
  zoneId?: string;
  target?: FactionId;
  importance?: Importance;
}

declare module '../types/game' {
  interface GameState {
    /** Events emitted since the last drain, in the order they happened. */
    eventQueue?: GameEvt[];
    /** The persistent match log, oldest first. */
    log?: GameEvt[];
    /** Set once, when the match ends. */
    outcome?: MatchOutcome | null;
    /** A nuclear decision the player still has to make. */
    nuclearPrompt?: { level: NuclearReadinessLevel; cause: string } | null;
  }
}

const LOG_LIMIT = 500;

export const emit = <K extends EventKind>(state: GameState, input: EventInput<K>): void => {
  const evt = {
    importance: 1,
    ...input,
    id: nextId(state, 'evt'),
    turn: state.turn,
    scope: input.actor === 'world' ? 'world' : input.actor === state.playerFaction ? 'you' : 'rival',
  } as unknown as GameEvt;
  (state.eventQueue ??= []).push(evt);
};

/** Moves queued events into the log and returns them in order. Called once per command. */
export const drainEvents = (state: GameState): GameEvt[] => {
  const events = state.eventQueue ?? [];
  state.eventQueue = [];
  state.log = [...(state.log ?? []), ...events].slice(-LOG_LIMIT);
  return events;
};
