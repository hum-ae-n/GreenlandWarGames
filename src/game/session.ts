import type { FactionId, GameState, SanctionType, TradeDealType } from '../types/game';
import { applyAlly } from './ally';
import type { AmbitionId } from './ambitions';
import { createInitialEconomicState, openMarket } from './economics';
import type { EconomicState } from './economics';
import { createInitialTechState } from './technology';
import type { TechState } from './technology';
import type { GameEvt } from './events';
import type { UnitType } from './military';
import type { OperationOrder } from './operations';
import type { ActionCost, Check, ZoneActionId } from './rules';
import { createInitialGameState } from './state';
import { newSeed } from './rng';
import { applyDifficulty, DEFAULT_DIFFICULTY } from './difficulty';
import type { DifficultyId } from './difficulty';
import { applyModifiers } from './modifiers';
import type { ModifierId } from './modifiers';
import { chooseIntents, ensureMinds } from './rivalMind';
import { firstGoals } from './goals';
import { applyScenario } from './scenarios';
import type { ScenarioId } from './scenarios';

/** Everything a match is. Plain JSON: this exact object is what gets saved. */
export interface GameSession {
  game: GameState;
  economy: EconomicState;
  tech: TechState;
}

export interface MatchOptions {
  difficulty?: DifficultyId;
  /** A first match with the guided start. */
  guided?: boolean;
  modifiers?: ModifierId[];
  /** 1-8 for a match on the challenge ladder. */
  ladderRank?: number;
  /** UTC date of a daily operation, "2026-05-31". */
  daily?: string;
  /** A short match with a start and three orders of its own. It wants the power and the level that belong to it. */
  scenario?: ScenarioId;
  /** Another great power that starts with a treaty with the player. A scenario, a daily operation and the ladder have a start of their own and ignore it. */
  ally?: FactionId;
}

export const createSession = (
  faction: FactionId, seed: number = newSeed(), options: MatchOptions = {}
): GameSession => {
  const session: GameSession = {
    game: createInitialGameState(faction, seed),
    economy: createInitialEconomicState(),
    tech: createInitialTechState(),
  };
  if (options.guided) session.game.guided = true;
  applyDifficulty(session.game, options.difficulty ?? DEFAULT_DIFFICULTY);
  applyModifiers(session.game, options.modifiers ?? [], options.ladderRank);
  openMarket(session.game, session.economy);
  if (options.daily) session.game.daily = options.daily;
  if (options.scenario) applyScenario(session, options.scenario);
  if (options.ally && !options.scenario && !options.daily && !options.ladderRank) applyAlly(session.game, options.ally);
  ensureMinds(session.game);
  chooseIntents(session.game);
  if (session.game.scenario) firstGoals(session);
  return session;
};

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
  | { type: 'fund_project'; projectId: string }
  | { type: 'defer_crisis' }
  | { type: 'campaign'; zoneId: string }
  | { type: 'answer_campaign'; zoneId: string }
  | { type: 'declare_ambition'; ambition: AmbitionId }
  /** An emergency session of the Arctic Council: sets the running clock of a rival back by one turn. */
  | { type: 'call_session'; target: FactionId }
  | { type: 'renew_treaty'; partner: FactionId; name: string; forever?: boolean }
  | { type: 'give_notice'; partner: FactionId; name: string }
  /** The next batch of satellites. */
  | { type: 'space_launch' }
  /** Blinds the satellites of a rival over a zone and its neighbours for some turns. */
  | { type: 'space_jam'; target: FactionId; zoneId: string }
  /** Free internet for a country without satellites, and its goodwill in return. */
  | { type: 'space_offer'; partner: FactionId }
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
