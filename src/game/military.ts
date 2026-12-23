// Units, operations and the battle maths. What a faction may do with them is in operations.ts.
import type { FactionId, GameState, MapZone, MilitaryUnitState } from '../types/game';
import { rollCombatSurprise } from './drama';
import { random, randomInt } from './rng';

export type UnitType = 'surface_fleet' | 'submarine' | 'aircraft' | 'ground_forces' | 'icebreaker_combat' | 'missile_battery';

export type OperationType =
  | 'patrol'           // Show presence, train crews, expose submarines
  | 'blockade'         // Cut the owner's income from a zone
  | 'strike'           // Hit units and garrison from a distance
  | 'invasion'         // Take the zone
  | 'defense'          // Dig in
  | 'intercept'        // Fight enemy units and drive them off
  | 'evacuation'       // Bring units home
  | 'nuclear_alert';   // Last resort escalation

export interface MilitaryUnit {
  id: string;
  type: UnitType;
  owner: FactionId;
  location: string;      // Zone ID
  strength: number;      // 1-100, 0 when destroyed
  experience: number;    // 0-100, affects combat
  morale: number;        // 0-100
  status: 'ready' | 'deployed' | 'damaged' | 'destroyed';
  stealthed?: boolean;   // Submarines: a bonus on their next attack
  /** Has moved or fought since the last turn tick. */
  acted?: boolean;
  /** Dug in by a defence operation. Lost when the unit moves or attacks. */
  entrenched?: boolean;
}

declare module '../types/game' {
  interface MilitaryUnitState {
    acted?: boolean;
    entrenched?: boolean;
  }
}

export interface UnitSpec {
  name: string;
  icon: string;
  attack: number;
  defense: number;
  /** Steps along neighbouring zones the unit can go, or attack from. */
  mobility: number;
  /** Steps it can strike without moving. Only units that never move have one. */
  strikeRange?: number;
  costEO: number;
  costIP: number;
  naval: boolean;
  specialAbility: string;
}

export const UNIT_SPECS: Record<UnitType, UnitSpec> = {
  surface_fleet: {
    name: 'Surface Fleet', icon: '🚢', attack: 70, defense: 60, mobility: 3,
    costEO: 80, costIP: 20, naval: true, specialAbility: 'Can blockade and carry an invasion',
  },
  submarine: {
    name: 'Submarine', icon: '🦈', attack: 80, defense: 40, mobility: 4,
    costEO: 100, costIP: 30, naval: true, specialAbility: 'Hits harder while undetected',
  },
  aircraft: {
    name: 'Air Wing', icon: '✈️', attack: 85, defense: 30, mobility: 6,
    costEO: 60, costIP: 15, naval: false, specialAbility: 'Reaches almost anywhere',
  },
  ground_forces: {
    name: 'Ground Forces', icon: '🎖️', attack: 60, defense: 80, mobility: 2,
    costEO: 40, costIP: 10, naval: false, specialAbility: 'The only unit that can take a zone',
  },
  icebreaker_combat: {
    name: 'Armed Icebreaker', icon: '⛵', attack: 40, defense: 50, mobility: 2,
    costEO: 70, costIP: 15, naval: true, specialAbility: 'Fights at full strength in heavy ice',
  },
  missile_battery: {
    name: 'Missile Battery', icon: '🚀', attack: 95, defense: 20, mobility: 0, strikeRange: 3,
    costEO: 120, costIP: 40, naval: false, specialAbility: 'Strikes 3 zones away but cannot move',
  },
};

export const UNIT_TYPES = Object.keys(UNIT_SPECS) as UnitType[];

export interface OperationSpec {
  name: string;
  /** What it does, in one plain sentence. */
  description: string;
  /** Tension added with the target. Exactly this much is charged. */
  tensionCost: number;
  /** Tension added with every treaty partner of the target. */
  partnerTension: number;
  /** Exactly this much is charged. */
  legitimacyCost: number;
  /** At least one of these must take part. */
  requiredUnits: UnitType[];
  /** Units outside this list cannot take part. */
  allowedUnits: UnitType[];
  minUnits: number;
  riskLevel: 'low' | 'medium' | 'high' | 'extreme';
}

const MOBILE: UnitType[] = ['surface_fleet', 'submarine', 'aircraft', 'ground_forces', 'icebreaker_combat'];

