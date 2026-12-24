// One edition per finished turn: which events made the news, who tells them and in which words.
// Everything here is a pure function of the match seed, the turn and that turn's events.
import type { GameEvt } from '../../game/events';
import type { GameSession } from '../../game/session';
import type { FactionId, GameState } from '../../types/game';
import { factionColor } from '../../ui/factionVisuals';
import { factsOf, newsKindOf, newsWeight } from './newsworthy';
import type { Facts, Owners } from './newsworthy';
import { isOfferTitle } from './offers';
import { OUTLET_ORDER } from './outlets';
import type { OutletId } from './outlets';
import { EVENT_HEADLINES, HEADLINES, SECOND_LOOK } from './templates';
import type { HeadlineSet, NewsKind } from './templates';

export interface Story {
  id: string;
  /** null for a headline kept from the match record after the log let go of the event. */
  kind: NewsKind | null;
  outlet: OutletId;
  /** Which headline was used, e.g. "claim:tick:3". Empty when none was. */
  templateId: string;
  headline: string;
  /** What happened in plain words, with the numbers. */
  text: string;
  color: string;
  zoneId?: string;
}

export interface Edition {
  turn: number;
  lead: Story | null;
  /** The lead story again, as each of the other newsrooms sees it. */
  echoes: Story[];
  /** Everything else, biggest first. */
  rest: Story[];
}

/**
 * Stories of one kind per turn. A match has 20 turns, so a kind with at least ten headlines for each of its
 * places uses every headline at most twice. More events than places are left to the log.
 */
const PLACES: Partial<Record<NewsKind, number>> = { claim: 2, capture: 2, battle: 2 };
export const placesFor = (kind: NewsKind): number => PLACES[kind] ?? 1;
const MAX_STORIES = 8;
/** The log keeps this many events. Below it, nothing has been dropped yet. */
const LOG_LIMIT = 500;

interface Template {
  id: string;
  outlet: OutletId;
  text: string;
}

const flatten = (key: string, set: HeadlineSet): Template[] =>
  set.flatMap((lines, o) => lines.map((text, i) => ({ id: `${key}:${OUTLET_ORDER[o]}:${i}`, outlet: OUTLET_ORDER[o], text })));

const hash = (text: string): number => {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
};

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

/** The headline for a place in the paper. Turn and place walk through a shuffled list, so repeats stay far apart. */
const templateFor = (kind: NewsKind, seed: number, turn: number, place: number, evt: GameEvt): Template => {
  const own = evt.kind === 'world' && Object.prototype.hasOwnProperty.call(EVENT_HEADLINES, evt.data.eventId)
    ? evt.data.eventId as keyof typeof EVENT_HEADLINES : null;
  const key = own ?? kind;
  const list = shuffled(flatten(key, own ? EVENT_HEADLINES[own] : HEADLINES[kind]), seed, key);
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

export interface EditionInput {
  seed: number;
  turn: number;
  events: GameEvt[];
  player: FactionId;
  /** Who held each zone at the end of the turn. */
  owners: Owners;
  zoneName: (zoneId: string) => string | undefined;
}

export const buildEdition = ({ seed, turn, events, player, owners, zoneName }: EditionInput): Edition => {
  // A battle that ended with the zone changing hands is one story, told by the capture.
  const taken = new Set(events.filter(e => e.kind === 'capture').map(e => `${e.actor}:${e.zoneId}`));
  const ranked = events
    .flatMap((evt, order) => {
      // A campaign that has just been won is told by its vote.
      if (evt.kind === 'support' && taken.has(`${evt.actor}:${evt.zoneId}`)) return [];
      if (evt.kind === 'battle' && evt.data.captured && taken.has(`${evt.actor}:${evt.zoneId}`)) return [];
      const kind = newsKindOf(evt, player, owners);
      return kind ? [{ evt, kind, order, weight: newsWeight(evt, kind, player) }] : [];
    })
    .sort((a, b) => b.weight - a.weight || a.order - b.order);

  const used = new Map<NewsKind, number>();
  const stories: { story: Story; facts: Facts }[] = [];
  for (const { evt, kind } of ranked) {
    const place = used.get(kind) ?? 0;
    if (place >= placesFor(kind) || stories.length >= MAX_STORIES) continue;
    used.set(kind, place + 1);
    const template = templateFor(kind, seed, turn, place, evt);
    const facts = factsOf(evt, kind, evt.zoneId ? zoneName(evt.zoneId) : undefined, player);
    stories.push({
      facts,
      story: {
        id: evt.id,
        kind,
        outlet: template.outlet,
        templateId: template.id,
        headline: fill(template.text, facts),
        // The warning itself is addressed to the player and only true for one turn.
        text: kind === 'threat' ? `${facts.who} has moved forces next to ${facts.zone}.` : evt.text,
        color: evt.actor === 'world' ? 'var(--accent)' : factionColor(evt.actor),
        zoneId: evt.zoneId,
      },
    });
  }

  const [first, ...rest] = stories;
  if (!first) return { turn, lead: null, echoes: [], rest: [] };
  const echoes = secondLooks(seed, turn, first.story.outlet).map((look): Story => ({
    ...first.story,
    outlet: look.outlet,
    templateId: look.id,
    headline: fill(look.text, first.facts),
  }));
  return { turn, lead: first.story, echoes, rest: rest.map(s => s.story) };
};

/** False once events of that turn may have been dropped to keep the log short. */
const logHolds = (game: GameState, turn: number): boolean => {
  const log = game.log ?? [];
  if (log.length === 0) return false;
  return log.length < LOG_LIMIT || log[0].turn < turn;
};

const fromRecord = (game: GameState, turn: number): Edition => {
  const notable = (game.turnHistory?.find(r => r.turn === turn)?.notable ?? [])
    // What was decided at the player's desk was never a headline.
    .filter(title => !isOfferTitle(title));
  const seed = game.rng?.seed ?? 1;
  const stories = notable.map((headline, i): Story => ({
    id: `record_${turn}_${i}`,
    kind: null,
    outlet: OUTLET_ORDER[(hash(`${seed}:${turn}`) + i) % OUTLET_ORDER.length],
    templateId: '',
    headline,
    text: '',
    color: 'var(--accent)',
  }));
  return { turn, lead: stories[0] ?? null, echoes: [], rest: stories.slice(1) };
};

/** The edition of any finished turn, from the log while it lasts and from the match record after that. */
export const editionFor = ({ game }: GameSession, turn: number): Edition => {
  if (!logHolds(game, turn)) return fromRecord(game, turn);
  const record = game.turnHistory?.find(r => r.turn === turn);
  return buildEdition({
    seed: game.rng?.seed ?? 1,
    turn,
    events: (game.log ?? []).filter(e => e.turn === turn),
    player: game.playerFaction,
    owners: record?.owners ?? Object.fromEntries(Object.values(game.zones).map(z => [z.id, z.controller])),
    zoneName: id => game.zones[id]?.name,
  });
};
