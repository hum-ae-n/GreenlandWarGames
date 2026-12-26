// One edition per finished turn: which events made the news, who tells them and in which words.
// Everything here is a pure function of the match seed, the turn and that turn's events.
import type { GameEvt } from '../../game/events';
import { ambitionOf } from '../../game/rules';
import type { AmbitionId } from '../../game/rules';
import type { GameSession } from '../../game/session';
import type { FactionId, GameState } from '../../types/game';
import { factionColor } from '../../ui/factionVisuals';
import { counterStep } from './counter';
import { late } from './late';
import { newsKindOf, newsName, newsWeight } from './newsworthy';
import type { Owners } from './newsworthy';
import { OUTLET_ORDER } from './outlets';
import type { OutletId } from './outlets';
import type { NewsKind } from './templates';
import { ultimatumStep } from './ultimatum';

/** The headlines. They come with the first End turn, and until then a page is a proof: the same stories in plain words. */
export const press = late(() => import('./press'));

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
  /** Only on a proof: sets the page again, now with the headlines. */
  reprint?: () => Edition;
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

export const hash = (text: string): number => {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
};

export interface EditionInput {
  seed: number;
  turn: number;
  events: GameEvt[];
  player: FactionId;
  /** Who held each zone at the end of the turn. */
  owners: Owners;
  zoneName: (zoneId: string) => string | undefined;
  /** What the player has declared. A rival's move against it is told by what it is about. */
  goal?: AmbitionId;
}

/** What a proof says over a story. A private decision has only a private title, so nobody quotes that. */
const plainHeadline = (evt: GameEvt, kind: NewsKind, text: string): string =>
  kind === 'venture' ? `${newsName(evt.actor)} has decided something. The headline writer has not`
    : kind === 'threat' ? text.replace(/\.$/, '') : evt.title;

export const buildEdition = (input: EditionInput): Edition => {
  const { turn, events, player, owners, zoneName } = input;
  const words = press.get();
  if (!words) void press.load();
  // A battle that ended with the zone changing hands is one story, told by the capture.
  const taken = new Set(events.filter(e => e.kind === 'capture').map(e => `${e.actor}:${e.zoneId}`));
  // An answer to a rival's move is told by how it ended. The decision behind it stands right before that in the log.
  const told = new Set(events.flatMap((e, i) => (counterStep(e, player) === 'answered'
    ? events.slice(0, i).filter(x => x.kind === 'opportunity' && x.target === e.target).slice(-1).map(x => x.id) : [])));
  const ranked = events
    .flatMap((evt, order) => {
      if (told.has(evt.id)) return [];
      // A campaign that has just been won is told by its vote.
      if (evt.kind === 'support' && taken.has(`${evt.actor}:${evt.zoneId}`)) return [];
      if (evt.kind === 'battle' && evt.data.captured && taken.has(`${evt.actor}:${evt.zoneId}`)) return [];
      const kind = newsKindOf(evt, player, owners);
      return kind ? [{ evt, kind, order, weight: newsWeight(evt, kind, player) }] : [];
    })
    .sort((a, b) => b.weight - a.weight || a.order - b.order);

  const used = new Map<NewsKind | 'counter', number>();
  const stories: Story[] = [];
  let echoes: Story[] = [];
  for (const { evt, kind } of ranked) {
    // A move against the player's goal has a place of its own beside the other news of the world.
    const column = counterStep(evt, player) ? 'counter' : kind;
    const place = used.get(column) ?? 0;
    if (place >= placesFor(kind) || stories.length >= MAX_STORIES) continue;
    used.set(column, place + 1);
    // The warning itself is addressed to the player and only true for one turn.
    const text = evt.kind === 'threat'
      ? `${newsName(evt.data.by)} has ${ultimatumStep(evt) ? 'made a demand, and has moved forces next to' : 'moved forces next to'} ${(evt.zoneId && zoneName(evt.zoneId)) || 'the High Arctic'}.` : evt.text;
    const printed = words?.printStory(evt, kind, place, input);
    const story: Story = {
      id: evt.id,
      kind,
      outlet: printed?.template.outlet ?? 'saltwind',
      templateId: printed?.template.id ?? '',
      headline: printed?.headline ?? plainHeadline(evt, kind, text),
      text,
      color: evt.actor === 'world' ? 'var(--accent)' : factionColor(evt.actor),
      zoneId: evt.zoneId,
    };
    if (words && printed && stories.length === 0) echoes = words.echoesOf(story, printed.facts, input);
    stories.push(story);
  }

  const [lead = null, ...rest] = stories;
  return { turn, lead, echoes, rest, ...(words ? {} : { reprint: () => buildEdition(input) }) };
};

/** False once events of that turn may have been dropped to keep the log short. */
const logHolds = (game: GameState, turn: number): boolean => {
  const log = game.log ?? [];
  if (log.length === 0) return false;
  return log.length < LOG_LIMIT || log[0].turn < turn;
};

const fromRecord = (game: GameState, turn: number): Edition => {
  const words = press.get();
  if (!words) void press.load();
  // What was decided at the player's desk was never a headline, and only the press can tell. A proof leaves the page empty.
  const notable = words ? (game.turnHistory?.find(r => r.turn === turn)?.notable ?? []).filter(title => !words.isOfferTitle(title)) : [];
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
  return { turn, lead: stories[0] ?? null, echoes: [], rest: stories.slice(1), ...(words ? {} : { reprint: () => fromRecord(game, turn) }) };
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
    goal: ambitionOf(game, game.playerFaction)?.id,
  });
};
