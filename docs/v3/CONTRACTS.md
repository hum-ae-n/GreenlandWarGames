# Arctic Dominion v3: code contracts

The interfaces that let several people build at the same time. Requirements are in [PRD.md](PRD.md).

**Rules**
- Each file in section 1 is created by its owner, **exactly as printed here**, before anything else.
- If you need one that is not in the tree yet, create it yourself by copying it from here. After that, only its owner changes it.
- Owners may add to a contract file. They do not rename or remove what is here without updating this document.
- New `GameState` fields are added with `declare module` in the file that owns them, as shown below. That avoids editing `src/types/game.ts` in parallel.
- Section 1 matches the code at the end of round 1.

## 0. How a command flows

1. The interface calls `dispatch(command)`.
2. `runCommand` copies the session, checks the rules, pays the cost, changes the copy and calls `emit` for everything that happens.
3. It drains the event queue into the match log and returns `{ session, ok, reason, events }`.
4. The store keeps the new session. Toasts, sounds, map effects, popups and the log all read `events`. Nothing reads `state.notifications` any more.

Rules code never touches React, the DOM, audio or storage. Interface code never changes a session itself.

**Acting faction.** Rule functions take the acting faction as an argument, because rivals use the same functions. Never swap `state.playerFaction` to act as someone else.

## 1. Contract files

### `src/game/rng.ts` (owner: engine)

```ts
import type { GameState } from '../types/game';

/** Seeded randomness for rules. The position lives in GameState, so a save restores it. */
export interface RngState {
  seed: number;
  cursor: number;
  nextId: number;
}

declare module '../types/game' {
  interface GameState {
    rng?: RngState;
  }
}

/** Pick a fresh seed for a new match. The only non-deterministic call in src/game. */
export const newSeed = (): number => crypto.getRandomValues(new Uint32Array(1))[0];

/** Accepts a number or any text ("polar-42") and returns a 32-bit seed. */
export const parseSeed = (text: string): number => {
  const t = text.trim();
  if (/^\d+$/.test(t)) return Number(t) >>> 0;
  let h = 2166136261;
  for (let i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 16777619);
  return h >>> 0;
};

export const seedRng = (state: GameState, seed: number): void => {
  state.rng = { seed: seed >>> 0, cursor: seed >>> 0, nextId: 1 };
};

const rngOf = (state: GameState): RngState => {
  if (!state.rng) seedRng(state, 1);
  return state.rng!;
};

/** Uniform in [0, 1). Advances the stored position. */
export const random = (state: GameState): number => {
  const rng = rngOf(state);
  rng.cursor = (rng.cursor + 0x6d2b79f5) >>> 0;
  let t = rng.cursor;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

/** Integer from min to max, both included. */
export const randomInt = (state: GameState, min: number, max: number): number =>
  min + Math.floor(random(state) * (max - min + 1));

export const chance = (state: GameState, percent: number): boolean => random(state) * 100 < percent;

export const pick = <T>(state: GameState, items: readonly T[]): T =>
  items[Math.floor(random(state) * items.length)];

/** Deterministic unique id. Replaces every Date.now() id. */
export const nextId = (state: GameState, prefix: string): string => `${prefix}_${rngOf(state).nextId++}`;
```

### `src/game/events.ts` (owner: engine)

```ts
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
```

### `src/game/rules.ts` (owner: engine)

Numbers are starting values. The engine owner tunes them with the simulation.

```ts
import type { FactionId, GameState } from '../types/game';

/** Every tunable number that more than one module needs. Change balance here, not in code. */

export type ZoneActionId =
  | 'claim' | 'explore' | 'fortify' | 'extract' | 'toll' | 'negotiate'
  | 'invest' | 'pressure' | 'patrol' | 'intel';

export interface ActionCost {
  /** Action points. */
  ap: number;
  /** Influence points. */
  ip?: number;
  /** Economic output. */
  eo?: number;
  legitimacy?: number;
}

export const RULES = {
  maxTurns: 20,
  actionPoints: 3,
  influenceCap: 200,
  economyCap: 300,
  /** Every faction receives this each turn, before zones, deals and technology. */
  baseIncome: { influence: 15, economy: 10 },
  zoneActionCosts: {
    claim: { ap: 1, ip: 25 },
    explore: { ap: 1, eo: 20 },
    fortify: { ap: 1, eo: 30 },
    extract: { ap: 1 },
    toll: { ap: 1 },
    negotiate: { ap: 1, ip: 15 },
    invest: { ap: 1, eo: 40 },
    pressure: { ap: 1, ip: 20 },
    patrol: { ap: 1, eo: 15 },
    intel: { ap: 1, ip: 10 },
  } satisfies Record<ZoneActionId, ActionCost>,
  policyAp: 1,
  dealAp: 1,
  sanctionAp: 1,
  buildAp: 1,
  moveAp: 1,
  operationAp: 1,
  invasionAp: 2,
  end: {
    hegemonicZones: 13,
    hegemonicTurns: 2,
    economicIncome: 230,
    economicTurns: 3,
    diplomaticTreaties: 10,
    diplomaticTurns: 3,
    militaryRivalShare: 0.35,
    militaryTurns: 2,
    scientificLegitimacy: 80,
    peaceTurns: 5,
    peaceFromTurn: 8,
    /** How many final-tier technologies the scientific goal needs. */
    scientificTechs: 2,
  },
  /** Chances are percentages per turn. */
  events: {
    cooldownTurns: 5,
    maxRandomPerTurn: 2,
    crisisFromTurn: 3,
    crisisChance: 30,
    discoveryChance: 15,
    environmentChance: 20,
  },
  /** Points for each treaty signed during the match and still in good standing. */
  treatyPoints: 6,
  /** Extra points for each zone held that the faction did not start with. */
  expansionPoints: 15,
  /** Support drifts back for a government under pressure: this much a turn while legitimacy is below the line. */
  legitimacyRecovery: { below: 40, perTurn: 1.5 },
  /** How much relations cool each turn. The closer to war, the harder both sides work to step back. */
  tensionCooling: { cooperation: 0, competition: 0, confrontation: 3, crisis: 7, conflict: 11 },
  nuclear: {
    /** Heat (see tensionHeat) at which each readiness level begins. */
    enter: { elevated: 90, defcon3: 150, defcon2: 195, defcon1: 230 },
    hysteresis: 10,
    /** Legitimacy lost every turn at each level: the stated price of brinkmanship. */
    legitimacyPerTurn: { defcon2: 2, defcon1: 4 },
    deescalateChance: 65,
    deescalateRelief: 50,
    /** At DEFCON 1, each turn in a row without trying to back down after the first adds this chance of war. */
    warChancePerTurn: 25,
  },
} as const;

declare module '../types/game' {
  interface GameState {
    actionPoints?: Partial<Record<FactionId, number>>;
    /** Keys of once-per-turn actions already used, cleared at the start of each turn. */
    usedThisTurn?: string[];
    /** Zones closed by weather: turns left. No operation, move or claim there. */
    blockedZones?: Record<string, number>;
  }
}

export interface Check {
  ok: boolean;
  /** Plain sentence for the player when ok is false. */
  reason?: string;
}

export const apOf = (state: GameState, faction: FactionId): number =>
  state.actionPoints?.[faction] ?? RULES.actionPoints;

export const refreshActionPoints = (state: GameState): void => {
  state.actionPoints = {};
  state.usedThisTurn = [];
};

export const canPay = (state: GameState, faction: FactionId, cost: ActionCost): Check => {
  const res = state.factions[faction].resources;
  if (apOf(state, faction) < cost.ap) return { ok: false, reason: 'No action points left this turn.' };
  if (cost.ip && res.influencePoints < cost.ip)
    return { ok: false, reason: `Needs ${cost.ip} influence, you have ${Math.floor(res.influencePoints)}.` };
  if (cost.eo && res.economicOutput < cost.eo)
    return { ok: false, reason: `Needs ${cost.eo} economy, you have ${Math.floor(res.economicOutput)}.` };
  // At 0 the government falls, so the last point cannot be spent.
  if (cost.legitimacy && res.legitimacy <= cost.legitimacy)
    return { ok: false, reason: `Costs ${cost.legitimacy} legitimacy, you have only ${Math.floor(res.legitimacy)}.` };
  return { ok: true };
};

/** Call canPay first. */
export const pay = (state: GameState, faction: FactionId, cost: ActionCost): void => {
  const res = state.factions[faction].resources;
  state.actionPoints = { ...state.actionPoints, [faction]: apOf(state, faction) - cost.ap };
  res.influencePoints -= cost.ip ?? 0;
  res.economicOutput -= cost.eo ?? 0;
  res.legitimacy -= cost.legitimacy ?? 0;
};

export const onceKey = (faction: FactionId, actionId: string, subject: string): string =>
  `${faction}:${actionId}:${subject}`;

export const wasUsed = (state: GameState, key: string): boolean => (state.usedThisTurn ?? []).includes(key);

export const markUsed = (state: GameState, key: string): void => {
  (state.usedThisTurn ??= []).push(key);
};

export const isBlocked = (state: GameState, zoneId: string): boolean =>
  (state.blockedZones?.[zoneId] ?? 0) > 0;
```

### `src/game/session.ts` (owner: commands)

```ts
import type { FactionId, GameState, SanctionType, TradeDealType } from '../types/game';
import { createInitialEconomicState } from './economics';
import type { EconomicState } from './economics';
import { createInitialTechState } from './technology';
import type { TechState } from './technology';
import type { GameEvt } from './events';
import type { OperationType, UnitType } from './military';
import type { ActionCost, Check, ZoneActionId } from './rules';
import { createInitialGameState } from './state';
import { newSeed } from './rng';

/** Everything a match is. Plain JSON: this exact object is what gets saved. */
export interface GameSession {
  game: GameState;
  economy: EconomicState;
  tech: TechState;
}

export const createSession = (faction: FactionId, seed: number = newSeed()): GameSession => ({
  game: createInitialGameState(faction, seed),
  economy: createInitialEconomicState(),
  tech: createInitialTechState(),
});

/** Every way the player can change a match. */
export type GameCommand =
  | { type: 'zone_action'; actionId: ZoneActionId; zoneId: string }
  | { type: 'policy'; actionId: string; target?: FactionId; zoneId?: string }
  | { type: 'operation'; operation: OperationType; unitIds: string[]; zoneId: string; target?: FactionId }
  | { type: 'move_units'; unitIds: string[]; toZoneId: string }
  | { type: 'build_unit'; unitType: UnitType; zoneId: string }
  | { type: 'propose_deal'; dealType: TradeDealType; partner: FactionId }
  | { type: 'cancel_deal'; dealId: string }
  | { type: 'impose_sanction'; sanctionType: SanctionType; target: FactionId }
  | { type: 'lift_sanction'; sanctionId: string }
  | { type: 'start_research'; techId: string }
  | { type: 'cancel_research' }
  | { type: 'resolve_crisis'; choiceId: string }
  | { type: 'resolve_nuclear'; choice: 'escalate' | 'maintain' | 'deescalate' }
  | { type: 'end_turn' };

export interface CommandResult {
  /** A new session when ok; the untouched input session when not. */
  session: GameSession;
  ok: boolean;
  reason?: string;
  /** What happened, in order. Empty when not ok. */
  events: GameEvt[];
}

export interface CommandPreview extends Check {
  cost: ActionCost;
}

export type Dispatch = (command: GameCommand) => CommandResult;

/** Props shared by every panel that can change the match. */
export interface PanelProps {
  session: GameSession;
  dispatch: Dispatch;
  onClose?: () => void;
}
```

### `src/features/settings/settingsStore.ts` (owner: feedback)

```ts
import { useSyncExternalStore } from 'react';

export interface Settings {
  reducedMotion: boolean;
  shake: boolean;
  flashes: boolean;
  speed: 'normal' | 'fast' | 'instant';
  /** 0-100. */
  musicVolume: number;
  /** 0-100. */
  sfxVolume: number;
  muted: boolean;
  /** Ask before ending a turn with action points left. */
  confirmEndTurn: boolean;
}

const KEY = 'arctic_dominion_settings';

const defaults = (): Settings => ({
  reducedMotion: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false,
  shake: true,
  flashes: true,
  speed: 'normal',
  musicVolume: 30,
  sfxVolume: 60,
  muted: false,
  confirmEndTurn: true,
});

const load = (): Settings => {
  try {
    return { ...defaults(), ...JSON.parse(localStorage.getItem(KEY) ?? '{}') };
  } catch {
    return defaults();
  }
};

let current: Settings | null = null;
const listeners = new Set<() => void>();

export const getSettings = (): Settings => (current ??= load());

export const updateSettings = (patch: Partial<Settings>): void => {
  current = { ...getSettings(), ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(current));
  } catch {
    // Storage can be blocked; settings then last for this visit only.
  }
  listeners.forEach(fn => fn());
};

export const subscribeSettings = (fn: () => void): (() => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

export const useSettings = (): Settings => useSyncExternalStore(subscribeSettings, getSettings);
```

### `src/features/map/types.ts` (owner: map)

```ts
import type { FactionId, GameState } from '../../types/game';
import type { UnitType } from '../../game/military';
import type { GameEvt } from '../../game/events';

export type MapEffect =
  | { kind: 'claim'; zoneId: string; faction: FactionId }
  | { kind: 'capture'; zoneId: string; faction: FactionId; previousOwner: FactionId | null; fromZoneId?: string }
  | { kind: 'build'; zoneId: string; faction: FactionId; unitType: UnitType }
  | { kind: 'move'; path: string[]; faction: FactionId; unitType: UnitType }
  | { kind: 'battle'; zoneId: string; attacker: FactionId; defender: FactionId; success: boolean; fromZoneId?: string }
  | { kind: 'alert'; zoneId: string; tone: 'crisis' | 'discovery' | 'environment' }
  | { kind: 'float'; zoneId: string; text: string; tone: 'good' | 'bad' | 'neutral' };

export interface MapHandle {
  /** Resolves when the camera arrives. */
  focusZone(zoneId: string, options?: { zoom?: number; durationMs?: number }): Promise<void>;
  /** Fits the whole map. */
  resetCamera(options?: { durationMs?: number }): Promise<void>;
  /** Resolves when the effect ends. */
  playEffect(effect: MapEffect): Promise<void>;
  /** Plays the rivals' and world's events of a turn in order: camera, effect, caption. */
  playTurn(events: GameEvt[], signal: AbortSignal): Promise<void>;
}

export interface LivingMapProps {
  gameState: GameState;
  selectedZone: string | null;
  onZoneSelect: (zoneId: string | null) => void;
  /** Zones to mark as legal targets while the player is planning. */
  validTargets?: string[];
}
```

### `src/ui/factionVisuals.ts` (owner: shell)

```ts
import type { FactionId } from '../types/game';
import type { LeaderId } from '../components/PixelArt';

export interface FactionVisual {
  /** Fill and border colour. Readable as text on the dark panels (at least 4.5:1). */
  color: string;
  /** Two-letter or three-letter code used where an emoji flag would not render on Windows. */
  code: string;
  leader: LeaderId | null;
}

export const FACTION_VISUALS: Record<FactionId, FactionVisual> = {
  usa: { color: '#5b9bff', code: 'US', leader: 'trump' },
  russia: { color: '#ff5f56', code: 'RU', leader: 'putin' },
  china: { color: '#ffc93c', code: 'CN', leader: 'xi' },
  eu: { color: '#b08cff', code: 'EU', leader: 'eu_president' },
  canada: { color: '#ff9f6b', code: 'CA', leader: 'carney' },
  denmark: { color: '#4fd08a', code: 'DK', leader: 'frederiksen' },
  norway: { color: '#3fd0d8', code: 'NO', leader: 'store' },
  nato: { color: '#9db4d6', code: 'NATO', leader: 'nato_chief' },
  indigenous: { color: '#e0a96d', code: 'IND', leader: 'indigenous_elder' },
};

export const UNCLAIMED_COLOR = '#5f7f9f';

export const factionColor = (id: FactionId | null | undefined): string =>
  id ? FACTION_VISUALS[id].color : UNCLAIMED_COLOR;
```

