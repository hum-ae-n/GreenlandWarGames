// Time-limited offers to the player: when they come, what taking one does, and when they lapse.
import type { FactionId, GameState } from '../types/game';
import { applyEffects, describeEffects, effectProblem } from './commands/offerEffects';
import type { OfferEffect } from './commands/offerEffects';
import { OFFER_TEMPLATES } from './commands/offerTemplates';
import { describeCost, refuse, sentence } from './commands/effects';
import { fileDeals } from './economics';
import type { EconomicState } from './economics';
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
  /** Set on an answer that ends a story, or a rival's move against the goal. */
  end?: StoryEnd;
}

/** How a story ends, told to the whole world. */
export interface StoryEnd {
  id: string;
  title: string;
  text: string;
}

/** Where an offer belongs in a story. */
export interface StoryMark {
  id: string;
  /** Short name of the story, e.g. "Greenland". */
  name: string;
  chapter: number;
  chapters: number;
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
  /** What it is, when it is not an ordinary offer: a chapter of a story, a rival's treaty, trade deal, ultimatum or move against the goal, or business with a pact. */
  kind?: OfferKind;
  story?: StoryMark;
  /** What silence brings. Without it nothing happens. */
  silence?: { text: string; effects: OfferEffect[]; end?: StoryEnd };
}

export type OfferKind = 'story' | 'treaty' | 'pact' | 'deal' | 'ultimatum' | 'counter';

/** What the match remembers of its stories. */
export interface StoryMemory {
  /** The stories of this match and the turn on which each chapter is due. */
  plan: { id: string; due: number[] }[];
  /** The answer to each chapter so far, or SILENT. */
  told: Record<string, string[]>;
  /** The other power in a story, once it has one. */
  partner: Record<string, FactionId>;
  /** The end each finished story came to. */
  ended: Record<string, string>;
}

/** Stands for a chapter that was left without an answer. */
export const SILENT = 'silent';

declare module '../types/game' {
  interface GameState {
    /** Offers the player can take now. */
    opportunities?: Opportunity[];
    /** Templates already used in this match. */
    opportunitiesUsed?: string[];
    stories?: StoryMemory;
  }
}

export const OPPORTUNITY_TEMPLATE_IDS: readonly string[] = OFFER_TEMPLATES.map(t => t.id);

/** Everything that waits for an answer: ordinary offers, story chapters, treaty questions and business with a pact. */
export const openOffers = (state: GameState): Opportunity[] =>
  (state.opportunities ?? []).filter(o => o.expiresTurn >= state.turn);

/** Only the ordinary offers. Goals and advice are built on these. */
export const openOpportunities = (state: GameState): Opportunity[] => openOffers(state).filter(o => !o.kind);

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
  // A countermove is over when there is nothing left that it could undo. A single answer is still an answer.
  if (offer.kind === 'counter') return offer.silence!.effects.map(e => effectProblem(state, e)).find(p => p !== null) ?? null;
  const reason = OFFER_TEMPLATES.find(t => t.id === offer.templateId)?.over?.(state, offer);
  if (reason) return reason;
  // A story goes on with whatever answers are left.
  if (offer.kind === 'story') return null;
  const problems = offer.options.map(option => optionProblem(state, offer, option)).filter(p => p !== null);
  return offer.options.length - problems.length < Math.min(MIN_ANSWERS, offer.options.length) ? problems[0] : null;
};

export const checkOpportunity = (state: GameState, opportunityId: string, optionId: string): CommandPreview => {
  const offer = openOffers(state).find(o => o.id === opportunityId);
  const option = offer?.options.find(o => o.id === optionId);
  if (!offer || !option) return refuse({ ap: 0 }, 'That offer is no longer open.');
  const problem = optionProblem(state, offer, option);
  if (problem) return refuse(option.cost, problem);
  return { cost: option.cost, ...canPay(state, state.playerFaction, option.cost) };
};

const remember = (state: GameState, offer: Opportunity, answer: string): void => {
  if (offer.story && state.stories) (state.stories.told[offer.story.id] ??= []).push(answer);
};

/** How a countermove went. An answer is the player's news, silence is the rival's. */
const finishCounter = (state: GameState, offer: Opportunity, end: StoryEnd | undefined, result: string): void => {
  const me = state.playerFaction;
  const answered = end?.id === 'answered';
  if (end) emit(state, {
    kind: 'world', actor: answered ? me : offer.partner!, target: answered ? offer.partner : me, importance: answered ? 1 : 2, zoneId: offer.zoneId,
    title: end.title, text: [end.text, result].filter(Boolean).join(' '), data: { eventId: 'counter_settled' },
  });
};

const finishStory = (state: GameState, offer: Opportunity, end: StoryEnd | undefined): void => {
  if (!end || !offer.story) return;
  if (state.stories) state.stories.ended[offer.story.id] = end.id;
  emit(state, {
    kind: 'world', actor: 'world', importance: 2, zoneId: offer.zoneId, target: offer.partner,
    title: end.title, text: end.text, data: { eventId: `story_${offer.story.id}_${end.id}` },
  });
};

/**
 * Mutates. Assumes checkOpportunity passed. With the books at hand a deal signed here is entered at once;
 * without them it waits in `dealsToFile` until the turn ends, and is paid all the same.
 */
