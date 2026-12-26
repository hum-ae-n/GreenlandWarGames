// How each story is told: which headline of which newsroom, and what the other two make of it.
// The largest file of words in the game, and the picture that goes with them. edition.ts fetches it with the first End turn.
import type { GameEvt } from '../../game/events';
import { AMBITIONS } from '../../game/rules';
import { counterStep } from './counter';
import { RAISED_HEADLINES, SETTLED_HEADLINES } from './counterTemplates';
import { hash, placesFor } from './edition';
import type { EditionInput, Story } from './edition';
import { factsOf } from './facts';
import type { Facts } from './facts';
import { OUTLET_ORDER } from './outlets';
import type { OutletId } from './outlets';
import { EVENT_HEADLINES, HEADLINES, SECOND_LOOK } from './templates';
import type { HeadlineSet, NewsKind } from './templates';
import { ultimatumStep } from './ultimatum';
import { ULTIMATUM_HEADLINES } from './ultimatumTemplates';

export { NewsScene } from './NewsScene';
export { isOfferTitle } from './offers';

interface Template {
  id: string;
  outlet: OutletId;
  text: string;
}

const flatten = (key: string, set: HeadlineSet): Template[] =>
  set.flatMap((lines, o) => lines.map((text, i) => ({ id: `${key}:${OUTLET_ORDER[o]}:${i}`, outlet: OUTLET_ORDER[o], text })));

/** The same shuffle every time for the same seed and key. */
const shuffled = <T,>(items: readonly T[], seed: number, key: string): T[] => {
  const list = [...items];
  let x = hash(`${seed}:${key}`) || 1;
  for (let i = list.length - 1; i > 0; i--) {
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    const j = (x >>> 0) % (i + 1);
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
};

const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

const fill = (text: string, facts: Facts): string =>
  capital(text.replace(/\{(\w+)\}/g, (_, key: string) => facts[key as keyof Facts] ?? ''));

/** Turns that lie between two moves against the player's goal, at least. */
const COUNTER_GAP = 2;

/** The headline for a place in the paper. Turn and place walk through a shuffled list, so repeats stay far apart. */
const templateFor = (kind: NewsKind, place: number, evt: GameEvt, { seed, turn, player, goal }: EditionInput): Template => {
  const counter = counterStep(evt, player);
  if (counter && (goal || counter !== 'raised')) {
    const key = counter === 'raised' ? `counter_${goal}` : `counter_${counter}`;
    const set = counter === 'raised' ? RAISED_HEADLINES[goal!] : SETTLED_HEADLINES[counter];
    const list = shuffled(flatten(key, set), seed, key);
    // Counted from the first turn on which each can happen, in steps of the gap: six headlines last a match, and none is used twice.
    const first = AMBITIONS.fromTurn + (counter === 'raised' ? 0 : 1);
    return list[Math.floor(Math.max(0, turn - first) / COUNTER_GAP) % list.length];
  }
  const step = ultimatumStep(evt);
  const own = evt.kind === 'world' && Object.prototype.hasOwnProperty.call(EVENT_HEADLINES, evt.data.eventId)
    ? evt.data.eventId as keyof typeof EVENT_HEADLINES : null;
  const key = step ?? own ?? kind;
  const list = shuffled(flatten(key, step ? ULTIMATUM_HEADLINES[step] : own ? EVENT_HEADLINES[own] : HEADLINES[kind]), seed, key);
  return list[((turn - 1) * placesFor(kind) + place) % list.length];
};

/** How the other two newsrooms tell the lead story. Who gets the first word changes with the turn. */
const secondLooks = (seed: number, turn: number, first: OutletId): Template[] => {
  const others = OUTLET_ORDER.filter(o => o !== first);
  if (hash(`${seed}:${turn}`) % 2) others.reverse();
  return others.map(outlet => {
    const own = flatten('second', SECOND_LOOK).filter(t => t.outlet === outlet);
    const list = shuffled(own, seed, `second:${outlet}`);
    return list[(turn - 1) % list.length];
  });
};

/** An event as one newsroom tells it, and what its headline was made from. */
export const printStory = (evt: GameEvt, kind: NewsKind, place: number, input: EditionInput): { headline: string; template: Template; facts: Facts } => {
  const { player, zoneName } = input;
  const template = templateFor(kind, place, evt, input);
  const facts = factsOf(evt, kind, evt.zoneId ? zoneName(evt.zoneId) : undefined, player);
  return { headline: fill(template.text, facts), template, facts };
};

/** The lead story again, as each of the other newsrooms sees it. */
export const echoesOf = (lead: Story, facts: Facts, { seed, turn }: EditionInput): Story[] =>
  secondLooks(seed, turn, lead.outlet).map((look): Story => ({
    ...lead, outlet: look.outlet, templateId: look.id, headline: fill(look.text, facts),
  }));
