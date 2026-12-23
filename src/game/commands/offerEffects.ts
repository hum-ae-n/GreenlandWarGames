// What an offer can do. Every effect is plain data, so the card, the save file and the result all read the same thing.
import type { FactionId, GameState, MilitaryUnitState, Resources } from '../../types/game';
import { tensionPercent, tensionStep } from '../drama';
import { emit } from '../events';
import { garrisonOf, isAlive, setStrength, UNIT_SPECS } from '../military';
import type { UnitType } from '../military';
import { applyDecision } from '../reputation';
import type { DecisionType } from '../reputation';
import { chance, nextId } from '../rng';
import { addResources, getTensionBetween, updateTension } from '../state';
import { callOff, planOf } from '../threats';
import { addGarrison, deltaParts, joinList, shortName, signed } from './effects';
import { zoneIntel } from './intel';
import { addProject, PORT } from './projects';

type Deposits = { oil?: number; gas?: number; minerals?: number; shipping?: number };

export type OfferEffect =
  | { kind: 'gain'; delta: Partial<Resources>; who?: FactionId }
  /** In stored tension points, like updateTension. Shown on the 0 to 100 scale. */
  | { kind: 'tension'; with: FactionId; change: number }
  | { kind: 'garrison'; zoneId: string; change: number }
  | { kind: 'field'; zoneId: string; add: Deposits }
  | { kind: 'repair'; amount: number; unitId?: string }
  | { kind: 'harm'; amount: number; unitId: string }
  | { kind: 'unit'; unitType: UnitType; zoneId: string; strength: number }
  | { kind: 'treaty'; with: FactionId; name: string }
  | { kind: 'income'; name: string; turns: number }
  | { kind: 'intel'; zoneId: string }
  | { kind: 'standing'; decision: DecisionType; scale: number; text: string }
  | { kind: 'stand_down'; by: FactionId }
  | { kind: 'gamble'; chance: number; win: OfferEffect[]; lose: OfferEffect[] };

const RICHNESS_CAP = 10;
const GARRISON_CAP = 30;

const unitById = (state: GameState, id: string): MilitaryUnitState | undefined =>
  state.militaryUnits.find(u => u.id === id && isAlive(u));

const unitName = (unit: { type: string }): string => UNIT_SPECS[unit.type as UnitType].name;

const depositList = (add: Deposits): string =>
  (Object.entries(add) as [string, number][]).map(([kind, amount]) => `+${amount} ${kind}`).join(', ');

/** One effect as a few plain words with its number. */
const describeEffect = (state: GameState, effect: OfferEffect): string => {
  switch (effect.kind) {
    case 'gain': {
      const parts = deltaParts(effect.delta);
      if (!effect.who) return parts.join(', ');
      // Spelled out, so that nobody reads another power's loss as their own.
      const named = (sign: string): string => joinList(parts.filter(p => p.startsWith(sign)).map(p => p.slice(1)));
      const [up, down] = [named('+'), named('-')];
      return `${shortName(state, effect.who)} ${joinList([up && `gains ${up}`, down && `loses ${down}`].filter(Boolean))}`;
    }
    case 'tension':
      return `${signed(tensionStep(effect.change))} tension with ${shortName(state, effect.with)}`;
    case 'garrison':
      return `${signed(effect.change)} garrison in ${state.zones[effect.zoneId].name}`;
    case 'field':
      return `${depositList(effect.add)} in ${state.zones[effect.zoneId].name} for good`;
    case 'repair': {
      const unit = effect.unitId ? unitById(state, effect.unitId) : undefined;
      return unit ? `their ${unitName(unit)} is repaired by ${effect.amount}` : `your units are repaired by ${effect.amount}`;
    }
    case 'harm': {
      const unit = unitById(state, effect.unitId);
      return `their ${unit ? unitName(unit) : 'unit'} loses ${effect.amount} strength`;
    }
    case 'unit':
      return `a new ${UNIT_SPECS[effect.unitType].name} at ${effect.strength}% strength in ${state.zones[effect.zoneId].name}`;
    case 'treaty':
      return `${shortName(state, effect.with)} signs the ${effect.name}`;
    case 'income':
      return `+${PORT.perTurn} economy a turn for ${effect.turns} turns`;
    case 'intel':
      return `a report on ${state.zones[effect.zoneId].name}`;
    case 'standing':
      return effect.text;
    case 'stand_down':
      return `${shortName(state, effect.by)} calls off its attack`;
    case 'gamble':
      return `${effect.chance}% chance: ${describeEffects(state, effect.win)}. If not: ${describeEffects(state, effect.lose)}`;
  }
};

export const describeEffects = (state: GameState, effects: OfferEffect[]): string =>
  effects.map(e => describeEffect(state, e)).join(', ');

/** True when the effect costs the player something: money, standing, tension or a risk of those. */
export const hurts = (effect: OfferEffect): boolean => {
  switch (effect.kind) {
    case 'gain': return !effect.who && Object.values(effect.delta).some(n => n < 0);
    case 'tension': return effect.change > 0;
    case 'gamble': return effect.lose.some(hurts);
    default: return false;
  }
};

