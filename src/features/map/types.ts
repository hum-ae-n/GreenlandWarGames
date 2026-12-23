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
