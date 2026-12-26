// Large, useless, dear buildings. They do nothing but count, and they count for whoever holds the ground they stand on.
import type { FactionId, GameState } from '../types/game';
import { ZONES } from '../data/zones';
import { neighborsOf } from './adjacency';
import { MAJOR_FACTIONS, RULES } from './rules';
import type { ActionCost } from './rules';

/** The ids are fixed, because pictures are drawn for them. */
export type LandmarkId = 'opera' | 'sauna' | 'museum' | 'lighthouse' | 'arch' | 'airport' | 'statue' | 'clock';

export interface LandmarkInfo {
  id: LandmarkId;
  name: string;
  /** At most 9 words. */
  line: string;
}

export const LANDMARKS: readonly LandmarkInfo[] = [
  { id: 'opera', name: 'Northernmost Opera House', line: 'Seats 2,000. Population 41.' },
  { id: 'sauna', name: 'Strategic Sauna', line: 'Talks run hot. Nobody may leave first.' },
  { id: 'museum', name: 'Museum of Future Victories', line: 'The rooms are empty. The audio guide is confident.' },
  { id: 'lighthouse', name: 'Lighthouse of Sovereignty', line: 'Warns ships that somebody owns the rock.' },
  { id: 'arch', name: 'Arch of Early Triumph', line: 'Works in both directions, in case of retreat.' },
  { id: 'airport', name: 'Airport of the Century', line: 'Forty gates, one flight, and it is late.' },
  { id: 'statue', name: 'Colossal Statue of Progress', line: 'Points boldly north. The budget went south.' },
  { id: 'clock', name: 'Grand Clock of Destiny', line: 'Four faces, four times, all of them official.' },
];

/** One that stands. At most one in a zone. */
export interface Landmark {
  id: LandmarkId;
  zoneId: string;
  by: FactionId;
  turn: number;
}

declare module '../types/game' {
  interface GameState {
    /** Missing before the first one, and in matches saved before round 11. */
    landmarks?: Landmark[];
  }
}

const NONE: readonly Landmark[] = [];

export const landmarksOf = (state: GameState): readonly Landmark[] => state.landmarks ?? NONE;

export const landmarkIn = (state: GameState, zoneId: string): Landmark | undefined =>
  landmarksOf(state).find(l => l.zoneId === zoneId);

export const landmarkInfo = (id: LandmarkId): LandmarkInfo => LANDMARKS.find(l => l.id === id)!;

const builtBy = (state: GameState, faction: FactionId): number => landmarksOf(state).filter(l => l.by === faction).length;

/**
 * What this power would build next. Every match has its own order, and every power begins at another place in it, so that
 * two of them seldom want the same thing. The answer stays until somebody builds that kind. Reads the seed and rolls no dice.
 */
export const nextLandmark = (state: GameState, faction: FactionId): LandmarkInfo => {
  const count = LANDMARKS.length;
  const seed = state.rng?.seed ?? 0;
  const start = seed % count + 2 * Math.max(0, MAJOR_FACTIONS.indexOf(faction));
  // An odd step visits every one of the eight.
  const step = 1 + 2 * ((seed >>> 3) % (count / 2));
  const order = LANDMARKS.map((_, i) => LANDMARKS[(start + i * step) % count]);
  const used = (id: LandmarkId): number => landmarksOf(state).filter(l => l.id === id).length;
  return order.reduce((best, next) => (used(next.id) < used(best.id) ? next : best));
};

/** Each one this power has built makes its next one dearer, up to a price that a full treasury can still pay. */
export const landmarkCost = (state: GameState, faction: FactionId): ActionCost => {
  const { ap, eo } = RULES.zoneActionCosts.landmark;
  const { dearer, most } = RULES.landmarks;
  return { ap, eo: Math.min(most, eo + dearer * builtBy(state, faction)) };
};

/** The points that one landmark is worth to the holder of its zone, whether it stands already or not. */
export const landmarkWorth = (state: GameState, zoneId: string): number => (state.zones[zoneId] ? RULES.landmarks.points : 0);

/** The points that change hands with this zone because of what stands there now. 0 where nothing does. */
export const landmarkStake = (state: GameState, zoneId: string): number => (landmarkIn(state, zoneId) ? landmarkWorth(state, zoneId) : 0);

export const landmarkPoints = (state: GameState, faction: FactionId): number =>
  landmarksOf(state).reduce((sum, l) => sum + (state.zones[l.zoneId]?.controller === faction ? landmarkWorth(state, l.zoneId) : 0), 0);

/**
 * The match with the player's landmark of this turn on the table. Everything else is counted when the turn ends, but whoever
 * has just paid for points wants to see them. For the eye only: the rules go on reading the match itself.
 */
export const withFreshLandmark = (state: GameState): GameState => {
  const me = state.playerFaction;
  const fresh = landmarksOf(state).filter(l => l.by === me && l.turn === state.turn && state.zones[l.zoneId]?.controller === me);
  if (fresh.length === 0) return state;
  const points = fresh.reduce((sum, l) => sum + landmarkWorth(state, l.zoneId), state.factions[me].victoryPoints);
  return { ...state, factions: { ...state.factions, [me]: { ...state.factions[me], victoryPoints: points } } };
};

/** Why this power may not build one here whatever it pays, or null. */
export const landmarkProblem = (state: GameState, faction: FactionId, zoneId: string): string | null => {
  if (state.turn < RULES.landmarks.fromTurn) return `Too early. Architects arrive on turn ${RULES.landmarks.fromTurn}.`;
  if (state.zones[zoneId]?.controller !== faction) return 'You can only build in your own zones.';
  const here = landmarkIn(state, zoneId);
  if (here) return `The ${landmarkInfo(here.id).name} stands here already. One per zone.`;
  return landmarksOf(state).some(l => l.by === faction && l.turn === state.turn) ? 'One a turn. The ribbon is still being ironed.' : null;
};

/** Zones where this power could build one now if it can pay. Its homeland and quiet corners come first: the points go with the zone. */
export const landmarkSites = (state: GameState, faction: FactionId): string[] => {
  const risk = (id: string): number => (ZONES[id]?.controller === faction ? 0 : 2)
    + neighborsOf(id).filter(n => state.zones[n].controller && state.zones[n].controller !== faction).length;
  return Object.keys(state.zones).filter(id => !landmarkProblem(state, faction, id))
    .sort((a, b) => risk(a) - risk(b) || a.localeCompare(b));
};

/** Call landmarkProblem first. The bill is paid elsewhere. */
export const raiseLandmark = (state: GameState, faction: FactionId, zoneId: string): LandmarkInfo => {
  const info = nextLandmark(state, faction);
  state.landmarks = [...landmarksOf(state), { id: info.id, zoneId, by: faction, turn: state.turn }];
  return info;
};