export const OPERATION_SPECS: Record<OperationType, OperationSpec> = {
  invasion: {
    name: 'Invasion',
    description: 'Defeat the defenders and garrison and take the zone.',
    tensionCost: 60, partnerTension: 10, legitimacyCost: 15,
    requiredUnits: ['ground_forces'],
    allowedUnits: [...MOBILE, 'missile_battery'],
    minUnits: 2, riskLevel: 'extreme',
  },
  strike: {
    name: 'Precision Strike',
    description: 'Damage units and garrison from a distance. The zone keeps its owner.',
    tensionCost: 35, partnerTension: 5, legitimacyCost: 10,
    requiredUnits: ['aircraft', 'submarine', 'missile_battery'],
    allowedUnits: ['aircraft', 'submarine', 'missile_battery'],
    minUnits: 1, riskLevel: 'high',
  },
  blockade: {
    name: 'Maritime Blockade',
    description: 'Cut the owner\'s income from the zone for 2 turns.',
    tensionCost: 25, partnerTension: 0, legitimacyCost: 8,
    requiredUnits: ['surface_fleet', 'submarine'],
    allowedUnits: ['surface_fleet', 'submarine', 'icebreaker_combat'],
    minUnits: 1, riskLevel: 'medium',
  },
  intercept: {
    name: 'Intercept',
    description: 'Fight enemy units in the zone and drive them off. Breaks blockades.',
    tensionCost: 15, partnerTension: 0, legitimacyCost: 3,
    requiredUnits: ['aircraft', 'submarine', 'surface_fleet'],
    allowedUnits: MOBILE,
    minUnits: 1, riskLevel: 'medium',
  },
  patrol: {
    name: 'Scouting Patrol',
    description: 'Enter the zone, train the crews and expose foreign submarines there.',
    tensionCost: 5, partnerTension: 0, legitimacyCost: 0,
    requiredUnits: ['surface_fleet', 'submarine', 'aircraft', 'icebreaker_combat'],
    allowedUnits: ['surface_fleet', 'submarine', 'aircraft', 'icebreaker_combat'],
    minUnits: 1, riskLevel: 'low',
  },
  defense: {
    name: 'Dig In',
    description: 'Go to your zone and dig in: these units defend 30% better until they next act.',
    tensionCost: 0, partnerTension: 0, legitimacyCost: 0,
    requiredUnits: MOBILE.concat('missile_battery'),
    allowedUnits: MOBILE.concat('missile_battery'),
    minUnits: 1, riskLevel: 'low',
  },
  evacuation: {
    name: 'Withdrawal',
    description: 'Bring units home from any distance, even damaged ones. They regain 15 strength.',
    tensionCost: -5, partnerTension: 0, legitimacyCost: 0,
    requiredUnits: MOBILE, allowedUnits: MOBILE,
    minUnits: 1, riskLevel: 'low',
  },
  nuclear_alert: {
    name: 'Nuclear Alert',
    description: 'Raise nuclear readiness. The target lifts its blockades against you and loses 20 influence.',
    tensionCost: 100, partnerTension: 20, legitimacyCost: 30,
    requiredUnits: ['missile_battery', 'submarine'],
    allowedUnits: ['missile_battery', 'submarine'],
    minUnits: 1, riskLevel: 'extreme',
  },
};

export const OPERATION_TYPES = Object.keys(OPERATION_SPECS) as OperationType[];

/** Units weaker than this are damaged and cannot attack. */
export const DAMAGED_BELOW = 50;
/** A damaged unit is fit again from here. */
export const REPAIRED_AT = 60;
/** Defence power of one point of garrison (`zone.militaryPresence` of the owner). */
export const GARRISON_POWER = 10;

export const unitSpec = (unit: { type: string }): UnitSpec => UNIT_SPECS[unit.type as UnitType];
export const isAlive = (unit: { status: string }): boolean => unit.status !== 'destroyed';

export const garrisonOf = (zone: MapZone, owner: FactionId | null = zone.controller): number =>
  owner ? Math.max(0, Math.round(zone.militaryPresence[owner] ?? 0)) : 0;

const clampPercent = (n: number): number => Math.max(0, Math.min(100, Math.round(n)));

/** Changes a unit's strength and keeps strength and status whole and consistent. */
export const setStrength = (unit: MilitaryUnitState, strength: number): void => {
  unit.strength = clampPercent(strength);
  if (unit.strength === 0) {
    unit.status = 'destroyed';
    unit.entrenched = false;
  } else if (unit.strength < DAMAGED_BELOW) {
    unit.status = 'damaged';
  } else if (unit.status === 'damaged' && unit.strength >= REPAIRED_AT) {
    unit.status = 'ready';
  }
};

