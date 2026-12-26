import type { FactionId, GameState, MapZone, MilitaryUnitState } from '../../types/game';
import type { LandmarkId } from '../../game/landmarks';
import type { UnitType } from '../../game/military';
import { isBlocked } from '../../game/rules';
import { canSee } from '../../game/visibility';
import { zoneIce } from './iceLook';
import type { ZoneIce } from './iceLook';
import { USUAL } from './looks';
import type { Look } from './looks';
import type { Board, ZoneGeo } from './geometry';
import { isUnitType } from './sprites';

export interface UnitGroup {
  owner: FactionId;
  type: UnitType;
  count: number;
  /** Average strength, 0-100. */
  strength: number;
}

export interface ZoneView {
  geo: ZoneGeo;
  zone: MapZone;
  owner: FactionId | null;
  groups: UnitGroup[];
  garrison: number;
  /** False when the zone is in the fog: numbers and types stay hidden. */
  visible: boolean;
  /** Closed by weather. */
  blocked: boolean;
  /** The large, useless building that stands here. */
  landmark: LandmarkId | null;
}

/**
 * What the map shows. Usually the current state, but during turn playback a zone can be
 * held on its older picture until its moment comes.
 */
export class Scene {
  state: GameState;
  /** How the board is painted. */
  look: Look = USUAL;
  /** So much is on the board that what does not concern the player steps back. */
  busy = false;
  before: GameState | null = null;
  /** Owner shown instead of the real one. */
  readonly owners = new Map<string, FactionId | null>();
  /** Zones still drawn from the state before the last change. */
  readonly held = new Set<string>();

  /** The state whose ice is on show while the film has yet to turn the season. */
  iceFrom: GameState | null = null;
  /** Sea routes that have opened, but whose moment in the film is still to come. */
  readonly unopened = new Set<string>();

  /** Landmarks that are just going up: their effect draws them. */
  readonly rising = new Set<string>();
  /** Landmarks whose moment in the film has come, although the rest of their zone is still held. */
  readonly raised = new Set<string>();

  /** The whole map stays on this older state: a battle is over whose result the player has yet to see. */
  private curtain: GameState | null = null;

  constructor(state: GameState, readonly board: Board) {
    this.state = state;
  }

  setState(next: GameState): void {
    this.before = this.state;
    this.state = next;
    // Whatever was held back is old news once the match has moved on.
    this.curtain = null;
    this.raised.clear();
  }

  get veiled(): boolean {
    return this.curtain !== null;
  }

  veil(): void {
    this.curtain = this.before;
  }

  unveil(): void {
    this.curtain = null;
  }

  release(): void {
    this.owners.clear();
    this.held.clear();
    this.iceFrom = null;
    this.unopened.clear();
    this.rising.clear();
    this.raised.clear();
  }

  /** The state that the ice and the sea routes on show belong to. */
  get iceState(): GameState {
    return this.iceFrom ?? this.curtain ?? this.state;
  }

  /** Pack ice on a zone, or null for open water. */
  iceIn(id: string): ZoneIce | null {
    return zoneIce(this.iceState, id);
  }

  private source(id: string): GameState {
    return this.curtain ?? (this.before && this.held.has(id) ? this.before : this.state);
  }

  ownerOf(id: string): FactionId | null {
    const o = this.owners.get(id);
    return o !== undefined ? o : (this.source(id).zones[id]?.controller ?? null);
  }

  /** Everybody can see it. That is all it is for. */
  landmarkOf(id: string): LandmarkId | null {
    if (this.rising.has(id)) return null;
    return (this.raised.has(id) ? this.state : this.source(id)).landmarks?.find(l => l.zoneId === id)?.id ?? null;
  }

  private unitsIn(id: string): MilitaryUnitState[] {
    return (this.source(id).militaryUnits ?? []).filter(u => u.location === id && u.status !== 'destroyed');
  }

  isVisible(geo: ZoneGeo): boolean {
    const { playerFaction } = this.state;
    return this.ownerOf(geo.id) === playerFaction || canSee(this.source(geo.id), playerFaction, geo.id);
  }

  /** Seen before or after the turn: whatever moved there was in sight at some point. */
  couldSee(id: string): boolean {
    const { playerFaction } = this.state;
    return canSee(this.state, playerFaction, id) || (this.before !== null && canSee(this.before, playerFaction, id));
  }

  view(geo: ZoneGeo): ZoneView {
    const zone = this.source(geo.id).zones[geo.id] ?? this.state.zones[geo.id];
    const owner = this.ownerOf(geo.id);
    const groups: UnitGroup[] = [];
    this.unitsIn(geo.id).forEach(u => {
      if (!isUnitType(u.type)) return;
      const g = groups.find(x => x.owner === u.owner && x.type === u.type);
      if (g) {
        g.strength = (g.strength * g.count + u.strength) / (g.count + 1);
        g.count++;
      } else groups.push({ owner: u.owner, type: u.type, count: 1, strength: u.strength });
    });
    const me = this.state.playerFaction;
    groups.sort((a, b) => Number(b.owner === me) - Number(a.owner === me) || b.count - a.count);
    return {
      geo,
      zone,
      owner,
      groups,
      garrison: owner
        ? Math.round(zone.militaryPresence[owner] ?? this.state.zones[geo.id]?.militaryPresence[owner] ?? 0)
        : 0,
      visible: this.isVisible(geo),
      blocked: isBlocked(this.source(geo.id), geo.id),
      landmark: this.landmarkOf(geo.id),
    };
  }

  views(): ZoneView[] {
    return this.board.zones.map(z => this.view(z));
  }
}
