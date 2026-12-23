import type { FactionId, GameState, SanctionType, TradeDealType } from '../types/game';
import { createInitialEconomicState } from './economics';
import type { EconomicState } from './economics';
import { createInitialTechState } from './technology';
import type { TechState } from './technology';
import type { GameEvt } from './events';
import type { UnitType } from './military';
import type { OperationOrder } from './operations';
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
  | ({ type: 'operation' } & OperationOrder)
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
  | { type: 'take_opportunity'; opportunityId: string; optionId: string }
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
