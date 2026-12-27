// Ice that shapes the map: what is frozen, for whom, and which sea routes have opened.
//
// The rule in one sentence: a zone is open while its months of ice fit the season, every five points of ice lost
// buy one month more, and for each month over the limit it takes two icebreakers. An armed icebreaker on the spot will do too.
//
// support.ts, ai.ts, zoneActions.ts and operations.ts import this file, so it must not import them.
import { ZONES } from '../data/zones';
import type { FactionId, GameState, Season } from '../types/game';
import { emit } from './events';
import type { GameEvt } from './events';
import { seasonOfShipping } from './modifiers';
import { MAJOR_FACTIONS } from './rules';
import { meltIce } from './state';

export type IceLevel = 'open' | 'locked';

/** Every number of the ice rules. To switch a part off, use the value named in its comment. */
export const ICE = {
  /** Months of ice a zone may have and still be open, while the Arctic holds `fullIce` percent. */
  months: { summer: 11, winter: 7 } as Record<Season, number>,
  /** The ice a match starts with. The limits above belong to it. */
  fullIce: 75,
  /** Points of ice that have to melt before one more month fits. Higher makes the zones thaw later. */
  pointsPerMonth: 4,
  /** Icebreakers for each month over the limit, the same for every power. 0 opens every zone. */
  breakersPerMonth: 2,
  /** An armed icebreaker standing in a zone keeps it open for its own power, whatever the number says. */
  armedOpens: true,

  /** What a frozen zone without enough icebreakers stops. Each part can be set to false by itself. */
  stops: {
    claims: true,
    /** Surface fleets sailing in, to move, patrol or dig in. Submarines, aircraft, troops and armed icebreakers may. */
    ships: true,
    /** Tolls, and the shipping part of a zone's income. */
    shipping: true,
  },
  /** Surface fleets that attack into a frozen zone lose a fifth of their power. The size is in military.ts. */
  slowsAttacks: true,

  routes: {
    /** No route opens before this turn, however warm it is. 99 keeps them shut. */
    fromTurn: 6,
    /** Turns of rush after a route opens, that turn's end included. 0 for none. */
    rushTurns: 3,
    /** Shipping income and tolls in the zones of an open route are multiplied by this. 1 for no change. */
    shipping: 1.5,
    /** Economy a turn for a great power with a treaty or a joint venture with somebody who holds part of the route. */
    partnerIncome: 6,
  },

  /** What orders do to the ice, in points. The same for every power. */
  orders: {
    /** Each extraction order. */
    extract: 0.3,
    /** Each new oil and gas field. */
    field: 0.6,
    /** A green standard gives this much back. */
    green: 1.5,
    /** Every summer, each great power that holds a zone and gave no such order for a year gives this much back. */
    restraint: 0.4,
  },
};

// ---------------------------------------------------------------- what is frozen

/** Months of ice a zone may have and still be open. */
export const openMonths = (state: GameState, season: Season = state.season): number =>
  ICE.months[season] + (ICE.fullIce - state.globalIceExtent) / ICE.pointsPerMonth;

/** Icebreakers it takes to work in this zone now. 0 when the water is open. The same number for every power. */
export const breakersNeeded = (state: GameState, zoneId: string, season: Season = state.season): number => {
  const zone = state.zones[zoneId];
  if (!zone) return 0;
  // Rounded first: 0.1 + 0.2 must not cost an icebreaker.
  const over = Math.round((zone.iceMonths - openMonths(state, season)) * 1000) / 1000;
  return over > 0 ? Math.ceil(over * ICE.breakersPerMonth) : 0;
};

export const icebreakersOf = (state: GameState, faction: FactionId): number =>
  Math.floor(state.factions[faction]?.resources.icebreakerCapacity ?? 0);

/** An armed icebreaker of this power stands in the zone and keeps a channel open. */
const keepsOpen = (state: GameState, faction: FactionId, zoneId: string): boolean =>
  ICE.armedOpens && state.militaryUnits.some(u =>
    u.type === 'icebreaker_combat' && u.owner === faction && u.location === zoneId && u.status !== 'destroyed');

/** True when this power has too few icebreakers for the zone now, and no armed one on the spot. */
export const isLockedFor = (state: GameState, faction: FactionId, zoneId: string, season: Season = state.season): boolean =>
  breakersNeeded(state, zoneId, season) > icebreakersOf(state, faction) && !keepsOpen(state, faction, zoneId);

/** Icebreakers that still raise what extraction and tolls pay: 2% each, and no more than this. */
export const FLEET_PAYS = 10;

/**
 * The fleet with which nothing is left to gain: every zone opens in winter, and extraction and tolls pay all they can.
 * One more ship would escort the others.
 */
export const fleetNeeded = (state: GameState): number =>
  Math.max(FLEET_PAYS, ...Object.keys(state.zones).map(id => Math.max(breakersNeeded(state, id, 'winter'), breakersNeeded(state, id))));

