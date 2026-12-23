// What happens in the Arctic without anyone ordering it.
import type { FactionId, GameState, Resources, TensionLevel } from '../types/game';
import { deltaParts, joinList, shortName, signed } from './commands/effects';
import { eventSeverity } from './difficulty';
import { tensionStep } from './drama';
import { emit } from './events';
import { offCooldown, startCooldown } from './history';
import { meltPerSummer, stormSize } from './modifiers';
import { chance, random } from './rng';
import { RULES } from './rules';
import { addResources, getTensionBetween, meltIce, updateTension } from './state';

type Deposits = { oil?: number; gas?: number; minerals?: number; shipping?: number };

interface Effects {
  /** Points of ice lost. Negative when the ice grows back. */
  iceMelt?: number;
  factions?: Partial<Record<FactionId, Partial<Resources>>>;
  tension?: { factions: [FactionId, FactionId]; change: number }[];
  /** Added to what the zone already has, up to 10 each. */
  zone?: { zoneId: string; add: Deposits };
}

export interface WorldEvent {
  id: string;
  name: string;
  /** One sentence. The numbers are added after it. */
  description: string;
  /** How likely it is next to the others that fit this turn. */
  weight: number;
  /** When it makes sense. Always, if missing. */
  when?: (state: GameState) => boolean;
  effects: Effects | ((state: GameState) => Effects);
}

const RICHNESS_CAP = 10;
const LEVELS: TensionLevel[] = ['cooperation', 'competition', 'confrontation', 'crisis', 'conflict'];

const summer = (s: GameState): boolean => s.season === 'summer';
const winter = (s: GameState): boolean => s.season === 'winter';
const iceBelow = (percent: number) => (s: GameState): boolean => s.globalIceExtent < percent;
const holderOf = (s: GameState, zoneId: string): FactionId | null => s.zones[zoneId]?.controller ?? null;
const levelOf = (s: GameState, a: FactionId, b: FactionId): number =>
  LEVELS.indexOf(getTensionBetween(s, a, b)?.tensionLevel ?? 'competition');

/** Whoever holds the zone gains or loses. */
const holderGets = (zoneId: string, delta: Partial<Resources>) => (s: GameState): Effects => {
  const holder = holderOf(s, zoneId);
  return holder ? { factions: { [holder]: delta } } : {};
};

const room = (zoneId: string, kind: keyof Deposits) => (s: GameState): boolean =>
  s.zones[zoneId].resources[kind] < RICHNESS_CAP;

