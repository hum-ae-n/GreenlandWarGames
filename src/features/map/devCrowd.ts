import type { FactionId, GameState, MilitaryUnitState } from '../../types/game';
import type { UnitType } from '../../game/military';
import { createInitialGameState } from '../../game/state';
import type { MarkState } from './marks';

/** The fullest board a match can end on: turn 17 with everything at once. For the workbench and the tests, not for the game. */

const OWNERS: Partial<Record<string, FactionId>> = {
  north_pole: 'usa', fram_strait: 'eu', high_arctic_west: 'usa', high_arctic_east: 'china', nsr_east: 'usa', nsr_west: 'russia',
  nwp_west: 'canada', nwp_east: 'china', giuk_gap: 'eu', lomonosov_ridge: 'russia', svalbard: 'norway', greenland_east: 'eu',
};

const FORCES: [string, FactionId, UnitType[]][] = [
  ['north_pole', 'usa', ['surface_fleet', 'surface_fleet', 'aircraft', 'icebreaker_combat']],
  ['alaska', 'usa', ['ground_forces', 'aircraft', 'missile_battery']],
  ['bering_us', 'usa', ['surface_fleet', 'submarine']],
  ['nsr_east', 'usa', ['surface_fleet', 'aircraft']],
  ['kara', 'russia', ['surface_fleet', 'submarine', 'icebreaker_combat']],
  ['murmansk', 'russia', ['submarine', 'submarine', 'ground_forces']],
  ['chukchi_ru', 'russia', ['aircraft', 'missile_battery']],
  ['lomonosov_ridge', 'russia', ['icebreaker_combat', 'submarine']],
  ['high_arctic_east', 'china', ['icebreaker_combat', 'surface_fleet']],
  ['nwp_east', 'china', ['surface_fleet']],
  ['giuk_gap', 'eu', ['surface_fleet', 'aircraft']],
  ['fram_strait', 'eu', ['icebreaker_combat', 'aircraft']],
  ['svalbard', 'norway', ['surface_fleet', 'aircraft']],
];

export const crowdedState = (player: FactionId = 'usa'): GameState => {
  const s = createInitialGameState(player, 7);
  s.turn = 17;
  s.season = 'summer';
  s.globalIceExtent = 44;
  s.routesOpened = { nsr: 12, nwp: 15 };
  s.factions[player].resources.icebreakerCapacity = 20;
  Object.entries(OWNERS).forEach(([id, owner]) => {
    s.zones[id].controller = owner ?? null;
    s.zones[id].militaryPresence = owner ? { [owner]: 40 } : {};
  });
  s.zones.kara.contestedBy = ['china'];
  s.militaryUnits = FORCES.flatMap(([location, owner, types]) => types.map((type, i) => ({
    id: `${location}${i}`, owner, type, location, strength: 90 - i * 25, status: 'ready', experience: 0, morale: 80,
  } satisfies MilitaryUnitState)));
  return s;
};

export const CROWDED_MARKS: Pick<MarkState, 'claimable' | 'threatened' | 'intents' | 'projects' | 'flashpoints' | 'supports'> = {
  claimable: [],
  threatened: [
    { zoneId: 'alaska', by: 'russia', level: 'danger' }, { zoneId: 'nsr_east', by: 'russia', level: 'watch' },
    { zoneId: 'bering_us', by: 'russia', level: 'watch' }, { zoneId: 'north_pole', by: 'china', level: 'watch' },
  ],
  intents: [
    { by: 'russia', kind: 'fortify', zoneId: 'kara', exact: true }, { by: 'china', kind: 'campaign', zoneId: 'nwp_east', exact: true },
    { by: 'canada', kind: 'build', zoneId: 'beaufort_ca', exact: false }, { by: 'eu', kind: 'contest', zoneId: 'giuk_gap', exact: true },
    { by: 'norway', kind: 'court', zoneId: 'barents_no', exact: false }, { by: 'denmark', kind: 'consolidate', zoneId: 'greenland_south', exact: false },
  ],
  projects: [
    { projectId: 'a', zoneId: 'murmansk', faction: 'russia', paid: 2, stages: 3, finished: false },
    { projectId: 'b', zoneId: 'north_pole', faction: 'usa', paid: 2, stages: 3, finished: false },
    { projectId: 'c', zoneId: 'nwp_west', faction: 'canada', paid: 3, stages: 3, finished: true },
    { projectId: 'd', zoneId: 'greenland_east', faction: 'eu', paid: 1, stages: 4, finished: false },
  ],
  flashpoints: [{ zoneId: 'high_arctic_west', leader: 'usa', turnsLeft: 2 }, { zoneId: 'lomonosov_ridge', leader: 'russia', turnsLeft: 1 }],
  supports: [
    { zoneId: 'svalbard', by: 'usa', support: 70, voteTurn: 18, mine: true }, { zoneId: 'svalbard', by: 'russia', support: 35, voteTurn: 20, mine: false },
    { zoneId: 'nsr_east', by: 'china', support: 55, voteTurn: 19, mine: true },
    { zoneId: 'norwegian_sea', by: 'eu', support: 40, voteTurn: 19, mine: false },
  ],
};
