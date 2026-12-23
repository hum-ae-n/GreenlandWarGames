// Time-limited offers to the player: when they come, what taking one does, and when they lapse.
import type { FactionId, GameState } from '../types/game';
import { applyEffects, describeEffects, effectProblem } from './commands/offerEffects';
import type { OfferEffect } from './commands/offerEffects';
import { OFFER_TEMPLATES } from './commands/offerTemplates';
import { describeCost, refuse, sentence } from './commands/effects';
import { emit } from './events';
import { chance, nextId, random } from './rng';
import { RULES, canPay, pay } from './rules';
import type { ActionCost } from './rules';
import type { CommandPreview } from './session';

export interface OpportunityOption {
  id: string;
  label: string;
  /** What it does, in words and numbers. */
  detail: string;
  cost: ActionCost;
  /** The same as data. What `detail` says is what these do. */
  effects: OfferEffect[];
}

export interface Opportunity {
  id: string;
  templateId: string;
  title: string;
  text: string;
  zoneId?: string;
  partner?: FactionId;
  /** Last turn on which it can be taken. */
  expiresTurn: number;
  options: OpportunityOption[];
  /** Who held the zone when the offer was made. It lapses when that changes. */
  holder?: FactionId | null;
}

declare module '../types/game' {
  interface GameState {
    /** Offers the player can take now. */
    opportunities?: Opportunity[];
    /** Templates already used in this match. */
    opportunitiesUsed?: string[];
  }
}

export const OPPORTUNITY_TEMPLATE_IDS: readonly string[] = OFFER_TEMPLATES.map(t => t.id);

export const openOpportunities = (state: GameState): Opportunity[] =>
  (state.opportunities ?? []).filter(o => o.expiresTurn >= state.turn);

/** How many more turns it can be taken, this one included. */
export const turnsLeft = (state: GameState, offer: Opportunity): number => offer.expiresTurn - state.turn + 1;

const capitalised = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

const zoneChanged = (state: GameState, offer: Opportunity): boolean =>
  !!offer.zoneId && offer.holder !== undefined && state.zones[offer.zoneId].controller !== offer.holder;

const optionProblem = (state: GameState, offer: Opportunity, option: OpportunityOption): string | null => {
  if (zoneChanged(state, offer)) return `${state.zones[offer.zoneId!].name} has changed hands.`;
  return option.effects.map(e => effectProblem(state, e)).find(p => p !== null) ?? null;
};

/** Fewer answers than this and there is nothing left to decide. */
const MIN_ANSWERS = 2;

/** Why the offer no longer makes sense, or null while it does: its reason has gone, or too few answers are left. */
const overtaken = (state: GameState, offer: Opportunity): string | null => {
  if (zoneChanged(state, offer)) return `${state.zones[offer.zoneId!].name} has changed hands.`;
  const reason = OFFER_TEMPLATES.find(t => t.id === offer.templateId)?.over?.(state, offer);
  if (reason) return reason;
  const problems = offer.options.map(option => optionProblem(state, offer, option)).filter(p => p !== null);
  return offer.options.length - problems.length < Math.min(MIN_ANSWERS, offer.options.length) ? problems[0] : null;
};

export const checkOpportunity = (state: GameState, opportunityId: string, optionId: string): CommandPreview => {
  const offer = openOpportunities(state).find(o => o.id === opportunityId);
  const option = offer?.options.find(o => o.id === optionId);
  if (!offer || !option) return refuse({ ap: 0 }, 'That offer is no longer open.');
  const problem = optionProblem(state, offer, option);
  if (problem) return refuse(option.cost, problem);
  return { cost: option.cost, ...canPay(state, state.playerFaction, option.cost) };
};

/** Mutates. Assumes checkOpportunity passed. */
export const takeOpportunity = (state: GameState, opportunityId: string, optionId: string): void => {
  const offer = state.opportunities!.find(o => o.id === opportunityId)!;
  const option = offer.options.find(o => o.id === optionId)!;
  state.opportunities = state.opportunities!.filter(o => o !== offer);
  pay(state, state.playerFaction, option.cost);
  // Effects may announce their own consequences, and those should follow the decision that caused them.
  const queue = state.eventQueue ?? [];
  state.eventQueue = [];
  const result = applyEffects(state, option.effects);
  const consequences = state.eventQueue;
  state.eventQueue = queue;
  const price = describeCost(option.cost);
  emit(state, {
    kind: 'opportunity', actor: state.playerFaction, importance: 2,
    zoneId: offer.zoneId, target: offer.partner,
    title: `${offer.title}: ${option.label.charAt(0).toLowerCase()}${option.label.slice(1)}`,
    text: `${sentence(result)}${price ? ` It cost ${price}.` : ''}`.trim(),
    data: { opportunityId: offer.id, status: 'taken' },
  });
  state.eventQueue = [...state.eventQueue, ...consequences];
};