export const RANDOM_EVENTS: readonly WorldEvent[] = [
  // Ice and weather
  {
    id: 'ice_melt_acceleration', name: 'Ice is melting faster than forecast', weight: 4.5,
    description: 'Satellite data confirms new open water along the shipping lanes.',
    effects: { iceMelt: 3 },
  },
  {
    id: 'early_breakup', name: 'The ice breaks up weeks early', weight: 3, when: summer,
    description: 'Pilots report cracks where trucks were driving a month ago.',
    effects: { iceMelt: 3 },
  },
  {
    id: 'soot_season', name: 'Soot turns the ice grey', weight: 2.4, when: s => s.turn >= 3,
    description: 'Smoke from burning forests settles on the pack, and dark ice drinks in the sun.',
    effects: { iceMelt: 2 },
  },
  {
    id: 'hard_winter', name: 'The hardest winter in a decade', weight: 0.8, when: winter,
    description: 'Harbours freeze solid and the pack ice creeps south again.',
    effects: { iceMelt: -1, factions: { russia: { economicOutput: -6 }, norway: { economicOutput: -6 } } },
  },
  {
    id: 'permafrost', name: 'Runways buckle as the permafrost thaws', weight: 1, when: iceBelow(66),
    description: 'Roads, pipelines and airstrips across Siberia sink into the mud.',
    effects: { factions: { russia: { economicOutput: -12 }, canada: { economicOutput: -5 } } },
  },
  {
    id: 'ash_cloud', name: 'A volcano grounds flights over the North Atlantic', weight: 0.8,
    description: 'Ash drifts east for a week and nothing takes off beneath it.',
    effects: { factions: { eu: { economicOutput: -8 }, usa: { economicOutput: -4 }, denmark: { economicOutput: -4 } } },
  },
  {
    id: 'solar_storm', name: 'A solar storm blinds the satellites', weight: 0.8,
    description: 'For two nights every navy in the north sails by compass.',
    effects: {
      factions: {
        usa: { militaryReadiness: -4 }, russia: { militaryReadiness: -4 },
        china: { militaryReadiness: -4 }, eu: { militaryReadiness: -4 },
      },
    },
  },

  // Money
  {
    id: 'oil_discovery', name: 'Major oil discovery on the Lomonosov Ridge', weight: 2, when: room('lomonosov_ridge', 'oil'),
    description: 'A geological survey reveals large new reserves in the High Arctic.',
    effects: { zone: { zoneId: 'lomonosov_ridge', add: { oil: 2, gas: 2, minerals: 1 } } },
  },
  {
    id: 'rare_earth_demand', name: 'Rare earth prices spike', weight: 1.6,
    description: 'A technology boom drives demand for Arctic minerals.',
    effects: { factions: { denmark: { economicOutput: 20 }, china: { influencePoints: 15 } } },
  },
  {
    id: 'oil_price_jump', name: 'Oil jumps after a pipeline fire far to the south', weight: 0.8,
    description: 'Every northern producer is suddenly selling at a better price.',
    effects: { factions: { russia: { economicOutput: 12 }, norway: { economicOutput: 10 }, usa: { economicOutput: 8 } } },
  },
  {
    id: 'oil_price_slump', name: 'Oil prices slump', weight: 0.8, when: s => s.turn >= 4,
    description: 'Full storage tanks and a mild winter leave tankers waiting off the coast.',
    effects: { factions: { russia: { economicOutput: -10 }, norway: { economicOutput: -8 }, usa: { economicOutput: -6 } } },
  },
  {
    id: 'cruise_season', name: 'Cruise ships crowd the fjords', weight: 1, when: s => summer(s) && s.globalIceExtent < 72,
    description: 'Ten thousand visitors a week want to see the ice while it lasts.',
    effects: { factions: { denmark: { economicOutput: 10 }, norway: { economicOutput: 10 } } },
  },
  {
    id: 'container_record', name: 'A record convoy passes the Bering Strait', weight: 1, when: s => holderOf(s, 'bering_us') !== null,
    description: 'Forty ships in one week pay their way through.',
    effects: holderGets('bering_us', { economicOutput: 10 }),
  },
  {
    id: 'fram_pilot', name: 'Pilots chart a safer way through Fram Strait', weight: 0.8,
    when: s => s.globalIceExtent < 68 && room('fram_strait', 'shipping')(s),
    description: 'The new charts take a day off the crossing.',
    effects: { zone: { zoneId: 'fram_strait', add: { shipping: 1 } } },
  },
  {
    id: 'ridge_minerals', name: 'Dredgers bring up cobalt near the North Pole', weight: 0.8,
    when: s => s.turn >= 6 && room('north_pole', 'minerals')(s),
    description: 'The samples are small, but every mining house wants a copy of the map.',
    effects: { zone: { zoneId: 'north_pole', add: { minerals: 2 } } },
  },
  {
    id: 'greenland_mine', name: 'A new mine opens in South Greenland', weight: 1, when: s => holderOf(s, 'greenland_south') !== null,
    description: 'The first ore leaves for Asia before the paint on the quay is dry.',
    effects: holderGets('greenland_south', { economicOutput: 12 }),
  },
  {
    id: 'icebreakers_launched', name: 'Two shipyards launch icebreakers on the same day', weight: 0.8, when: s => s.turn >= 5,
    description: 'Both governments insist that theirs is the larger one.',
    effects: { factions: { russia: { icebreakerCapacity: 1 }, china: { icebreakerCapacity: 1 } } },
  },

  // People and standing
  {
    id: 'indigenous_protest', name: 'Indigenous groups protest drilling', weight: 4,
    description: 'Protests against extraction gain worldwide attention.',
    effects: { factions: { usa: { legitimacy: -6 }, russia: { legitimacy: -6 }, indigenous: { influencePoints: 10 } } },
  },
  {
    id: 'herders_in_court', name: 'Reindeer herders win their case', weight: 1, when: s => s.turn >= 4,
    description: 'A court rules that a gas road crossed grazing land without asking.',
    effects: { factions: { russia: { legitimacy: -3 }, norway: { legitimacy: 2 }, indigenous: { influencePoints: 8 } } },
  },
  {
    id: 'tanker_spill', name: 'A tanker leaks in the Beaufort Sea', weight: 1.2, when: s => summer(s) && holderOf(s, 'beaufort_us') !== null,
    description: 'Volunteers wash seabirds on every news channel.',
    effects: holderGets('beaufort_us', { legitimacy: -4, economicOutput: -5 }),
  },
  {
    id: 'whistleblower', name: 'Leaked files show who ignored the ice reports', weight: 2, when: s => s.turn >= 5,
    description: 'Ministers in four capitals spend the week explaining themselves.',
    effects: { factions: { usa: { legitimacy: -2 }, russia: { legitimacy: -2 }, china: { legitimacy: -1 }, eu: { legitimacy: -1 } } },
  },
  {
    id: 'science_summit', name: 'Arctic science summit in Tromsø', weight: 2.6,
    description: 'Governments share ice data and agree on common standards.',
    effects: {
      factions: { eu: { legitimacy: 3 }, norway: { legitimacy: 3 }, usa: { legitimacy: 2 }, china: { legitimacy: 2 }, russia: { legitimacy: 2 } },
      tension: [{ factions: ['usa', 'china'], change: -10 }, { factions: ['eu', 'china'], change: -8 }],
    },
  },
  {
    id: 'youth_expedition', name: 'A youth expedition reaches the North Pole', weight: 0.8, when: summer,
    description: 'Twelve students from eight countries plant one flag they made themselves.',
    effects: {
      factions: { eu: { legitimacy: 2 }, canada: { legitimacy: 2 } },
      tension: [{ factions: ['usa', 'russia'], change: -5 }],
    },
  },

  // Rivals getting on each other's nerves
  {
    id: 'shipping_incident', name: 'Freighter runs aground in contested waters', weight: 4,
    description: 'Rescue ships from two navies converge on the same wreck.',
    effects: { tension: [{ factions: ['usa', 'russia'], change: 10 }] },
  },
  {
    id: 'military_intercept', name: 'Fighters scramble over the Bering Sea', weight: 4,
    description: 'Aircraft are intercepted close to national airspace.',
    effects: { tension: [{ factions: ['usa', 'russia'], change: 14 }, { factions: ['nato', 'russia'], change: 10 }] },
  },
  {
    id: 'submarine_detection', name: 'Unknown submarine tracked near cables', weight: 3.4,
    description: 'Sonar arrays follow a contact through sensitive waters.',
    effects: { tension: [{ factions: ['usa', 'russia'], change: 14 }, { factions: ['eu', 'russia'], change: 6 }] },
  },
  {
    id: 'naval_drill', name: 'Live-fire drill spills over its boundary', weight: 3, when: s => levelOf(s, 'usa', 'russia') >= 2,
    description: 'A practice round lands within sight of a fishing fleet.',
    effects: { tension: [{ factions: ['usa', 'russia'], change: 12 }, { factions: ['nato', 'russia'], change: 8 }] },
  },
  {
    id: 'fishing_clash', name: 'Coast guards collide in the Barents Sea', weight: 1.2,
    description: 'Two patrol boats chase the same trawler until one of them hits the other.',
    effects: { tension: [{ factions: ['norway', 'russia'], change: 9 }, { factions: ['eu', 'russia'], change: 4 }] },
  },
  {
    id: 'cable_cut', name: 'A data cable goes silent', weight: 0.8, when: s => s.turn >= 5,
    description: 'An anchor did it, says the captain. Nobody believes him.',
    effects: { tension: [{ factions: ['usa', 'china'], change: 6 }, { factions: ['eu', 'china'], change: 5 }] },
  },
  {
    id: 'rocket_debris', name: 'Rocket debris falls on Arctic islands', weight: 0.8, when: s => s.turn >= 4,
    description: 'Hunters find a fuel tank the size of a bus on the ice.',
    effects: { factions: { russia: { legitimacy: -2 } }, tension: [{ factions: ['canada', 'russia'], change: 8 }] },
  },
  {
    id: 'seabed_flag', name: 'Rival surveys map the same stretch of seabed', weight: 0.8, when: iceBelow(70),
    description: 'Two research ships plant markers within a mile of each other.',
    effects: { tension: [{ factions: ['china', 'russia'], change: 6 }, { factions: ['canada', 'denmark'], change: 5 }] },
  },

  // And sometimes making up
  {
    id: 'joint_rescue', name: 'Rival crews rescue a stranded expedition', weight: 2,
    description: 'Russian and Western teams work the ice together, and the pictures go around the world.',
    effects: { tension: [{ factions: ['usa', 'russia'], change: -12 }, { factions: ['eu', 'russia'], change: -10 }] },
  },
  {
    id: 'trade_fair', name: 'A trade fair draws every flag in the north', weight: 2,
    description: 'Shipbuilders and fish buyers sign what their governments would not.',
    effects: {
      factions: { china: { economicOutput: 6 }, eu: { economicOutput: 6 } },
      tension: [{ factions: ['usa', 'china'], change: -8 }, { factions: ['eu', 'china'], change: -7 }],
    },
  },
  {
    id: 'winter_games', name: 'Neighbours meet at the Arctic winter games', weight: 1, when: winter,
    description: 'Border guards from both sides end up on the same relay team.',
    effects: { tension: [{ factions: ['norway', 'russia'], change: -8 }, { factions: ['usa', 'russia'], change: -4 }] },
  },
  {
    id: 'hotline', name: 'Two navies agree on a hotline', weight: 1.2, when: s => levelOf(s, 'usa', 'russia') >= 3,
    description: 'After one near miss too many, the admirals want a number to call.',
    effects: { tension: [{ factions: ['usa', 'russia'], change: -12 }] },
  },
];

