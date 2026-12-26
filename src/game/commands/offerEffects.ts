// What an offer can do. Every effect is plain data, so the card, the save file and the result all read the same thing.
import type { FactionId, GameState, MilitaryUnitState, Resources } from '../../types/game';
import { endPact, joinPact, leavePact, nameInText, PACT } from '../acts';
import { TREATY_TENSION } from '../actions';
import { tensionPercent, tensionStep } from '../drama';
import { dealCalm, dealIncome } from '../economics';
import type { TradeDealType } from '../economics';
import { emit } from '../events';
import { treatyWorth } from '../modifiers';
import { garrisonOf, isAlive, setStrength, UNIT_SPECS } from '../military';
import type { UnitType } from '../military';
import { applyDecision } from '../reputation';
import type { DecisionType } from '../reputation';
import { chance, nextId } from '../rng';
import { applyCounter, counterProblem, describeCounter } from '../countermoves';
import type { CounterEffect } from '../countermoves';
import { RULES } from '../rules';
import { addResources, getTensionBetween, setZoneController, updateTension } from '../state';
import { callOff, planOf } from '../threats';
import { nextLine, signTreaty, signingText, TREATY, treatyPays } from '../treaties';
import { answerUltimatum, describeUltimatum, ultimatumProblem } from '../ultimatum';
import type { UltimatumEffect } from '../ultimatum';
import { draftDeal } from './deals';
import { calculateDealEffects, TRADE_DEAL_TEMPLATES, DEAL_WORDS } from './economyData';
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
  /** The answer to a treaty that a rival has proposed and paid for. A refusal gives its influence back. */
  | { kind: 'sign'; with: FactionId; name: string }
  | { kind: 'decline'; with: FactionId; name: string; refund: number }
  /** The answer to a trade deal that a rival has proposed and paid for. */
  | { kind: 'contract'; with: FactionId; type: TradeDealType }
  | { kind: 'no_contract'; with: FactionId; type: TradeDealType; refund: number }
  /** The pact against the leader: one member walks out, it breaks up, or the player joins it. */
  | { kind: 'leave_pact'; who: FactionId }
  | { kind: 'end_pact' }
  | { kind: 'join_pact' }
  /** The player leaves zones to the people who live there. */
  | { kind: 'withdraw'; zoneIds: string[] }
  /** The answers to an ultimatum. */
  | UltimatumEffect
  /** What a rival's move against the goal undoes, and what an answer saves. */
  | CounterEffect
  | { kind: 'gamble'; chance: number; win: OfferEffect[]; lose: OfferEffect[] };

const RICHNESS_CAP = 10;
const GARRISON_CAP = 30;
/** Garrison of a zone that has just got its own government back. */
const HOME_GUARD = 8;

const unitById = (state: GameState, id: string): MilitaryUnitState | undefined =>
  state.militaryUnits.find(u => u.id === id && isAlive(u));

const unitName = (unit: { type: string }): string => UNIT_SPECS[unit.type as UnitType].name;

const depositList = (add: Deposits): string =>
  (Object.entries(add) as [string, number][]).map(([kind, amount]) => `+${amount} ${kind}`).join(', ');