// ---------------------------------------------------------------- battle maths

export interface BattleSide {
  units: MilitaryUnitState[];
  /** National readiness, 0-100. */
  readiness: number;
  /** Garrison points that take part. Attackers have none. */
  garrison?: number;
}

export interface BattleSetup {
  attacker: BattleSide;
  defender: BattleSide;
  zone: MapZone;
}

/** Switches a single influence off, to measure what it is worth. */
type Without = 'garrison' | 'terrain' | 'condition' | 'readiness' | 'mix' | 'dugIn' | 'stealth' | 'ice' | 'defenders';

const condition = (unit: MilitaryUnitState, without?: Without): number =>
  without === 'condition'
    ? 1
    : (unit.strength / 100) * (0.5 + unit.morale / 200) * (1 + unit.experience / 200);

const readinessFactor = (side: BattleSide, without?: Without): number =>
  without === 'readiness' ? 1 : 0.9 + clampPercent(side.readiness) / 500;

/** Three or more different unit types work better together. */
const isCombined = (units: MilitaryUnitState[]): boolean => new Set(units.map(u => u.type)).size >= 3;

const inHeavyIce = (zone: MapZone): boolean => zone.iceMonths >= 10;

const terrainFactor = (zone: MapZone): number => (zone.type === 'territorial' ? 1.35 : 1.15);

const attackPower = ({ attacker, zone }: BattleSetup, without?: Without): number => {
  const sum = attacker.units.reduce((total, unit) => {
    let power = unitSpec(unit).attack * condition(unit, without);
    if (unit.stealthed && without !== 'stealth') power *= 1.2;
    if (inHeavyIce(zone) && unit.type === 'surface_fleet' && without !== 'ice') power *= 0.8;
    return total + power;
  }, 0);
  const mix = isCombined(attacker.units) && without !== 'mix' ? 1.15 : 1;
  return sum * mix * readinessFactor(attacker, without);
};

const defensePower = ({ defender, zone }: BattleSetup, without?: Without): number => {
  const units = without === 'defenders' ? [] : defender.units;
  const sum = units.reduce(
    (total, unit) =>
      total + unitSpec(unit).defense * condition(unit, without)
        * (unit.entrenched && without !== 'dugIn' ? 1.3 : 1),
    0,
  );
  const garrison = without === 'garrison' ? 0 : (defender.garrison ?? 0) * GARRISON_POWER;
  const terrain = without === 'terrain' ? 1 : terrainFactor(zone);
  return (sum + garrison) * terrain * readinessFactor(defender, without);
};

type SurpriseRoll = ReturnType<typeof rollCombatSurprise>;

/** How a surprise moves the two sides' power. `attackerSide` says who rolled it. */
const surpriseEffect = (surprise: SurpriseRoll, attackerSide: boolean): { attack: number; defense: number } => {
  if (!surprise) return { attack: 1, defense: 1 };
  const size = surprise.damageMultiplier ?? 1;
  if (attackerSide) {
    return { attack: size, defense: surprise.bonusEffect === 'mutual_damage' ? 0.9 : 1 };
  }
  // Defender surprises are stored as the damage defenders take: below 1 helps them, above 1 hurts them.
  return { attack: 1, defense: 2 - size };
};

/** Fog of war: each side's power is multiplied by something between these. */
const LUCK_MIN = 0.75;
const LUCK_SPAN = 0.5;

/** Chance that power `a` beats power `d` once each has had its luck. Exact, no sampling. */
const winChance = (a: number, d: number): number => {
  if (d <= 0) return 1;
  if (a <= 0) return 0;
  // P(a*U > d*V) with U and V uniform on the luck range: average over U of P(V < a*U/d).
  const steps = 60;
  let total = 0;
  for (let i = 0; i < steps; i++) {
    const u = LUCK_MIN + (LUCK_SPAN * (i + 0.5)) / steps;
    total += Math.max(0, Math.min(1, ((a * u) / d - LUCK_MIN) / LUCK_SPAN));
  }
  return total / steps;
};

interface SurpriseShare {
  attack: number;
  defense: number;
  share: number;
}

let surpriseTable: SurpriseShare[] | null = null;

/**
 * How often each pair of surprises comes up. Measured once from the real roll with a private generator,
 * so the shown odds stay true if the surprise list is ever changed.
 */