### `src/ui/tokens.css` (owner: shell)

```css
:root {
  /* Layers. Nothing in the app may use a raw z-index above 10. */
  --z-map: 0;
  --z-hud: 20;
  --z-panel: 40;
  --z-modal: 100;
  --z-moment: 200;
  --z-toast: 300;
  --z-system: 400;

  /* Surfaces and text */
  --bg-deep: #060d18;
  --bg-panel: #101b2d;
  --bg-raised: #1a2940;
  --line: #2b4365;
  --text: #e6eef8;
  --text-dim: #9fb3cc;
  --accent: #6cc6ff;
  --good: #5bd68a;
  --warn: #ffc93c;
  --bad: #ff6b61;

  /* Shape, type and motion */
  --radius: 8px;
  --space: 8px;
  --font-ui: system-ui, 'Segoe UI', Roboto, sans-serif;
  --font-mono: ui-monospace, 'Cascadia Mono', Menlo, Consolas, monospace;
  --dur-fast: 150ms;
  --dur: 250ms;
}
```

## 2. Functions other modules call

"Mutates" means it changes the state it is given; `runCommand` has already made a copy.

### Engine

| Function | File | Behaviour |
|---|---|---|
| `createInitialGameState(faction, seed?)` | `game/state.ts` | Calls `seedRng` before anything random. With no seed it uses `newSeed()` |
| `setZoneController(state, zoneId, owner): void` | `game/state.ts` | The only way to change ownership. Keeps `controlledZones` right for both sides. Emits nothing: the caller emits `claim` or `capture` |
| `updateTension(state, f1, f2, change): void` | `game/state.ts` | As today, and emits `tension` when the level changes and the player is one of the two |
| `resolveTurn(session): void` | `game/turns.ts` | Mutates. The whole End Turn |
| `applyCrisisChoice(state, choiceId): { success: boolean }` | `game/turns.ts` | Mutates. Rolls the chance itself |
| `resolveNuclear(state, choice): { success: boolean }` | `game/turns.ts` | Mutates. Rolls itself and clears `nuclearPrompt` |
| `unlockAchievement(state, id): void` | `game/turns.ts` | Mutates, emits `achievement` |
| `evaluateEnd(session): MatchOutcome \| null` | `game/victory.ts` | Pure |
| `rollCombatSurprise(state, isAttacker)` | `game/drama.ts` | Uses the seeded generator |
| `goalProgress(session, faction?)`, `leadingGoal(goals)`, `dangerLevels(state)`, `placeOf(state, faction)` | `game/victory.ts` | Pure. What the interface shows about winning and losing |
| `state.turnHistory: TurnSummary[]`, `state.track: MatchTrack` | `game/history.ts` | One compact record per turn; streaks and cooldowns between turns |

### Military

| Function | File | Behaviour |
|---|---|---|
| `neighborsOf(zoneId): string[]` | `game/adjacency.ts` | From hex positions |
| `areAdjacent(a, b): boolean`, `zoneDistance(a, b): number` | `game/adjacency.ts` | Steps along neighbouring zones |
| `pathBetween(a, b): string[]` | `game/adjacency.ts` | Shortest path, both ends included |
| `generateStartingUnits(state, faction)` | `game/military.ts` | Uses the seeded generator |
| `checkOperation(state, actor, order): CommandPreview & { odds: number; factors: string[] }` | `game/operations.ts` | `order` is `{ operation, unitIds, zoneId, target? }` |
| `performOperation(state, actor, order): void` | `game/operations.ts` | Mutates, pays, emits `battle` and `capture` |
| `checkBuild` / `performBuild(state, actor, unitType, zoneId)` | `game/operations.ts` | |
| `checkMove` / `performMove(state, actor, unitIds, toZoneId)` | `game/operations.ts` | |
| `tickMilitary(state): void` | `game/operations.ts` | Once per turn: recovery, repair, blockade income loss and expiry |
| `estimateBattle(setup)`, `fightBattle(state, setup)` | `game/military.ts` | The odds shown and the battle fought use the same setup |
| `suggestForce`, `optionsFor`, `legalTargetZones`, `moveTargets`, `blockadeAt` | `game/operations.ts` | What the operation planner offers. `state.blockades` holds the active ones |
| `runRivals(state): void` | `game/ai.ts` | Plans and acts for every rival under the player's rules |

### Commands

| Function | File | Behaviour |
|---|---|---|
| `runCommand(session, command): CommandResult` | `game/commands/index.ts` | Pure. Refuses everything once `game.outcome` is set |
| `previewCommand(session, command): CommandPreview` | `game/commands/index.ts` | Pure. Cost, and whether it is allowed and why not |
| `checkZoneAction` / `performZoneAction(state, actor, actionId, zoneId)` | `game/zoneActions.ts` | |
| `relevantZoneActions(state, actor, zoneId)`, `zoneYield(state, actor, kind, zoneId)` | `game/zoneActions.ts` | Pure. Used by the zone bar and by rivals. `state.lastYieldTurn` holds when a zone last paid |
| `projectsOf`, `ventureIn`, `tickProjects` | `game/commands/projects.ts` | Joint ventures, ports and icebreakers under way, kept in `state.projects` |
| `checkPolicy` / `performPolicy(state, actor, actionId, target?, zoneId?)` | `game/actions.ts` | Treaties are recorded in `relation.treaties` when accepted |
| `applyEconomicEffects(state, economy): void` | `game/economics.ts` | Called once by `resolveTurn`; caps are applied after it |

Every `check...` returns a `CommandPreview`. Every `perform...` assumes the check passed, pays the cost and emits the event.

## 3. Interface pieces

| Component | File | Props | Owner |
|---|---|---|---|
| `LivingMap` (forwards a `MapHandle` ref) | `features/map/index.ts` | `LivingMapProps`; fills its parent | map |
| `ZoneActionBar` | `features/zone/ZoneActionBar.tsx` | `PanelProps & { zoneId: string; onPlanOperation(zoneId: string): void }` | commands |
| `ActionPanel` | `components/ActionPanel.tsx` | `PanelProps & { selectedZone: string \| null }`; no End Turn button inside | commands |
| `EconomicsPanel` | `components/EconomicsPanel.tsx` | `PanelProps` | commands |
| `CrisisModal` | `components/CrisisModal.tsx` | `{ crisis: CrisisEventState; dispatch; onClose }` | commands |
| `NuclearModal` | `components/CrisisModal.tsx` | `{ prompt: { level, cause }; dispatch; onClose }` | commands |
| `AchievementPopup`, `DiscoveryPopup`, `EnvironmentalEventPopup` | `components/CrisisModal.tsx` | as today | commands |
| `MilitaryPanel` | `components/MilitaryPanel.tsx` | `PanelProps & { selectedZone: string \| null; planTarget: string \| null; onPlanTargetChange(zoneId: string \| null): void; onValidTargets(zoneIds: string[]): void }` | military |
| `BattleReportModal` | `components/BattleReportModal.tsx` | `{ battle: BattleReport; playerFaction: FactionId; onClose }` | military |
| `ObjectivesPanel` | `components/ObjectivesPanel.tsx` | `{ session, onClose }` | engine |
| `MatchEnd` (was `GameOver`) | `app/MatchEnd.tsx` | `{ session; onNewGame(); onRematch(seed: number) }` | integrator |
| `SettingsPanel` | `features/settings/SettingsPanel.tsx` | `{ onClose }` | feedback |
| `ToastStack` | `features/feedback/ToastStack.tsx` | `{ events: GameEvt[]; notice?: { id: number; text: string } \| null }`; `notice` is a refused command | feedback |
| `TurnLog` | `features/feedback/TurnLog.tsx` | `{ log: GameEvt[]; currentTurn: number; onZoneFocus?(zoneId: string): void }` | feedback |
| `SavePanel` | `features/save/SavePanel.tsx` | `{ session: GameSession \| null; onLoad(session: GameSession): void; onClose }` | feedback |
| `AudioControls` | `components/AudioControls.tsx` | none | feedback |

Dialogs that open in the modal host render their content only. The host supplies the dimmed backdrop, layer, focus, Escape and the queue. A decision dialog (crisis, nuclear) stays mounted with the data it opened with until it calls `onClose`, so it can show its result after the state has moved on.

**What plays when**
- The store (`app/store.ts`) sets `presenting` to `'turn'` after End Turn and to `'order'` after an operation with a battle. Until the map has finished, or the player skips, no order is accepted and no dialog, toast or outcome is shown.
- `MapHandle.playTurn` leaves out the player's own events, unless the list holds nothing else. That is how the player's battles are shown.
- Every other order gets one effect on the map from `effectsOf(events)` in `app/orderEffects.ts`.
- The map plays the sounds of what it shows. The store plays the rest.

Other interface functions:

| Function | File | Owner |
|---|---|---|
| `autosave(session)`, `loadAutosave(): LoadResult`, `clearAutosave()`, `hasAutosave()` | `features/save/saveStore.ts` | feedback |
| `playEventSound(evt, playerFaction?): void`, `playSound(id): void` | `audio/eventSounds.ts` | feedback |
| `getChiptuneEngine()` | `audio/ChiptuneEngine.ts` | feedback |

`LoadResult` is `{ status: 'ok'; session: GameSession } | { status: 'none' } | { status: 'damaged' | 'incompatible' | 'unavailable'; message: string }`.

## 4. Round 2 interfaces

Six streams built against these. What changed or was added on the way is under "As built" at the end of this section.

### Rules, warnings and opportunities (owner: rules)

```ts
// src/game/threats.ts
export type ThreatLevel = 'watch' | 'danger';
export interface Threat {
  zoneId: string;
  by: FactionId;
  /** 'danger': an attack has been announced for the coming turn. 'watch': hostile forces are in reach. */
  level: ThreatLevel;
  /** One plain sentence, e.g. "China is massing next to Beaufort Sea." */
  reason: string;
}
/** At most one per zone, most urgent first. Never reveals more than the faction could know. */
export const threatsTo: (state: GameState, faction: FactionId) => Threat[];
/** Zones the faction may legally claim, by position and weather. Ignores price and action points. */
export const claimableZones: (state: GameState, faction: FactionId) => string[];

// src/game/forecast.ts
/** What the next End Turn will add or take if nobody interferes. Pure. */
export const incomeForecast: (session: GameSession) => Partial<Resources>;

// src/game/opportunities.ts
export interface OpportunityOption { id: string; label: string; detail: string; cost: ActionCost }
export interface Opportunity {
  id: string; templateId: string; title: string; text: string;
  zoneId?: string; partner?: FactionId;
  /** Last turn on which it can be taken. */
  expiresTurn: number;
  options: OpportunityOption[];
}
// GameState.opportunities?: Opportunity[]
// GameCommand: { type: 'take_opportunity'; opportunityId: string; optionId: string }
// GameCommand: ({ type: 'operation' } & OperationOrder)

// src/game/events.ts, new kinds
// threat: { by: FactionId; zoneId: string };
// opportunity: { opportunityId: string; status: 'offered' | 'taken' | 'expired' };

// src/game/victory.ts: GoalProgress gains note?: string, e.g. "Counts from turn 8"
// src/game/drama.ts: Achievement.icon is an IconName

// src/features/opportunities/OpportunityCards.tsx
export const OpportunityCards: React.FC<PanelProps & { onShowZone?: (zoneId: string) => void }>;
```

### Orders (owner: orders)

```ts
// src/game/visibility.ts
/** Own zone, next to one, a unit there, or an intelligence report from this turn or the last. */
export const canSee: (state: GameState, viewer: FactionId, zoneId: string) => boolean;
export interface KnownForces {
  /** False when the numbers are an estimate. */
  exact: boolean;
  garrison: [min: number, max: number];
  units: [min: number, max: number];
  /** Units the viewer can really see. Empty when not exact. */
  seen: MilitaryUnitState[];
}
export const knownForces: (state: GameState, viewer: FactionId, zoneId: string) => KnownForces;

// src/game/military.ts
export type OperationStance = 'cautious' | 'standard' | 'all_out';
// src/game/operations.ts: OperationOrder gains stance?: OperationStance (missing means 'standard').
// OperationPreview gains oddsRange?: [number, number] when the defenders are not fully known.
```

### Map and playback (owner: map)

```ts
// src/features/map/types.ts: LivingMapProps gains
//   claimable?: string[];
//   threatened?: { zoneId: string; by: FactionId; level: 'watch' | 'danger' }[];
// src/app/usePlayback.ts
export interface PlaybackControls { next(): void; setFast(fast: boolean): void; skipAll(): void }
export const usePlayback: (mapRef: RefObject<MapHandle>) => PlaybackControls;
// src/app/Playback.tsx
export const Playback: React.FC<{ game: GameState; what: Presentation; controls: PlaybackControls }>;
```

### Briefing and news (owner: briefing)

```ts
// src/features/briefing/index.ts
export interface TurnBriefingProps {
  session: GameSession;
  /** Everything the finished turn produced. */
  events: GameEvt[];
  /** True when shown again after a reload. */
  resumed?: boolean;
  leaderLine?: { leaderId: LeaderId; message: string };
  onContinue(): void;
  onShowBattle(battle: BattleReport): void;
  onShowZone(zoneId: string): void;
  onOpenFrontPage(turn: number): void;
}
export const TurnBriefing: React.FC<TurnBriefingProps>;
/** The last finished turn's events, read from the log. For matches resumed from a save. */
export const lastTurnEvents: (session: GameSession) => GameEvt[];

// src/features/news/index.ts
export const NewsTicker: React.FC<{ session: GameSession }>;
export const FrontPage: React.FC<{ session: GameSession; turn: number; onTurn(turn: number): void }>;
// src/features/feedback/TurnLog.tsx: TurnLogProps gains onOpenFrontPage?: (turn: number) => void
```

### Shell (owner: shell)

```ts
// src/ui/Icon.tsx, new names: news, threat, opportunity, season, eye, coins, swords, flag, crown, dove,
// handshake, sonar, files, trophy, shield, anchor, oil, gas, minerals
// src/app/MapStage.tsx gains ticker?: ReactNode, a strip above the map on tall desktop screens. GameLayout fills it itself.
```

### Sound and juice (owner: juice)

```ts
// src/audio/eventSounds.ts, new SoundIds: 'tick' | 'spend' | 'news' | 'stamp' | 'threat' | 'season'
// src/features/juice/index.ts
export const CountUp: React.FC<{ value: number; unit?: string; signed?: boolean; durationMs?: number; className?: string }>;
export const FloatingDelta: React.FC<{ value: number; unit?: string }>;
export const Burst: React.FC<{ run: number; tone?: 'good' | 'bad' | 'gold'; size?: 'small' | 'medium' | 'large' }>;
export const useShake: () => { ref: RefObject<HTMLDivElement>; shake(strength: 'light' | 'heavy'): void };
```

### As built

**Order of a turn.** `dispatch({ type: 'end_turn' })` runs the rules once and autosaves. The presenter plays the film, then the `briefing` moment opens, then decisions (nuclear, crisis) one at a time. When the match has ended there is no briefing: the ending follows. Nothing that is shown can change the result.

