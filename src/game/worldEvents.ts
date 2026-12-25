// What happens in the Arctic without anyone ordering it.
import type { FactionId, GameState, Resources, TensionLevel } from '../types/game';
import { deltaParts, joinList, shortName, signed } from './commands/effects';
import { eventSeverity } from './difficulty';
import { keepCount, tensionStep } from './drama';
import { emit } from './events';
import { offCooldown, startCooldown } from './history';
import { MODIFIER_NUMBERS, disputeOdds, meltPerSummer, stormSize } from './modifiers';
import { chance, pick, random } from './rng';
import { MAJOR_FACTIONS, RULES } from './rules';
import { STARTING_TREATIES, addResources, getTensionBetween, meltIce, updateTension } from './state';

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
  /** One or two sentences. The film of the turn shows only the first. The numbers are added after them. */
  description: string;
  /** How likely it is next to the others that fit this turn. */
  weight: number;
  /** When it makes sense. Always, if missing. */
  when?: (state: GameState) => boolean;
  /** Where it happens, when that is one place. A change to a zone's deposits names its zone by itself. */
  at?: (state: GameState) => string | null;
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

const NSR = ['nsr_east', 'nsr_west'] as const;
/** Icebreakers it takes to be the one who sends help. */
const RESCUE_FLEET = 8;

/** Every pair of great powers, in a random order. */
const shuffledPairs = (state: GameState): [FactionId, FactionId][] =>
  MAJOR_FACTIONS.flatMap((a, i) => MAJOR_FACTIONS.slice(i + 1).map(b => ({ pair: [a, b] as [FactionId, FactionId], order: random(state) })))
    .sort((a, b) => a.order - b.order).map(row => row.pair);

const room = (zoneId: string, kind: keyof Deposits) => (s: GameState): boolean =>
  s.zones[zoneId].resources[kind] < RICHNESS_CAP;