const lapse = (state: GameState, reasonFor: (offer: Opportunity) => string | null): void => {
  const open = state.opportunities ?? [];
  const over = open.flatMap(offer => {
    const reason = reasonFor(offer);
    return reason === null ? [] : [{ offer, reason }];
  });
  if (over.length === 0) return;
  state.opportunities = open.filter(o => !over.some(row => row.offer === o));
  if (state.outcome) return;
  over.forEach(({ offer, reason }) => {
    emit(state, {
      kind: 'opportunity', actor: 'world', zoneId: offer.zoneId, target: state.playerFaction,
      title: `Offer lapsed: ${offer.title}`, text: reason,
      data: { opportunityId: offer.id, status: 'expired' },
    });
  });
};

/** Drops offers an order has just overtaken. Runs after every command but End Turn. */
export const dropOvertaken = (state: GameState): void => lapse(state, offer => overtaken(state, offer));

/** Ends offers whose time is up, and those the world has overtaken. Runs before the turn number moves on. */
export const closeOpportunities = (state: GameState): void =>
  lapse(state, offer => overtaken(state, offer) ?? (offer.expiresTurn <= state.turn ? 'Nobody waits for ever.' : null));

const build = (state: GameState, template: (typeof OFFER_TEMPLATES)[number]): Opportunity | null => {
  const offer = template.make(state);
  if (!offer) return null;
  const made: Opportunity = {
    id: nextId(state, 'offer'),
    templateId: template.id,
    title: offer.title,
    text: offer.text,
    ...(offer.zoneId ? { zoneId: offer.zoneId, holder: state.zones[offer.zoneId].controller } : {}),
    ...(offer.partner ? { partner: offer.partner } : {}),
    // Offers are made while the old turn is being resolved, for the turns that follow it.
    expiresTurn: state.turn + RULES.opportunities.turns,
    options: offer.options.map(o => ({
      id: o.id, label: o.label, cost: { ap: 1, ...o.cost }, effects: o.effects,
      detail: capitalised(describeEffects(state, o.effects)),
    })),
  };
  const possible = made.options.every(o => optionProblem(state, made, o) === null);
  // Points are refreshed before the player sees it, so only the rest of the price counts here.
  const affordable = made.options.some(o => canPay(state, state.playerFaction, { ...o.cost, ap: 0 }).ok);
  return possible && affordable ? made : null;
};

/** Tries templates in a random order, likelier ones first, until one fits the match as it stands. */
const drawOffer = (state: GameState): Opportunity | null => {
  const used = state.opportunitiesUsed ?? [];
  const open = new Set((state.opportunities ?? []).map(o => o.templateId));
  // Nothing comes back until everything has been seen.
  if (used.length >= OFFER_TEMPLATES.length) state.opportunitiesUsed = [];
  const pool = OFFER_TEMPLATES.filter(t => !open.has(t.id) && !(state.opportunitiesUsed ?? []).includes(t.id))
    .map(template => ({ template, order: random(state) ** (1 / (template.weight ?? 1)) }))
    .sort((a, b) => b.order - a.order);
  for (const { template } of pool) {
    const offer = build(state, template);
    if (offer) return offer;
  }
  return null;
};

/** Makes new offers for the coming turn. Runs before the turn number moves on. */
export const offerOpportunities = (state: GameState): void => {
  const { fromTurn, maxOpen, chanceWhenNone, chanceWhenOne } = RULES.opportunities;
  const next = state.turn + 1;
  if (next < fromTurn || next > RULES.maxTurns) return;
  const open = state.opportunities ?? [];
  if (open.length >= maxOpen) return;
  const first = (state.opportunitiesUsed ?? []).length === 0;
  if (!first && !chance(state, open.length === 0 ? chanceWhenNone : chanceWhenOne)) return;
  const offer = drawOffer(state);
  if (!offer) return;
  state.opportunities = [...open, offer];
  (state.opportunitiesUsed ??= []).push(offer.templateId);
  emit(state, {
    kind: 'opportunity', actor: 'world', importance: 2, zoneId: offer.zoneId, target: state.playerFaction,
    title: offer.title,
    text: `${offer.text} The offer stands for ${RULES.opportunities.turns} turns.`,
    data: { opportunityId: offer.id, status: 'offered' },
  });
};