```ts
// src/app/store.ts
/** Resolves true when a film was shown, false when it was left out (instant speed, nothing to show). */
export type Presenter = (events: GameEvt[], what: Presentation) => Promise<boolean>;
/** Both put an open briefing aside and bring it back when they close. */
export const openFrontPage: (turn: number) => void;
export const reviewBattle: (battle: BattleReport) => void;
// PanelId gains 'news'; AppState gains newsTurn

// src/app/moments.ts: kind 'briefing' { events; resumed?; leaderLine?; read? }
/** Null when no turn is finished or the match is over. */
export const briefingOf: (session: GameSession, extra?: { resumed?: boolean; leaderLine?: LeaderLine }) => Moment | null;

// TurnBriefingProps gains read?: boolean, for a second look: no entrance and no sounds

// src/features/map/types.ts: MapHandle
//   playTurn(events, signal, options?: PlayTurnOptions): Promise<void>
//   nextBeat(): void
//   setFast(fast: boolean): void
// The film in words, for captions and progress, is in src/features/map/film.ts

// src/game/events.ts
// GameEvt.seen?: true, set by emit() on a rival's act in a zone the player could see at that moment.
// It has to be stored: what the player can see later is something else.

// src/features/news/newsworthy.ts
/** An influence campaign nobody has traced. No screen may name who ran it. */
export const isUntraced: (evt: GameEvt) => boolean;
// src/features/feedback/knownLog.ts
/** The part of the log the player may read. Use it for anything that lists past events. */
export const knownLog: (log: GameEvt[], me: FactionId, owners: Owners) => GameEvt[];

// src/game/drama.ts
/** 0 to 100 across all five levels. The only tension number to show. */
export const tensionPercent: (level: TensionLevel, value: number) => number;
export const tensionStep: (change: number) => number;

// src/features/juice: CountUp gains silent?: boolean, FloatingDelta gains nonce?: number (repeats the same value)
```

- Units built or gained during a match have ids like `usa_built_7`; starting units are `usa_unit_0` and up. Ids must never collide.
- Rank and points come only from `src/game/victory.ts`.
- `preloadDialogs()` (called `preloadTurnEnd` until round 4) in `src/app/slots.tsx` fetches the briefing and news once a match opens, so the first End Turn does not wait for the network.

## 5. Round 3 interfaces

Six streams build against these: **rivals**, **core**, **goals**, **leaders**, **title** and **battle**. The rule from the top still holds: a new file that is not in the tree yet may be created by anyone who needs it, by copying it exactly from here. After that only its owner changes it. The bodies below are placeholders that let the others compile and run; owners replace them and keep the signatures. Lint complains about the unused arguments until then; the build does not.

New fields on `GameState` are optional, so matches saved in round 2 still load. Code that reads them must cope with their absence.

### `src/game/difficulty.ts` (owner: rivals)

The title screen imports this file, so it must not import anything but types.

```ts
import type { FactionId, GameState } from '../types/game';

export type DifficultyId = 'observer' | 'diplomat' | 'commander';

export interface DifficultyInfo {
  id: DifficultyId;
  name: string;
  /** One plain sentence that states every bonus or penalty. Nothing may be hidden. */
  summary: string;
}

export interface ChallengeRating {
  /** 1 easiest, 4 hardest. From simulated matches. */
  stars: 1 | 2 | 3 | 4;
  /** Why, in at most 12 words. */
  why: string;
}

declare module '../types/game' {
  interface GameState {
    /** Missing in matches saved before round 3. Read it with difficultyOf. */
    difficulty?: DifficultyId;
    /** A first match with the guided start. */
    guided?: boolean;
  }
}

export const DEFAULT_DIFFICULTY: DifficultyId = 'diplomat';

export const DIFFICULTIES: readonly DifficultyInfo[] = [
  { id: 'observer', name: 'Observer', summary: 'Rivals plan loosely and crises hit softer.' },
  { id: 'diplomat', name: 'Diplomat', summary: 'Rivals play by the same rules as you.' },
  { id: 'commander', name: 'Commander', summary: 'Rivals plan sharply and crises hit harder.' },
];

export const CHALLENGE: Partial<Record<FactionId, ChallengeRating>> = {
  russia: { stars: 1, why: 'Starts with the most zones and icebreakers.' },
  usa: { stars: 2, why: 'Strong forces, few zones.' },
  eu: { stars: 3, why: 'No zones, strong diplomacy.' },
  china: { stars: 4, why: 'No zones and few friends.' },
};

export const difficultyOf = (state: GameState): DifficultyId => state.difficulty ?? DEFAULT_DIFFICULTY;

/** Multiplies the size of what a crisis or a bad event takes. */
export const eventSeverity = (state: GameState): number =>
  ({ observer: 0.75, diplomat: 1, commander: 1.25 })[difficultyOf(state)];

/** Changes starting resources. Called once, by createSession. */
export const applyDifficulty = (state: GameState, id: DifficultyId): void => {
  state.difficulty = id;
};
```

### `src/game/rivalMind.ts` (owner: rivals)

```ts
import type { FactionId, GameState } from '../types/game';

export interface Agenda {
  id: string;
  name: string;
  /** One sentence in plain words, e.g. "Wants every chokepoint on the Northern Sea Route." */
  text: string;
}

/** Something a power did to a rival, as the rival remembers it. */
export interface Memory {
  id: string;
  turn: number;
  about: FactionId;
  kind: 'favour' | 'slight';
  /** Names the deed, e.g. "You took Chukchi Sea". */
  text: string;
  /** What it does now, e.g. "Less willing to sign with you". */
  effect: string;
  /** 1-3. Fades with time. */
  weight: number;
}

export type IntentKind =
  | 'expand' | 'strike' | 'build' | 'fortify' | 'court' | 'pressure' | 'invest' | 'project' | 'contest' | 'consolidate';

/** What a rival means to do in the coming End Turn. */
export interface Intent {
  kind: IntentKind;
  /** The turn whose end brings it. */
  turn: number;
  zoneId?: string;
  target?: FactionId;
  /** One sentence, e.g. "Russia is about to claim Fram Strait." */
  text: string;
}

export interface RivalMind {
  publicAgenda: Agenda;
  hiddenAgenda: Agenda;
  /** The player has found out the hidden one. */
  revealed?: boolean;
  /** At most 5, newest first. */
  memory: Memory[];
  intent?: Intent;
}

declare module '../types/game' {
  interface GameState {
    rivalMinds?: Partial<Record<FactionId, RivalMind>>;
  }
}

/** What the player may know about a rival. Every screen reads this and never `rivalMinds`. */
export interface RivalView {
  faction: FactionId;
  publicAgenda: Agenda | null;
  /** Null until found out. */
  hiddenAgenda: Agenda | null;
  memory: Memory[];
  intent: {
    kind: IntentKind;
    /** Missing while the player only knows roughly. */
    zoneId?: string;
    target?: FactionId;
    text: string;
    /** 'rough' without intelligence, 'exact' with it. */
    detail: 'rough' | 'exact';
  } | null;
}

/** Draws agendas for a new match, and for a saved one that has none. Safe to call again. */
export const ensureMinds = (state: GameState): void => {
  state.rivalMinds ??= {};
};

/** Called by resolveTurn after runRivals: turns what happened this turn into memories. */
export const rememberTurn = (_state: GameState): void => undefined;

/** Called by resolveTurn when the new turn has begun: every rival settles on its next move. */
export const chooseIntents = (_state: GameState): void => undefined;

export const rivalView = (_state: GameState, faction: FactionId): RivalView => ({
  faction, publicAgenda: null, hiddenAgenda: null, memory: [], intent: null,
});
```

### `src/game/grandProjects.ts` (owner: core)

`Project` in `commands/projects.ts` is something else (ventures, ports, icebreakers). These are always called grand projects.

```ts
import type { FactionId, GameState } from '../types/game';
import type { ActionCost, Check } from './rules';

export interface GrandProjectInfo {
  id: string;
  name: string;
  /** One sentence on what it is. */
  text: string;
  /** What the first power to finish it gets, with numbers. */
  reward: string;
  stages: number;
  /** What one stage costs. */
  stageCost: ActionCost;
}

/** Paid stages per power. The first to pay the last one owns the project. */
export interface GrandProjectState {
  id: string;
  /** Where it stands on the map, chosen by its first builder. */
  zoneId?: string;
  paid: Partial<Record<FactionId, number>>;
  /** The last turn each power paid. One stage a turn. */
  lastPaid: Partial<Record<FactionId, number>>;
  owner?: FactionId;
  finishedTurn?: number;
}

declare module '../types/game' {
  interface GameState {
    grandProjects?: GrandProjectState[];
  }
}

export interface GrandProjectView {
  info: GrandProjectInfo;
  state: GrandProjectState;
  yours: number;
  /** The rival closest to finishing. Null when none has started. */
  rival: { faction: FactionId; paid: number } | null;
  /** Can the player pay a stage now, and if not, why. */
  check: Check;
}

export const GRAND_PROJECTS: readonly GrandProjectInfo[] = [];

/** The projects open to the player now, and the finished ones. */
export const grandProjectViews = (_state: GameState): GrandProjectView[] => [];

export const checkFunding = (_state: GameState, _faction: FactionId, _projectId: string): Check =>
  ({ ok: false, reason: 'There is no such project.' });

/** Pays one stage: cost, progress, reward and events. The player and the rivals use the same one. */
export const fundProject = (_state: GameState, _faction: FactionId, _projectId: string): boolean => false;

/** What a rival could fund now, best first. `value` is 0-100. */
export const fundingIdeas = (_state: GameState, _faction: FactionId): { projectId: string; value: number }[] => [];

/** Lasting benefits. Called by resolveTurn before income is counted. */
export const stepGrandProjects = (_state: GameState): void => undefined;

export const projectPoints = (_state: GameState, _faction: FactionId): number => 0;
```

### `src/game/flashpoints.ts` (owner: core)

```ts
import type { FactionId, GameState } from '../types/game';

/** A contested objective: a place, a prize and a date. */
export interface Flashpoint {
  id: string;
  zoneId: string;
  title: string;
  /** What decides it, in one sentence. */
  text: string;
  /** What the winner gets, with numbers. */
  prize: string;
  startedTurn: number;
  /** The turn whose end settles it. */
  endsTurn: number;
  /** Points so far. The highest wins. */
  score: Partial<Record<FactionId, number>>;
  winner?: FactionId | null;
}

declare module '../types/game' {
  interface GameState {
    flashpoints?: Flashpoint[];
  }
}

export const openFlashpoints = (state: GameState): Flashpoint[] =>
  (state.flashpoints ?? []).filter(f => f.winner === undefined);

/** Opens, scores and settles them. Called by resolveTurn after runRivals. */
export const stepFlashpoints = (_state: GameState): void => undefined;

/** 0-100: how much a power gains by being strong in this zone now, from flashpoints and grand projects. */
export const objectiveValue = (_state: GameState, _faction: FactionId, _zoneId: string): number => 0;

export const flashpointPoints = (_state: GameState, _faction: FactionId): number => 0;
```

### `src/game/goals.ts` (owner: goals)

```ts
import type { FactionId, Resources } from '../types/game';
import type { EndType } from './events';
import type { GameSession } from './session';

export type GoalSpan = 'turn' | 'soon' | 'match';

export interface TrayGoal {
  id: string;
  span: GoalSpan;
  /** An order the player can carry out, e.g. "Claim Fram Strait". */
  title: string;
  /** Why it is worth it, or how to do it, in one sentence. */
  text: string;
  have: number;
  need: number;
  reward?: Partial<Resources>;
  /** Last turn on which it counts. Missing for the match goal. */
  dueTurn?: number;
  zoneId?: string;
}

declare module '../types/game' {
  interface GameState {
    trayGoals?: TrayGoal[];
  }
}

/** How close a power is to its nearest reachable victory. */
export interface RaceLine {
  faction: FactionId;
  goal: EndType;
  /** 0-100. */
  percent: number;
  detail: string;
}

/** The three goals on show, with progress as of now. */
export const trayGoals = (_session: GameSession): TrayGoal[] => [];

/** Pays rewards, emits `milestone`, and picks new goals. Called by resolveTurn once victory points are counted. */
export const updateGoals = (_session: GameSession): void => undefined;

/** The four major powers, closest to winning first. */
export const victoryRace = (_session: GameSession): RaceLine[] => [];
```

### Events, commands and the order of a turn (owner: core)

Core adds these to `events.ts`, `session.ts` and `features/feedback/kinds.ts` as its very first step. Nobody else edits those files: wait for them to appear.

```ts
// src/game/events.ts, added to EventData
project: { projectId: string; status: 'started' | 'stage' | 'finished' | 'lost'; paid: number; stages: number };
flashpoint: { flashpointId: string; status: 'opened' | 'lead' | 'settled'; winner?: FactionId | null };
/** Only when a rival drops the move it had shown. The text says what changed its mind. */
intent: { by: FactionId; status: 'changed' };
/** A rival answers something the player did in the same turn. The text names the deed. */
reaction: { by: FactionId; mood: 'pleased' | 'angry'; cause: string };
milestone: { goalId: string; span: 'turn' | 'soon' | 'match'; delta?: Partial<Resources> };

// src/game/session.ts, added to GameCommand
| { type: 'fund_project'; projectId: string }
| { type: 'defer_crisis' }

// src/game/session.ts
export interface MatchOptions { difficulty?: DifficultyId; guided?: boolean }
export const createSession: (faction: FactionId, seed?: number, options?: MatchOptions) => GameSession;

// src/types/game.ts is not touched: CrisisEventState gains fields by declare module in src/game/commands/crisis.ts
//   interface CrisisEventState { deferred?: number; dueTurn?: number }
```

`resolveTurn` in `turns.ts` runs: world events, `runRivals`, `rememberTurn`, `stepFlashpoints`, crisis clock and roll, discovery, environment, tensions, nuclear, `stepGrandProjects`, income, research, achievements, victory points, streaks, `updateGoals`, end of match, plans, offers, history. Then the new turn begins: season, action points, closed zones and, last, `chooseIntents`. `createSession` ends with `applyDifficulty`, `ensureMinds` and `chooseIntents`.

The player's points include `projectPoints` and `flashpointPoints`.

### Leaders (owner: leaders)

```ts
// src/components/PixelArt.tsx: every existing export keeps working. PixelPortrait gains
//   mood?: 'neutral' | 'pleased' | 'angry';   (default 'neutral')
//   speaking?: boolean;                        (moves the mouth; still when motion is reduced)
// src/audio/voice.ts
/** One short blip in the leader's own voice. Call it while text appears. */
export const voiceBlip: (leaderId: LeaderId) => void;
// src/features/leaders/index.ts
export interface RivalDossierProps extends PanelProps {
  faction: FactionId;
  onFaction(faction: FactionId): void;
  onTalk(faction: FactionId): void;
  onShowZone(zoneId: string): void;
}
/** One rival: agenda, memory, next move, relation, and what can be done about it. */
export const RivalDossier: React.FC<RivalDossierProps>;
// src/app/leaderLines.ts keeps greetingFor, talkTo and automaticLine with their signatures; leaderMoment went in round 4
```

### Title, new game and intro (owner: title)

Neither folder may import `src/app/store.ts`, `src/game/commands`, `src/game/victory.ts` or `src/game/rules.ts`, not even through another file.

```ts
// src/features/title/index.ts
export interface NewMatch { faction: FactionId; difficulty: DifficultyId; seed?: number; guided: boolean }
export interface SavedMatch { faction: FactionId; turn: number; date: string }
export type TitlePanel = 'settings' | 'save' | 'help';
export interface TitleScreenProps {
  /** The match Continue goes back to. Null when there is none. */
  saved: SavedMatch | null;
  /** Resolves with a reason when it did not work. */
  onContinue(): Promise<string | null>;
  onStart(match: NewMatch): void;
  onOpenPanel(panel: TitlePanel): void;
  /** True on the first visit: the guided start is then ticked. */
  firstVisit: boolean;
}
export const TitleScreen: React.FC<TitleScreenProps>;

// src/features/intro/index.ts
export interface IntroProps {
  faction: FactionId;
  /** 'full' 15-20 s, 'short' at most 5 s. */
  length: 'full' | 'short';
  /** Called once, at the end or when skipped. */
  onDone(): void;
}
export const Intro: React.FC<IntroProps>;
/** Null when no intro should play: the speed is instant, or it is switched off. */
export const introLength: () => 'full' | 'short' | null;

// src/features/settings/settingsStore.ts gains intro: 'auto' | 'full' | 'off' ('auto': full once, then short)
```

### Goals and guide (owner: goals)