export const RANDOM_EVENTS: readonly WorldEvent[] = [
  // Ice and weather
  {
    id: 'ice_melt_acceleration', name: 'Ice is melting faster than forecast', weight: 4.5,
    description: 'The forecast gave it another ten years. The ice had not read the forecast.',
    effects: { iceMelt: 3 },
  },
  {
    id: 'early_breakup', name: 'The ice breaks up weeks early', weight: 3, when: summer,
    description: 'Pilots report cracks where trucks were driving a month ago. One truck is still being discussed.',
    effects: { iceMelt: 3 },
  },
  {
    id: 'soot_season', name: 'Soot turns the ice grey', weight: 2.4, when: s => s.turn >= 3,
    description: 'Smoke from burning forests settles on the pack, and dark ice drinks in the sun.',
    effects: { iceMelt: 2 },
  },
  {
    id: 'hard_winter', name: 'The hardest winter in a decade', weight: 0.8, when: winter,
    description: 'Harbours freeze solid and the pack ice creeps south again. Three ministers announce that they have solved the climate.',
    effects: { iceMelt: -1, factions: { russia: { economicOutput: -6 }, norway: { economicOutput: -6 } } },
  },
  {
    id: 'permafrost', name: 'Runways buckle as the permafrost thaws', weight: 1, when: iceBelow(66),
    description: 'Roads, pipelines and airstrips sink into the mud. The timetable now lists arrivals, departures and depth.',
    effects: { factions: { russia: { economicOutput: -12 }, canada: { economicOutput: -5 } } },
  },
  {
    id: 'ash_cloud', name: 'A volcano grounds flights over the North Atlantic', weight: 0.8,
    description: 'Ash drifts east for a week and nothing takes off beneath it. Brussels calls an emergency summit, to be reached by train.',
    effects: { factions: { eu: { economicOutput: -8 }, usa: { economicOutput: -4 }, denmark: { economicOutput: -4 } } },
  },
  {
    id: 'solar_storm', name: 'A solar storm blinds the satellites', weight: 0.8,
    description: 'For two nights every navy in the north sails by compass. Four admirals ask which end is north.',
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
    description: 'Three countries have always said that the ridge is attached to them. Since this morning they are very attached to it.',
    effects: { zone: { zoneId: 'lomonosov_ridge', add: { oil: 2, gas: 2, minerals: 1 } } },
  },
  {
    id: 'rare_earth_demand', name: 'Rare earth prices spike', weight: 1.6,
    description: 'Every telephone needs a pinch, and Beijing has the salt cellar. It will pass it when somebody says please.',
    effects: { factions: { denmark: { economicOutput: 20 }, china: { influencePoints: 15 } } },
  },
  {
    id: 'oil_price_jump', name: 'Oil jumps after a pipeline fire far to the south', weight: 0.8,
    description: 'Every northern producer expresses deep concern, and then a new price.',
    effects: { factions: { russia: { economicOutput: 12 }, norway: { economicOutput: 10 }, usa: { economicOutput: 8 } } },
  },
  {
    id: 'oil_price_slump', name: 'Oil prices slump', weight: 0.8, when: s => s.turn >= 4,
    description: 'The storage tanks are full and the winter is mild. Tankers wait off the coast like taxis outside a cancelled concert.',
    effects: { factions: { russia: { economicOutput: -10 }, norway: { economicOutput: -8 }, usa: { economicOutput: -6 } } },
  },
  {
    id: 'cruise_season', name: 'Cruise ships crowd the fjords', weight: 1, when: s => summer(s) && s.globalIceExtent < 72,
    description: 'Ten thousand visitors a week want to see the ice while it lasts. They come by ship, which helps it along.',
    effects: { factions: { denmark: { economicOutput: 10 }, norway: { economicOutput: 10 } } },
  },
  {
    id: 'container_record', name: 'A record convoy passes the Bering Strait', weight: 1, when: s => holderOf(s, 'bering_us') !== null,
    description: 'Forty ships in one week pay their way through. The toll booth has asked for a second chair.',
    effects: holderGets('bering_us', { economicOutput: 10 }),
  },
  {
    id: 'fram_pilot', name: 'Pilots chart a safer way through Fram Strait', weight: 0.8,
    when: s => s.globalIceExtent < 68 && room('fram_strait', 'shipping')(s),
    description: 'The new charts take a day off the crossing. The old ones had a sea monster drawn over the difficult part.',
    effects: { zone: { zoneId: 'fram_strait', add: { shipping: 1 } } },
  },
  {
    id: 'ridge_minerals', name: 'Dredgers bring up cobalt near the North Pole', weight: 0.8,
    when: s => s.turn >= 6 && room('north_pole', 'minerals')(s),
    description: 'The samples are small, but every mining house wants a copy of the map.',
    effects: { zone: { zoneId: 'north_pole', add: { minerals: 2 } } },
  },
  {
    id: 'greenland_mine', name: 'A mine in South Greenland is nearly a mine', weight: 1.2, when: s => holderOf(s, 'greenland_south') !== null,
    description: 'It has a plan, a signboard and no hole. Investors queue to pay for the hole, once each has filled in the form about who its friends are.',
    at: () => 'greenland_south',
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
    description: 'The companies say that everybody was consulted. The consultation was a postcard, and it asked for no reply.',
    effects: { factions: { usa: { legitimacy: -6 }, russia: { legitimacy: -6 }, indigenous: { influencePoints: 10 } } },
  },
  {
    id: 'herders_in_court', name: 'Reindeer herders win their case', weight: 1, when: s => s.turn >= 4,
    description: 'A court rules that a gas road crossed grazing land without asking. The gas company asks whether the reindeer could go round.',
    effects: { factions: { russia: { legitimacy: -3 }, norway: { legitimacy: 2 }, indigenous: { influencePoints: 8 } } },
  },
  {
    id: 'tanker_spill', name: 'A tanker leaks in the Beaufort Sea', weight: 1.2, when: s => summer(s) && holderOf(s, 'beaufort_us') !== null,
    description: 'Volunteers wash seabirds on every news channel. The owner has begun by washing its logo off the hull.',
    effects: holderGets('beaufort_us', { legitimacy: -4, economicOutput: -5 }),
  },
  {
    id: 'whistleblower', name: 'Leaked files show who ignored the ice reports', weight: 2, when: s => s.turn >= 5,
    description: 'Four capitals had read them, filed them and lost the key. Washington, Moscow, Beijing and Brussels each blame a former intern.',
    effects: { factions: { usa: { legitimacy: -2 }, russia: { legitimacy: -2 }, china: { legitimacy: -1 }, eu: { legitimacy: -1 } } },
  },
  {
    id: 'science_summit', name: 'Arctic science summit in Tromsø', weight: 2.6,
    description: 'After three days and all the good biscuits, governments agree on how thick a centimetre of ice is.',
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
    description: 'Rescue ships from two navies converge on the same wreck. Each orders the other to be careful.',
    effects: { tension: [{ factions: ['usa', 'russia'], change: 10 }] },
  },
  {
    id: 'military_intercept', name: 'Fighters scramble over the Bering Sea', weight: 4,
    description: 'Both pilots film each other. Both films prove that the other one started it.',
    effects: { tension: [{ factions: ['usa', 'russia'], change: 14 }, { factions: ['nato', 'russia'], change: 10 }] },
  },
  {
    id: 'submarine_detection', name: 'Unknown submarine tracked near cables', weight: 3.4,
    description: 'Sonar follows it for nine hours. Every navy denies that it is theirs, and one asks for it back.',
    effects: { tension: [{ factions: ['usa', 'russia'], change: 14 }, { factions: ['eu', 'russia'], change: 6 }] },
  },
  {
    id: 'naval_drill', name: 'Live-fire drill spills over its boundary', weight: 3, when: s => levelOf(s, 'usa', 'russia') >= 2,
    description: 'A practice round lands within sight of a fishing fleet. The skippers give it four out of ten.',
    effects: { tension: [{ factions: ['usa', 'russia'], change: 12 }, { factions: ['nato', 'russia'], change: 8 }] },
  },
  {
    id: 'fishing_clash', name: 'Coast guards collide in the Barents Sea', weight: 1.2,
    description: 'Two patrol boats chase the same trawler until one of them hits the other. The trawler stops to exchange insurance details.',
    effects: { tension: [{ factions: ['norway', 'russia'], change: 9 }, { factions: ['eu', 'russia'], change: 4 }] },
  },
  {
    id: 'cable_cut', name: 'A data cable goes silent', weight: 0.8, when: s => s.turn >= 5,
    description: 'An anchor did it, says the captain. Nobody believes him.',
    effects: { tension: [{ factions: ['usa', 'china'], change: 6 }, { factions: ['eu', 'china'], change: 5 }] },
  },
  {
    id: 'rocket_debris', name: 'Rocket debris falls on Arctic islands', weight: 0.8, when: s => s.turn >= 4,
    description: 'Hunters find a fuel tank the size of a bus on the ice. Moscow explains that it is parked.',
    effects: { factions: { russia: { legitimacy: -2 } }, tension: [{ factions: ['canada', 'russia'], change: 8 }] },
  },
  {
    id: 'seabed_flag', name: 'Rival surveys map the same stretch of seabed', weight: 0.8, when: iceBelow(70),
    description: 'Two research ships plant markers within a mile of each other. Both captains say that they are here for the plankton.',
    effects: { tension: [{ factions: ['china', 'russia'], change: 6 }, { factions: ['canada', 'denmark'], change: 5 }] },
  },

  // And sometimes making up
  {
    id: 'joint_rescue', name: 'Rival crews rescue a stranded expedition', weight: 2,
    description: 'Russian and Western teams work the ice together, and the pictures go around the world. Both ministries want to know who approved this.',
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
    description: 'After one near miss too many, the admirals want a number to call. It takes a week to agree on who says hello first.',
    effects: { tension: [{ factions: ['usa', 'russia'], change: -12 }] },
  },

  // From the news. The facts behind them are in docs/v3/GEOPOLITICS.md, the rest is satire.
  {
    id: 'ships_in_ice', name: 'Four ships in the ice', weight: 4, when: s => winter(s) && holderOf(s, 'east_siberian') !== null,
    description: 'The icebreaker had gone to help somebody else. Officially they are not stuck but "stationary by choice", and whoever owns a proper fleet offers a tow.',
    at: () => 'east_siberian',
    effects: s => {
      const factions: Partial<Record<FactionId, Partial<Resources>>> = { [holderOf(s, 'east_siberian')!]: { economicOutput: -8 } };
      (Object.keys(s.factions) as FactionId[])
        .filter(id => s.factions[id].resources.icebreakerCapacity >= RESCUE_FLEET)
        .forEach(id => { factions[id] = { ...factions[id], influencePoints: 10 }; });
      return { factions };
    },
  },
  {
    id: 'lease_sale', name: 'A bargain nobody wants', weight: 2.5, when: s => holderOf(s, 'beaufort_us') !== null,
    description: 'Sixty blocks of Arctic oil went to auction, and five were sold. The hall had been booked for a stampede.',
    at: () => 'beaufort_us',
    effects: holderGets('beaufort_us', { economicOutput: -6, legitimacy: 2 }),
  },
  {
    id: 'sanctions_waiver', name: 'The toughest sanctions in history', weight: 3.5, when: s => levelOf(s, 'usa', 'russia') >= 2,
    description: 'They came into force on Friday, and so did the exemption. Brussels, which has only ever managed the paperwork, looks decisive by comparison.',
    effects: { factions: { russia: { economicOutput: -4 }, usa: { legitimacy: -3 }, eu: { influencePoints: 5 } } },
  },
  {
    id: 'warship_price', name: 'The warships have doubled', weight: 3,
    description: 'Not the number, the price. The ships are still due, and so is the shipyard.',
    effects: { factions: { denmark: { economicOutput: -12, militaryReadiness: 4 } } },
  },
  {
    id: 'eastbound_convoy', name: 'A record convoy goes east', weight: 3, when: s => iceBelow(70)(s) && NSR.some(id => holderOf(s, id)),
    description: 'Two hundred ships took the short road to Asia. Hardly any came back that way, so the harbours are running out of parking.',
    at: s => NSR.find(id => holderOf(s, id)) ?? null,
    effects: s => ({
      iceMelt: 1,
      factions: Object.fromEntries(NSR.flatMap(id => holderOf(s, id) ?? []).map(id => [id, { economicOutput: 12 }])),
    }),
  },
  {
    id: 'pipeline_toast', name: 'The champagne is getting warm', weight: 3, when: s => levelOf(s, 'russia', 'china') <= 1,
    description: 'Russia and China have agreed on everything about the new pipeline except the number. They toast the brackets around it.',
    effects: { factions: { russia: { influencePoints: 4 }, china: { influencePoints: 8 } } },
  },
  {
    id: 'night_map', name: 'A map is posted at night', weight: 3,
    description: 'It shows one flag on six countries, and the mapmaker is unavailable. Iceland asks whether it may keep the football team.',
    effects: {
      factions: { usa: { legitimacy: -4 } },
      tension: [{ factions: ['usa', 'eu'], change: 8 }, { factions: ['usa', 'norway'], change: 6 }],
    },
  },
  {
    id: 'peace_prize', name: 'The committee has chosen someone else', weight: 9, when: s => s.turn % 4 === 0,
    description: 'The peace prize goes to a person who wanted peace. One great power takes this personally and sends Norway an invoice.',
    effects: { factions: { norway: { legitimacy: 4 } }, tension: [{ factions: ['usa', 'norway'], change: 10 }] },
  },
  {
    id: 'china_investment', name: 'China sends the ice a timetable', weight: 4, when: summer,
    description: 'A container line sails the northern route every summer, on the hour. The ice has been asked to confirm in writing.',
    effects: { factions: { china: { influencePoints: 30, economicOutput: 20 } } },
  },
  {
    id: 'greenland_referendum', name: 'Greenland reads the small print of independence', weight: 2.5,
    description: 'An independent Greenland would stay in NATO and inherit the American bases. Nuuk asks whether it could at least inherit them clean.',
    effects: {
      factions: { denmark: { influencePoints: -10, legitimacy: 5 } },
      tension: [{ factions: ['usa', 'denmark'], change: 5 }],
    },
  },
];