export interface IceView {
  level: IceLevel;
  needed: number;
  have: number;
  /** Locked for this power. */
  shut: boolean;
  /** One short line for a button or a bar: why it is shut, or that it is not. Empty when open. */
  text: string;
}

const SHUT_LINES = [
  'The ice has not read your press release.',
  'The ice declined to comment.',
  'A flag is not a hull.',
  'Resolve does not melt it.',
  'It was here before your claim.',
  'Your admiral suggests binoculars.',
  'Strongly worded letters bounce off.',
  'It has never lost a staring contest.',
  'It recognises no flag, yours included.',
  'It does not do deadlines.',
];
const PASS_LINES = [
  'Carry on.', 'The ice was informed.', 'It will grumble.', 'Mind the paint.', 'Crunch responsibly.', 'The ice will lodge a protest.',
];

/** The same line for the same zone all turn long, so that a button does not change its mind. */
const lineFor = (lines: readonly string[], state: GameState, zoneId: string): string =>
  lines[(Object.keys(ZONES).indexOf(zoneId) + 1 + state.turn * 3) % lines.length];

export const iceView = (state: GameState, faction: FactionId, zoneId: string): IceView => {
  const needed = breakersNeeded(state, zoneId);
  const have = icebreakersOf(state, faction);
  if (needed === 0) return { level: 'open', needed, have, shut: false, text: '' };
  const shut = isLockedFor(state, faction, zoneId);
  const you = faction === state.playerFaction;
  const { shortName } = state.factions[faction];
  if (!shut) {
    // The good news first: nothing is closed here.
    const text = needed > have
      ? `Ice, but ${you ? 'your' : `${shortName}'s`} armed icebreaker keeps it open. It is very proud.`
      : `Ice, but ${you ? 'your' : `${shortName}'s`} ${have === 1 ? 'icebreaker is' : `${have} icebreakers are`} enough (${needed} needed).`
        + (you ? ` ${lineFor(PASS_LINES, state, zoneId)}` : '');
    return { level: 'locked', needed, have, shut, text };
  }
  const until = state.season === 'winter' && breakersNeeded(state, zoneId, 'summer') === 0 ? 'until summer' : 'all year';
  const count = `Needs ${needed} ${needed === 1 ? 'icebreaker' : 'icebreakers'}, ${you ? 'you have' : `${shortName} has`} ${have}.`;
  return { level: 'locked', needed, have, shut, text: `Frozen ${until}. ${count}${you ? ` ${lineFor(SHUT_LINES, state, zoneId)}` : ''}` };
};

// ---------------------------------------------------------------- sea routes

export interface SeaRoute {
  id: string;
  name: string;
  zones: readonly string[];
}

/** In the order in which they usually open. */
export const SEA_ROUTES: readonly SeaRoute[] = [
  { id: 'nsr', name: 'Northern Sea Route', zones: ['nsr_west', 'nsr_east'] },
  { id: 'nwp', name: 'Northwest Passage', zones: ['nwp_west', 'canadian_archipelago', 'nwp_east'] },
  { id: 'pole', name: 'Transpolar Route', zones: ['fram_strait', 'north_pole', 'high_arctic_east'] },
];

/** What the announcement says before the numbers. */
const ROUTE_NEWS: Record<string, string> = {
  nsr: 'Ice-free in winter too. The toll booth was finished years before the water was.',
  nwp: 'Ice-free in winter too. Explorers looked for it for 400 years; a melting cap found it in 40.',
  pole: 'Ships now cross the North Pole in winter. The good news is that it saves a few days.',
};

declare module '../types/game' {
  interface GameState {
    /** The turn on which each sea route opened for good. Missing while none has. */
    routesOpened?: Record<string, number>;
  }
}

/** Open the whole year since this turn. Undefined while it still freezes. */
export const routeOpenedOn = (state: GameState, routeId: string): number | undefined => state.routesOpened?.[routeId];

export const routeOf = (zoneId: string): SeaRoute | undefined => SEA_ROUTES.find(r => r.zones.includes(zoneId));

/** Routes that are open for good. */
export const openRoutes = (state: GameState): SeaRoute[] =>
  SEA_ROUTES.filter(r => routeOpenedOn(state, r.id) !== undefined);

/** Routes that opened a short while ago. */
export const rushingRoutes = (state: GameState): SeaRoute[] =>
  openRoutes(state).filter(r => state.turn - routeOpenedOn(state, r.id)! <= ICE.routes.rushTurns);

/** The zone lies on a route that opened a short while ago, and everybody wants it. */
export const isRush = (state: GameState, zoneId: string): boolean =>
  rushingRoutes(state).some(r => r.zones.includes(zoneId));

/** The first ship through in winter needs every zone of the route open by itself. */
const isYearRound = (state: GameState, route: SeaRoute): boolean =>
  route.zones.every(id => breakersNeeded(state, id, 'winter') === 0);

/**
 * What shipping in this zone pays this power, as a share of the usual: nothing under ice it cannot break,
 * more on an open route, and whatever the season of a match with Forty days makes of it.
 */