```ts
// src/features/goals/index.ts
export const GoalTray: React.FC<{ session: GameSession; compact?: boolean; onShowZone(zoneId: string): void; onOpenRace(): void }>;
export const VictoryRace: React.FC<{ session: GameSession }>;
// src/features/guide/index.ts
export interface GuideProps {
  session: GameSession;
  /** The guide points at things marked data-guide="end-turn", "actions", "offers", "map" and "goals". */
  selectedZone: string | null;
  /** False while a film, moment or panel is on stage. */
  visible: boolean;
  onShowZone(zoneId: string): void;
  onLeave(): void;
}
export const Guide: React.FC<GuideProps>;
/** "Not again", kept in the browser. */
export const guideSeen: () => boolean;
```

### Projects and objectives on screen (owner: core)

```ts
// src/features/projects/index.ts
export const ProjectCards: React.FC<PanelProps & { onShowZone?: (zoneId: string) => void }>;
export const FlashpointCard: React.FC<{ session: GameSession; onShowZone?: (zoneId: string) => void }>;
```

### Map (owner: battle)

```ts
// src/features/map/types.ts: LivingMapProps gains
//   intents?: IntentMark[];  projects?: ProjectMark[];  flashpoints?: FlashpointMark[];
export interface IntentMark { by: FactionId; kind: IntentKind; zoneId: string; exact: boolean }
export interface ProjectMark { projectId: string; zoneId: string; faction: FactionId; paid: number; stages: number; finished: boolean }
export interface FlashpointMark { zoneId: string; leader: FactionId | null; turnsLeft: number }
// MapHandle gains
//   /** Middle of a zone in page pixels, or null when it is off screen. */
//   screenOf(zoneId: string): { x: number; y: number } | null;
// src/features/map/objectiveMarks.ts
export const intentMarks: (state: GameState) => IntentMark[];
export const projectMarks: (state: GameState) => ProjectMark[];
export const flashpointMarks: (state: GameState) => FlashpointMark[];
```

### As built (round 3)

**Loading.** `src/App.tsx` imports only the title. `src/app/Game.tsx` (exports `begin`, `show`, `resume`, `Game`) and the intro are loaded after it, so nothing under `src/app/store.ts` may be imported by the title, not even through another file. `tests/title/imports.test.ts` checks this. `ErrorBoundary` reaches the store with a dynamic import for the same reason. Read `introLength` from `src/features/intro/introLength.ts`: the index would bring in the whole scene.

```ts
// src/app/store.ts
export const startMatch: (faction: FactionId, seed?: number, options?: MatchOptions) => void;
/** Opens the file on another power, or turns to it when it is already open. */
export const openDossier: (faction: FactionId) => void;
/** Brings back a crisis that was put off this turn. */
export const reopenCrisis: () => void;
// PanelId gains 'dossier'; AppState gains dossierOf

// src/app/moments.ts
// LeaderLine gains tone: LeaderTone
// New kind 'project' { projectId; zoneName; leaderLine? }: the player finished a grand project.
// Rivals' projects and settled contests open no dialog: the film and the briefing tell them.

// src/features/guide/progress.ts
/** The player started without the guide, so it is not offered again. */
export const declineGuide: () => void;

// src/game/rivalMind.ts
/** What the player may know about a rival. The secret agenda is null until two reports have come in. */
export const rivalView: (state: GameState, faction: FactionId) => RivalView;
```

- A crisis is pending while `crisisPending(game)` holds. `activeCrisis` alone also covers one that was put off this turn.
- A moment never opens while a panel is open. Close the panel first, as the Talk button in the dossier does.
- `data-guide` also marks `"claim"`, `"projects"`, `"contest"` and `"crisis"`.
- Every new field in `GameState` is optional. Saves from rounds 1 and 2 have none of them and must stay playable to the end.

## 6. Round 4 interfaces

Six streams build against these: **support**, **modifiers**, **career**, **ending**, **recap** and **battle**. First versions of the files marked *in the tree* are already there. They compile, do nothing, and let every stream start at once. Only the owner edits them; signatures stay, additions are fine. The owner also removes the lint exception on the first line.

Everything in `src/app` belongs to the integrator, except `leaderLines.ts` and `music.ts` (ending) and `GameLayout.css`, `Dashboard.css` and `prompts.css` (battle). New fields on `GameState` are optional, so older saves still load.

| File | Owner | What it holds |
|---|---|---|
| `src/game/modifiers.ts` (in the tree) | modifiers | `MODIFIERS`, `LADDER`, `modifiersOf`, `hasModifier`, `canCombine`, `applyModifiers`, `stepModifiers`, `banned` |
| `src/game/support.ts` (in the tree) | support | `openCampaigns`, `campaignsAgainst`, `campaignOptions`, `checkCampaign`, `runCampaign`, `checkAnswer`, `answerCampaigns`, `stepCampaigns` |
| `src/features/recap/record.ts`, `index.ts` (in the tree) | recap | `MatchRecord`, `buildRecord`, `ownersAt`, `isRecord`, `Recap`, `Replay`, `ShareCard` |
| `src/features/career/profile.ts`, `index.ts` (in the tree) | career | `Profile`, `readProfile`, `unlockedModifiers`, `recordMatch`, `chosenFrame`, `CareerPanel`, `CareerNewsList` |
| `src/features/ending/index.ts` (in the tree) | ending | `Ending`, `EndingProps` |

### Loading limits

`modifiers.ts` is read by the title. It may import types only. `career/profile.ts` may import types, `modifiers.ts` and `difficulty.ts`. None of the files the title loads may reach `store.ts`, `game/commands`, `victory.ts` or `rules.ts` (guarded by `tests/title/imports.test.ts`). `Recap`, `Replay`, `ShareCard`, `CareerPanel` and `Ending` are loaded lazily by whoever shows them.

### Session (owner: support)

```ts
// src/game/session.ts
export interface MatchOptions {
  difficulty?: DifficultyId; guided?: boolean;
  modifiers?: ModifierId[]; ladderRank?: number;
  /** UTC date of a daily operation. */
  daily?: string;
}
// createSession calls applyModifiers(game, options.modifiers ?? [], options.ladderRank) right after applyDifficulty.
// GameCommand gains
//   | { type: 'campaign'; zoneId: string }
//   | { type: 'answer_campaign'; zoneId: string }
```

`runCommand` and the rivals ask `banned(state, actor, id)` before any policy, zone order, operation or campaign, and refuse with its text. Ids are the policy ids, `ZoneActionId`, the operation ids, `'campaign'`, `'nuclear'` and `'research'`.

`resolveTurn` calls `stepModifiers(state)` right after `runWorldEvents`, and `stepCampaigns(state)` right after `rememberTurn`.

### Event (owner: support)

```ts
// src/game/events.ts, EventData gains
support: { status: 'started' | 'grew' | 'answered' | 'faded' | 'won'; by: FactionId; against: FactionId; support: number };
```

A won vote also emits the usual `capture` event with `data.peaceful: true`. It is not a conquest: it does not count for military goals, opinion or "captured by force" text. Modifiers use the kinds that exist already.

### New match (owner: career)

```ts
// src/features/title/types.ts
export interface NewMatch {
  faction: FactionId; difficulty: DifficultyId; seed?: number; guided: boolean;
  modifiers?: ModifierId[]; ladderRank?: number; daily?: string;
}
export type TitlePanel = 'settings' | 'save' | 'help' | 'career';
```

### Numbers that must not change

Modifiers never change who owns a zone at the start: a `MatchRecord` takes its turn 0 from `src/data/zones.ts`.

### As built (round 4)

**The end of a match.** `src/app/MatchEnd.tsx` is loaded when `endIsNear(session)` (`app/hud.ts`). It builds the `MatchRecord` once, hands it to `recordMatch`, and shows `Ending` with the career news, `Replay` and `ShareCard` inside and `Recap` on top. If the record cannot be built the ending still shows. `GameState.endedAt` (optional) is set by the store when the outcome appears, so a reload gives the same record id and the career does not count the match twice.

**Rematch.** `rematch` in `src/app/Game.tsx` keeps difficulty, modifiers and ladder rank. It keeps `daily` only for the same seed.

**Rules of this match.** `src/app/MatchRules.tsx` shows modifiers, ladder rank and daily date: a chip in the top bar on wide screens, a list in the World section otherwise. `PanelId` gains `'career'` and `'rules'`.

**Lines.** What leaders say lives in three files, so that a match does not load what it does not need yet:

| File | Words | Loaded with |
|---|---|---|
| `src/app/leaderLines.ts` | `features/leaders/lines.ts` | the match |
| `src/app/battleLine.ts` | `features/leaders/battleWords.ts` | the battle report, which asks for its own line |
| `src/app/endingLine.ts` | `features/leaders/lastWords.ts` | the ending |

A zone won by vote uses the causes `'elected'` and `'outvoted'`, never the ones for a conquest.

**Changed shapes.** `RaceLine` gains `before`, `pending`, `parts`, `percent` and `goalPercent`. `TrayGoal` gains `place`, `reason` and `insteadOf` (see `src/game/goals.ts`). `CareerPanelProps` gains `onStart?(match: NewMatch)`: the ladder starts a match from the title; without it, during a match, the button is hidden. `finalTable(state)` in `victory.ts` is the only order for a final table: the winner first.

**Prices.** `ai.ts` asks `checkBuild` and `checkOperation` for prices, as the player's screens do, so a modifier that changes a price holds for everyone.

## 7. Round 5 interfaces

Six streams build against these: **duel**, **powers**, **acts**, **hud**, **finale** and **stage**. First versions of the new files are in the tree and wired in. They compile and change nothing. Only the owner edits them; signatures stay, additions are fine. New fields on `GameState` are optional and declared in the owner's file with `declare module`, so older saves still load.

| File | Owner | What it holds | Called by |
|---|---|---|---|
| `src/game/acts.ts` (in the tree) | acts | `ACT_STARTS`, `actOf`, `Pact`, `stepActs`, `stageIsFree`, `contestFactor`, `pactBonus` | `turns.ts`, `grandProjects.ts`, `flashpoints.ts`, `support.ts`, music, screens |
| `src/game/stories.ts` (in the tree) | acts | `stepStories`, `askPlayer` | `turns.ts`, `ai.ts` |
| `easeCampaigns` in `src/game/support.ts` (in the tree) | duel | Takes support from every campaign against one power | the order `ice_convoy` |
| `src/game/signatures.ts` | powers | The order and the weakness of each power, and their numbers | `actions.ts`, New Game |
| `src/features/acts/index.ts` | acts | `PactCard` (and `ActCard` until round 10, now a scene) | integrator |
| `src/features/map/PhotoMode.tsx`, `src/features/shortcuts/index.ts` | stage | Photo mode, shortcuts and their list | integrator |

### Order of a turn

After `settleMatch`, and only if the match goes on, `resolveTurn` calls `stepActs`, `offerOpportunities` and `stepStories`. The turn number still moves on after them, so an act that starts on turn 7 is announced while `state.turn` is 6.

### Events

No new kinds. An act and the pact use `world` with `data.eventId` `act_2`, `act_3`, `pact_formed` or `pact_broken`. `support` gains the optional `before`: support before the change, for any change that is not one plain order or answer.

### Orders of one power

Ordinary entries of `GAME_ACTIONS` with one more optional field, `only: FactionId`. `checkPolicy` refuses them to everyone else and the panels leave them out. The ids are fixed so that rivals can weigh them:

| Id | Power | Meaning |
|---|---|---|
| `carrier_group` | USA | Naval and air units reach one zone further for a short time |
| `ice_convoy` | Russia | Campaigns against Russia lose support, and its garrisons grow |
| `silk_loan` | China | Turns economy into influence and support |
| `green_standard` | EU | Rivals earn less from extraction for a short time |

### Treaties offered by a rival

`ai.ts` calls `askPlayer(state, from)` when a rival proposes a treaty to the player. True means that the rival has paid and the question waits for the player. False means nothing was changed, and the dice decide as before.

### Loading limits

`acts.ts` may import types and `rules.ts` only. `signatures.ts` may import types only, because New Game reads it. The guard is `tests/title/imports.test.ts`.

### As built (round 5)

Everything above holds, with these changes and additions.

**Cards.** `hasCard(eventId)` in `acts.ts` says which world events open a full-screen card: `act_2`, `act_3` and `pact_formed`. The card replaces the line in the turn film and the entry in the briefing. The queue in `src/app/moments.ts` has the kinds `act` and `pact`, both before the briefing. Closing one writes its key to `GameState.cardsSeen`, so it is not shown again after a reload. A new match that is not guided starts with the card of Act I. The cards are drawn by `ModalHost` outside `Dialog`.

**Campaigns** (`support.ts`). `voteOutlook(state, campaign)` tells how many answers end a campaign, and whether they still can. `gainOf` adds the bonus of an underdog and of a pact to each order; forecasts and order texts use it too. Support stops at `SUPPORT.before` until the vote can come. `turnedDown` keeps a beaten campaign away for `SUPPORT.rest` turns.

**Standoffs** (`RULES.nuclear`). DEFCON 2 or worse lasts `maxTurns` at most, then `settlement`. `hotlineTurns` keeps readiness lower after it. The command `resolve_nuclear` still answers the question; the price, the chance and the clock come from the rules.

**Large realms.** `RULES.realm` has the free zones and the upkeep, `realmUpkeep(state, faction)` the sum. Prices that depend on the buyer come from one place each: `buildPrice(state, faction, unitType)`, `answerCost(state, faction)`, `policyCost(action, state?, faction?)`.

**Powers.** `SIGNATURE_NUMBERS` and `WEAKNESS_NUMBERS` hold every number, and the texts are built from them. `specialMechanic` is gone from `Faction`.

**Pact and stories.** `stories.ts` turns treaty questions, pact offers and chapters into ordinary opportunities. The stories are greenland, crew, cable, cod, leak and whales; `GameState.stories` remembers the answers.

**Main screen.** `alertsFor(session)` in `features/goals` gives the warnings, most urgent first. `MessageSlot` is the one place for messages, `isSpent` and `NoActionsNote` say once that no action points are left.

**Keys.** `useShortcuts(handlers, enabled)` handles them, `SHORTCUTS` lists them, `TurnVoice` speaks one sentence after each turn, and `MapHandle.openPhoto()` opens photo mode.

**Music.** `followTension(game, level)` takes the level from `intensityOf(game)` in `src/audio/intensity.ts`. The store imports that file, the title does not.

**Loading.** Fetched when first needed: the cards (two turns ahead), the list of shortcuts, photo mode, and the battle scene (from turn 2, or when the planner opens). The 3D view and its three packages are removed.

## 8. Round 6 interfaces

Six streams build against these: **world**, **cast**, **flow**, **ground**, **ice** and **hud**. The files marked *new* are not in the tree yet. Their owner creates them **as the very first step**, with these signatures and an answer that changes nothing, so that the others can import them. Whoever needs one that is still missing waits for it or works on something else, and does not write it. New fields on `GameState` are optional and declared in the owner's file with `declare module`.

`src/App.tsx`, `src/App.css`, `src/types/game.ts`, `src/main.tsx`, `package.json` and `index.html` belong to the integrator.

| File | Owner | What it holds | Used by |
|---|---|---|---|
| `src/game/calendar.ts` *(new)* | world | The start year and the year of a turn | recap, intro, tutorial |
| `src/game/ice.ts` *(new)* | ice | What is frozen, for whom, and which routes have opened | support, the zone bar, the map |
| `src/features/gags/index.ts` *(new)* | flow | The running joke of this turn | the briefing |
| `src/data/zoneFacts.ts` *(new)* | hud | One line for each zone | the zone bar |

### `src/game/calendar.ts` (owner: world)

Imports nothing, so the title may load it.

```ts
/** The year of turn 1. Every turn is half a year, and every match starts in summer. */
export const START_YEAR = 2027;
/** Matches recorded before round 6 say nothing about their year. */
export const OLD_START_YEAR = 2030;
/** The year of a turn: 1 and 2 are the first year, 3 and 4 the second. */
export const yearOf = (turn: number, start: number = START_YEAR): number => start + Math.floor((turn - 1) / 2);
/** When this match started, whatever version it was begun in. */
export const startYearOf = ({ turn, year }: { turn: number; year: number }): number => year - Math.floor((turn - 1) / 2);
```