const SCRIPTED_EVENTS: Readonly<Record<number, WorldEvent>> = {
  5: {
    id: 'china_investment', name: 'China opens an Arctic infrastructure fund', weight: 1,
    description: 'Beijing offers ports and cables across the region.',
    effects: { factions: { china: { influencePoints: 30, economicOutput: 20 } } },
  },
  10: {
    id: 'greenland_referendum', name: 'Greenland debates independence', weight: 1,
    description: 'The parliament in Nuuk opens formal discussions.',
    effects: {
      factions: { denmark: { influencePoints: -10, legitimacy: 5 } },
      tension: [{ factions: ['usa', 'denmark'], change: 5 }, { factions: ['china', 'denmark'], change: -5 }],
    },
  },
};

/** Difficulty changes what a bad event takes from the player, never what a good one gives. */
const sizedLoss = (delta: Partial<Resources>, severity: number): Partial<Resources> =>
  Object.fromEntries(Object.entries(delta).map(([key, n]) => [key, n < 0 ? -Math.max(1, Math.round(-n * severity)) : n]));

const applyWorldEvent = (state: GameState, event: WorldEvent): void => {
  const effects = typeof event.effects === 'function' ? event.effects(state) : event.effects;
  const parts: string[] = [];
  if (effects.iceMelt) {
    const before = state.globalIceExtent;
    meltIce(state, effects.iceMelt);
    const now = Math.round(state.globalIceExtent);
    if (state.globalIceExtent !== before) parts.push(`Arctic ice ${effects.iceMelt > 0 ? 'falls' : 'recovers'} to ${now}%`);
  }
  (Object.entries(effects.factions ?? {}) as [FactionId, Partial<Resources>][]).forEach(([id, plain]) => {
    const delta = id === state.playerFaction ? sizedLoss(plain, eventSeverity(state)) : plain;
    const before = { ...state.factions[id].resources };
    addResources(state, id, delta);
    const after = state.factions[id].resources;
    const real = Object.fromEntries((Object.keys(delta) as (keyof Resources)[]).map(k => [k, after[k] - before[k]]));
    const changes = deltaParts(real);
    if (changes.length > 0) parts.push(`${shortName(state, id)} ${joinList(changes)}`);
  });
  const zone = effects.zone && state.zones[effects.zone.zoneId];
  if (zone && effects.zone) {
    const found = (Object.entries(effects.zone.add) as [keyof Deposits, number][]).flatMap(([kind, amount]) => {
      const added = Math.max(0, Math.min(amount, RICHNESS_CAP - zone.resources[kind]));
      zone.resources[kind] += added;
      return added ? [`${added} ${kind}`] : [];
    });
    if (found.length > 0) parts.push(`${zone.name} gains ${joinList(found)}`);
  }
  effects.tension?.forEach(({ factions: [a, b], change }) => {
    parts.push(`tension between ${shortName(state, a)} and ${shortName(state, b)} ${signed(tensionStep(change))}`);
  });
  emit(state, {
    kind: 'world', actor: 'world', importance: 2,
    title: event.name,
    text: `${event.description}${parts.length > 0 ? ` ${parts.join('; ')}.` : ''}`,
    zoneId: effects.zone?.zoneId,
    data: { eventId: event.id },
  });
  // After the headline, so a change of level reads as its consequence.
  effects.tension?.forEach(({ factions: [a, b], change }) => updateTension(state, a, b, change));
};

