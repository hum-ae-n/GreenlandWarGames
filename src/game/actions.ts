import type { ActionCategory, FactionId, GameState, Resources } from '../types/game';
import { tensionStep } from './drama';
import { emit } from './events';
import { banned } from './modifiers';
import { chance } from './rng';
import { treatyOdds } from './reputation';
import { markUsed, onceKey, pay, RULES, wasUsed } from './rules';
import type { ActionCost } from './rules';
import type { CommandPreview } from './session';
import { updateTension } from './state';
import {
  addGarrison, adjust, affordable, costDelta, describeDelta, describeTension, garrisonOf, mergeDelta,
  refuse, relationOf, sentence, shortName, signed,
} from './commands/effects';
import { factionIntel } from './commands/intel';
import { addProject, ICEBREAKER, PORT, projectsOf } from './commands/projects';

/** National policies: orders that are not tied to a button on a zone. */
export interface PolicyAction {
  id: string;
  name: string;
  category: ActionCategory;
  /** Cost besides the one action point. */
  cost: { ip?: number; eo?: number };
  /** The order is aimed at another faction. */
  needsTarget?: boolean;
  /** The order needs one of the actor's own zones. */
  needsOwnZone?: boolean;
  minLegitimacy?: number;
  /** One line that says what it does, with the numbers. */
  description: string;
}

/** Each partner can sign these in order. Later ones are harder to win. */
export const TREATIES = ['Arctic Cooperation Treaty', 'Arctic Security Pact', 'Arctic Stewardship Accord'] as const;

export const TREATY_TENSION = -15;
export const COUNCIL_TENSION = -8;
/** Legitimacy that an order brings its giver. */
export const STANDING = { arctic_council_motion: 6, diplomatic_protest: 2 } as const;
const FIELD_CAP = 10;
const EXPOSURE_CHANCE = 35;
const BASE_GARRISON = 6;
const GARRISON_CAP = 30;

/** Tension changes, on the 0 to 100 scale the player reads. */
const step = (change: number): string => signed(tensionStep(change));

export const GAME_ACTIONS: PolicyAction[] = [
  {
    id: 'propose_treaty', name: 'Propose treaty', category: 'diplomatic',
    cost: { ip: 30 }, needsTarget: true, minLegitimacy: 50,
    description: `If signed: ${step(TREATY_TENSION)} tension and a treaty on record. If refused, you keep the influence.`,
  },
  {
    id: 'arctic_council_motion', name: 'Arctic Council motion', category: 'diplomatic',
    cost: { ip: 25 }, needsTarget: true, minLegitimacy: 60,
    description: `Settle a question in the open: +${STANDING.arctic_council_motion} legitimacy and ${step(COUNCIL_TENSION)} tension.`,
  },
  {
    id: 'diplomatic_protest', name: 'Diplomatic protest', category: 'diplomatic',
    cost: { ip: 10 }, needsTarget: true,
    description: `They lose 5 legitimacy, you gain ${STANDING.diplomatic_protest}. ${step(5)} tension.`,
  },
  {
    id: 'resource_extraction', name: 'Develop oil and gas field', category: 'economic',
    cost: { eo: 40, ip: 5 }, needsOwnZone: true,
    description: 'Up to +2 oil and +2 gas in your zone for good. -2 legitimacy.',
  },
  {
    id: 'shipping_investment', name: 'Build port facilities', category: 'economic',
    cost: { eo: 30 },
    description: `Pays ${PORT.perTurn} economy a turn for ${PORT.turns} turns. At most ${PORT.limit} at once.`,
  },
  {
    id: 'icebreaker_construction', name: 'Build icebreakers', category: 'economic',
    cost: { eo: 50, ip: 10 },
    description: `+${ICEBREAKER.capacity} icebreakers in ${ICEBREAKER.turns} turns. Each adds 2% to extraction and tolls, up to 20%.`,
  },
  {
    id: 'naval_patrol', name: 'Naval patrol', category: 'military',
    cost: { eo: 15, ip: 5 }, needsTarget: true,
    description: `+6 readiness. ${step(8)} tension with the rival you shadow.`,
  },
  {
    id: 'military_exercise', name: 'Military exercise', category: 'military',
    cost: { eo: 25, ip: 15 }, needsTarget: true, minLegitimacy: 40,
    description: `+10 readiness and +5 experience for every unit. ${step(15)} tension with the rival it is aimed at.`,
  },
  {
    id: 'base_expansion', name: 'Expand base', category: 'military',
    cost: { eo: 60, ip: 20 }, needsOwnZone: true,
    description: `+${BASE_GARRISON} garrison in your zone and +15 readiness.`,
  },
  {
    id: 'show_of_force', name: 'Show of force', category: 'military',
    cost: { eo: 20, ip: 25 }, needsTarget: true,
    description: `They lose 15 influence and 10 readiness. ${step(25)} tension and -5 legitimacy for you.`,
  },
  {
    id: 'intelligence_gathering', name: 'Intelligence operation', category: 'covert',
    cost: { ip: 20 }, needsTarget: true,
    description: 'Reveals their resources, forces, enemies and likely next step.',
  },
  {
    id: 'influence_campaign', name: 'Influence campaign', category: 'covert',
    cost: { ip: 30 }, needsTarget: true, minLegitimacy: 30,
    description: `They lose 10 legitimacy and 10 influence. ${EXPOSURE_CHANCE}% risk of exposure: -8 legitimacy and ${step(15)} tension.`,
  },
];