const COUNCIL_CHAIR: WorldEvent = {
  id: 'council_chair', name: 'The Council changes its chair', weight: 1,
  description: 'The new chair promises dialogue. The old chair promises to send the password for the video call.',
  effects: s => ({
    factions: Object.fromEntries(MAJOR_FACTIONS.map(id => [id, { legitimacy: 2 }])),
    tension: shuffledPairs(s).slice(0, 2).map(factions => ({ factions, change: -6 })),
  }),
};

/** What the calendar holds. The Council's chair moves on every two years. */
export const SCRIPTED_EVENTS: Readonly<Record<number, WorldEvent>> = {
  2: {
    id: 'tap_closed', name: 'Somebody turns off the tap', weight: 1,
    description: 'The last long contract for Russian pipeline gas ends at midnight. Three ministers have brought a ribbon, and nobody has brought the right spanner.',
    effects: {
      factions: { russia: { economicOutput: -12 }, norway: { economicOutput: 10 }, usa: { economicOutput: 8 } },
      tension: [{ factions: ['russia', 'eu'], change: 8 }],
    },
  },
  5: COUNCIL_CHAIR, 9: COUNCIL_CHAIR, 13: COUNCIL_CHAIR, 17: COUNCIL_CHAIR,
};

/** Difficulty changes what a bad event takes from the player, never what a good one gives. */
const sizedLoss = (delta: Partial<Resources>, severity: number): Partial<Resources> =>
  Object.fromEntries(Object.entries(delta).map(([key, n]) => [key, n < 0 ? -Math.max(1, Math.round(-n * severity)) : n]));

