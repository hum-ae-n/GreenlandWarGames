// Which zones touch, how far apart they are and the way between them.
// Everything is worked out from the hex positions in the zone data, so a zone added there needs no edit here.
import { ZONES } from '../data/zones';
import type { HexCoord } from '../types/game';

const hexDistance = (a: HexCoord, b: HexCoord): number =>
  (Math.abs(a.q - b.q) + Math.abs(a.q + a.r - b.q - b.r) + Math.abs(a.r - b.r)) / 2;

const ZONE_IDS = Object.keys(ZONES);

const NEIGHBORS: ReadonlyMap<string, readonly string[]> = new Map(
  ZONE_IDS.map(id => [id, ZONE_IDS.filter(other => hexDistance(ZONES[id].hex, ZONES[other].hex) === 1)]),
);

/** For each start zone: every zone it can reach, with the distance and the zone it was reached from. */
const ROUTES: ReadonlyMap<string, ReadonlyMap<string, { steps: number; via: string | null }>> = new Map(
  ZONE_IDS.map(start => {
    const seen = new Map<string, { steps: number; via: string | null }>([[start, { steps: 0, via: null }]]);
    const queue = [start];
    for (let i = 0; i < queue.length; i++) {
      const here = queue[i];
      for (const next of NEIGHBORS.get(here)!) {
        if (seen.has(next)) continue;
        seen.set(next, { steps: seen.get(here)!.steps + 1, via: here });
        queue.push(next);
      }
    }
    return [start, seen];
  }),
);

/** Zones that touch this one. Empty for an unknown zone. */
export const neighborsOf = (zoneId: string): string[] => [...(NEIGHBORS.get(zoneId) ?? [])];

export const areAdjacent = (a: string, b: string): boolean => (NEIGHBORS.get(a) ?? []).includes(b);

/** Steps along neighbouring zones. 0 for the same zone, Infinity when there is no way. */
export const zoneDistance = (a: string, b: string): number => ROUTES.get(a)?.get(b)?.steps ?? Infinity;

/** Shortest way from a to b, both ends included. Empty when there is none. */
export const pathBetween = (a: string, b: string): string[] => {
  const routes = ROUTES.get(a);
  if (!routes?.has(b)) return [];
  const path: string[] = [];
  for (let at: string | null = b; at !== null; at = routes.get(at)!.via) path.unshift(at);
  return path;
};

/** Every zone within this many steps, nearest first, without the start zone. */
export const zonesWithin = (zoneId: string, steps: number): string[] =>
  [...(ROUTES.get(zoneId) ?? [])]
    .filter(([id, route]) => id !== zoneId && route.steps <= steps)
    .map(([id]) => id);