export const shippingFactor = (state: GameState, faction: FactionId, zoneId: string): number => {
  if (ICE.stops.shipping && isLockedFor(state, faction, zoneId)) return 0;
  return (openRoutes(state).some(r => r.zones.includes(zoneId)) ? ICE.routes.shipping : 1) * seasonOfShipping(state);
};

/** Said wherever shipping money is named while the season is closed. Empty while it pays. */
export const closedSeasonLine = (state: GameState): string =>
  seasonOfShipping(state) === 0 ? 'Forty days: shipping pays nothing this winter. The ships were not consulted.' : '';

/** True when the power has a treaty or a running venture with somebody else who holds a zone of the route. */
export const isRoutePartner = (state: GameState, faction: FactionId, route: SeaRoute): boolean =>
  MAJOR_FACTIONS.includes(faction) && route.zones.some(id => {
    const holder = state.zones[id]?.controller;
    if (!holder || holder === faction) return false;
    const relation = state.relations.find(r => r.factions.includes(faction) && r.factions.includes(holder));
    const calm = relation && ['cooperation', 'competition'].includes(relation.tensionLevel);
    return !!calm && (relation.treaties.length > 0
      || (state.projects ?? []).some(p => p.kind === 'venture' && p.owner === faction && p.zoneId === id));
  });

/** Economy a turn from open routes that run through a partner's zones. A power with a zone of its own there earns that instead. */
export const routeIncome = (state: GameState, faction: FactionId): number =>
  openRoutes(state)
    .filter(r => !r.zones.some(id => state.zones[id]?.controller === faction) && isRoutePartner(state, faction, r))
    .length * ICE.routes.partnerIncome;

const openRoute = (state: GameState, route: SeaRoute): void => {
  state.routesOpened = { ...state.routesOpened, [route.id]: state.turn };
  const { shipping, partnerIncome, rushTurns } = ICE.routes;
  emit(state, {
    kind: 'world', actor: 'world', importance: 3, zoneId: route.zones[0],
    title: `The ${route.name} opens for good`,
    text: `${ROUTE_NEWS[route.id] ?? 'Ice-free in winter too.'} Shipping there pays ${Math.round((shipping - 1) * 100)}% more`
      // With Forty days the winter pays nothing, whatever is open.
      + `${seasonOfShipping(state) === 1 ? '' : ' in summer, and in winter, by order of Forty days, nothing'}. `
      + `A great power with a treaty or a venture along it earns ${partnerIncome} economy a turn.`
      + (rushTurns > 0 ? ` For ${rushTurns} turns everybody wants a piece.` : ''),
    data: { eventId: `route_${route.id}` },
  });
};

// ---------------------------------------------------------------- what orders do to the ice

/** Points of ice this event costs. Below 0 when it gives some back. */
export const iceCostOf = (evt: GameEvt): number => {
  if (evt.kind !== 'zone_action' && evt.kind !== 'policy') return 0;
  if (evt.kind === 'policy' && !evt.data.accepted) return 0;
  switch (evt.data.actionId) {
    case 'extract': return ICE.orders.extract;
    case 'resource_extraction': return ICE.orders.field;
    case 'green_standard': return -ICE.orders.green;
    default: return 0;
  }
};

/**
 * Orders since the last time this ran: the player's from this turn and the rivals' from the end of the last,
 * because rivals act later in the turn than the ice.
 */
const ordersSinceLast = (state: GameState): GameEvt[] =>
  [...(state.log ?? []), ...(state.eventQueue ?? [])].filter(e =>
    (e.actor === state.playerFaction ? e.turn === state.turn : e.turn === state.turn - 1));

/** Great powers with something to drill that have not drilled for a year. */
const restrained = (state: GameState): FactionId[] => {
  const drilled = new Set([...(state.log ?? []), ...(state.eventQueue ?? [])]
    .filter(e => e.turn >= state.turn - 2 && iceCostOf(e) > 0).map(e => e.actor));
  return MAJOR_FACTIONS.filter(f => !drilled.has(f) && Object.values(state.zones).some(z => z.controller === f));
};

/** Called by resolveTurn right after runWorldEvents and stepModifiers. The forecast plays it too, on a copy. */
export const stepIce = (state: GameState): void => {
  const asked = ordersSinceLast(state).reduce((sum, e) => sum + iceCostOf(e), 0);
  // The first year has no year behind it.
  const rested = state.season === 'summer' && state.turn > 2 ? restrained(state).length * ICE.orders.restraint : 0;
  // Orders alone never melt the last of it: the end of the ice stays the work of the climate.
  const change = Math.min(asked - rested, Math.max(0, state.globalIceExtent - 1));
  if (change !== 0) meltIce(state, change);

  if (state.turn < ICE.routes.fromTurn) return;
  // One a turn, so that each has its moment.
  const next = SEA_ROUTES.find(r => routeOpenedOn(state, r.id) === undefined && isYearRound(state, r));
  if (next) openRoute(state, next);
};
