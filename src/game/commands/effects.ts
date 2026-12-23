import type { BilateralRelation, FactionId, GameState, MapZone, Resources, TensionLevel } from '../../types/game';
import type { ActionCost, Check } from '../rules';
import { canPay } from '../rules';
import type { CommandPreview } from '../session';
import { getTensionBetween } from '../state';

/** Small helpers shared by every order a faction can give. */

export const RESOURCE_LABELS: Record<keyof Resources, string> = {
  influencePoints: 'influence',
  economicOutput: 'economy',
  icebreakerCapacity: 'icebreakers',
  militaryReadiness: 'readiness',
  legitimacy: 'legitimacy',
};

const RESOURCE_KEYS = Object.keys(RESOURCE_LABELS) as (keyof Resources)[];

export const TENSION_ORDER: TensionLevel[] = ['cooperation', 'competition', 'confrontation', 'crisis', 'conflict'];

export const signed = (n: number): string => (n > 0 ? `+${n}` : `${n}`);

/** "+10 influence, -5 legitimacy". Empty when nothing changed. */
export const describeDelta = (delta: Partial<Resources>): string =>
  RESOURCE_KEYS.filter(key => delta[key]).map(key => `${signed(delta[key]!)} ${RESOURCE_LABELS[key]}`).join(', ');

/** "25 influence, 10 economy". */
export const describeCost = (cost: ActionCost): string => {
  const parts: string[] = [];
  if (cost.ip) parts.push(`${cost.ip} influence`);
  if (cost.eo) parts.push(`${cost.eo} economy`);
  if (cost.legitimacy) parts.push(`${cost.legitimacy} legitimacy`);
  return parts.join(', ');
};

/** What a cost takes out of the treasury, in the shape events carry. */
export const costDelta = (cost: ActionCost): Partial<Resources> => ({
  ...(cost.ip ? { influencePoints: -cost.ip } : {}),
  ...(cost.eo ? { economicOutput: -cost.eo } : {}),
  ...(cost.legitimacy ? { legitimacy: -cost.legitimacy } : {}),
});

export const mergeDelta = (...deltas: Partial<Resources>[]): Partial<Resources> => {
  const total: Partial<Resources> = {};
  for (const delta of deltas)
    for (const key of RESOURCE_KEYS) if (delta[key]) total[key] = (total[key] ?? 0) + delta[key]!;
  for (const key of RESOURCE_KEYS) if (total[key] === 0) delete total[key];
  return total;
};

/** Adds to a faction's resources, stopping at zero (and at 100 for percentages). Returns what really changed. */
export const adjust = (state: GameState, faction: FactionId, delta: Partial<Resources>): Partial<Resources> => {
  const res = state.factions[faction].resources;
  const applied: Partial<Resources> = {};
  for (const key of RESOURCE_KEYS) {
    const change = delta[key];
    if (!change) continue;
    const before = res[key];
    const percentage = key === 'legitimacy' || key === 'militaryReadiness';
    const top = percentage ? Math.max(100, before) : Infinity;
    res[key] = Math.max(0, Math.min(top, before + change));
    const real = Math.round((res[key] - before) * 10) / 10;
    if (real) applied[key] = real;
  }
  return applied;
};

export const shortName = (state: GameState, faction: FactionId): string => state.factions[faction].shortName;

export const relationOf = (state: GameState, a: FactionId, b: FactionId): BilateralRelation | undefined =>
  getTensionBetween(state, a, b);

/** Position on one scale from 0 (firm friends) to 500 (open conflict). */
export const tensionScore = (state: GameState, a: FactionId, b: FactionId): number => {
  const relation = relationOf(state, a, b);
  return relation ? TENSION_ORDER.indexOf(relation.tensionLevel) * 100 + relation.tensionValue : 0;
};

/** "+15 tension with Russia (now confrontation)". Call after the change. */
export const describeTension = (state: GameState, a: FactionId, b: FactionId, change: number): string =>
  `${signed(change)} tension with ${shortName(state, b)} (now ${relationOf(state, a, b)?.tensionLevel ?? 'none'})`;

export const isHostile = (relation: BilateralRelation | undefined): boolean =>
  !!relation && TENSION_ORDER.indexOf(relation.tensionLevel) >= 2;

export const garrisonOf = (zone: MapZone, faction: FactionId | null): number =>
  faction ? Math.round(zone.militaryPresence[faction] ?? 0) : 0;

export const addGarrison = (zone: MapZone, faction: FactionId, amount: number): void => {
  zone.militaryPresence[faction] = (zone.militaryPresence[faction] ?? 0) + amount;
};

export const refuse = (cost: ActionCost, reason: string): CommandPreview => ({ cost, ok: false, reason });

export const verdict = (cost: ActionCost, check: Check): CommandPreview =>
  check.ok ? { cost, ok: true } : { cost, ok: false, reason: check.reason };

/** Last step of every check: can the actor afford it? Reasons are worded for the player. */
export const affordable = (state: GameState, actor: FactionId, cost: ActionCost): CommandPreview =>
  verdict(cost, canPay(state, actor, cost));

export const sentence = (...parts: string[]): string => {
  const text = parts.filter(Boolean).join(', ');
  return text ? `${text[0].toUpperCase()}${text.slice(1)}.` : '';
};