`MatchRecord` gains the optional `startYear` (owner: hud). A record without it is from `OLD_START_YEAR`.

### `src/game/ice.ts` (owner: ice)

May import types, `data/zones.ts`, `rng.ts`, `rules.ts`, `events.ts` and `state.ts`. It must not import `support.ts`, `ai.ts`, `zoneActions.ts` or `operations.ts`: they import it.

```ts
export type IceLevel = 'open' | 'locked';
/** Every number of the ice rules. */
export const ICE: { /* ... */ };
/** Icebreakers it takes to work in this zone now. 0 when the water is open. The same number for every power. */
export const breakersNeeded: (state: GameState, zoneId: string, season?: Season) => number;
/** True when this power has too few icebreakers for the zone now. */
export const isLockedFor: (state: GameState, faction: FactionId, zoneId: string) => boolean;
export interface IceView {
  level: IceLevel;
  needed: number;
  have: number;
  /** Locked for this power. */
  shut: boolean;
  /** One short sentence for a button or a bar: "Frozen until summer. Needs 4 icebreakers, you have 3." Since round 7 it begins with "Ice, but your ..." where you get through. Empty when open. */
  text: string;
}
export const iceView: (state: GameState, faction: FactionId, zoneId: string) => IceView;
export interface SeaRoute { id: string; name: string; zones: readonly string[] }
export const SEA_ROUTES: readonly SeaRoute[];
/** Open the whole year since this turn. Undefined while it still freezes. */
export const routeOpenedOn: (state: GameState, routeId: string) => number | undefined;
/** The zone lies on a route that opened a short while ago, and everybody wants it. */
export const isRush: (state: GameState, zoneId: string) => boolean;
/** Called by resolveTurn right after runWorldEvents and stepModifiers. */
export const stepIce: (state: GameState) => void;
```

A route that opens emits `world` with `data.eventId` `route_` and its id, importance 3. World writes headlines for `route_nsr` and `route_nwp`, flow gives them a card in the briefing.

### `src/features/gags/index.ts` (owner: flow)

```ts
export interface Gag { id: string; text: string }
/** The joke this finished turn has earned, or null. Pure, and the same after a reload. */
export const gagFor: (session: GameSession, events: GameEvt[]) => Gag | null;
```

### `src/data/zoneFacts.ts` (owner: hud)

```ts
/** One dry line for each zone id. Facts from GEOPOLITICS.md only. */
export const ZONE_FACTS: Readonly<Record<string, string>>;
```

### Leaders (owner: cast)

`LeaderId` gains `'nielsen'`, `'burnham'` and `'merz'` and loses `'starmer'` and `'scholz'`. `'indigenous_elder'` keeps its id, because saves contain it. Only its name, title and lines change.

### Rules (owner: ground)

- Where influence is missing for a campaign or an answer, economy pays the rest at a fixed rate. The price that `checkCampaign`, `checkAnswer` and `answerCost` give back is what will really be paid, for example `{ ap: 1, ip: 5, eo: 60 }`. Screens print it with `describeCost` and need no change.
- `voteOutlook` gains `unpaid: boolean`: an answer would still help, but this power cannot pay for it now.
- `victory.ts` exports `goalInfo(type, faction)`, because one threshold now depends on the power. `VICTORY_GOALS` stays for names and order.

### World events (owner: world)

Ids of the new events: `tap_closed`, `ships_in_ice`, `lease_sale`, `sanctions_waiver`, `warship_price`, `eastbound_convoy`, `pipeline_toast`, `night_map`, `peace_prize`, `council_chair`.

### What a treaty name does

A name in `BilateralRelation.treaties` is an alliance to the rules, not a decoration: both sides may put units in each other's zones, `threatsTo` leaves the partner out, an attack breaks the treaty and costs reputation, and at cooperation the partner helps to defend and lends its ice pilots. So the "Trade Truce" between the USA and China and the "Svalbard Treaty" between Russia and Norway, which GEO-05 proposes, must **not** go into `treaties`. They may be told in words. `STARTING_TREATIES` is also what old saves are measured against: a name that goes away has to stay known there, or an old match counts it as signed by the player.

### As built (round 6)

Everything above holds, with these changes and additions.

**Dates.** `openingState(game)` gives the match its own start year. `MatchRecord.startYear` is filled from `startYearOf`; a record without it reads as `OLD_START_YEAR`.

**Relations.** `OPENING_RELATIONS` in `state.ts` is the one table. `RETIRED_TREATIES` keeps names that older saves carry, so that they never count as signed in the match. EU and Canada start at cooperation 90, not 25 as the brief says.

**World events.** `SCRIPTED_EVENTS` ties events to turns, and a scheduled one takes the place of the first draw. `WorldEvent.at(state)` names the zone it happens in. `EVENT_HEADLINES` has the ten news events and `route_nsr`, `route_nwp` and `route_pole`.

**Ice.** Ask `isLockedFor` or `iceView().shut`, never `needed > have`: an armed icebreaker on the spot opens a zone too. `isLockedFor` takes an optional season, which goals and rivals use to look at the coming winter. The order checks return the sentence of `iceView` as their reason. `GameState.routesOpened` holds the turn of each route. `shippingFactor` and `routeIncome` are the money.

**Numbers that depend on the power.** `endOf(faction)` in `rules.ts` is the only place to read a threshold of an early victory; `RULES.end` holds the usual ones and `own` the exceptions. Words come from `goalInfo(type, faction)`. `VICTORY_GOALS` names the exceptions in its text and is for readers who have not chosen a power.

**Campaigns.** `campaignCost(state, actor)` and `answerCost(state, actor, zoneId)` are what will really be paid; pass the zone, because each further answer there is dearer. `paidFor` tells afterwards. `mayStart` and `gainOf(..., zoneId)` include the rush. `Campaign.answers` counts.

**After a turn or an answer.** The store decides between a page and the slip. `AppState.slip` lies over the map until the first order, `pages` counts what the player has turned, and `MAX_PAGES` (3) is the limit: what would come after it is told by the slip. `isQuietTurn` and `loudReasons` in `features/briefing/quiet.ts` say which turns need a window. A question that is the only news opens at once, and the slip follows the answer. New moment kind `result`; `crisis` and `nuclear` may carry `told`, every moment may carry `more`. The setting `briefing` is `auto` or `full`.

**Jokes.** `gagFor` reads `threads.ts`: `STANDING` runs in every match, `EARNED` starts from an event. A thread's `rests` names world events that tell the same joke.

**Crises.** `matchRival`, `baseWithoutDate` and `cafeOnBoard` in `drama.ts`; the epilogue uses the last two. `SURPRISE_WORDS` are the only texts for battle surprises. `CRISIS_DEEDS` in `rivalMind.ts` says which answers a rival remembers.

**Greenland's two voices.** `getLeaderForFaction('denmark', 'home' | 'state')`: Nielsen for its zones, votes and crisis, Frederiksen for treaties, sanctions and fleets elsewhere.

**Browser scripts.** `open()` in `docs/v3/qa/helpers.cjs` sets the full briefing so that older scripts can count on it; `briefing: 'auto'` is what players get. A new page ignores clicks for 260 ms: wait `TURN_MS`. `round6-play.cjs` plays a whole match as a player gets it and counts the screens.

## 9. Round 7 interfaces

Six streams build against these: **finish**, **contracts**, **ground**, **hud**, **map** and **words**. Files marked *new* are created by their owner **as the very first step**, with these signatures and an answer that changes nothing, so that the others can import them. Nobody else writes them. New fields on `GameState` are optional and declared in the owner's file with `declare module`. Old saves lack them and must play on.

`src/App.tsx`, `src/App.css`, `src/types/game.ts`, `src/main.tsx`, `package.json` and `index.html` belong to the integrator.

| File | Owner | What it holds | Used by |
|---|---|---|---|
| `src/game/ambitions.ts` *(new)* | finish | What each great power has declared it wants to win by | ground, words, map |
| `src/game/finishLine.ts` *(new)* | finish | Who can win early, when, and what stops it | hud, map |
| `src/features/finish/index.ts` *(new)* | finish | The countdown, the choice of an ambition, the card | hud |
| `src/game/treaties.ts` *(new)* | contracts | Terms, renewal, notice and pay of a treaty | finish, ground |
| `src/game/rivalDiplomacy.ts` *(new)* | contracts | Deals and sanctions that rivals propose and impose | finish (`turns.ts`) |
| `src/game/undo.ts` *(new)* | hud | Whether the last order can be taken back | hud |

No new event kind: it would touch a dozen exhaustive tables. Use the ones there are.

### `src/game/ambitions.ts` (owner: finish)

```ts
/** A goal other than points. Rivals do not research, so none of them declares 'scientific'. */
export type AmbitionId = 'hegemonic' | 'economic' | 'diplomatic' | 'military' | 'scientific' | 'nobel_peace';
export interface Ambition { id: AmbitionId; declaredTurn: number; stepsDone: number }
/** Every number of the rule. */
export const AMBITIONS: { /* ... */ };
export const ambitionOf: (state: GameState, faction: FactionId) => Ambition | undefined;
export interface AmbitionChoice {
  id: AmbitionId; name: string;
  /** Why it fits now, with a number, dry. */
  why: string;
  /** What declaring it changes. */
  gives: string;
  /** The three steps and what each pays. */
  steps: string[];
  /** The earliest turn it could be won, played well. */
  bestTurn: number | null;
}
/** Three, best first. Empty before Act II, after the match, and once the player has chosen. */
export const ambitionChoices: (session: GameSession) => AmbitionChoice[];
export const checkAmbition: (session: GameSession, id: AmbitionId) => CommandPreview;
export const declareAmbition: (session: GameSession, faction: FactionId, id: AmbitionId) => void;
/** What a rival's own ambition, and the ambition of somebody close to winning, does to one of its ideas. 1 changes nothing. */
export const ambitionLean: (state: GameState, me: FactionId,
  idea: { key: string; kind: IntentKind; zoneId?: string; target?: FactionId; detail?: string }) => number;
/** Called by resolveTurn after updateStreaks. Rivals declare here, steps are paid here. */
export const stepAmbitions: (session: GameSession) => void;
```

New command `{ type: 'declare_ambition'; ambition: AmbitionId }`, free of action points. A declaration emits `world` with `data.eventId` `ambition_declared`, the power as `actor`, importance 2.

### `src/game/finishLine.ts` (owner: finish)

```ts
/** An order that sets the front-runner back, or that brings the player closer. */
export interface FinishHelp { label: string; price?: string; ok: boolean; command?: GameCommand; zoneId?: string; panel?: 'economy' | 'tech' | 'reputation' | 'objectives' | 'actions' }
export interface FinishLine {
  faction: FactionId; mine: boolean; type: EndType; name: string;
  /** The condition holds now, so the clock is running. */
  running: boolean;
  /** End turns left until the win, 1 to 3. */
  turnsLeft: number;
  held: number; needed: number;
  title: string; text: string;
  /** At most two. For a rival what stops it, for the player what is missing. */
  help: FinishHelp[];
}
/** Everybody within three turns of a win that is not on points, the nearest first. Pure. */
export const finishLines: (session: GameSession) => FinishLine[];
```

The first time in a match that a rival's clock runs, `resolveTurn` emits `world` with `data.eventId` `final_countdown`, and `hasCard` in `acts.ts` knows that id.

### `src/features/finish/index.ts` (owner: finish)

```ts
/** Takes the place of the goal for the match. Null when nobody is near. `compact` is one line for phones. */
export const FinishBanner: React.FC<{ session: GameSession; compact?: boolean; dispatch: Dispatch;
  onShowZone(zoneId: string): void; onOpen(panel: NonNullable<FinishHelp['panel']>): void }>;
/** The panel in which the player declares an ambition. Lazy. */
export const AmbitionPanel: React.FC<PanelProps>;
/** The full-screen card of `final_countdown`, like `PactCard`. Lazy. */
export const CountdownCard: React.FC<{ session: GameSession; onDone: () => void }>;
```

The hud stream mounts all three: the banner in the left column and the goal strip, `PanelId` `'ambition'`, and the moment kind `'countdown'`.

### `src/game/treaties.ts` and `src/game/rivalDiplomacy.ts` (owner: contracts)

```ts
export interface TreatyTerm { between: readonly [FactionId, FactionId]; name: string; signedTurn: number;
  /** The last turn it is in force. Null: no end date. */
  endsTurn: number | null;
  /** Somebody has given notice: the turn. */
  noticeTurn?: number }
export interface TreatyView { partner: FactionId; name: string; turnsLeft: number | null; notice: boolean; pays: string; signedInMatch: boolean }
/** Every treaty of this power, those that end first on top. A name without a term is from before the match, or from an older save, and has no end. */
export const treatiesOf: (state: GameState, faction: FactionId) => TreatyView[];
/** The only way to put a name into `relation.treaties` during a match. */
export const signTreaty: (state: GameState, a: FactionId, b: FactionId, name: string, options?: { forever?: boolean }) => void;
export const checkRenewal: (state: GameState, actor: FactionId, partner: FactionId, name: string, forever?: boolean) => CommandPreview;
export const renewTreaty: (state: GameState, actor: FactionId, partner: FactionId, name: string, forever?: boolean) => void;
export const checkNotice: (state: GameState, actor: FactionId, partner: FactionId, name: string) => CommandPreview;
export const giveNotice: (state: GameState, actor: FactionId, partner: FactionId, name: string) => void;
/** What the treaties of a power pay each turn. Added by collectIncome in forecast.ts. */
export const treatyIncome: (state: GameState, faction: FactionId) => Partial<Resources>;
/** Called by resolveTurn right after rememberVotes: notices run out, terms end, rivals renew. */
export const stepTreaties: (state: GameState) => void;

/** Called by resolveTurn just before runRivals. At most one deal or sanction a turn, paid at the player's prices. */
export const stepRivalDiplomacy: (session: GameSession) => void;
```

New commands `{ type: 'renew_treaty'; partner: FactionId; name: string; forever?: boolean }` and `{ type: 'give_notice'; partner: FactionId; name: string }`. The finish stream owns `session.ts`, `commands/index.ts` and `turns.ts`, and wires these in as part of its first step.

### Technologies that exclude each other (owner: words, `src/game/technology.ts`)

```ts
/** The other half of a pair, or undefined. */
export const rivalTechOf: (id: string) => string | undefined;
/** Why this technology is closed for good: "You bought the icebreakers instead." Null when it is not. */
export const closedBy: (tech: Pick<TechState, 'researched' | 'currentResearch'>, id: string) => string | null;
/** Researched, or its counterpart is, where either will do as a base for something later. */
export const knows: (tech: Pick<TechState, 'researched'>, id: string) => boolean;
```

`checkResearch` in `commands/index.ts` refuses with the sentence of `closedBy`. `victory.ts` counts the way to a final technology with `knows` and leaves closed ones out.

### `src/game/undo.ts` (owner: hud)

```ts
/** Null when the order can be taken back, otherwise a short sentence that says why not. */
export const undoProblem: (before: GameSession, after: GameSession, command: GameCommand, events: GameEvt[]) => string | null;
```

An order can be taken back in the same turn while it is the last one, when it did not move the dice (`game.rng.cursor`), showed nothing that was hidden, answered no question and ended no turn. Undo puts the session from before in place and saves it. It lives in the store and is not a command.

### Simulating while others build

The tree changes under you. Copy it once (`cp -r` without `node_modules`, `dist` and `docs/v3/qa`, with a link to `node_modules`) to a scratch folder outside the repository, put only your own changes there, and simulate in that copy. The integrator simulates the merged tree and has the last word on numbers.

### Changes on taking the round up again

The files above exist and work together. What follows overrides the text before it.

**Owners.** One stream owns every number, so that nobody tunes against anybody else: **balance** takes the files of ground and, from finish, `rules.ts`, `ambitions.ts` and `victory.ts` with their tests. Everything else keeps its owner. hud also looks after the browser scripts, `docs/v3/qa/*.cjs`.