/** "you get +8 economy a turn, Norway gets +8 economy a turn, -1 tension a turn, all for 8 turns". */
const contractTerms = (state: GameState, from: FactionId, type: TradeDealType): string => {
  const me = state.playerFaction;
  const deal = { factions: [from, me], effects: calculateDealEffects(type, from) } as Parameters<typeof dealIncome>[0];
  const calm = dealCalm(deal);
  const { defaultDuration } = TRADE_DEAL_TEMPLATES[type];
  return [
    `you get ${joinList(deltaParts(dealIncome(deal, me))) || 'nothing'} a turn`,
    `${shortName(state, from)} gets ${joinList(deltaParts(dealIncome(deal, from))) || 'nothing'} a turn`,
    calm ? `${signed(tensionStep(-calm))} tension a turn` : '',
    defaultDuration > 0 ? `all for ${defaultDuration} turns` : 'until cancelled',
  ].filter(Boolean).join(', ');
};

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
      return `${shortName(state, effect.with)} signs the ${effect.name} (${treatyWorth(state, RULES.treatyPoints)} points, for ${TREATY.turns} turns)`;
    case 'income':
      return `+${PORT.perTurn} economy a turn for ${effect.turns} turns`;
    case 'intel':
      return `a report on ${state.zones[effect.zoneId].name}`;
    case 'standing':
      return effect.text;
    case 'stand_down':
      return `${shortName(state, effect.by)} calls off its attack`;
    case 'sign':
      return `${shortName(state, effect.with)} signs the ${effect.name}: ${treatyWorth(state, RULES.treatyPoints)} points for each of you${
        treatyPays(effect.name) ? `, ${treatyPays(effect.name)} a turn` : ''} for ${TREATY.turns} turns, ${signed(tensionStep(TREATY_TENSION))} tension`;
    case 'decline':
      return `no treaty, and ${nameInText(state, effect.with)} keeps its ${effect.refund} influence`;
    case 'contract':
      return contractTerms(state, effect.with, effect.type);
    case 'no_contract':
      return `no deal, and ${nameInText(state, effect.with)} keeps its ${effect.refund} influence`;
    case 'leave_pact':
      return `${shortName(state, effect.who)} leaves the pact${
        (state.pact?.members.length ?? 0) <= PACT.members ? ', which breaks it' : ''}`;
    case 'end_pact':
      return 'the pact breaks up';
    case 'join_pact':
      return `you join the pact: +${PACT.bonus} support for each of your campaign orders against ${state.pact ? nameInText(state, state.pact.against) : 'its target'}`;
    case 'comply':
    case 'stand_firm':
    case 'call_bluff':
      return describeUltimatum(state, effect);
    case 'fend':
    case 'lose_treaty':
    case 'cut_income':
    case 'lose_stream':
    case 'arm':
    case 'wear':
    case 'walkout':
    case 'delay':
    case 'smear':
    case 'estrange':
      return describeCounter(state, effect);
    case 'withdraw':
      return `you hand back ${joinList(effect.zoneIds.map(id => state.zones[id].name))}`;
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
    case 'withdraw': return true;
    case 'lose_treaty':
    case 'cut_income':
    case 'lose_stream':
    case 'arm':
    case 'wear':
    case 'walkout':
    case 'delay':
    case 'smear':
    case 'estrange': return true;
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
    case 'sign':
      return getTensionBetween(state, me, effect.with)?.treaties.includes(effect.name) ? 'That treaty is already signed.' : null;
    case 'contract': {
      // The terms of the price list, as checkDeal reads them.
      const level = getTensionBetween(state, me, effect.with)?.tensionLevel;
      const needs = TRADE_DEAL_TEMPLATES[effect.type].tensionRequirement;
      const calm = level === 'cooperation' || level === 'competition';
      if (!level || level === 'conflict' || (needs !== 'any' && !calm)) return `Relations with ${shortName(state, effect.with)} are too hostile now.`;
      return needs === 'cooperation' && level !== 'cooperation' ? `Needs cooperation with ${shortName(state, effect.with)}.` : null;
    }
    case 'leave_pact':
      return state.pact?.against === me && state.pact.members.includes(effect.who) ? null
        : `${shortName(state, effect.who)} is in no pact against you.`;
    case 'end_pact':
      return state.pact?.against === me ? null : 'There is no pact against you.';
    case 'join_pact':
      return state.pact && state.pact.against !== me && !state.pact.members.includes(me) ? null : 'There is no pact to join.';
    case 'withdraw': {
      const lost = effect.zoneIds.find(id => state.zones[id].controller !== me);
      if (lost) return `You no longer hold ${state.zones[lost].name}.`;
      return Object.values(state.zones).some(z => z.controller === me && !effect.zoneIds.includes(z.id)) ? null : 'It is the only land you hold.';
    }
    case 'comply':
    case 'stand_firm':
    case 'call_bluff':
      return ultimatumProblem(state, effect);
    case 'fend':
    case 'lose_treaty':
    case 'cut_income':
    case 'lose_stream':
    case 'arm':
    case 'wear':
    case 'walkout':
    case 'delay':
    case 'smear':
    case 'estrange':
      return counterProblem(state, effect);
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