const surprises = (): SurpriseShare[] => {
  if (surpriseTable) return surpriseTable;
  const scratch = { rng: { seed: 7, cursor: 7, nextId: 1 } } as unknown as GameState;
  const measure = (attackerSide: boolean): SurpriseShare[] => {
    const rolls = 6000;
    const counts = new Map<string, SurpriseShare>();
    for (let i = 0; i < rolls; i++) {
      const effect = surpriseEffect(rollCombatSurprise(scratch, attackerSide), attackerSide);
      const key = `${effect.attack}/${effect.defense}`;
      const entry = counts.get(key) ?? { ...effect, share: 0 };
      entry.share += 1 / rolls;
      counts.set(key, entry);
    }
    return [...counts.values()];
  };
  const defenders = measure(false);
  surpriseTable = measure(true).flatMap(a =>
    defenders.map(d => ({ attack: a.attack * d.attack, defense: a.defense * d.defense, share: a.share * d.share })),
  );
  return surpriseTable;
};

const chanceToWin = (setup: BattleSetup, without?: Without): number => {
  const attack = attackPower(setup, without);
  const defense = defensePower(setup, without);
  if (attack <= 0) return 0;
  return 100 * surprises().reduce((sum, s) => sum + s.share * winChance(attack * s.attack, defense * s.defense), 0);
};

export interface Odds {
  /** Attacker's win chance, a whole number from 0 to 100. */
  odds: number;
  /** Two to four plain reasons, biggest first, e.g. "Defenders dug in: -15". */
  factors: string[];
}

/** A pure estimate. Never moves the match's random sequence. */
export const estimateBattle = (setup: BattleSetup): Odds => {
  const { attacker, defender, zone } = setup;
  const exact = chanceToWin(setup);
  const label = (name: string, without: Without, present: boolean): { text: string; size: number } | null => {
    if (!present) return null;
    const change = Math.round(exact - chanceToWin(setup, without));
    return change === 0 ? null : { text: `${name}: ${change > 0 ? '+' : ''}${change}`, size: Math.abs(change) };
  };
  const garrison = defender.garrison ?? 0;
  const count = defender.units.length;
  const reasons = [
    label(`Garrison of ${garrison}`, 'garrison', garrison > 0),
    label(count === 1 ? `${unitSpec(defender.units[0]).name} defending` : `${count} units defending`, 'defenders', count > 0),
    label('Defenders dug in', 'dugIn', defender.units.some(u => u.entrenched)),
    label(zone.type === 'territorial' ? 'Home ground' : 'Defenders hold the zone', 'terrain', count > 0 || garrison > 0),
    label('Strength, morale and experience', 'condition', true),
    label('National readiness', 'readiness', true),
    label('Combined arms', 'mix', isCombined(attacker.units)),
    label('Undetected submarine', 'stealth', attacker.units.some(u => u.stealthed)),
    label('Fleet slowed by heavy ice', 'ice', inHeavyIce(zone) && attacker.units.some(u => u.type === 'surface_fleet')),
  ]
    .filter((r): r is { text: string; size: number } => r !== null)
    .sort((a, b) => b.size - a.size)
    .slice(0, 3)
    .map(r => r.text);
  const strength = Math.round(attackPower(setup));
  const resistance = Math.round(defensePower(setup));
  const factors = [`Your power ${strength} against ${resistance}`, ...reasons];
  if (factors.length < 2) factors.push(resistance === 0 ? 'Nobody is defending' : 'Nothing else tips the scale');
  return { odds: Math.max(0, Math.min(100, Math.round(exact))), factors };
};

export interface BattleSurprise {
  title: string;
  description: string;
  /** True when it helped the attacker. */
  isPositive: boolean;
}

export interface BattleResult {
  success: boolean;
  /** Strength lost per unit, attackers first. Whole numbers. */
  damage: { unit: MilitaryUnitState; amount: number }[];
  garrisonLoss: number;
  surprise?: BattleSurprise;
}

/** Side-neutral wording: the same event is read by the winner and by the loser. */
const SURPRISE_TEXT: Record<string, { title: string; description: string }> = {
  critical_hit: { title: 'Critical hit', description: 'The attackers knocked out the enemy command post in the opening minutes.' },
  critical_miss: { title: 'Friendly fire', description: 'In the confusion the attackers fired on their own side.' },
  ambush: { title: 'Perfect ambush', description: 'The attackers caught the defenders completely off guard.' },
  weather_chaos: { title: 'Arctic storm', description: 'A sudden blizzard swallowed the battlefield and hurt both sides.' },
  heroic_stand: { title: 'Heroic stand', description: 'The defenders held a line nobody expected to hold.' },
  reinforcements: { title: 'Reinforcements arrive', description: 'Fresh forces reached the defenders in the middle of the fight.' },
  equipment_failure: { title: 'Equipment failure', description: 'The defenders\' systems froze at the worst moment.' },
};