export const policyById = (actionId: string): PolicyAction | undefined => GAME_ACTIONS.find(a => a.id === actionId);

export const policyCost = (action: PolicyAction): ActionCost => ({ ap: RULES.policyAp, ...action.cost });

/** The treaty this pair would sign next, or null when all are signed. */
export const nextTreaty = (state: GameState, a: FactionId, b: FactionId): string | null => {
  const signedTreaties = relationOf(state, a, b)?.treaties ?? [];
  return TREATIES.find(name => !signedTreaties.includes(name)) ?? null;
};

const policyKey = (actor: FactionId, action: PolicyAction, target?: FactionId, zoneId?: string): string =>
  onceKey(actor, action.id, action.needsTarget ? target ?? '' : action.needsOwnZone ? zoneId ?? '' : 'self');

export const checkPolicy = (
  state: GameState, actor: FactionId, actionId: string, target?: FactionId, zoneId?: string,
): CommandPreview => {
  const action = policyById(actionId);
  if (!action) return refuse({ ap: 0 }, 'Unknown policy.');
  const cost = policyCost(action);
  const legitimacy = state.factions[actor].resources.legitimacy;

  const rule = banned(state, actor, actionId);
  if (rule) return refuse(cost, rule);
  if (action.minLegitimacy && legitimacy < action.minLegitimacy)
    return refuse(cost, `Needs ${action.minLegitimacy} legitimacy, you have ${Math.floor(legitimacy)}.`);

  if (action.needsTarget) {
    if (!target) return refuse(cost, 'Choose a faction first.');
    if (target === actor || !relationOf(state, actor, target)) return refuse(cost, 'You have no relations with them.');
    if (actionId === 'propose_treaty' && !nextTreaty(state, actor, target))
      return refuse(cost, `Every treaty with ${shortName(state, target)} is already signed.`);
  }

  if (action.needsOwnZone) {
    const zone = zoneId ? state.zones[zoneId] : undefined;
    if (!zone) return refuse(cost, 'Select one of your zones on the map first.');
    if (zone.controller !== actor) return refuse(cost, `You do not hold ${zone.name}.`);
    if (actionId === 'resource_extraction' && zone.resources.oil >= FIELD_CAP && zone.resources.gas >= FIELD_CAP)
      return refuse(cost, `The fields in ${zone.name} are fully developed.`);
    if (actionId === 'base_expansion' && garrisonOf(zone, actor) >= GARRISON_CAP)
      return refuse(cost, `The garrison in ${zone.name} is at its limit of ${GARRISON_CAP}.`);
  }

  if (actionId === 'shipping_investment' && projectsOf(state, actor).filter(p => p.kind === 'port').length >= PORT.limit)
    return refuse(cost, `You already have ${PORT.limit} ports paying out.`);

  if (wasUsed(state, policyKey(actor, action, target, zoneId))) return refuse(cost, 'Already done this turn.');
  return affordable(state, actor, cost);
};