/** Tells everyone that the pact is over. */
export const announceEnd = (state: GameState): void => {
  const ended = state.pactEnded;
  if (!ended) return;
  ended.told = true;
  emit(state, {
    kind: 'world', actor: 'world', importance: 3, target: ended.against,
    title: `The pact against ${nameInText(state, ended.against)} breaks up`,
    text: `${ended.why} Campaigns against ${nameInText(state, ended.against)} win no extra support any more.`,
    data: { eventId: 'pact_broken' },
  });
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
      signTreaty(state, me, effect.with, effect.name);
      // A signature like any other: goals, news and reputation read it from the event.
      emit(state, {
        kind: 'policy', actor: me, target: effect.with, importance: 2,
        title: `${shortName(state, me)} and ${shortName(state, effect.with)} sign the ${effect.name}`,
        text: signingText(state, me, effect.with, effect.name),
        data: { actionId: 'propose_treaty', accepted: true },
      });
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
      if (plan) callOff(state, plan, `${shortName(state, effect.by)} takes the way out you offered.`, 'bought');
      return `${shortName(state, effect.by)} calls off its attack`;
    }
    case 'sign': {
      const them = shortName(state, effect.with);
      signTreaty(state, me, effect.with, effect.name);
      updateTension(state, me, effect.with, TREATY_TENSION);
      const { tensionLevel, tensionValue } = getTensionBetween(state, me, effect.with)!;
      const now = tensionPercent(tensionLevel, tensionValue);
      // The player signs, so goals and reputation count it like a treaty of the player's own.
      emit(state, {
        kind: 'policy', actor: me, target: effect.with, importance: 2,
        title: `${shortName(state, me)} and ${them} sign the ${effect.name}`,
        text: `Tension with ${them} is now ${now} of 100. ${signingText(state, me, effect.with, effect.name)}`,
        data: { actionId: 'propose_treaty', accepted: true },
      });
      return `the ${effect.name} is signed, and tension with ${them} is now ${now} of 100`;
    }
    case 'decline':
      addResources(state, effect.with, { influencePoints: effect.refund });
      return `no treaty with ${shortName(state, effect.with)}`;
    case 'contract': {
      const them = shortName(state, effect.with);
      const deal = draftDeal(state, effect.type, effect.with, me, me);
      (state.dealsToFile ??= []).push(deal);
      const { name } = TRADE_DEAL_TEMPLATES[effect.type];
      // The player signs, so goals and reputation count it like a deal of the player's own.
      emit(state, {
        kind: 'deal', actor: me, target: effect.with, importance: 2,
        title: `${shortName(state, me)} and ${them} sign the ${name}`,
        text: `${them} pays the influence. ${deal.turnsRemaining > 0 ? `Runs for ${deal.turnsRemaining} turns.` : 'Runs until cancelled.'} ${
          nextLine(state, `signed ${effect.type}`, DEAL_WORDS[effect.type].signed)}`,
        data: { dealId: deal.id, dealName: deal.name, status: 'signed' },
      });
      return `the ${name} is signed: ${contractTerms(state, effect.with, effect.type)}`;
    }
    case 'no_contract':
      addResources(state, effect.with, { influencePoints: effect.refund });
      return `no deal with ${shortName(state, effect.with)}`;
    case 'leave_pact': {
      const over = leavePact(state, effect.who);
      if (over) announceEnd(state);
      return `${shortName(state, effect.who)} leaves the pact${over ? ', and that is the end of it' : ''}`;
    }
    case 'end_pact':
      endPact(state, 'The influence was worth more to them than the pact.', true);
      announceEnd(state);
      return 'the pact breaks up';
    case 'join_pact':
      joinPact(state, me);
      return `you are now in the pact, with +${PACT.bonus} support for each campaign order against its target`;
    case 'withdraw': {
      const names = joinList(effect.zoneIds.map(id => state.zones[id].name));
      effect.zoneIds.forEach(id => {
        const zone = state.zones[id];
        setZoneController(state, id, 'denmark');
        zone.militaryPresence[me] = 0;
        zone.militaryPresence.denmark = Math.max(HOME_GUARD, zone.militaryPresence.denmark ?? 0);
        emit(state, {
          kind: 'capture', actor: 'denmark', target: me, zoneId: id, importance: 2,
          title: `${zone.name} is its own again`,
          text: `Your soldiers leave ${zone.name}, and its own people take over. Nobody fired a shot.`,
          data: { previousOwner: me, peaceful: true },
        });
      });
      return `you hand back ${names}`;
    }
    case 'comply':
    case 'stand_firm':
    case 'call_bluff':
      return answerUltimatum(state, effect);
    case 'fend':
    case 'lose_treaty':
    case 'cut_income':
    case 'lose_stream':
    case 'arm':
    case 'wear':
    case 'walkout':
    case 'delay':
    case 'smear':
    case 'estrange':
      return applyCounter(state, effect);
    case 'gamble': {
      const won = chance(state, effect.chance);
      const parts = (won ? effect.win : effect.lose).map(e => applyEffect(state, e)).filter(Boolean);
      return `the gamble ${won ? 'pays off' : 'backfires'}: ${joinList(parts)}`;
    }
  }
};

export const applyEffects = (state: GameState, effects: OfferEffect[]): string =>
  joinList(effects.map(e => applyEffect(state, e)).filter(Boolean));