/** Carries an event out and reports what really changed. */
export const applyWorldEvent = (state: GameState, event: WorldEvent): void => {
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
    zoneId: event.at?.(state) ?? effects.zone?.zoneId,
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

/** How two governments come to read one sheet of paper. */
const MISREADINGS: readonly ((them: string) => string)[] = [
  them => `Article four says "shall". ${them} has always understood "shall we?".`,
  them => `There is a comma on page nine. ${them} has sent a delegation to it.`,
  them => `Both sides signed the same page. ${them} was holding it the other way up.`,
  them => `The word "joint" appears eleven times. ${them} would like eight of them back.`,
];

/**
 * Signed and disputed: every pair with a treaty from this match may fall out over it. Only the player's own quarrels are
 * reported; what others do to each other shows in their relations.
 */
export const stepDisputes = (state: GameState): void => {
  const odds = disputeOdds(state);
  if (odds === 0) return;
  // The rules store three times the tension that the player reads.
  const change = MODIFIER_NUMBERS.disputed.tension * 3;
  state.relations.forEach(({ factions: [a, b], treaties }) => {
    const signed = treaties.filter(name => !(STARTING_TREATIES[`${a}|${b}`] ?? []).includes(name));
    if (signed.length === 0 || !chance(state, odds)) return;
    if (a === state.playerFaction || b === state.playerFaction) {
      const them = shortName(state, a === state.playerFaction ? b : a);
      const paper = pick(state, signed);
      emit(state, {
        kind: 'world', actor: 'world', importance: 2, target: a === state.playerFaction ? b : a,
        title: `${them} reads the ${paper} differently`,
        text: `${pick(state, MISREADINGS)(them)} Tension with ${them} rises by ${tensionStep(change)}. The treaty holds.`,
        data: { eventId: 'treaty_misread' },
      });
    }
    updateTension(state, a, b, change);
  });
};

/** The season, what the calendar holds, and up to two surprises. */
export const runWorldEvents = (state: GameState): void => {
  keepCount(state);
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
  stepDisputes(state);

  // What the calendar holds takes the place of the first surprise, so that a turn never gets longer by it.
  const scripted = SCRIPTED_EVENTS[state.turn];
  if (scripted) applyWorldEvent(state, scripted);

  for (const [i, percent] of [RULES.events.worldChance, RULES.events.secondWorldChance].entries()) {
    if (!chance(state, percent)) return;
    if (scripted && i === 0) continue;
    const event = drawEvent(state);
    if (!event) return;
    startCooldown(state, event.id);
    applyWorldEvent(state, event);
  }
};