export const takeOpportunity = (state: GameState, opportunityId: string, optionId: string, economy?: EconomicState): void => {
  const offer = state.opportunities!.find(o => o.id === opportunityId)!;
  const option = offer.options.find(o => o.id === optionId)!;
  state.opportunities = state.opportunities!.filter(o => o !== offer);
  pay(state, state.playerFaction, option.cost);
  // Effects may announce their own consequences, and those should follow the decision that caused them.
  const queue = state.eventQueue ?? [];
  state.eventQueue = [];
  const result = applyEffects(state, option.effects);
  if (economy) fileDeals(state, economy);
  const consequences = state.eventQueue;
  state.eventQueue = queue;
  const price = describeCost(option.cost);
  remember(state, offer, option.id);
  emit(state, {
    kind: 'opportunity', actor: state.playerFaction, importance: 2,
    zoneId: offer.zoneId, target: offer.partner,
    title: `${offer.title}: ${option.label.charAt(0).toLowerCase()}${option.label.slice(1)}`,
    text: `${sentence(result)}${offer.kind === 'counter' && option.end ? ` ${option.end.text}` : ''}${price ? ` It cost ${price}.` : ''}`.trim(),
    data: { opportunityId: offer.id, status: 'taken' },
  });
  state.eventQueue = [...state.eventQueue, ...consequences];
  finishStory(state, offer, option.end);
  if (offer.kind === 'counter') finishCounter(state, offer, option.end, '');
};

const EXPIRED = 'Nobody waits for ever.';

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
    const counter = offer.kind === 'counter';
    // A move that has been overtaken undoes nothing.
    const silence = counter && reason !== EXPIRED ? undefined : offer.silence;
    const queue = state.eventQueue ?? [];
    state.eventQueue = [];
    const result = silence ? sentence(applyEffects(state, silence.effects)) : '';
    const consequences = state.eventQueue;
    state.eventQueue = queue;
    emit(state, {
      kind: 'opportunity', actor: 'world', zoneId: offer.zoneId, target: state.playerFaction,
      ...(offer.kind === 'story' ? { importance: 2 as const } : {}),
      title: `Offer lapsed: ${offer.title}`,
      text: counter && silence ? result : silence ? [reason === EXPIRED ? silence.text : reason, result].filter(Boolean).join(' ') : reason,
      data: { opportunityId: offer.id, status: 'expired' },
    });
    state.eventQueue = [...state.eventQueue, ...consequences];
    remember(state, offer, SILENT);
    finishStory(state, offer, silence?.end);
    if (counter) finishCounter(state, offer, silence?.end, result);
  });
};

/** Drops offers an order has just overtaken. Runs after every command but End Turn. */
export const dropOvertaken = (state: GameState): void => lapse(state, offer => overtaken(state, offer));

/** Ends offers whose time is up, and those the world has overtaken. Runs before the turn number moves on. */
export const closeOpportunities = (state: GameState): void =>
  lapse(state, offer => overtaken(state, offer) ?? (offer.expiresTurn <= state.turn ? EXPIRED : null));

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
  const open = new Set(openOpportunities(state).map(o => o.templateId));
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
  // Stories and treaty questions wait beside these and never take their place.
  const open = openOpportunities(state);
  if (open.length >= maxOpen) return;
  const first = (state.opportunitiesUsed ?? []).length === 0;
  if (!first && !chance(state, open.length === 0 ? chanceWhenNone : chanceWhenOne)) return;
  const offer = drawOffer(state);
  if (!offer) return;
  state.opportunities = [...(state.opportunities ?? []), offer];
  (state.opportunitiesUsed ??= []).push(offer.templateId);
  emit(state, {
    kind: 'opportunity', actor: 'world', importance: 2, zoneId: offer.zoneId, target: state.playerFaction,
    title: offer.title,
    text: `${offer.text} The offer stands for ${RULES.opportunities.turns} turns.`,
    data: { opportunityId: offer.id, status: 'offered' },
  });
};

/** What a special offer is made of. The words for each answer come from its effects. */
export interface OfferDraft {
  kind: OfferKind;
  templateId: string;
  title: string;
  text: string;
  zoneId?: string;
  partner?: FactionId;
  /** Turns it can be taken, the coming one included. */
  turns: number;
  story?: StoryMark;
  options: { id: string; label: string; cost: ActionCost; effects: OfferEffect[]; end?: StoryEnd }[];
  silence?: Opportunity['silence'];
  /** Another event has already told the player. */
  quiet?: boolean;
}

/** Puts a special offer on the desk for the coming turn. Runs while a turn is being resolved. */
export const addOffer = (state: GameState, draft: OfferDraft): Opportunity => {
  const { turns, options, quiet, ...rest } = draft;
  const offer: Opportunity = {
    ...rest,
    id: nextId(state, 'offer'),
    expiresTurn: state.turn + turns,
    options: options.map(o => ({ ...o, detail: capitalised(describeEffects(state, o.effects)) })),
  };
  state.opportunities = [...(state.opportunities ?? []), offer];
  if (!quiet) emit(state, {
    kind: 'opportunity', actor: 'world', importance: 2, zoneId: offer.zoneId, target: state.playerFaction,
    title: offer.title,
    text: `${offer.text} ${turns === 1 ? 'It needs an answer next turn.' : `The offer stands for ${turns} turns.`}`,
    data: { opportunityId: offer.id, status: 'offered' },
  });
  return offer;
};

/** Takes an offer off the desk without a word. For one that is about to be made again. */
export const withdrawOffer = (state: GameState, offer: Opportunity): void => {
  state.opportunities = (state.opportunities ?? []).filter(o => o !== offer);
};