**`call_session`.** `{ type: 'call_session'; target: FactionId }`, the emergency session. `sessionCost(state, target)`, `checkSession(state, actor, target)` and `callSession(...)` in `finishLine.ts`, numbers in `RULES.session`. Once a turn, only while a clock of the target has counted a turn. It sets every running clock of the target back by one and gets dearer each time.

**`finishLinesOf` (finish, first step).** For everything that draws:

```ts
/** finishLines, worked out once for each session that the store has published. Rules must not use it: they change a session in place. */
export const finishLinesOf: (session: GameSession) => FinishLine[];
```

**The three modifiers.** `treatyWorth(state, usual)`, `sanctionShame(state, usual)`, `sanctionEnds(state, usual?)` and `seasonOfShipping(state)` in `modifiers.ts` have to be called where the points of a treaty, the price and length of a sanction and the income from shipping are worked out.

**Undo.** An order that brought a rival great power's zone into view cannot be taken back. Sight of neutral ships or of a smaller power's garrison does not count: nearly every claim shows some, and then undo would hardly ever work.

### As built (round 7)

Everything above holds, with these changes and additions.

**Early victories.** `RULES.end.fromTurn` (12) is the first turn whose end counts, for all six goals. It replaces the numbers that three of them had. Before it `GoalProgress.met` is false, the note reads "Counts from turn 12", and `progress` still shows how near a goal is. What a power needs in this match, a declared ambition included, comes from `needOf(state, faction)`; `endOf(faction)` is only for a reader without a match.

**Ambitions.** `ambitionChoices` returns at most three goals, and none when nothing can be reached any more. `mayChoose(session)` says whether the player is still to choose. `ambitionLeans(state, me)` answers for many ideas at once. On Observer rivals do not declare (`Planning.declares`).

**Finish lines.** Drawing code calls `finishLinesOf`, rules call `finishLines`. `FinishHelp.takes` is set when one order of the kind is not enough. `winsWithEndTurn(session)` in `app/hud.ts` is the line under End turn.

**Difficulty.** `apAllowance` includes `extraActionOf(state, faction)`, the fourth action of a rival on Commander.

**Treaties.** `treatyTerms(state, name)` is the sentence before signing. All points of a treaty go through `treatyWorth`, all prices of a sanction through `sanctionShame`, and every new sanction through `sanctionEnds`. `closedSeasonLine(state)` in `ice.ts` is the reason a toll is refused while Forty days has closed shipping.

**Words that come late.** `late(fetch)` in `features/news/late.ts` holds a file that the first turn does not need: `press` (headlines, `news/edition.ts`), `jokes` (`gags/index.ts`) and `lateWords` (leaders, late advice, who comments on what, names of crises, `app/leaderLines.ts`). `loadLateLines()` fetches all three with the first finished turn. A component that shows such words calls `useLate(file)` and is drawn again when they arrive. New headlines and leader lines belong in these files. Texts from which the rules build events (`drama.ts`, `stories.ts`, `offerTemplates.ts`) stay in the first load, because a match must not depend on the network.

**First load.** `preloadDialogs` fetches the briefing and the slip, `preloadAnswers` the crisis window and the front page with the first order or finished turn, `preloadCards` the cards of acts and countdowns.

**Leaders.** `OPENINGS`, `TALK` and `STANCE` are in `game/leaders.ts`, `LAST_CALLS` and `LATE_ADVICE` in `leaders/lateLines.ts`. `lastWordsOf(leader, cause, endType)` in `lastWords.ts` picks the last word of a match. `Technology.flavor` is gone; `ASIDES` in `TechPanel.tsx` has the jokes.

**Map.** `LivingMapProps.frontRunner` makes the realm of a rival on the clock glow. The film effect `realm` darkens everything else for an ambition or a countdown. Places inside a zone come from `labelLayout.ts` and `zonePlan.ts`.

**Pages.** A card counts as one of the `MAX_PAGES`. After a card, the briefing and a crisis, the slip tells what the answer brought.

**Orders.** `useOrder(dispatch, turn)`: the answer to an order is shown only in the turn in which it was given.

**Goals.** `features/goals/firstSeen.ts` says when a goal is new and what a press on it opens.

**Browser scripts.** `round7-play.cjs` plays a whole match with an ambition, sessions, a treaty and one undo. `round7-fit.cjs` measures the left column and the briefing. `.cd` is the card of the countdown.

## 10. Round 8 interfaces

Six streams build against these: **spine**, **rivals**, **scenarios**, **map**, **desk** and **phone**. Files marked *new* are created by their owner **as the very first step**, with these signatures and an answer that changes nothing (null, an empty list, no change), so that the others can import them. Nobody else writes them. New fields on `GameState` are optional and declared in the owner's file with `declare module`. Old saves lack them and must play on.

`src/App.tsx`, `src/App.css`, `src/types/game.ts`, `src/main.tsx`, `package.json` and `index.html` belong to the integrator. No new event kind: use the ones there are.

| File | Owner | What it holds | Used by |
|---|---|---|---|
| `src/game/nextStep.ts` *(new)* | spine | The one order that brings the player's goal closer | map |
| `src/game/goals.ts`, `firstGoals` *(new function)* | spine | Goals for a match that does not start on turn 1 | scenarios |
| `src/game/ultimatum.ts` *(new)* | rivals | The demand behind an announced attack | spine, desk |
| `src/game/scenarios.ts` *(new)* | scenarios | Short matches with a start and three orders of their own | integrator |
| `src/features/scenario/index.ts` *(new)* | scenarios | The three orders on screen | integrator |
| `src/features/map/styles.ts` *(new)* | map | Looks for the map and how they are opened | scenarios (career page) |
| `src/game/odds.ts` *(new)* | desk | The odds of the four powers | integrator (`turns.ts`) |
| `src/features/odds/index.ts` *(new)* | desk | The odds on screen | integrator (`ObjectivesPanel.tsx`) |

**Owners of shared places.** All numbers of the rules, `turns.ts`, `session` commands and the simulation: rivals. `session.ts`, `app/store.ts` and `app/moments.ts`: scenarios. `app/GameLayout.*`, `app/ModalHost.tsx` and the browser scripts that exist: phone. `app/MapStage.*` and `features/settings/*`: map. A stream that writes a browser script of its own calls it `docs/v3/qa/round8-<stream>.cjs`.

### `src/game/nextStep.ts` (owner: spine)

```ts
export interface StepOrder {
  /** "Win support in Fram Strait". */
  label: string;
  /** "1 AP, 15 influence". */
  price?: string;
  /** What it adds to the goal: "+45 of 100 support", "+12 economy a turn". */
  gain: string;
  ok: boolean;
  /** Set when ok is false: what is missing and when it will not be. */
  reason?: string;
  /** Given at once when the line is pressed. Without it the zone or the panel opens. */
  command?: GameCommand;
  zoneId?: string;
  panel?: 'economy' | 'tech' | 'reputation' | 'objectives' | 'actions';
}
export interface NextStep {
  goal: AmbitionId | 'points';
  declared: boolean;
  /** "Arctic Hegemony". */
  name: string;
  /** "Hold 7 zones". */
  title: string;
  have: number; need: number;
  /** "+40 influence", when this step pays. */
  pays?: string;
  /** Step 2 of 3 of a declared ambition. */
  at?: { step: number; of: number };
  order: StepOrder | null;
  /** The zones to mark, the best first, three at most. Empty when the order has no place. */
  zones: string[];
}
/** For drawing: worked out once per published session, like finishLinesOf. Null before Act II, after the match, and while a countdown has the place. */
export const nextStepOf: (session: GameSession) => NextStep | null;
```

In `goals.ts`: `firstGoals(session: GameSession): void` picks and stores the two short goals of a match that begins later than turn 1. Changes only `trayGoals` and `spareGoals`.

### `src/game/ultimatum.ts` (owner: rivals)

```ts
export interface Ultimatum { by: FactionId; zoneId: string;
  /** "60 economy", "that you give notice to Norway". In words, with the number. */
  demand: string;
  /** The offer in which the player answers. */
  offerId: string;
  /** 0-100: how likely it comes if the player does nothing. As shown to the player, and true in simulation within 10 points. */
  odds: number;
  answered: 'open' | 'paid' | 'refused' }
/** The demand that is on the table now, or null. */
export const ultimatumOf: (state: GameState) => Ultimatum | null;
```

An answer is given with the command `take_opportunity`. An attack still needs a full turn of warning.

### `src/game/scenarios.ts` (owner: scenarios)

```ts
export type ScenarioId = string;
export interface ScenarioInfo { id: ScenarioId; name: string; faction: FactionId; difficulty: DifficultyId; startTurn: number; startYear: number; brief: string; orders: readonly string[] }
/** Light enough for the title screen: `src/data/scenarios.ts`, text and numbers only. */
export const SCENARIOS: readonly ScenarioInfo[];
/** Called once by createSession, before rivals choose their first plans. */
export const applyScenario: (session: GameSession, id: ScenarioId) => void;
export interface ScenarioOrder { text: string; have: number; need: number; state: 'open' | 'done' | 'lost' }
/** The three orders as they stand. Empty in an ordinary match. Pure. */
export const scenarioOrders: (session: GameSession) => ScenarioOrder[];
/** Orders fulfilled when the match is over, 0-3. */
export const scenarioStars: (session: GameSession) => number;
```

`MatchOptions` and `NewMatch` get `scenario?: ScenarioId`, `GameState` gets `scenario?: ScenarioId`. A scenario is an ordinary match that begins on a later turn: the rules, the judge and the turn limit are the same. It changes no number of the rules.

`src/features/scenario/index.ts`: `ScenarioCard: React.FC<{ session: GameSession }>`, lazy, null without a scenario.

### `src/features/map/styles.ts` (owner: map)

```ts
export interface MapStyleInfo { id: MapStyleId; name: string; how: string; goal: number; value(profile: Profile): number }
export const MAP_STYLES: readonly MapStyleInfo[];
export const mapStyleOpen: (profile: Profile, id: MapStyleId) => boolean;
```

The choice is `mapStyle` in the settings. `LivingMapProps` gets `nextZones?: string[]`. `MapStage` passes `nextStepOf(session)?.zones`.

### `src/game/odds.ts` (owner: desk)

```ts
export interface Odds { faction: FactionId;
  /** Chance of winning in percent. The four add up to 100. */
  percent: number;
  /** "7-2", "evens", "1-6". */
  text: string }
/** All four great powers, the favourite first. Pure and free of dice. */
export const oddsOf: (session: GameSession) => Odds[];
/** Called by resolveTurn right before recordTurn. Writes one line into `oddsHistory`: the turn and four numbers. */
export const stepOdds: (session: GameSession) => void;
```

`src/features/odds/index.ts`: `OddsBoard: React.FC<{ session: GameSession }>`, all four powers with their movement and one remark, for the Objectives panel. The briefing and the slip have a line of their own.

### Limits

- The first turn of a match stays under 450 KB (433 now), the title under 80. Whatever is not needed for the first turn loads late.
- Simulated on Diplomat, 200 matches a row, competent player: wins 35-60% for each power, 35-60% not decided on points, the zone count unchanged on 65% of turns or less from turn 8, 0.4 projects or more, no early win before turn 13. Observer 55-80%, Commander 25-45%. Passive and claiming players win under 5%.
- At most three screens after a turn, at most two on 85% of turns.
- Simulating while others build: work in a copy, as in section 9.

### As built (round 8)

Everything above holds, with these changes and additions.

**Next step.** `StepOrder.command` is set for treaties, deals and offers too. `givesAtOnce(order)` says whether a press may give it; for those it is false and the panel opens. `order` is never null in practice. `matchGoal(session, choosing)` and `firstGoals(session)` are exported from `goals.ts`; `createSession` calls the second for a scenario, after the rivals have chosen their plans.

**What a power needs.** `needOf(state, faction)` takes any part of a match with `ambitions`, `difficulty` and `playerFaction` (`NeedView`), and an empty object for the usual numbers. On Commander every clock of the player is one turn longer (`longerClock`), and `zoneUpkeep(state, faction)` replaces `RULES.realm.upkeep` wherever a price is shown or paid.

**Ultimatums.** `threaten()` replaces `announceAttack()`. `AttackPlan` carries the demand, the offer and the answer; plans from older saves have none and go on as before. The option ids are `pay`, `refuse` and `call`. `threatNumbers(state, plan)` is live while the player plans. `promiseProblem(state, actor, zoneId)` is the word given to a rival. The numbers are in `RULES.threats`, the counts of a match in `state.attackTally`. `features/news/ultimatum.ts` recognises the steps by the engine's own words, so change them in both places.

**Odds.** `oddsHistory` holds four numbers in the order of `MAJOR_POWERS`. The remarks are a fourth file that `loadLateLines` fetches (`slate`). `ODDS=1 npx vitest run tests/odds --disable-console-intercept` prints how often the favourite was right; the seven numbers to fit are `WEIGHT` in `odds.ts`.

**Scenarios.** `startYear` is the year of the first turn that is played. `ScenarioOrder` also has `now` (where it stands, in words), `atMost` and `place`; `ScenarioInfo` has `greeting` and `before`. The turn before the first is written into the history, so front page, trend, replay and epilogue have a yesterday. `buildRecord` deals the same scenario again for its first picture.

**Map.** `MapStyleInfo` has `line`, one sentence about the look. A look that is not open is drawn as the usual one.

**Attention.** `AlertSlot` takes `quiet`: with a countdown on the screen it keeps its words and loses its colour. On phones the countdown stands above the goal strip.

**Late files.** The ultimatum card, the log and the pages Daily operation, Scenarios and Credits of the title load when they are needed (`preloadUltimatum` with the first order or turn).

## 11. Round 9 interfaces

The last round. Six streams: **stakes**, **balance**, **desk**, **phone**, **words** and **proof**. `src/game/countermoves.ts` is new and is created by its owner **as the very first step**, with the signatures below and an answer that changes nothing, so that the others can import it. New fields on `GameState` are optional and declared in the owner's file with `declare module`. Old saves lack them and must play on.

`src/App.tsx`, `src/App.css`, `src/types/game.ts`, `src/main.tsx`, `package.json` and `index.html` belong to the integrator. No new event kind. No new window: everything new is a card under Actions, a line in the left column or a headline. How to simulate while others build is in section 9.

| Place | Owner |
|---|---|
| `src/game/countermoves.ts` *(new)*, `src/game/nextStep.ts`, `src/game/opportunities.ts`, `src/game/commands/offerEffects.ts`, `tests/spine/spine.test.ts`, `tests/countermoves` *(new)* | stakes |
| Every other file in `src/game`, `scripts/sim.ts`, `tests/engine`, `tests/spine/followers.ts`, and the test folders of the rules | balance |
| `src/features/goals`, `src/features/opportunities`, `src/app/MapStage.tsx`, `src/app/hud.ts`, `src/components/ActionPanel.*`, `ObjectivesPanel.*`, `MilitaryPanelBuild.tsx`, `tests/goals`, `tests/hud` | desk |
| `src/app/GameLayout.*`, `src/features/map`, `src/features/briefing`, `src/features/title`, `tests/map`, `tests/briefing`, `tests/title` | phone |
| `src/features/news`, `leaders`, `odds`, `gags`, `finish`, `src/features/ending/epilogue.ts`, `src/features/scenario/remarks.ts`, `src/app/leaderLines.ts`, `src/app/advisorTips.ts`, `tests/news`, `tests/leaders`, `tests/gags`, `tests/ending` | words |
| `docs/v3/qa` as it is, `tests/proof` *(new)* | proof |

A new browser script is called `docs/v3/qa/round9-<stream>.cjs` and belongs to its stream.

### `src/game/countermoves.ts` (owner: stakes)