/** Fights one battle with the match's own random sequence. Changes nothing but that sequence. */
export const fightBattle = (state: GameState, setup: BattleSetup): BattleResult => {
  const fromAttacker = rollCombatSurprise(state, true);
  const fromDefender = rollCombatSurprise(state, false);
  const a = surpriseEffect(fromAttacker, true);
  const d = surpriseEffect(fromDefender, false);

  const luck = (): number => LUCK_MIN + LUCK_SPAN * random(state);
  const attack = attackPower(setup) * a.attack * d.attack * luck();
  const defense = defensePower(setup) * a.defense * d.defense * luck();
  const success = attack > defense || defense <= 0;
  const ratio = Math.min(2, success ? attack / Math.max(1, defense) : defense / Math.max(1, attack));

  const loss = (won: boolean): number =>
    won ? randomInt(state, 8, 22) / Math.max(1, ratio) : randomInt(state, 22, 42) * (0.75 + ratio / 4);
  const opposed = setup.defender.units.length > 0 || (setup.defender.garrison ?? 0) > 0;

  const damage = [
    ...setup.attacker.units.map(unit => {
      // Missiles are fired from far away, so nothing shoots back at them.
      const safe = !opposed || unit.type === 'missile_battery';
      const extra = fromAttacker?.bonusEffect === 'self_damage' ? 1.4 : 1;
      return { unit, amount: safe ? 0 : Math.round(loss(success) * extra) };
    }),
    ...setup.defender.units.map(unit => ({ unit, amount: Math.round(loss(!success)) })),
  ]
    .map(({ unit, amount }) => ({ unit, amount: Math.min(unit.strength, amount) }))
    .filter(entry => entry.amount > 0);

  const garrison = setup.defender.garrison ?? 0;
  const garrisonLoss = Math.min(garrison, success ? randomInt(state, 3, 6) : randomInt(state, 0, 2));

  const main = fromAttacker ?? fromDefender;
  const text = main && (SURPRISE_TEXT[main.type] ?? { title: main.title, description: main.description });
  const effect = fromAttacker ? a : d;
  return {
    success,
    damage,
    garrisonLoss,
    surprise: main && text ? { ...text, isPositive: effect.attack / effect.defense > 1 } : undefined,
  };
};

// ---------------------------------------------------------------- starting forces

const STARTING_FORCES: Partial<Record<FactionId, [UnitType, string][]>> = {
  usa: [
    ['surface_fleet', 'alaska'], ['surface_fleet', 'bering_us'], ['submarine', 'beaufort_us'],
    ['aircraft', 'alaska'], ['ground_forces', 'alaska'],
  ],
  russia: [
    ['surface_fleet', 'murmansk'], ['surface_fleet', 'nsr_west'], ['submarine', 'kara'], ['submarine', 'laptev'],
    ['icebreaker_combat', 'nsr_east'], ['icebreaker_combat', 'east_siberian'], ['aircraft', 'murmansk'],
    ['ground_forces', 'murmansk'], ['missile_battery', 'kara'],
  ],
  china: [['surface_fleet', 'high_arctic_east'], ['icebreaker_combat', 'lomonosov_ridge']],
  canada: [['surface_fleet', 'nwp_west'], ['icebreaker_combat', 'canadian_archipelago'], ['aircraft', 'nwp_east']],
  norway: [['surface_fleet', 'barents_no'], ['submarine', 'norwegian_sea'], ['aircraft', 'svalbard']],
  denmark: [['surface_fleet', 'greenland_south'], ['aircraft', 'greenland_north']],
  eu: [
    ['surface_fleet', 'barents_no'], ['submarine', 'norwegian_sea'], ['aircraft', 'svalbard'],
    ['icebreaker_combat', 'high_arctic_west'],
  ],
};

/** Same seed, same crews. */
export const generateStartingUnits = (state: GameState, faction: FactionId): MilitaryUnit[] =>
  (STARTING_FORCES[faction] ?? []).map(([type, location], index) => ({
    id: `${faction}_unit_${index}`,
    type,
    owner: faction,
    location,
    strength: 100,
    experience: randomInt(state, 20, 50),
    morale: randomInt(state, 70, 100),
    status: 'ready' as const,
    stealthed: type === 'submarine',
  }));
