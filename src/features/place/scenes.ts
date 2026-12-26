// What stands in the picture of each zone: a kind of place, and the one thing that only this place has.
import type { FactionId, GameState } from '../../types/game';
import type { LandmarkId } from '../../game/landmarks';
import { breakersNeeded, openMonths } from '../../game/ice';
import { isBlocked } from '../../game/rules';
import { knownForces } from '../../game/visibility';
import { projectMarks } from '../map/objectiveMarks';

export type PlaceBase = 'strait' | 'pole' | 'ridge' | 'icecap' | 'port' | 'tundra' | 'islands' | 'open' | 'fjord' | 'pack';
export type PlaceDetail =
  | 'signpost' | 'flags' | 'cranes' | 'icebreaker' | 'buoy' | 'queue' | 'boats' | 'convoy' | 'container' | 'dock' | 'forsale'
  | 'tunnel' | 'derrick' | 'parcel' | 'aground' | 'yard' | 'radar' | 'mine' | 'tent' | 'vault' | 'flame' | 'rig' | 'volcano'
  | 'bergs' | 'bear' | 'research';

export interface PlaceScene {
  base: PlaceBase;
  detail: PlaceDetail;
}

export const PLACE_SCENES: Readonly<Record<string, PlaceScene>> = {
  north_pole: { base: 'pole', detail: 'signpost' },
  lomonosov_ridge: { base: 'ridge', detail: 'flags' },
  murmansk: { base: 'port', detail: 'cranes' },
  kara: { base: 'open', detail: 'icebreaker' },
  laptev: { base: 'open', detail: 'buoy' },
  east_siberian: { base: 'open', detail: 'queue' },
  chukchi_ru: { base: 'strait', detail: 'boats' },
  nsr_west: { base: 'port', detail: 'convoy' },
  nsr_east: { base: 'port', detail: 'container' },
  alaska: { base: 'tundra', detail: 'dock' },
  beaufort_us: { base: 'tundra', detail: 'forsale' },
  bering_us: { base: 'strait', detail: 'tunnel' },
  beaufort_ca: { base: 'islands', detail: 'derrick' },
  canadian_archipelago: { base: 'islands', detail: 'parcel' },
  nwp_west: { base: 'islands', detail: 'aground' },
  nwp_east: { base: 'islands', detail: 'yard' },
  greenland_north: { base: 'icecap', detail: 'radar' },
  greenland_south: { base: 'icecap', detail: 'mine' },
  greenland_east: { base: 'icecap', detail: 'tent' },
  svalbard: { base: 'fjord', detail: 'vault' },
  barents_no: { base: 'open', detail: 'flame' },
  norwegian_sea: { base: 'open', detail: 'rig' },
  giuk_gap: { base: 'open', detail: 'volcano' },
  fram_strait: { base: 'strait', detail: 'bergs' },
  high_arctic_west: { base: 'pack', detail: 'bear' },
  high_arctic_east: { base: 'pack', detail: 'research' },
};

/** What of the match shows in the picture. */
export interface PlaceMoment {
  owner: FactionId | null;
  winter: boolean;
  /** Share of the water that is ice, 0-1. */
  ice: number;
  /** Whose warship lies there, as far as the player knows. */
  navy: FactionId | null;
  /** A grand project is being built here, or stands. */
  site: boolean;
  storm: boolean;
  /** Something large and useless has been built here. */
  landmark?: LandmarkId;
}

export const momentOf = (state: GameState, zoneId: string): PlaceMoment => {
  const me = state.playerFaction;
  const zone = state.zones[zoneId];
  const mine = state.militaryUnits.some(u => u.owner === me && u.location === zoneId && u.status !== 'destroyed');
  const over = zone.iceMonths - openMonths(state);
  return {
    owner: zone.controller,
    winter: state.season === 'winter',
    ice: breakersNeeded(state, zoneId) > 0 ? Math.min(1, 0.7 + over * 0.05) : Math.max(0, Math.min(0.5, 0.45 + over * 0.07)),
    navy: mine ? me : knownForces(state, me, zoneId).seen[0]?.owner ?? null,
    site: projectMarks(state).some(p => p.zoneId === zoneId),
    storm: isBlocked(state, zoneId),
    landmark: state.landmarks?.find(l => l.zoneId === zoneId)?.id,
  };
};