```ts
/** A move of a rival against the goal that the player has declared, waiting for an answer. */
export interface Countermove {
  by: FactionId;
  goal: AmbitionId;
  /** The offer in which the player answers. Its kind is 'counter'. */
  offerId: string;
  /** "Norway tears up its treaty with you". What happens if nobody answers, with its number. */
  threat: string;
  zoneId?: string;
  target?: FactionId;
  /** What it is about, as it stands inside a sentence: "Norway", "your laboratory". */
  about: string;
}
/** The one that waits for an answer, or null. Pure. */
export const counterOf: (state: GameState) => Countermove | null;
/** Called by resolveTurn after stepStories, only while the match goes on. */
export const stepCountermoves: (session: GameSession) => void;
```

`OfferKind` gets `'counter'`. Such an offer has two answers with prices of different kinds, and `silence` with the set-back. News of it are `world` events with `data.eventId` `'counter_raised'` (`actor` the rival, `target` the player) and `'counter_settled'`.

### `src/game/nextStep.ts` (owner: stakes)

```ts
export interface NextStep {
  /* as in section 10, and: */
  /** 'order': today's order is still to be given. 'answer': a rival works against the goal and waits. 'given': the order of this turn is given. 'safe': the goal is met, nothing to add. */
  state: 'order' | 'answer' | 'given' | 'safe';
  /** For 'given' and 'safe', one dry sentence with the facts. Stands where the order stood. */
  note?: string;
  /** For 'given' and 'safe': at most two other uses of the actions that are left, of different kinds. */
  ideas?: StepOrder[];
}
```

`order` is null for `given` and `safe`, and `zones` is empty then. For `answer` it is a `take_opportunity`, which never goes through at once.

### Rules (owner: balance)

```ts
/** How many orders of this kind the power has given this turn. Kinds: 'build_unit', 'propose_treaty', 'negotiate', 'arctic_council_motion', 'propose_deal'. */
export const repeatsOf: (state: GameState, faction: FactionId, kind: string) => number;
/** "Second treaty today: half as dear again." Null for the first. */
export const repeatNote: (state: GameState, faction: FactionId, kind: string) => string | null;
```

Both in `rules.ts`, there from the first step on (0 and null until the rule is in). `DifficultyInfo` gets `points: readonly string[]`: the rules of the level one by one, `summary` stays the same in one sentence.

### Limits

- The first turn of a match stays under 445 KB (449 now), the title under 80.
- Diplomat, 200 matches a row: competent player 35-60% for each power, 35-60% not decided on points, 0.4 projects or more, zone count unchanged on 65% of turns or less from turn 8. Observer 55-80%, Commander 25-45%. Passive and claiming players under 5%.
- From turn 7 on, 24 matches a power, the three ambitions in turn: one order of the line a turn wins 15-45% on Diplomat, whoever repeats the order of the goal as often as the turn allows no more than 70%, on Commander no more than 50%. The line does better than any legal order.
- At most three screens after a turn, at most two on 85% of turns.

### As built (round 9)

Everything above holds, with these changes and additions.

**Countermoves.** `Countermove` also has `about`, for sentences such as "Answer China about Norway". Twelve moves, two for each goal, in `COUNTERS`: how often, how hard, and the two prices. `on: false` takes a move out. How many and how often on each level is `COUNTER_PACE`. A move is raised only when the purse allows both answers, never beside an ultimatum or under a rival's countdown, and never against a goal that is out of reach already. The offer has the options `first` and `second`. In `counter_settled` the player is the `actor` after an answer and the rival after silence: the newsrooms, leaders and jokes go by that and never by wording. New optional fields: `counters`, `counterCuts` and `counterDebts`. The titles in `WORDS` have a twin in `features/news/offers.ts`.

**The next step.** 'given' is read from the log of the turn, so undo takes it back and a reload keeps it. For 'answer' the price names both answers. Nothing in `src/game` may import `nextStep.ts`, and nothing drawn on the first turn either: use `useStep(session)` from `features/goals`, which fetches the line, its words and its mark together from turn 5 on (at once in a scenario or a match opened later).

**The way to an offer.** `openOffer(offerId)` for code of the first turn, `leadToOffer(offerId, optionId?)` for late code. Open the Actions section first. The cards carry `data-offer`, their answers `data-option`, the button of the line `data-opens`, and the line `data-state`. `sayOnce` in `features/goals/once.ts` decides whether the alert, the line or the goal names an order that all three want to name.

**Repeats.** `RULES.repeats` holds the share that each repetition adds. The count is read from `usedThisTurn`, so there is no new field for it. `keepBill` and `billOf` remember what an order of this turn really cost. `dealCost(state, actor, type)` is the price of a trade deal today. `AMBITIONS.peaceTalks` is a table by power, read with `peaceTalksOf`.

**Events.** An offer that signs a treaty emits the same `policy` event as a signature of the player's own. A treaty that ends between two others emits a `deal` event (importance 1), which only the whole log shows. A new unit from a countermove emits `build`. `tests/proof/logAgainstMap.test.ts` rebuilds the map from the log alone.

**The map.** `MapHandle.peek` frames a zone in what a sheet leaves free, `setCover` says how far the goals line lies over the upper edge. `GameLayout` finds that line by `.gt--compact`. `--sheet-room` is the height of the sheet.

**Late files.** The briefing is fetched with the first order or turn, no longer when the match opens. Advisor tips that cannot be due on turn 1 live in `features/leaders/lateTips.ts`.

**Browser scripts.** `round9-desk.cjs` (offers and the four states), `round9-phone.cjs` (map marks, sheets, slip, levels), `round9-saves.cjs` (four saves of round 8, next to it) and `round9-proof.cjs` (answer times, transitions, contrast).

## 12. Round 10 interfaces

Six streams, one for each wish of the owner: **pictures** (REQ-063), **door** (REQ-064 and the pages before a match), **walkthrough** (REQ-065), **scenes** (REQ-066), **words** (REQ-067) and **place** (REQ-068). They build at the same time in the same tree.

`src/App.tsx`, `src/App.css`, `src/types/game.ts`, `src/main.tsx`, `package.json` and `index.html` belong to the integrator. New fields on `GameState` are optional and declared in the owner's file with `declare module`; old saves lack them and must play on. Nobody uses `git stash`, `git checkout`, `git reset` or a commit while others build.

### Who owns what

| Place | Owner |
|---|---|
| `src/features/map` except the files of place; the drawing files of `src/features/title` (`stage.ts`, `PixelStage.tsx`, `scene.ts`, `ship.ts`, `sky.ts`, `ice.ts`, `props.ts`, `vignettes.ts`, `lettering.ts`, `Logo.tsx`); `src/features/recap`; `src/features/zone/battle*.ts`, `BattleStage.*`; `src/features/juice`; `src/features/ending/kit.ts`; `src/components/PixelArt.tsx`, `BattleReportModal.*`; for the layout on phones `src/app/Dialog.*`, `Playback.*`, `MatchRules.*`, `src/components/EconomicsPanel.*`, `TechPanel.*`, `MilitaryPanel*`, `ReputationPanel.*`, `AudioControls.*`, `src/features/career`, `contracts`, `save`, `src/features/leaders/LeaderStage.*`, `RivalDossier.*` | pictures |
| `src/features/coplay` *(new)*; `src/features/title/TitleScreen.*`, `NewGame.*`, `LevelPoints.*`, `ModifierPicker.*`, `Daily.*`, `Scenarios.*`, `Credits.*`, `types.ts`, `index.ts`, `arrowKeys.ts`, `starting.ts`, `saved.ts`; `src/components/Tutorial.*`; only the texts for the player in `src/game/difficulty.ts` and `signatures.ts`; `tests/title`, `tests/coplay` *(new)* | door |
| `src/features/guide`; `src/features/shortcuts`; `src/app/GameLayout.*`, `TopBar.*`, `CommandBar.*`, `hud.ts`, `tutorialSeen.ts`; `src/game/support.ts`; `tests/goals/guide.test.ts`, `tests/support`, `tests/shortcuts`, `tests/shell/hud.test.ts` | walkthrough |
| `src/features/scenes` *(new)*, `intro`, `acts`; `src/features/finish/CountdownCard.tsx`, `countdown.css`; `src/features/ending` except `kit.ts`; `src/app/store.ts`, `moments.ts`, `ModalHost.tsx`, `slots.tsx`, `music.ts`, `usePlayback.ts`, `MatchEnd.tsx`; `src/features/settings`; `src/audio`; `tests/app`, `tests/acts`, `tests/ending`, `tests/scenes` *(new)* | scenes |
| `src/features/goals`, `briefing`, `opportunities`, `projects`, `odds`, `news`, `gags`, `feedback`, `scenario`, `finish` except the two files above; `src/features/leaders/*.ts` except `portrait.ts`; `src/components/CrisisModal.*`, `LeaderDialog.tsx`, `Advisor.*`, `ActionPanel.*`, `Dashboard.tsx`, `ObjectivesPanel.*`; `src/app/prompts.*`, `advisorTips.ts`, `leaderLines.ts`, `LeaderDialog.css`, `Dashboard.css`; `src/game/goals.ts`, `nextStep.ts`, `drama.ts` (texts), `actions.ts` (texts); `tests/goals` except `guide.test.ts`, `tests/spine`, `briefing`, `crises`, `news`, `gags`, `odds`, `leaders`, `tests/shell/goal-press.test.ts`, `breach.test.ts` | words |
| `src/features/place` *(new)*; `src/features/map/engine.ts`, `camera.ts`, `input.ts`, `director.ts`, `LivingMap.tsx`, `LivingMap.css`, `types.ts`, `index.ts`, `MapLegend.tsx`; `src/features/zone/ZoneActionBar.*`, `OrderBits.*`, `OutlookBits.*`, `OrderIcon.tsx`, `outlook.ts`, `useOrder.ts`, `dev.*`; `src/app/MapStage.*`; `src/data/zoneFacts.ts`; `tests/map/camera.test.ts`, `tests/hud`, `tests/place` *(new)* | place |

A file in no row belongs to nobody: say in your report what it needs. A new browser script is called `docs/v3/qa/round10-<stream>.cjs`. Preview ports: pictures 4201, door 4202, walkthrough 4203, scenes 4204, words 4205, place 4206.

### `src/features/map/util.ts` (owner: pictures, the very first step)

```ts
/** 'memory': sprites, tiles, caches, everything that is drawn once and copied. 'screen': a canvas on the page that is redrawn all the time. */
export type CanvasUse = 'memory' | 'screen';
/** Whole-number size, at least 1x1. Its pen is asked for at once, so the choice made here holds for every later getContext('2d'). */
export const makeCanvas: (w: number, h: number, use?: CanvasUse /* 'memory' */, alpha?: boolean /* true */) => HTMLCanvasElement;
/** The pen of a canvas that React made. Call it before anything else asks for one. */
export const penOf: (canvas: HTMLCanvasElement, use?: CanvasUse /* 'screen' */, alpha?: boolean) => CanvasRenderingContext2D | null;
/** Calls back when pictures may be gone: a restored context, the tab in view again, the page back from the browser's cache. Returns a function that ends it. */
export const onPicturesLost: (canvases: readonly HTMLCanvasElement[], redraw: () => void) => () => void;
```

What 'screen' means for a device is decided here and nowhere else, by measurement. `?pictures=memory` and `?pictures=card` in the address force one or the other.

### `src/features/scenes/index.ts` (owner: scenes)

One new kind of moment, `{ kind: 'scene'; scene: SceneSpec }`. It goes through the queue of `app/store.ts` like every window. At most one scene for each End turn and one for each order; when several are due the rarest wins and the others are dropped, not kept for later. Each kind comes once a match, except a new act. Which ones have been seen is kept in `cardsSeen`. The opening plays before the match through `features/intro`, whose `Intro` keeps its props, so `App.tsx` stays as it is.

### `TutorialProps` (owner: door)

```ts
interface TutorialProps {
  onComplete: () => void;
  /** In a match: the walkthrough starts over on this map. */
  onReplayGuide?: () => void;
  /** On the title: a practice match with the walkthrough. */
  onPractice?: () => void;
}
```

`ModalHost` (scenes) passes the first in every running match, guided or not, and the second when there is no match.

### Marks for the walkthrough

`data-guide` on the real control. There already: `end-turn`, `actions`, `offers`, `projects`, `contest`, `map`, `goals`, `claim`, `crisis`. New:

| Mark | On | Owner |
|---|---|---|
| `points`, `resources`, `tension`, `standing` | the action pips, the row of resources, the nuclear alert, the place in the race | walkthrough |
| `zone-card` | the card of the chosen zone. `claim` stays on its order | place |
| `briefing`, `continue` | the briefing and the slip, and the button that leaves them | words |
| `policy` | the first order in the list of actions that can be given now and needs no target chosen first | words |

### Fixed names

The accessible name of a control is one of these, letter for letter, and does not change from turn to turn. What changes goes into `aria-description` or beside it. The prompt of REQ-064 names them, and the walkthrough looks for them.

| Where | Names |
|---|---|
| Title | New Game, Continue, Daily operation, Scenarios, Career, Saved games, How to play, Let your LLM play, Settings, Credits |
| New game | "Start as " and the full name of the power; Observer, Diplomat, Commander; "Russia as ally of USA", "No ally for USA"; each world leader by name |
| Match | End turn, Undo, World, Actions, Military, Log, More |
| The question before a turn ends | End turn, Keep playing |
| Map | each zone: its name, a comma, its holder, then anything else. Zoom in, Zoom out, Show the whole map |
| Zone card | the names of `ZONE_ACTION_NAMES`, Win support, Answer the campaign, Plan operation, More orders, Fewer orders, Close zone |
| Crisis | the label of each answer, then Confirm answer; Decide later. An answer is always chosen first and then confirmed |
| Goals | Choose, Declare it, "More about" and the subject |
| Windows | Continue leaves every window that asks nothing. Skip ends a scene or a film |

The button of a zone lies on its hexagon, so that a click on the middle of the button is a click on the zone. A control that cannot be used says so with `disabled` or `aria-disabled` and gives the reason in its description.

### Limits

- Words, by `qa/round10-words.cjs` at 412x915: at most 150 new ones before the first order, 500 until turn 4. Shares: title and new game 55, opening 25, map and top bar 25, walkthrough 12 a step, zone card 35, any window of the first three turns 30 in view.
- Upright phones from 360 to 430 px: nothing cut off, covered or wider than the screen, controls at least 40 px, type at least 11.
- The first turn of a match stays under 445 KB (433 now), the title under 80 (75 now). Everything that is not needed for the first picture loads late. No new package.
- Reduced motion everywhere: no travel, no flashes, one still picture.
- At most three screens after a turn, at most two on 85% of turns, scenes included.
- No rule changes except the one in `support.ts` for guided matches, so the balance of round 9 holds.

### As built (round 10)

Everything above holds, with these changes and additions.

**Pictures.** `penSettings` in `features/map/util.ts` is the one place that decides where a picture lives: everything drawn once and copied in ordinary memory, and on Android the canvases redrawn every frame as well. The same file has `watchSize(box, fit)`, which also notices a new device pixel ratio, `sizeCanvas(canvas, w, h)` and `picturesFrom(search)`. A 2D canvas must never cancel `contextlost`: that would forbid the return. `tests/pictures` fails when a file makes a canvas by itself or a component with a canvas asks for its own pen; the dev pages use `penOf` too.

**Scenes.** `Settings.scenes` is 'on', 'first' or 'off'. `intro` stays as a stored value, and old settings with `intro: 'off'` load as `scenes: 'off'`. The moment `act` and the component `ActCard` are gone; `CardKind` is 'pact' or 'countdown'. A `Presenter` gets a third argument, `staged`, when a scene takes the place of the film of an order. For scripts: `.cutscene[data-scene]`, button "Skip". Seen scenes stand in `game.cardsSeen` as `scene:<kind>`, `scene:act_2` and `scene:act_3`. When no scene has told the rule of a new act (scenes off, instant speed, or something rarer on the same turn), the briefing has it as a note, and such a turn is never only a slip while scenes are off. A new scene: name it in `types.ts`, notice it in `choose.ts`, write a file in `kinds/`, list it in `scenes.ts`.

