import type { ActionCategory, FactionId, GameState, MapZone, Resources } from '../types/game';
import { tensionStep } from './drama';
import { emit } from './events';
import { banned } from './modifiers';
import { chance } from './rng';
import { diplomacyPrice, orderTension, treatyOdds } from './reputation';
import { billOf, canRepeat, keepBill, markUsed, onceKey, pay, repeatPrice, RULES, wasUsed } from './rules';
import type { ActionCost } from './rules';
import type { CommandPreview } from './session';
import {
  inForceUntil, noteSignature, readyOn, SIGNATURE_NUMBERS, SIGNATURES, extraReach,
} from './signatures';
import { campaignsAgainst, easeCampaigns, openCampaigns, SUPPORT } from './support';
import { updateTension } from './state';
import { ridesAlong } from './operations';
import { exposureOf } from './orbit';
import { signTreaty, signingText, TREATY } from './treaties';
import { neighborsOf } from './adjacency';
import { fleetNeeded, icebreakersOf } from './ice';
import {
  addGarrison, adjust, costDelta, describeDelta, describeTension, garrisonOf, isHostile, joinList, mergeDelta,
  refuse, relationOf, sentence, shortName, signed, verdict,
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
  /** Only this power may give the order. */
  only?: FactionId;
  /** Its tension counts as that of a military order. */
  military?: boolean;
  /** One line that says what it does, with the usual numbers. describePolicy has the numbers of one power. */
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

/** What military orders add to readiness, and what a show of force takes from the rival. */
export const READINESS_GAIN = { naval_patrol: 6, military_exercise: 10, base_expansion: 15 } as const;
export const SHOW_OF_FORCE_LOSS = 10;

/** A tension change, on the 0 to 100 scale the player reads. */
type Step = (change: number) => string;

const usual: Step = change => signed(tensionStep(change));

const { carrier, convoy, loan, standard } = SIGNATURE_NUMBERS;

/** An order as it is written down here. `text` gets the tension from outside, because it depends on who gives the order. */
type PolicyDraft = Omit<PolicyAction, 'description'> & { text: (step: Step, exposure: number) => string };

const DRAFTS: PolicyDraft[] = [
  {
    id: 'propose_treaty', name: 'Propose treaty', category: 'diplomatic',
    cost: { ip: 30 }, needsTarget: true, minLegitimacy: 50,
    text: step => `If signed: ${step(TREATY_TENSION)} tension, and a treaty for ${TREATY.turns} turns that pays both sides. If refused, you keep the influence.`,
  },
  {
    id: 'arctic_council_motion', name: 'Arctic Council motion', category: 'diplomatic',
    cost: { ip: 25 }, needsTarget: true, minLegitimacy: 60,
    text: step => `Settle a question in the open: +${STANDING.arctic_council_motion} legitimacy and ${step(COUNCIL_TENSION)} tension.`,
  },
  {
    id: 'diplomatic_protest', name: 'Diplomatic protest', category: 'diplomatic',
    cost: { ip: 10 }, needsTarget: true,
    text: step => `They lose 5 legitimacy, you gain ${STANDING.diplomatic_protest}. ${step(5)} tension.`,
  },
  {
    id: 'resource_extraction', name: 'Develop oil and gas field', category: 'economic',
    cost: { eo: 40, ip: 5 }, needsOwnZone: true,
    text: () => 'Up to +2 oil and +2 gas in your zone for good. -2 legitimacy.',
  },
  {
    id: 'shipping_investment', name: 'Build port facilities', category: 'economic',
    cost: { eo: 30 },
    text: () => `Pays ${PORT.perTurn} economy a turn for ${PORT.turns} turns. At most ${PORT.limit} at once.`,
  },
  {
    id: 'icebreaker_construction', name: 'Build icebreakers', category: 'economic',
    cost: { eo: 50, ip: 10 },
    text: () => `+${ICEBREAKER.capacity} icebreakers in ${ICEBREAKER.turns} turns. Each adds 2% to extraction and tolls, up to 20%, and opens frozen zones.`,
  },
  {
    id: 'naval_patrol', name: 'Naval patrol', category: 'military', military: true,
    cost: { eo: 15, ip: 5 }, needsTarget: true,
    text: step => `+${READINESS_GAIN.naval_patrol} readiness. ${step(8)} tension with the rival you shadow.`,
  },
  {
    id: 'military_exercise', name: 'Military exercise', category: 'military', military: true,
    cost: { eo: 25, ip: 15 }, needsTarget: true, minLegitimacy: 40,
    text: step => `+${READINESS_GAIN.military_exercise} readiness and +5 experience for every unit. ${step(15)} tension with the rival it is aimed at.`,
  },
  {
    id: 'base_expansion', name: 'Expand base', category: 'military',
    cost: { eo: 60, ip: 20 }, needsOwnZone: true,
    text: () => `+${BASE_GARRISON} garrison in your zone and +${READINESS_GAIN.base_expansion} readiness.`,
  },
  {
    id: 'show_of_force', name: 'Show of force', category: 'military', military: true,
    cost: { eo: 20, ip: 25 }, needsTarget: true,
    text: step => `They lose 15 influence and ${SHOW_OF_FORCE_LOSS} readiness. ${step(25)} tension and -5 legitimacy for you.`,
  },
  {
    id: 'intelligence_gathering', name: 'Intelligence operation', category: 'covert',
    cost: { ip: 20 }, needsTarget: true,
    text: () => 'Reveals their resources, forces, enemies and likely next step.',
  },
  {
    id: 'influence_campaign', name: 'Influence campaign', category: 'covert',
    cost: { ip: 30 }, needsTarget: true, minLegitimacy: 30,
    text: (step, exposure) => `They lose 10 legitimacy and 10 influence. ${exposure}% risk of exposure: -8 legitimacy and ${step(15)} tension.`,
  },
  // One order that only one power has. Names and numbers are in signatures.ts.
  {
    id: 'carrier_group', name: SIGNATURES.usa!.orderName, category: 'military', only: 'usa', cost: carrier.cost,
    text: () => `Your ships and aircraft reach ${carrier.reach} zone further, this turn and next. +${carrier.readiness} readiness.`,
  },
  {
    id: 'ice_convoy', name: SIGNATURES.russia!.orderName, category: 'military', only: 'russia', cost: convoy.cost,
    text: () => `Every campaign against you loses ${convoy.support} support. +${convoy.garrison} garrison in each zone with a campaign or a hostile unit near.`,
  },
  {
    id: 'silk_loan', name: SIGNATURES.china!.orderName, category: 'economic', only: 'china', cost: loan.cost,
    text: () => `+${loan.influence} influence, and +${loan.support} support in each of your running campaigns.`,
  },
  {
    id: 'green_standard', name: SIGNATURES.eu!.orderName, category: 'diplomatic', only: 'eu', cost: standard.cost,
    text: () => `The other great powers earn ${standard.cut}% less from zones for ${standard.turns} turns. +${standard.legitimacy} legitimacy.`,
  },
];

const textOf = new Map(DRAFTS.map(({ id, text }) => [id, text]));

export const GAME_ACTIONS: PolicyAction[] = DRAFTS.map(({ text, ...action }) => ({ ...action, description: text(usual, EXPOSURE_CHANCE) }));

/** The same line as `description`, with the tension this power would really cause. */
export const describePolicy = (state: GameState, actor: FactionId, action: PolicyAction): string =>
  textOf.get(action.id)?.(change => signed(tensionStep(orderTension(state, actor, change, action.military))), exposureOf(state, actor, EXPOSURE_CHANCE)) ?? action.description;

/** What this power can order, its own special order first in its category. */
export const policiesOf = (faction: FactionId): PolicyAction[] => {
  const open = GAME_ACTIONS.filter(action => !action.only || action.only === faction);
  return [...open.filter(action => action.only), ...open.filter(action => !action.only)];
};

export const policyById = (actionId: string): PolicyAction | undefined => GAME_ACTIONS.find(a => a.id === actionId);

/** The price of a policy. With a state and a power it is what that power pays: a name for diplomacy makes talks cheaper, and the second treaty of a day is dearer than the first. */
export const policyCost = (action: PolicyAction, state?: GameState, actor?: FactionId): ActionCost => {
  const cost: ActionCost = { ap: RULES.policyAp, ...action.cost };
  if (state && actor && cost.ip && action.category === 'diplomatic' && !action.only)
    cost.ip = Math.round(cost.ip * (1 + diplomacyPrice(state, actor) / 100));
  return state && actor ? repeatPrice(state, actor, action.id, cost) : cost;
};

/** Zones of this power with a campaign against it, or with a unit of a hostile power in or next to them. */
const zonesInDanger = (state: GameState, actor: FactionId): MapZone[] => {
  const asked = new Set(campaignsAgainst(state, actor).map(c => c.zoneId));
  return Object.values(state.zones).filter(zone => zone.controller === actor && (asked.has(zone.id)
    || state.militaryUnits.some(u => u.owner !== actor && u.status !== 'destroyed'
      && (u.location === zone.id || neighborsOf(zone.id).includes(u.location)) && isHostile(relationOf(state, actor, u.owner)))));
};

/** Why a power's own order makes no sense or is not ready now, or null. */
const signatureProblem = (state: GameState, actor: FactionId, action: PolicyAction): string | null => {
  if (!action.only) return null;
  if (action.only !== actor) return `Only ${shortName(state, action.only)} can give this order.`;
  const ready = readyOn(state, actor);
  if (state.turn < ready) return `Ready again on turn ${ready}.`;
  if (action.id === 'ice_convoy' && zonesInDanger(state, actor).length === 0)
    return 'No campaign and no hostile unit is near your zones now.';
  if (action.id === 'silk_loan' && state.factions[actor].resources.influencePoints >= RULES.influenceCap
    && !openCampaigns(state).some(c => c.by === actor && c.support < SUPPORT.needed))
    return 'Your influence is full, and you have no campaign to pay for.';
  return null;
};

/** The treaty this pair would sign next, or null when all are signed. */
export const nextTreaty = (state: GameState, a: FactionId, b: FactionId): string | null => {
  const signedTreaties = relationOf(state, a, b)?.treaties ?? [];
  return TREATIES.find(name => !signedTreaties.includes(name)) ?? null;
};

const policyKey = (actor: FactionId, action: PolicyAction, target?: FactionId, zoneId?: string): string =>
  onceKey(actor, action.id, action.needsTarget ? target ?? '' : action.needsOwnZone ? zoneId ?? '' : 'self');

/** What an order of this turn really cost. Undefined when there was none. */
export const policyBill = (state: GameState, actor: FactionId, action: PolicyAction, target?: FactionId, zoneId?: string): ActionCost | undefined =>
  billOf(state, policyKey(actor, action, target, zoneId));

/** How the reason begins when an order would only burn money. The list of orders says it on the button. */
export const NO_BENEFIT = 'No further benefit';

/** Why this order would bring this power nothing at all any more, or null. The same for everybody, so no rival wastes its money on it either. */
const noBenefit = (state: GameState, actor: FactionId, actionId: string): string | null => {
  if (actionId === 'icebreaker_construction') {
    const enough = fleetNeeded(state);
    const have = icebreakersOf(state, actor);
    const coming = projectsOf(state, actor).filter(p => p.kind === 'icebreaker').length * ICEBREAKER.capacity;
    if (have + coming >= enough) return `${enough} icebreakers do all there is to do. ${coming > 0 ? `You have ${have}, and ${coming} are coming` : `You have ${have}`}.`;
    if (state.turn + ICEBREAKER.turns > RULES.maxTurns) return `They would be launched after turn ${RULES.maxTurns}.`;
  }
  // A patrol is only good for readiness. The tension comes free.
  if (actionId === 'naval_patrol' && state.factions[actor].resources.militaryReadiness >= 100) return 'Your readiness is full.';
  return null;
};

export const checkPolicy = (
  state: GameState, actor: FactionId, actionId: string, target?: FactionId, zoneId?: string,
): CommandPreview => {
  const action = policyById(actionId);
  if (!action) return refuse({ ap: 0 }, 'Unknown policy.');
  const cost = policyCost(action, state, actor);
  const legitimacy = state.factions[actor].resources.legitimacy;

  const rule = signatureProblem(state, actor, action) ?? banned(state, actor, actionId);
  if (rule) return refuse(cost, rule);
  if (action.minLegitimacy && legitimacy < action.minLegitimacy)
    return refuse(cost, `Needs ${action.minLegitimacy} legitimacy, you have ${Math.floor(legitimacy)}.`);

  if (action.needsTarget) {
    if (!target) return refuse(cost, 'Pick somebody first. Diplomacy with nobody in particular is a press conference.');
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
  const idle = noBenefit(state, actor, actionId);
  if (idle) return refuse(cost, `${NO_BENEFIT}. ${idle}`);
  return verdict(cost, canRepeat(state, actor, action.id, cost));
};

/** Assumes checkPolicy passed. Pays, changes the state and emits the event. */
export const performPolicy = (
  state: GameState, actor: FactionId, actionId: string, target?: FactionId, zoneId?: string,
): void => {
  const action = policyById(actionId);
  if (!action) return;
  const cost = policyCost(action, state, actor);
  const name = shortName(state, actor);
  const rival = target ? shortName(state, target) : '';
  const importance = actor === state.playerFaction || target === state.playerFaction ? 2 : 1;
  markUsed(state, policyKey(actor, action, target, zoneId));

  // Refusals cost the action point only, so the roll comes before the payment.
  const odds = actionId === 'propose_treaty' ? treatyOdds(state, actor, target!) : null;
  const accepted = odds ? chance(state, odds.chance) : true;
  const paid: ActionCost = accepted ? cost : { ap: cost.ap };
  pay(state, actor, paid);
  keepBill(state, policyKey(actor, action, target, zoneId), paid);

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
  const shift = (usualChange: number): string => {
    const change = orderTension(state, actor, usualChange, action.military);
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
      signTreaty(state, actor, target!, treaty);
      const effect = shift(TREATY_TENSION);
      report(`${name} and ${rival} sign the ${treaty}`, `${sentence(effect)} ${signingText(state, actor, target!, treaty)}`);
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
      const gained = adjust(state, actor, { militaryReadiness: READINESS_GAIN.naval_patrol });
      const effect = shift(8);
      report(`${name} shadows the fleet of ${rival}`, sentence(describeDelta(gained), effect), gained);
      break;
    }
    case 'military_exercise': {
      const gained = adjust(state, actor, { militaryReadiness: READINESS_GAIN.military_exercise });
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
      const gained = adjust(state, actor, { militaryReadiness: READINESS_GAIN.base_expansion });
      report(`${name} expands its base in ${zone.name}`,
        sentence(`+${added} garrison, now ${garrisonOf(zone, actor)}`, describeDelta(gained)), gained);
      break;
    }
    case 'show_of_force': {
      const lost = adjust(state, target!, { influencePoints: -15, militaryReadiness: -SHOW_OF_FORCE_LOSS });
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
      if (chance(state, exposureOf(state, actor, EXPOSURE_CHANCE))) {
        const gained = adjust(state, actor, { legitimacy: -8 });
        const effect = shift(15);
        report(`${name}'s influence campaign is exposed`, sentence(damage, describeDelta(gained), effect), gained, false);
      } else {
        report(actor === state.playerFaction ? `Your campaign unsettles ${rival}` : `Rumours unsettle ${rival}`,
          sentence(damage, 'nobody traced it'));
      }
      break;
    }
    case 'carrier_group': {
      noteSignature(state, actor, carrier.turns);
      const reach = extraReach(state, actor);
      state.militaryUnits.forEach(unit => {
        if (unit.owner === actor && unit.status !== 'destroyed' && ridesAlong(unit)) unit.extraReach = reach;
      });
      const gained = adjust(state, actor, { militaryReadiness: carrier.readiness });
      report(`${name} sends out a carrier group`,
        sentence(`Its ships and aircraft reach ${reach} zone further until the end of turn ${state.turn + carrier.turns - 1}`,
          describeDelta(gained)), gained);
      break;
    }
    case 'ice_convoy': {
      noteSignature(state, actor, 1);
      const met = campaignsAgainst(state, actor).map(c => ({ ...c }));
      const zones = zonesInDanger(state, actor);
      const grown = zones.filter(zone => garrisonOf(zone, actor) < GARRISON_CAP);
      grown.forEach(zone => addGarrison(zone, actor, Math.min(convoy.garrison, GARRISON_CAP - garrisonOf(zone, actor))));
      easeCampaigns(state, actor, convoy.support);
      report(`${name} sends an ice convoy`, sentence(
        met.length ? `${met.length === 1 ? 'One campaign loses' : `${met.length} campaigns lose`} up to ${convoy.support} support` : '',
        grown.length ? `up to +${convoy.garrison} garrison in ${joinList(grown.map(zone => zone.name))}` : ''));
      met.forEach(before => {
        const now = openCampaigns(state).find(c => c.zoneId === before.zoneId && c.by === before.by)?.support ?? 0;
        emit(state, {
          kind: 'support', actor, target: before.by, zoneId: before.zoneId,
          importance: [actor, before.by].includes(state.playerFaction) ? 2 : 1,
          title: `The convoy wins back trust in ${state.zones[before.zoneId].name}`,
          text: now > 0 ? `Support for ${shortName(state, before.by)} falls from ${Math.round(before.support)} to ${Math.round(now)}.`
            : `The campaign of ${shortName(state, before.by)} is over.`,
          data: { status: 'answered', by: before.by, against: actor, support: now, before: before.support },
        });
      });
      break;
    }
    case 'silk_loan': {
      noteSignature(state, actor, 1);
      const helped = openCampaigns(state).filter(c => c.by === actor && c.support < SUPPORT.needed);
      const gained = adjust(state, actor, { influencePoints: loan.influence });
      report(`${name} hands out silk loans`, sentence(describeDelta(gained),
        helped.length ? `up to +${loan.support} support in ${joinList(helped.map(c => state.zones[c.zoneId].name))}` : ''), gained);
      helped.forEach(campaign => {
        const before = campaign.support;
        campaign.support = Math.min(SUPPORT.needed, before + loan.support);
        emit(state, {
          kind: 'support', actor, target: campaign.against, zoneId: campaign.zoneId,
          importance: [actor, campaign.against].includes(state.playerFaction) ? 2 : 1,
          title: `Loans win friends in ${state.zones[campaign.zoneId].name}`,
          text: `Support for ${name} rises from ${Math.round(before)} to ${Math.round(campaign.support)}.`,
          data: { status: 'grew', by: actor, against: campaign.against, support: campaign.support, before },
        });
      });
      break;
    }
    case 'green_standard': {
      noteSignature(state, actor, standard.turns);
      const gained = adjust(state, actor, { legitimacy: standard.legitimacy });
      report(`${name} sets a green standard`, sentence(
        `The other great powers earn ${standard.cut}% less from zones until the end of turn ${state.turn + standard.turns - 1}`,
        describeDelta(gained)), gained);
      break;
    }
  }
};

/** The last turn on which an order that lasts still works, or null when it is not in force. */
export const policyInForce = (state: GameState, actor: FactionId, action: PolicyAction): number | null =>
  action.only === actor && ['carrier_group', 'green_standard'].includes(action.id) ? inForceUntil(state, actor) : null;