const drawEvent = (state: GameState): WorldEvent | null => {
  const pool = RANDOM_EVENTS.filter(e =>
    offCooldown(state, e.id, RULES.events.worldCooldownTurns) && (!e.when || e.when(state)));
  let roll = random(state) * pool.reduce((sum, e) => sum + e.weight, 0);
  for (const event of pool) {
    roll -= event.weight;
    if (roll < 0) return event;
  }
  return null;
};

/** Ice lost by itself in the summer. */
export const summerMelt = (state: GameState): number => (summer(state) ? meltPerSummer(state, 1) : 0);

declare module '../types/game' {
  interface GameState {
    /** Zones closed by the storm of the last turn, in a match with the storm season. */
    storm?: string[];
  }
}

/**
 * The storm season: last turn's storm moves on and a new one closes other zones. It runs before the rivals act,
 * so each storm costs every power exactly one turn of orders there.
 */
const moveStorm = (state: GameState): void => {
  const size = stormSize(state);
  if (size === 0) return;
  const blocked = { ...state.blockedZones };
  // Heavier weather that arrived in the meantime stays.
  state.storm?.forEach(id => { if (blocked[id] === 1) delete blocked[id]; });
  const zones = Object.keys(state.zones).filter(id => !blocked[id] && !state.storm?.includes(id))
    .map(id => ({ id, order: random(state) })).sort((a, b) => a.order - b.order).slice(0, size).map(row => row.id);
  // One extra, because the countdown at the end of this turn takes one off straight away.
  zones.forEach(id => { blocked[id] = 2; });
  state.blockedZones = blocked;
  state.storm = zones;
  emit(state, {
    kind: 'environment', actor: 'world', zoneId: zones[0],
    title: `Storm over ${joinList(zones.map(id => state.zones[id].name))}`,
    text: 'Closed until the next turn ends: no claims, moves or operations there. Then the storm moves on.',
    data: { name: 'Storm season', iceChange: 0 },
  });
};

/** The season, what the calendar holds, and up to two surprises. */
export const runWorldEvents = (state: GameState): void => {
  const melt = summerMelt(state);
  if (melt > 0) {
    meltIce(state, melt);
    emit(state, {
      kind: 'environment', actor: 'world',
      title: 'Summer ice retreat',
      text: `The ice shrinks by ${melt} ${melt === 1 ? 'point' : 'points'} to ${Math.round(state.globalIceExtent)}%.`,
      data: { name: 'Summer ice retreat', iceChange: -melt },
    });
  }

  moveStorm(state);

  const scripted = SCRIPTED_EVENTS[state.turn];
  if (scripted) applyWorldEvent(state, scripted);

  for (const percent of [RULES.events.worldChance, RULES.events.secondWorldChance]) {
    if (!chance(state, percent)) return;
    const event = drawEvent(state);
    if (!event) return;
    startCooldown(state, event.id);
    applyWorldEvent(state, event);
  }
};
