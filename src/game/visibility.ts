// What one power can know about the forces in a zone. The rules and the rivals use the true values;
// everything shown to the player goes through here.
import type { FactionId, GameState, MilitaryUnitState } from '../types/game';
import { neighborsOf } from './adjacency';
import { garrisonOf, isAlive } from './military';
import { seesAll } from './modifiers';
import { covers } from './orbit';

export interface KnownForces {
  /** False when the numbers are an estimate. */
  exact: boolean;
  garrison: [min: number, max: number];
  units: [min: number, max: number];
  /** Units the viewer can really see. Empty when not exact. */
  seen: MilitaryUnitState[];
}

/** An intelligence report on this zone from this turn or the last. */
const hasReport = (state: GameState, viewer: FactionId, zoneId: string): boolean => {
  const log = state.log ?? [];
  for (let i = log.length - 1; i >= 0 && log[i].turn >= state.turn - 1; i--) {
    const evt = log[i];
    if (evt.kind === 'intel' && evt.zoneId === zoneId && evt.actor === viewer) return true;
  }
  return false;
};

/** Own zone, next to one, a unit there, satellites above, or an intelligence report from this turn or the last. Everything under open skies. */
export const canSee = (state: GameState, viewer: FactionId, zoneId: string): boolean =>
  seesAll(state)
  || state.zones[zoneId]?.controller === viewer
  || neighborsOf(zoneId).some(id => state.zones[id]?.controller === viewer)
  || state.militaryUnits.some(u => u.owner === viewer && u.location === zoneId && isAlive(u))
  || covers(state, viewer, zoneId)
  || hasReport(state, viewer, zoneId);

// ---------------------------------------------------------------- estimates
//
// An estimate is a fixed step on a scale that starts at a different point in every zone of every match.
// The true value can sit anywhere in its step, and asking again gives the same answer until it leaves the step.

const GARRISON_STEP = 7;
const UNIT_STEP = 3;
/** Steps of resistance grow with its size: each is this many times wider than the one below. */
const POWER_STEP = 1.6;
const POWER_BASE = 90;
/** About what one good unit adds. */
const POWER_FLOOR = 75;

/** A repeatable whole number for one zone in one match. Says nothing about what is in the zone. */
const saltOf = (state: GameState, zoneId: string, subject: string): number => {
  let h = (state.rng?.seed ?? 1) ^ 0x9e3779b9;
  for (const ch of `${subject}:${zoneId}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  h = Math.imul(h ^ (h >>> 15), 2246822519);
  return (h ^ (h >>> 13)) >>> 0;
};

const stepAround = (value: number, width: number, shift: number): [number, number] => {
  const low = Math.floor((value + shift) / width) * width - shift;
  return [Math.max(0, low), low + width - 1];
};

/** What the viewer knows of the garrison and the foreign units in a zone. The ranges always contain the truth. */
export const knownForces = (state: GameState, viewer: FactionId, zoneId: string): KnownForces => {
  const zone = state.zones[zoneId];
  const units = state.militaryUnits.filter(u => u.location === zoneId && u.owner !== viewer && isAlive(u));
  const garrison = zone ? garrisonOf(zone) : 0;
  if (canSee(state, viewer, zoneId)) {
    return { exact: true, garrison: [garrison, garrison], units: [units.length, units.length], seen: units };
  }
  return {
    exact: false,
    // Everyone knows that a zone nobody holds has no garrison.
    garrison: zone?.controller ? stepAround(garrison, GARRISON_STEP, saltOf(state, zoneId, 'garrison') % 4) : [0, 0],
    units: stepAround(units.length, UNIT_STEP, saltOf(state, zoneId, 'units') % 2),
    seen: [],
  };
};

/**
 * The step that holds this resistance: the lowest and highest power the defenders may have.
 * The bottom step runs from nothing to at least one good unit, so an undefended zone does not show itself.
 */
export const estimatePower = (state: GameState, zoneId: string, subject: string, power: number): [number, number] => {
  const shift = (saltOf(state, zoneId, subject) % 1000) / 1000;
  const edge = (n: number): number => POWER_BASE * POWER_STEP ** (n - shift) - POWER_BASE;
  const step = Math.floor(Math.log((power + POWER_BASE) / POWER_BASE) / Math.log(POWER_STEP) + shift);
  const low = edge(step) < POWER_FLOOR ? 0 : edge(step);
  let above = step + 1;
  while (edge(above) < POWER_FLOOR) above++;
  return [Math.min(power, low), Math.max(power, edge(above))];
};