/** Why the effect can no longer happen, or null when it can. */
export const effectProblem = (state: GameState, effect: OfferEffect): string | null => {
  const me = state.playerFaction;
  switch (effect.kind) {
    case 'harm':
      return unitById(state, effect.unitId) ? null : 'The ship is gone.';
    case 'repair':
      return !effect.unitId || unitById(state, effect.unitId) ? null : 'The ship is gone.';
    case 'field':
    case 'unit':
      return state.zones[effect.zoneId].controller === me ? null : `You no longer hold ${state.zones[effect.zoneId].name}.`;
    case 'garrison': {
      const zone = state.zones[effect.zoneId];
      if (!zone.controller) return `Nobody holds ${zone.name} now.`;
      if (effect.change > 0 && zone.controller !== me) return `You no longer hold ${zone.name}.`;
      if (effect.change > 0 && garrisonOf(zone) >= GARRISON_CAP) return `The garrison is at its limit of ${GARRISON_CAP}.`;
      return effect.change < 0 && garrisonOf(zone) === 0 ? 'There is no garrison left there.' : null;
    }
    case 'treaty': {
      const relation = getTensionBetween(state, me, effect.with);
      if (!relation || relation.tensionLevel === 'crisis' || relation.tensionLevel === 'conflict')
        return `${shortName(state, effect.with)} will not sign anything with you now.`;
      return relation.treaties.includes(effect.name) ? 'That treaty is already signed.' : null;
    }
    case 'stand_down':
      return planOf(state, effect.by) ? null : `${shortName(state, effect.by)} has no attack to call off.`;
    case 'gamble':
      return [...effect.win, ...effect.lose].map(e => effectProblem(state, e)).find(p => p !== null) ?? null;
    default:
      return null;
  }
};

const gain = (state: GameState, faction: FactionId, delta: Partial<Resources>): string => {
  const before = { ...state.factions[faction].resources };
  addResources(state, faction, delta);
  const after = state.factions[faction].resources;
  const real = Object.fromEntries((Object.keys(delta) as (keyof Resources)[]).map(k => [k, after[k] - before[k]]));
  return deltaParts(real).join(', ');
};

/** Mutates. Carries one effect out and says what really changed, which can be less than promised at a limit. */
const applyEffect = (state: GameState, effect: OfferEffect): string => {
  const me = state.playerFaction;
  switch (effect.kind) {
    case 'gain': {
      const text = gain(state, effect.who ?? me, effect.delta);
      return effect.who ? `${shortName(state, effect.who)} ${text || 'is unmoved'}` : text;
    }
    case 'tension': {
      updateTension(state, me, effect.with, effect.change);
      const relation = getTensionBetween(state, me, effect.with)!;
      return `tension with ${shortName(state, effect.with)} is now ${tensionPercent(relation.tensionLevel, relation.tensionValue)} of 100`;
    }
    case 'garrison': {
      const zone = state.zones[effect.zoneId];
      const before = garrisonOf(zone);
      const after = Math.max(0, Math.min(GARRISON_CAP, before + effect.change));
      addGarrison(zone, zone.controller!, after - before);
      return `the garrison in ${zone.name} is now ${after}`;
    }
    case 'field': {
      const { name, resources } = state.zones[effect.zoneId];
      const real: Deposits = {};
      (Object.keys(effect.add) as (keyof Deposits)[]).forEach(kind => {
        const added = Math.max(0, Math.min(effect.add[kind]!, RICHNESS_CAP - resources[kind]));
        resources[kind] += added;
        if (added) real[kind] = added;
      });
      return Object.keys(real).length > 0 ? `${depositList(real)} in ${name}` : '';
    }
    case 'repair': {
      const units = state.militaryUnits.filter(u => isAlive(u) && (effect.unitId ? u.id === effect.unitId : u.owner === me));
      units.forEach(u => setStrength(u, u.strength + effect.amount));
      return effect.unitId ? 'their ship is patched up' : 'your units are repaired';
    }
    case 'harm': {
      const unit = unitById(state, effect.unitId)!;
      setStrength(unit, unit.strength - effect.amount);
      return isAlive(unit) ? `their ${unitName(unit)} is down to ${unit.strength}%` : `their ${unitName(unit)} is lost`;
    }
    case 'unit':
      state.militaryUnits.push({
        id: nextId(state, `${me}_built`), type: effect.unitType, owner: me, location: effect.zoneId,
        strength: effect.strength, experience: 10, morale: 70, status: 'deployed', acted: true,
        stealthed: effect.unitType === 'submarine',
      });
      return `a new ${UNIT_SPECS[effect.unitType].name} joins you in ${state.zones[effect.zoneId].name}`;
    case 'treaty':
      getTensionBetween(state, me, effect.with)!.treaties.push(effect.name);
      if (state.playerReputation) applyDecision(state.playerReputation, 'treaty_signed', 0.5);
      return `${shortName(state, effect.with)} signs the ${effect.name}`;
    case 'income':
      addProject(state, { kind: 'port', name: effect.name, owner: me, turnsLeft: effect.turns });
      return `+${PORT.perTurn} economy a turn for ${effect.turns} turns`;
    case 'intel':
      emit(state, {
        kind: 'intel', actor: me, zoneId: effect.zoneId, importance: 2,
        target: state.zones[effect.zoneId].controller ?? undefined,
        title: `Intelligence on ${state.zones[effect.zoneId].name}`,
        text: 'The report is in.',
        data: { lines: zoneIntel(state, me, effect.zoneId) },
      });
      return `a report on ${state.zones[effect.zoneId].name}`;
    case 'standing':
      if (state.playerReputation) applyDecision(state.playerReputation, effect.decision, effect.scale);
      return effect.text;
    case 'stand_down': {
      const plan = planOf(state, effect.by);
      if (plan) callOff(state, plan, `${shortName(state, effect.by)} takes the way out you offered.`);
      return `${shortName(state, effect.by)} calls off its attack`;
    }
    case 'gamble': {
      const won = chance(state, effect.chance);
      const parts = (won ? effect.win : effect.lose).map(e => applyEffect(state, e)).filter(Boolean);
      return `the gamble ${won ? 'pays off' : 'backfires'}: ${joinList(parts)}`;
    }
  }
};

export const applyEffects = (state: GameState, effects: OfferEffect[]): string =>
  joinList(effects.map(e => applyEffect(state, e)).filter(Boolean));