**A new match** opens on the map. The rival's greeting is a line in the opening scene (`features/intro/words.ts`). `forgetLines()` in `app/leaderLines.ts` replaces `greetingFor` and `OPENINGS`: it lets everything be said again. The longer greeting of a scenario stands behind "More" on its card.

**Walkthrough.** `GuideProps` is `{ session, scene: 'map' | 'film' | 'briefing' | 'none', onShowZone, onFindZone }`. `useGuideOn(session)` says whether its code is worth fetching. The stored progress has an `edition`: whoever finished or refused the older cards is offered this walkthrough once. `TitleScreenProps` therefore has two questions, `firstVisit` (chooses the level Observer) and `offerGuide` (ticks "Show me how"). `GUIDED_CAMPAIGNS_FROM` in `game/support.ts` is 6. Invasions are not covered by it.

**Place.** `MapHandle.setRoom({ right, bottom })` says what a card covers. The map flies by itself when `selectedZone` changes, except to a target in the planner, so nobody calls `focusZone` for a new choice. `ZoneActionBar` takes `full`, `onFull` and `handle`. `ZONE_LINES` in `data/zoneFacts.ts` are the short lines, `ZONE_FACTS` the long ones behind "More orders". Every map button carries `data-zone`.

**Words.** Shared from `features/feedback`: `More` and `MoreButton` (class `.tell-more`), `Price`, `Sign` and `effectOf` in `Signs.tsx`, `punch(text, words)`. The budget of a page is `WORDS` in `features/briefing/front.ts`. New optional fields: `GameState.lostGoal`, `NextStep.instead`, `NextStep.lost`, `CrisisEvent.short`.

**Let your LLM play.** `promptFor({ faction, difficulty, url })` builds the text and `LABELS` holds every control it names. `tests/coplay` renders the real components and fails until label and control agree.

**Browser scripts.** `round10-words` (reading), `round10-door` (plays by the names in the prompt alone), `round10-walkthrough`, `round10-scenes`, `round10-place`, `round10-pictures` and `round10-goal`. In `helpers.cjs`, `open({ scenes: 'on' })` plays scenes and endings, and `allOrders(page)` opens the whole list of a zone.

## 13. Round 11 interfaces

The last round. Five streams build at the same time in the same tree: **landmarks** (rules and balance), **evenings** (the line, the goals, the countermoves), **map** (pictures, landmarks on the board, the map on phones, frame times), **stage** (the card of a place, the landmark for the player's eyes, briefing, texts) and **guide** (walkthrough, prompt, new game, crisis, resume).

`src/App.tsx`, `src/App.css`, `src/types/game.ts`, `src/main.tsx`, `package.json` and `index.html` belong to the integrator, and so does everything in `docs`. The integrator also has the last word on numbers. New fields on `GameState` are optional and declared in the owner's file with `declare module`; old saves lack them and must play on. Nobody uses `git stash`, `git checkout`, `git reset` or a commit while others build. Simulate in a copy, as in section 9.

### Who owns what

| Place | Owner |
|---|---|
| `src/game` except the files named below; `src/data` except `zoneFacts.ts`; `scripts/sim.ts`; `tests/landmarks` *(new)*, `engine`, `rules`, `rivals`, `military`, `commands`, `contracts`, `proof`, `projects`, `modifiers`, `scenarios`, `undo`, `world`, `ice`, `tech`, `acts` | landmarks |
| `src/game/nextStep.ts`, `countermoves.ts`, `ambitions.ts`, `goals.ts`, `finishLine.ts`, `support.ts`, `threats.ts`, `ultimatum.ts`; `src/features/goals`, `finish`; `src/components/ObjectivesPanel.*`; `tests/goals` except `guide.test.ts`, `tests/spine`, `countermoves`, `ambitions`, `support`, `ultimatum`, `tests/hud/race.test.ts`, `tests/shell/goal-press.test.ts` | evenings |
| `src/features/map`; `src/features/landmarks/art.ts` *(new)*; `src/features/place/paint.ts`, `scenes.ts`, `Vignette.tsx`; `src/features/settings`; `src/app/MapStage.*`; `tests/map`, `tests/pictures`, `tests/place/places.test.ts`, `tests/feedback/settings.test.ts` | map |
| `src/features/landmarks` except `art.ts` *(new)*; `src/features/place` except the three files above; `src/features/zone`, `projects`, `briefing`, `feedback`, `news`, `gags`, `leaders`, `recap`, `ending`, `scenes`, `odds`, `opportunities`; `src/app/GameLayout.*`, `TopBar.*`, `CommandBar.*`, `hud.ts`, `advisorTips.ts`, `leaderLines.ts`, `Dashboard.css`; `src/components/Dashboard.tsx`, `Advisor.*`, `BattleReportModal.*`; `src/game/drama.ts` (texts only); `src/data/zoneFacts.ts`; `tests/place` except `places.test.ts`, `tests/briefing`, `news`, `gags`, `leaders`, `recap`, `ending`, `scenes`, `odds`, `hud` except `race.test.ts`, `tests/shell/hud.test.ts`, `breach.test.ts` | stage |
| `src/features/guide`, `coplay`, `title`, `shortcuts`; `src/components/CrisisModal.*`, `ActionPanel.*`, `Tutorial.*`; `src/app/store.ts`, `moments.ts`, `ModalHost.tsx`; `tests/goals/guide.test.ts`, `tests/coplay`, `title`, `app`, `crises`, `shortcuts` | guide |

A file in no row belongs to nobody: say in your report what it needs. A new browser script is written to a scratch folder and handed to the integrator, who puts it at `docs/v3/qa/round11-<stream>.cjs`. Preview ports: landmarks 4211, evenings 4212, map 4213, stage 4214, guide 4215.

### `src/game/landmarks.ts` (owner: landmarks, the very first step)

A landmark is large, useless, dear and worth points. It stands in a zone of the builder, and its points belong to whoever holds that zone. Each one a power builds makes its next one dearer.

```ts
export interface LandmarkInfo {
  id: LandmarkId;
  /** "Northernmost Opera House". */
  name: string;
  /** At most 9 words, a joke. */
  line: string;
}
/** At least eight kinds. The ids are fixed, because pictures are drawn for them. */
export type LandmarkId = 'opera' | 'sauna' | 'museum' | 'lighthouse' | 'arch' | 'airport' | 'statue' | 'clock';
export const LANDMARKS: readonly LandmarkInfo[];

/** One that stands. At most one in a zone. */
export interface Landmark { id: LandmarkId; zoneId: string; by: FactionId; turn: number }
declare module '../types/game' { interface GameState { landmarks?: Landmark[] } }

export const landmarksOf: (state: GameState) => readonly Landmark[];
export const landmarkIn: (state: GameState, zoneId: string) => Landmark | undefined;
/** What this power would build next. The same answer until it is built. */
export const nextLandmark: (state: GameState, faction: FactionId) => LandmarkInfo;
export const landmarkCost: (state: GameState, faction: FactionId) => ActionCost;
/** The points that one landmark is worth to the holder of its zone. */
export const landmarkWorth: (state: GameState, zoneId: string) => number;
export const landmarkPoints: (state: GameState, faction: FactionId) => number;
/** Zones where this power could build one now if it can pay, the best first. */
export const landmarkSites: (state: GameState, faction: FactionId) => string[];
```

- **The order** is a zone action: `ZoneActionId` gains `'landmark'`, so it is `{ type: 'zone_action', actionId: 'landmark', zoneId }`, with `previewCommand`, undo, the log and the replay as for every other. `ZONE_ACTION_NAMES.landmark` is **"Build landmark"**, a fixed name. The event is of kind `zone_action` with `data.actionId: 'landmark'`.
- **Points:** `PointSource` gains `'landmarks'`.
- The first step also puts these names into every table that `tsc` then asks for in files of this stream. evenings adds the row in `goals.ts` and `VictoryRace.tsx`, stage the one in `place/orders.ts`.
- First numbers, to be tuned: from turn 4, 1 action, 90 economy and 45 more for each one this power has built, 14 points, one a turn.

### `src/features/landmarks/art.ts` (owner: map, the very first step)

```ts
/** Paints a landmark with whole pixels, its foot at the middle of the lower edge. `size` is 16 (map) or 32 (cards and scenes). */
export const drawLandmark: (ctx: CanvasRenderingContext2D, id: LandmarkId, x: number, y: number, size: 16 | 32, look?: { winter?: boolean; owner?: FactionId }) => void;
```

### Fixed names that change

- New game: the button is called "Start as USA", "Start as Russia", "Start as China", "Start as EU". That is what stands on it.
- New on the zone card: "Build landmark".

### Limits

- Words: before the first order 150, until turn 4 400 (308 to 360 now). Landmarks open on turn 4, so nothing about them is said earlier. A window from turn 4 on 45 words in view.
- The first turn of a match stays under 450 KB (442 now), the title under 80 (76 now). Texts and pictures of landmarks load late.
- The other limits of section 12 hold.

### As built (round 11)

Everything above holds, with these changes and additions.

**Landmarks.** `RULES.landmarks` is `{ fromTurn: 4, dearer: 60, most: 270, points: 14 }`, on a first price of 90. More in `game/landmarks.ts`: `landmarkInfo(id)`, `landmarkStake(state, zoneId)` (the points that change hands with the zone as it stands, 0 without a landmark; `landmarkWorth` gives 14 either way), `landmarkProblem` (the refusal as a sentence, or null), `raiseLandmark` (rules only) and `withFreshLandmark(state)`: the match with the landmark of this turn in the player's points, for tables on the screen and never for rules. The event carries `data.landmark`. A rival's intent has kind 'invest' and a move that begins with `landmark|`. Constants for tuning are named in `ai.ts` (`VANITY`, `TROPHY`, `PLOTTING`) and `rivalMind.ts` (`ENVY`).

**On the board.** `MapEffect` has `{ kind: 'landmark', zoneId, faction }`, played by `app/orderEffects.ts`. `PlaceMoment.landmark`, `Scene.landmarkOf(zoneId)`. Pictures and effect load late and are asked for from turn 3 on. Below a hexagon radius of 50 px the board is calm: one sign for each zone, decided in `map/signs.ts`.

**Pictures.** `Settings.pictures` is 'auto', 'memory' or 'card'. `penSettings` stays the one place that decides, the address goes before the setting, and `picturesNow()` says what is in use.

**Scenes.** The kind 'landmark' is the last in `SCENE_KINDS`. After a turn the card of a pact or a countdown gives way when two questions are waiting (`afterTurn` in `app/store.ts`).

**The line and the goals.** `NextStep.brim` says what is wasted tonight and what to buy with it. `AmbitionChoice.tight` is a warning of at most five words. `lastNightOf(session)` in `features/goals/tonight.ts`. `CounterId` has six more, `GameState.counters` also `told` and `whys`, `GameState.clockDates` the turns a clock was set for. `doorProblem(state, faction, zoneId)` in `support.ts` keeps a zone shut for `DOOR_SHUT` turns, for claims and campaigns alike.

**The note after a quiet turn** has one line, `.slip__line`. `.slip__hook` is there only after "More about this turn". `SLIP_WORDS` is gone, `NOTE_WORDS` is 12. `GameState.heard` remembers how the last turn was told.

**Walkthrough.** `placeInTurn(shapes, view, target, avoid, never)` and `covers(...)` in `guide/place.ts`, `GuideCard.holds` for a zone that has to stay in sight. The card reads the hexagon from `data-view`, `--x` and `--y` of the map.

**Late parts.** `features/projects` hands out `FlashpointCard` and `ProjectDone` as late parts and `preloadProjects()`, called from turn 3 on with `preloadLandmarks()`.

**Browser scripts.** `round11-guide` takes the place of `round10-walkthrough`. `round11-match` plays a whole match with landmarks, all three picture modes and a reload after a quiet turn.

## 14. After the outside review

- **Crises.** `CRISES` in `game/drama.ts` holds all of them, `game/moreCrises.ts` the newer ones. `generateCrisis` takes the first of a pile that has not been used in this match (`track.lastSeen['crisis:<id>']`) and whose `when` holds. The pile follows from `rng.seed` alone, so a new crisis needs nothing but an entry with an id of its own, a title of its own, and its name in `features/news/crisisNames.ts`. Ids decide the place in the pile: do not rename them. `FOLLOW_UPS` read `crisisMarks.answers`.
- **Seeds.** `freshSeed()` in `app/freshSeed.ts` picks the seed when `startMatch` gets none. The rules never read what the browser remembers.
- **`Hook.act`** is what the player can do about the warning. `causesOf` and `reasonsFor` in `briefing/why.ts` read `TurnSummary.parts`, which older saves lack.
- **Windows.** `loudReasons` decides on the page; `isNoteNews` and `isColdNews` are the lines of the note. `needsPage` is only for shots, a lost unit or a new owner.
- **End turn.** `regretOf(game)` in `game/unspent.ts` is the one reason to ask.
- **Guide.** `GuideProps.section` names the open panel; a tip leaves when it or the match changes. `GuideView.sheet` silences the guide while a sheet is up.

## 15. The race for orbit (REQ-070)

- **`game/orbit.ts`** only reads: `SPACE` (every number), `tierOf`, `programmeOf`, `isUnder` (reach, jammed or not), `covers` (works now), `jamsOn`, `providerOf`, `clientsOf`, `serves`, `spacePoints`, and what other rules ask: `skyPower` (`BattleSide.sky`), `skyYield` (`zoneYield`), `exposureOf` (influence campaign), `signalPoints` (`treatyOdds`), `signalStanding` (`collectIncome`). `canSee` asks `covers`, so nothing that shows forces needs to know about satellites. Import from here and not from `space.ts` in files that `state.ts` or `events.ts` need.
- **`game/space.ts`** acts: `checkLaunch` / `performLaunch`, `checkJam` / `performJam`, `checkOffer` / `performOffer`, `stepSpace` (end of turn, after income), `groundRockets` (accidents), `spaceIdeas` (rivals, scored on the scale of `ai.ts`), `jamTargets`, `skyReport`.
- **State.** `GameState.space?: { programmes, jams, clients }`. Missing before the first launch, and in older saves. A jam counts while `untilTurn >= turn`.
- **Commands.** `space_launch`, `space_jam { target, zoneId }`, `space_offer { partner }`. A match modifier can ban them by the same names.
- **Event.** `space { act: 'launch' | 'jam' | 'offer' | 'clear', tier, by }`. `PointSource` has `space`, `Unspent.kind` too, `StepOrder.panel` can be `'space'`.
- **Crises.** `consequences.launchDelay` is the number of turns without a launch. `debris`, `rocket` and `billionaire` in `moreCrises.ts` need a programme.
- **Screen.** `features/space/SpacePanel.tsx` (panel id `space`, lazy), `view.ts` (the globe, a `Painter` for `PixelStage`), `words.ts` (names and jokes). The scene is `scenes/kinds/launch.ts`.
- **`features/map/lateEffects.ts`** fetches the effects of battles, votes, projects, contests and the whole map after the first order or when Military opens. `createFx` gives null until then. Tests that need one call `await fetchLateEffects()`.

## 16. After the second review: one sequence, one slot

- **`AppState.flow`** is true from End turn until the map is free. `pages` counts the steps behind the player, the film being the first. `afterTurn` queues at most one page (a question, a card or the briefing), and `withScene` lets a scene take the place of the briefing. `skipToEnd()` drops everything but questions and results, and returns false when no turn is being told.
- **`FlowBar`** is the only place for Continue and Skip in all of it. A page inside a `Dialog` renders it anywhere, and `FlowSlot` moves it to the edge of the screen. `mark` gives the button a class for the scripts (`briefing__continue`, `crisis-confirm`). Its names are fixed: the prompt of "Let your LLM play" uses them.
- **`Moment.turn`** on a question holds the events that `Digest` tells at its head.
- **`causesOf`**: the rows about the player add up to the change of the points exactly. `TurnSummary.parts` is taken at the same moment as the points.
- **`NO_BENEFIT`** begins the reason of an order that would only burn money. The list of orders shows it in place of the price.
- **`isWalking(session)`** is true while the walkthrough itself runs, tips not included.

