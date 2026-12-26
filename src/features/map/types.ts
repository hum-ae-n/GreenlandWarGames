import type { FactionId, GameState } from '../../types/game';
import type { UnitType } from '../../game/military';
import type { EventData, GameEvt } from '../../game/events';
import type { IntentKind } from '../../game/rivalMind';

export type MapEffect =
  | { kind: 'claim'; zoneId: string; faction: FactionId }
  | { kind: 'capture'; zoneId: string; faction: FactionId; previousOwner: FactionId | null; fromZoneId?: string }
  | { kind: 'build'; zoneId: string; faction: FactionId; unitType: UnitType }
  | { kind: 'move'; path: string[]; faction: FactionId; unitType: UnitType }
  | { kind: 'battle'; zoneId: string; attacker: FactionId; defender: FactionId; success: boolean; fromZoneId?: string }
  | { kind: 'alert'; zoneId: string; tone: 'crisis' | 'discovery' | 'environment' }
  | { kind: 'float'; zoneId: string; text: string; tone: 'good' | 'bad' | 'neutral' }
  /** People change their minds. `from` and `to` are shares of the support a vote needs, 0-1. */
  | { kind: 'support'; zoneId: string; faction: FactionId; from: number; to: number }
  /** A zone changes hands by a vote. */
  | { kind: 'vote'; zoneId: string; faction: FactionId; previousOwner: FactionId | null }
  /** The landmark that this power has just built here. Which one, and what it is worth, is in the state. */
  | { kind: 'landmark'; zoneId: string; faction: FactionId }
  | { kind: 'project'; zoneId: string; faction: FactionId; paid: number; stages: number; status: EventData['project']['status'] };

/** A finished turn, or a battle the player has just ordered. */
export type FilmKind = 'turn' | 'order';

export interface PlayTurnOptions {
  /** 'turn' opens with the season card and leaves out what the player already saw. The default. */
  what?: FilmKind;
  /** The state after the events, when it may not have reached the map's props yet. */
  state?: GameState;
}

export interface MapHandle {
  /** Goes to a zone. Does nothing when that zone is open and in view already. Resolves when the camera arrives. */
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
  /** Middle of a zone in page pixels, or null when it is off screen. */
  screenOf(zoneId: string): { x: number; y: number } | null;
  /**
   * Keeps the map as it was before its last state, until `unveil`. For a battle whose result the player has yet to see.
   * `playTurn` does this by itself for an order.
   */
  veil(state: GameState): void;
  /** Shows the real state again. The zones that changed hands in these events do so in view. */
  unveil(events?: GameEvt[]): void;
  /** Ends the current beat in its final state and goes on with the next one. */
  nextBeat(): void;
  /** Runs the film about four times as fast until it is called with false. */
  setFast(fast: boolean): void;
  /**
   * For a sheet over the lower part of the map. Call it once the map has its new size in the page: the camera keeps the
   * picture in place and then shows `zoneId`, else the next step, else the zone it was looking at, or the whole board where
   * that is still readable. Null brings the old view back, unless a zone was asked for in the meantime.
   */
  peek(on: { zoneId: string | null } | null, options?: { durationMs?: number }): void;
  /** How far something from outside covers the upper edge of the map, in pixels. The board is framed below it. */
  setCover(top: number): void;
  /**
   * What a card over the map covers from its right or its lower edge, in pixels. The map keeps its size: its buttons step
   * aside and the open zone moves into the middle of what is free. Call it before the browser draws the card.
   */
  setRoom(room: { right: number; bottom: number }): void;
  /** Opens photo mode. Does nothing while a film plays or a battle's result is still secret. */
  openPhoto(): void;
}

/** What photo mode leaves on the map. */
export interface Shown {
  /** Names of zones and countries. */
  names: boolean;
  /** Emblems, units, resources, garrisons and every sign of the long game. */
  marks: boolean;
}

export const SHOW_ALL: Shown = { names: true, marks: true };

export interface ThreatMark {
  zoneId: string;
  by: FactionId;
  level: 'watch' | 'danger';
}

/** What a rival is up to. */
export interface IntentMark {
  by: FactionId;
  kind: IntentKind;
  zoneId: string;
  /** False when only the area is known: the zone is then the rival's side of it. */
  exact: boolean;
}

/** A grand project standing on the map. */
export interface ProjectMark {
  projectId: string;
  zoneId: string;
  /** Its owner, or the power that has paid the most. */
  faction: FactionId;
  paid: number;
  stages: number;
  finished: boolean;
}

/** A contested objective. */
export interface FlashpointMark {
  zoneId: string;
  leader: FactionId | null;
  turnsLeft: number;
}

/** A power that is winning over the people of a zone. */
export interface SupportMark {
  zoneId: string;
  by: FactionId;
  /** 0-100. At 100 the zone votes. */
  support: number;
  /** The first turn whose end could bring the vote. Null when there is no time left for one. */
  voteTurn: number | null;
  /** The zone belongs to the player, or the player is the one who campaigns. */
  mine: boolean;
}

export interface LivingMapProps {
  gameState: GameState;
  /** The open zone. The camera flies there, and back when it is closed, unless the player has moved the map in between. */
  selectedZone: string | null;
  onZoneSelect: (zoneId: string | null) => void;
  /** Zones to mark as legal targets while the player is planning. */
  validTargets?: string[];
  /** Zones the player could claim now. Outlined softly while nothing is selected or planned. */
  claimable?: string[];
  /** The player's zones that rivals could attack ('watch') or have announced to attack ('danger'). */
  threatened?: ThreatMark[];
  intents?: IntentMark[];
  projects?: ProjectMark[];
  flashpoints?: FlashpointMark[];
  /** Campaigns for local support, from `supportMarks`. */
  supports?: SupportMark[];
  /** A rival whose countdown to a win is running. Its realm glows slowly. */
  frontRunner?: FactionId | null;
  /** Where the player's next step is, the best zone first. The first gets a beacon, two more a small arrow. */
  nextZones?: string[];
}
