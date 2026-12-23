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

/** A finished turn, or a battle the player has just ordered. */
export type FilmKind = 'turn' | 'order';

export interface PlayTurnOptions {
  /** 'turn' opens with the season card and leaves out what the player already saw. The default. */
  what?: FilmKind;
  /** The state after the events, when it may not have reached the map's props yet. */
  state?: GameState;
}

export interface MapHandle {
  /** Resolves when the camera arrives. */
  focusZone(zoneId: string, options?: { zoom?: number; durationMs?: number }): Promise<void>;
  /** Fits the whole map. */
  resetCamera(options?: { durationMs?: number }): Promise<void>;
  /** Resolves when the effect ends. */
  playEffect(effect: MapEffect): Promise<void>;
  /**
   * Plays the events as a film: camera, effect and caption, one beat after another.
   * Resolves when it is over; aborting the signal ends it at once. What it shows in words is in `film.ts`.
   */
  playTurn(events: GameEvt[], signal: AbortSignal, options?: PlayTurnOptions): Promise<void>;
  /** Ends the current beat in its final state and goes on with the next one. */
  nextBeat(): void;
  /** Runs the film about four times as fast until it is called with false. */
  setFast(fast: boolean): void;
}

export interface ThreatMark {
  zoneId: string;
  by: FactionId;
  level: 'watch' | 'danger';
}

export interface LivingMapProps {
  gameState: GameState;
  selectedZone: string | null;
  onZoneSelect: (zoneId: string | null) => void;
  /** Zones to mark as legal targets while the player is planning. */
  validTargets?: string[];
  /** Zones the player could claim now. Outlined softly while nothing is selected or planned. */
  claimable?: string[];
  /** The player's zones that rivals could attack ('watch') or have announced to attack ('danger'). */
  threatened?: ThreatMark[];
}