/** Assumes checkPolicy passed. Pays, changes the state and emits the event. */
export const performPolicy = (
  state: GameState, actor: FactionId, actionId: string, target?: FactionId, zoneId?: string,
): void => {
  const action = policyById(actionId);
  if (!action) return;
  const cost = policyCost(action);
  const name = shortName(state, actor);
  const rival = target ? shortName(state, target) : '';
  const importance = actor === state.playerFaction || target === state.playerFaction ? 2 : 1;
  markUsed(state, policyKey(actor, action, target, zoneId));

  // Refusals cost the action point only, so the roll comes before the payment.
  const odds = actionId === 'propose_treaty' ? treatyOdds(state, actor, target!) : null;
  const accepted = odds ? chance(state, odds.chance) : true;
  const paid: ActionCost = accepted ? cost : { ap: cost.ap };
  pay(state, actor, paid);

  const report = (
    title: string, text: string, gained: Partial<Resources> = {}, outcome = accepted,
  ): void => {
    emit(state, {
      kind: 'policy', actor, importance, title, text,
      target: action.needsTarget ? target : undefined,
      zoneId: action.needsOwnZone ? zoneId : undefined,
      data: { actionId, accepted: outcome, delta: mergeDelta(costDelta(paid), gained) },
    });
  };
  const shift = (change: number): string => {
    updateTension(state, actor, target!, change);
    return describeTension(state, actor, target!, change);
  };

  switch (actionId) {
    case 'propose_treaty': {
      if (!accepted) {
        report(`${rival} refuses ${name}'s treaty`, `${odds!.reason} The odds were ${odds!.chance}%.`);
        break;
      }
      const treaty = nextTreaty(state, actor, target!)!;
      relationOf(state, actor, target!)!.treaties.push(treaty);
      const effect = shift(TREATY_TENSION);
      report(`${name} and ${rival} sign the ${treaty}`, sentence(effect));
      break;
    }
    case 'arctic_council_motion': {
      const gained = adjust(state, actor, { legitimacy: STANDING.arctic_council_motion });
      const effect = shift(COUNCIL_TENSION);
      report(`${name} takes ${rival} to the Arctic Council`, sentence(describeDelta(gained), effect), gained);
      break;
    }
    case 'diplomatic_protest': {
      const lost = adjust(state, target!, { legitimacy: -5 });
      const gained = adjust(state, actor, { legitimacy: STANDING.diplomatic_protest });
      const effect = shift(5);
      report(`${name} protests against ${rival}`,
        sentence(describeDelta(gained), `${rival} ${describeDelta(lost) || 'unmoved'}`, effect), gained);
      break;
    }
    case 'resource_extraction': {
      const zone = state.zones[zoneId!];
      const grown = (['oil', 'gas'] as const).map(kind => {
        const added = Math.max(0, Math.min(2, FIELD_CAP - zone.resources[kind]));
        zone.resources[kind] += added;
        return added ? `${signed(added)} ${kind}` : '';
      });
      const gained = adjust(state, actor, { legitimacy: -2 });
      report(`${name} develops ${zone.name}`, sentence(...grown, describeDelta(gained)), gained);
      break;
    }
    case 'shipping_investment':
      addProject(state, { kind: 'port', name: 'Port facilities', owner: actor, turnsLeft: PORT.turns });
      report(`${name} builds port facilities`, `Pays ${PORT.perTurn} economy a turn for ${PORT.turns} turns.`);
      break;
    case 'icebreaker_construction':
      addProject(state, { kind: 'icebreaker', name: 'Icebreaker order', owner: actor, turnsLeft: ICEBREAKER.turns });
      report(`${name} orders new icebreakers`, `+${ICEBREAKER.capacity} icebreakers in ${ICEBREAKER.turns} turns.`);
      break;
    case 'naval_patrol': {
      const gained = adjust(state, actor, { militaryReadiness: 6 });
      const effect = shift(8);
      report(`${name} shadows the fleet of ${rival}`, sentence(describeDelta(gained), effect), gained);
      break;
    }
    case 'military_exercise': {
      const gained = adjust(state, actor, { militaryReadiness: 10 });
      state.militaryUnits.forEach(unit => {
        if (unit.owner === actor && unit.status !== 'destroyed') unit.experience = Math.min(100, unit.experience + 5);
      });
      const effect = shift(15);
      report(`${name} holds a military exercise`,
        sentence(describeDelta(gained), '+5 experience for every unit', effect), gained);
      break;
    }
    case 'base_expansion': {
      const zone = state.zones[zoneId!];
      const added = Math.min(BASE_GARRISON, GARRISON_CAP - garrisonOf(zone, actor));
      addGarrison(zone, actor, added);
      const gained = adjust(state, actor, { militaryReadiness: 15 });
      report(`${name} expands its base in ${zone.name}`,
        sentence(`+${added} garrison, now ${garrisonOf(zone, actor)}`, describeDelta(gained)), gained);
      break;
    }
    case 'show_of_force': {
      const lost = adjust(state, target!, { influencePoints: -15, militaryReadiness: -10 });
      const gained = adjust(state, actor, { legitimacy: -5 });
      const effect = shift(25);
      report(`${name} makes a show of force against ${rival}`,
        sentence(`${rival}: ${describeDelta(lost) || 'unmoved'}`, describeDelta(gained), effect), gained);
      break;
    }
    case 'intelligence_gathering': {
      const player = actor === state.playerFaction;
      emit(state, {
        kind: 'intel', actor, target, importance: player ? 2 : 1,
        title: player ? `Intelligence on ${rival}` : `${name} is spying on ${rival}`,
        text: player ? 'The report is in.' : 'Its analysts are looking for weak points.',
        data: { lines: player ? factionIntel(state, target!) : [] },
      });
      break;
    }
    case 'influence_campaign': {
      const lost = adjust(state, target!, { legitimacy: -10, influencePoints: -10 });
      const damage = `${rival}: ${describeDelta(lost) || 'unmoved'}`;
      if (chance(state, EXPOSURE_CHANCE)) {
        const gained = adjust(state, actor, { legitimacy: -8 });
        const effect = shift(15);
        report(`${name}'s influence campaign is exposed`, sentence(damage, describeDelta(gained), effect), gained, false);
      } else {
        report(actor === state.playerFaction ? `Your campaign unsettles ${rival}` : `Rumours unsettle ${rival}`,
          sentence(damage, 'nobody traced it'));
      }
      break;
    }
  }
};
