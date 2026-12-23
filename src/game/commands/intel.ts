import type { FactionId, GameState, MilitaryUnitState } from '../../types/game';
import { neighborsOf } from '../adjacency';
import { UNIT_SPECS } from '../military';
import type { UnitType } from '../military';
import { intentReport } from '../rivalMind';
import { garrisonOf, isHostile, relationOf, shortName, tensionScore } from './effects';

/** Turns the real state of the match into short intelligence reports. */

const alive = (unit: MilitaryUnitState): boolean => unit.status !== 'destroyed' && unit.strength > 0;

const roughStrength = (strength: number): string =>
  strength >= 80 ? 'full strength' : strength >= 50 ? 'worn' : 'badly damaged';

const unitName = (unit: MilitaryUnitState): string => UNIT_SPECS[unit.type as UnitType]?.name ?? unit.type;

/**
 * What a report says about the next step. A rival that has settled on a move is reported with exactly that move.
 * Only for powers that never show one is it a guess, read from where their forces stand and what they can afford.
 */
export const nextStep = (state: GameState, faction: FactionId, onThem = true): string =>
  intentReport(state, faction, onThem) ?? likelyIntention(state, faction);

const likelyIntention = (state: GameState, faction: FactionId): string => {
  const name = shortName(state, faction);
  const res = state.factions[faction].resources;
  const fighters = state.militaryUnits.filter(u => u.owner === faction && alive(u) && u.strength >= 50);

  let threat: { zoneId: string; count: number; score: number } | null = null;
  for (const zone of Object.values(state.zones)) {
    const owner = zone.controller;
    if (!owner || owner === faction || !isHostile(relationOf(state, faction, owner))) continue;
    const near = new Set([zone.id, ...neighborsOf(zone.id)]);
    const count = fighters.filter(u => near.has(u.location)).length;
    const score = tensionScore(state, faction, owner) + count * 40;
    if (count >= 2 && (!threat || score > threat.score)) threat = { zoneId: zone.id, count, score };
  }
  if (threat)
    return `Likely intention: pressure on ${state.zones[threat.zoneId].name}, with ${threat.count} units in reach.`;

  if (res.influencePoints >= 25) {
    const open = Object.values(state.zones).find(zone => !zone.controller && (
      neighborsOf(zone.id).some(id => state.zones[id]?.controller === faction) ||
      fighters.some(u => u.location === zone.id)
    ));
    if (open) return `Likely intention: ${name} can afford a claim on ${open.name} and is within reach.`;
  }
  if (res.economicOutput < 40) return `Likely intention: ${name} is short of money and will rebuild first.`;
  if (res.legitimacy < 35) return `Likely intention: ${name} needs to repair its standing before a big move.`;
  return `Likely intention: ${name} is holding its positions.`;
};

const resourcesLine = (state: GameState, faction: FactionId): string => {
  const res = state.factions[faction].resources;
  return `${shortName(state, faction)} holds ${Math.round(res.influencePoints)} influence, ` +
    `${Math.round(res.economicOutput)} economy, ${Math.round(res.legitimacy)} legitimacy and ` +
    `${Math.round(res.militaryReadiness)} readiness.`;
};

export const zoneIntel = (state: GameState, actor: FactionId, zoneId: string): string[] => {
  const zone = state.zones[zoneId];
  const units = state.militaryUnits.filter(u => u.location === zoneId && u.owner !== actor && alive(u));
  const lines = units.length === 0
    ? [`No foreign units in ${zone.name}.`]
    : units.map(u => `${shortName(state, u.owner)} ${unitName(u)}, ${roughStrength(u.strength)}.`);
  if (zone.controller) {
    lines.push(`Garrison: ${garrisonOf(zone, zone.controller)}.`);
    lines.push(resourcesLine(state, zone.controller));
    lines.push(nextStep(state, zone.controller));
  } else {
    const owners = [...new Set(units.map(u => u.owner))];
    lines.push(owners.length ? nextStep(state, owners[0], false) : 'Nobody is close to a claim from inside the zone.');
  }
  return lines;
};

export const factionIntel = (state: GameState, target: FactionId): string[] => {
  const units = state.militaryUnits.filter(u => u.owner === target && alive(u));
  const damaged = units.filter(u => u.strength < 50).length;
  const byZone = new Map<string, number>();
  units.forEach(u => byZone.set(u.location, (byZone.get(u.location) ?? 0) + 1));
  const strongest = [...byZone].sort((a, b) => b[1] - a[1]).slice(0, 2)
    .map(([id, count]) => `${state.zones[id]?.name ?? id} (${count})`);
  const lines = [resourcesLine(state, target)];
  lines.push(units.length
    ? `${units.length} units, ${damaged} badly damaged. Largest groups: ${strongest.join(', ')}.`
    : 'It has no units in the Arctic.');
  const enemies = state.relations
    .filter(r => r.factions.includes(target) && isHostile(r))
    .map(r => shortName(state, r.factions[0] === target ? r.factions[1] : r.factions[0]));
  lines.push(enemies.length ? `Hostile relations with ${enemies.join(', ')}.` : 'It has no hostile relations.');
  lines.push(nextStep(state, target));
  return lines;
};
