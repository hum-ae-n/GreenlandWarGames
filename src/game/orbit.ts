// What hangs over the Arctic: whose satellites, which zones they cover, and what that is worth. Only reads the match.
// The orders are in space.ts. Every orbit that covers the Arctic crosses at the Pole, so coverage begins there and grows outwards.
import type { FactionId, GameState } from '../types/game';
import { zoneDistance } from './adjacency';

export const SPACE = {
  /** The first turn on which anybody can launch. */
  fromTurn: 3,
  /**
   * Launches build on each other. `reach` is how many zones from the Pole the satellites cover, `points` what this launch adds.
   * Nothing is lost by coming second: every power has a sky of its own.
   */
  tiers: [
    { name: 'Test batch', cost: 60, reach: 1, points: 8 },
    { name: 'Polar shell', cost: 110, reach: 2, points: 10 },
    { name: 'Arctic network', cost: 170, reach: 3, points: 14 },
    { name: 'Megaconstellation', cost: 240, reach: 4, points: 18 },
  ],
  /** After the last tier: satellites nobody needs, for money nobody can store. Each one is dearer. */
  spare: { cost: 260, dearer: 20, most: 3, points: 8 },
  /** Full turns between two launches. */
  rest: 1,
  /** From tier 2: % more power in battles under one's own satellites, and the share of the usual risk that a covert order is exposed. */
  aim: { tier: 2, power: 10, exposure: 0.5 },
  /** From tier 3: % more from extraction and tolls in covered zones. */
  route: { tier: 3, yield: 15 },
  /** On tier 4 a jam lasts this many turns after the one it began on. */
  sturdy: { tier: 4, turns: 1 },
  jam: { ip: 20, eo: 20, turns: 3, tension: 10 },
  offer: { ip: 20, eo: 30, tension: -12, legitimacy: 1, points: 5, treaty: 15 },
  /** What each programme is good at. */
  own: { usa: { launch: 0.85 }, russia: { jam: 0.5 }, china: { rest: 0 }, eu: { offer: 0.5 } },
} as const;

/** Countries that have no satellites of their own up there and can be won as customers. */
export const CLIENTS: readonly FactionId[] = ['norway', 'denmark', 'canada'];

/** What the satellites are called in a sentence. */
export const SATELLITES: Partial<Record<FactionId, string>> = { usa: 'Starlink', russia: 'Rassvet', china: 'Guowang', eu: 'IRIS²' };

export interface Programme {
  /** 0 to 4. */
  tier: number;
  /** Batches launched after the last tier. */
  spares: number;
  lastLaunch?: number;
  /** No launch before this turn. */
  groundedUntil?: number;
}

/** A jammer blinds the satellites of one power over a zone and everything that touches it. */
export interface Jam {
  by: FactionId;
  on: FactionId;
  zoneId: string;
  /** The last turn of it. */
  untilTurn: number;
}

export interface SpaceState {
  programmes: Partial<Record<FactionId, Programme>>;
  jams: Jam[];
  /** Whose satellites a country uses. */
  clients: Partial<Record<FactionId, { by: FactionId; since: number }>>;
}

declare module '../types/game' {
  interface GameState {
    /** Missing before the first launch or jam, and in older saves. */
    space?: SpaceState;
  }
}

const NOTHING: Programme = { tier: 0, spares: 0 };

export const programmeOf = (state: GameState, faction: FactionId): Programme => state.space?.programmes[faction] ?? NOTHING;

export const tierOf = (state: GameState, faction: FactionId): number => programmeOf(state, faction).tier;

export const reachOfTier = (tier: number): number => (tier > 0 ? SPACE.tiers[Math.min(tier, SPACE.tiers.length) - 1].reach : -1);

/** Under the satellites of this power, whether somebody jams them or not. */
export const isUnder = (state: GameState, faction: FactionId, zoneId: string): boolean =>
  zoneDistance('north_pole', zoneId) <= reachOfTier(tierOf(state, faction));

export const jamsOn = (state: GameState, faction: FactionId): Jam[] =>
  (state.space?.jams ?? []).filter(j => j.on === faction && j.untilTurn >= state.turn);

export const jamOver = (state: GameState, faction: FactionId, zoneId: string): Jam | undefined =>
  jamsOn(state, faction).find(j => zoneDistance(j.zoneId, zoneId) <= 1);

/** The satellites of this power work over this zone now. */
export const covers = (state: GameState, faction: FactionId, zoneId: string): boolean =>
  tierOf(state, faction) > 0 && isUnder(state, faction, zoneId) && !jamOver(state, faction, zoneId);

/** % more power in a battle here. */
export const skyPower = (state: GameState, faction: FactionId, zoneId: string): number =>
  (tierOf(state, faction) >= SPACE.aim.tier && covers(state, faction, zoneId) ? SPACE.aim.power : 0);

/** What extraction and tolls in this zone are multiplied by. */
export const skyYield = (state: GameState, faction: FactionId, zoneId: string): number =>
  (tierOf(state, faction) >= SPACE.route.tier && covers(state, faction, zoneId) ? 1 + SPACE.route.yield / 100 : 1);

/** Chance in percent that a covert order is found out, from the usual one. */
export const exposureOf = (state: GameState, faction: FactionId, usual: number): number =>
  Math.round(usual * (tierOf(state, faction) >= SPACE.aim.tier ? SPACE.aim.exposure : 1));

const zonesHeldBy = (state: GameState, faction: FactionId): string[] =>
  Object.keys(state.zones).filter(id => state.zones[id].controller === faction);

/** The customer gets a signal: at least one of its zones is covered now. */
export const serves = (state: GameState, by: FactionId, client: FactionId): boolean =>
  zonesHeldBy(state, client).some(id => covers(state, by, id));

export const providerOf = (state: GameState, client: FactionId): FactionId | undefined => state.space?.clients[client]?.by;

export const clientsOf = (state: GameState, faction: FactionId): FactionId[] =>
  CLIENTS.filter(client => providerOf(state, client) === faction);

/** Points on the odds of a treaty with one's own customer. */
export const signalPoints = (state: GameState, proposer: FactionId, target: FactionId): number =>
  (providerOf(state, target) === proposer ? SPACE.offer.treaty : 0);

/** Legitimacy a turn from customers who can hear something. */
export const signalStanding = (state: GameState, faction: FactionId): number =>
  clientsOf(state, faction).filter(client => serves(state, faction, client)).length * SPACE.offer.legitimacy;

export const spacePoints = (state: GameState, faction: FactionId): number => {
  const { tier, spares } = programmeOf(state, faction);
  return SPACE.tiers.slice(0, tier).reduce((sum, t) => sum + t.points, 0) + spares * SPACE.spare.points
    + clientsOf(state, faction).length * SPACE.offer.points;
};
