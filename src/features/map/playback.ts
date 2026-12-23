import type { FactionId, GameState } from '../../types/game';
import type { GameEvt } from '../../game/events';
import { neighborsOf, pathBetween, zoneDistance } from '../../game/adjacency';
import { isUntraced } from '../news/newsworthy';
import { GROUP_WORDS, UNIT_WORDS, caption, firstSentence, fromTitle, list } from './captions';
import type { CaptionPart, GroupKind } from './captions';
import type { RichEffect, WidePicture } from './effects';
import type { NewsCard } from './film';
import { CARD_MS, GLIDE_MS, HOLD_MS, NEWS_MS, READ_MS, stepMs } from './timing';
import type { FilmKind } from './types';

export type BeatKind = 'card' | 'move' | 'battle' | 'threat' | 'news' | 'income';

export interface Beat {
  kind: BeatKind;
  /** Place of its first event in the turn. */
  order: number;
  /** Which part of the film it belongs to; see `sectionOf`. */
  section: number;
  /** The least important beats are left out when a turn is too long. */
  weight: number;
  zoneIds: string[];
  /** Where the camera looks; empty means the whole map. */
  focus: string[];
  /** Played one after another; effects in the same step start together, slightly apart. */
  steps: RichEffect[][];
  /** The event behind each step, for its sound. */
  cues: GameEvt[];
  faction: FactionId | 'world';
  caption: CaptionPart[];
  /** Shown until a battle is decided, so that the caption does not give the result away. */
  intro?: CaptionPart[];
  news?: NewsCard;
  /** Owner of each zone just before this beat, where the events tell. */
  before: Map<string, FactionId | null>;
  /** Owner of each zone once this beat is over. */
  owners: Map<string, FactionId | null>;
  /** Further events of the same sort join this beat. */
  group?: string;
  names: string[];
}

export interface PlanOptions {
  what?: FilmKind;
  /** The state before the events. */
  old?: GameState | null;
  /** Whether the player can see a zone. What happens in the fog stays there. */
  visible: (zoneId: string) => boolean;
}

const MAJORS: FactionId[] = ['usa', 'russia', 'china', 'eu'];
const OTHERS = 5;
const MY_BATTLES = 6;
const WORLD = 7;
const NUCLEAR = 8;
const INCOME = 9;
/** Beats kept for each part: a leading rival, the smaller powers together, the world. */
const CAPS: Record<number, number> = { 1: 3, 2: 3, 3: 3, 4: 3, [OTHERS]: 2, [WORLD]: 3 };
const MAX_GROUP = 4;
/** Film time before it is paced. Longer turns lose their smallest beats: routine first, then the rest. */
const FULL_MS = 12000;
const ROUTINE = 30;
const MAX_RAW_MS = 15600;
const ALWAYS = 1000;

/** Policies that a target will not thank you for. */
const HOSTILE = /protest|council|force|campaign|patrol|exercise|intelligence|base/;

export const beatMs = (beat: Beat): number => {
  const shown = beat.steps.reduce((sum, step) => sum + stepMs(step), 0);
  const read = beat.kind === 'card' ? CARD_MS : beat.news ? NEWS_MS : READ_MS;
  return Math.max(shown, read) + (beat.kind === 'card' ? 0 : GLIDE_MS + HOLD_MS);
};

export const filmMs = (beats: Beat[]): number => beats.reduce((sum, b) => sum + beatMs(b), 0);

/** Which picture tells a story that has no zone of its own. */
const pictureFor = (e: GameEvt): WidePicture | null => {
  const words = `${e.title} ${e.kind === 'world' ? e.data.eventId.replace(/_/g, ' ') : ''}`.toLowerCase();
  if (/storm|vortex|blizzard|\bwind|\bcold|\bfog\b|weather/.test(words)) return 'storm';
  if (e.kind === 'environment' && e.data.iceChange !== 0) return 'ice';
  if (/\b(ice|melt|thaw|iceberg)/.test(words)) return 'ice';
  return e.kind === 'environment' ? 'storm' : null;
};

const isEpisode = (b: Beat): boolean => b.owners.size > 0 || b.kind === 'battle';

/**
 * Turns a finished turn into a film: the season card, each leading rival in turn, the smaller powers,
 * the player's battles, the world, nuclear steps and income. What happened to one zone always plays in
 * the order it happened, so a zone never changes hands before the battle for it.
 */
export const planBeats = (events: GameEvt[], state: GameState, options: PlanOptions): Beat[] => {
  const { what = 'turn', old, visible } = options;
  const me = state.playerFaction;
  const beats: Beat[] = [];
  const name = (id: string): string => state.zones[id]?.name ?? 'the Arctic';

  // ---- who held what, and when ----
  const changes = new Map<string, { i: number; before: FactionId | null; after: FactionId }[]>();
  const fought = new Set<string>();
  events.forEach((e, i) => {
    if (e.kind === 'battle') fought.add(e.data.zoneId);
    if ((e.kind !== 'claim' && e.kind !== 'capture') || !e.zoneId || e.actor === 'world') return;
    const before = e.kind === 'capture' ? e.data.previousOwner : null;
    changes.set(e.zoneId, [...(changes.get(e.zoneId) ?? []), { i, before, after: e.actor }]);
  });
  const ownerBefore = (zone: string, i: number): FactionId | null | undefined => {
    const all = changes.get(zone) ?? [];
    const next = all.find(c => c.i >= i);
    return next ? next.before : all[all.length - 1]?.after;
  };
  /** Several things happened to this zone: keep each on its own, so that their order can be kept. */
  const busy = (zone: string): boolean => fought.has(zone) || (changes.get(zone)?.length ?? 0) > 1;

  const sectionOf = (f: FactionId | 'world'): number => {
    if (f === 'world') return WORLD;
    const i = MAJORS.indexOf(f);
    return i >= 0 && f !== me ? i + 1 : OTHERS;
  };

  type Draft = Pick<Beat, 'kind' | 'caption'> & Partial<Beat> & { groupKind?: GroupKind };
  const add = (e: GameEvt, i: number, zones: string[], weight: number, draft: Draft): Beat => {
    const { groupKind, ...rest } = draft;
    const target = zones[zones.length - 1];
    const group = groupKind && !zones.some(busy) ? `${groupKind}:${rest.faction ?? e.actor}` : undefined;
    const remember = (b: Beat): void => zones.forEach(z => {
      const o = ownerBefore(z, i);
      if (o !== undefined && !b.before.has(z)) b.before.set(z, o);
    });
    if (group && groupKind) {
      const at = beats.findIndex(b => b.group === group && b.names.length < MAX_GROUP);
      const b = beats[at];
      // Join an earlier beat of the same sort, unless something else happened in that zone in between.
      if (b && !beats.slice(at).some(x => x !== b && zones.some(z => x.zoneIds.includes(z)))) {
        const known = b.names.includes(name(target));
        b.zoneIds.push(...zones);
        remember(b);
        if (!known) {
          b.focus = [...b.names.length > 1 ? b.focus : b.focus.slice(-1), target];
          b.names.push(name(target));
          b.steps[0].push(...(rest.steps?.[0] ?? []));
          b.caption = caption(state, b.faction as FactionId, GROUP_WORDS[groupKind](list(b.names)));
        }
        b.weight += 4;
        return b;
      }
    }
    const beat: Beat = {
      order: i, section: sectionOf(e.actor), weight: weight + e.importance * 5, zoneIds: zones, focus: zones, steps: [], cues: [e],
      faction: e.actor, before: new Map(), owners: new Map(), names: target ? [name(target)] : [], ...rest, group,
    };
    remember(beat);
    beats.push(beat);
    return beat;
  };

  /** Full-map news: a picture for ice, weather and nuclear steps, a card for everything else. */
  const headline = (e: GameEvt, i: number, weight: number, picture: WidePicture | null, tone: NewsCard['tone'] = 'neutral'): Beat =>
    add(e, i, [], weight, {
      kind: 'news',
      caption: fromTitle(state, e.actor, e.title),
      steps: picture ? [[{ kind: 'wide', picture, rising: rises(e) }]] : [],
      news: picture ? undefined : { title: e.title, text: firstSentence(e.text), tone },
    });

  const rises = (e: GameEvt): boolean => {
    if (e.kind === 'environment') return e.data.iceChange > 0;
    if (e.kind !== 'nuclear') return false;
    const steps = ['peacetime', 'elevated', 'defcon3', 'defcon2', 'defcon1'];
    return steps.indexOf(e.data.to) >= steps.indexOf(e.data.from);
  };

  /** The two zones closest to each other, one of each side. */
  const link = (a: FactionId, b: FactionId): [string, string] | null => {
    const of = (f: FactionId): string[] => Object.values(state.zones).filter(z => z.controller === f).map(z => z.id);
    let best: [string, string] | null = null;
    let steps = Infinity;
    of(a).forEach(p => of(b).forEach(q => {
      const d = zoneDistance(p, q);
      if (d < steps) [best, steps] = [[p, q], d];
    }));
    return best;
  };

  /** Something between a rival and the player that is about no zone in particular. */
  const dealing = (e: GameEvt, i: number, rival: FactionId, weight: number, friendly: boolean): void => {
    const ends = link(rival, me);
    if (!ends) {
      headline(e, i, weight, null, friendly ? 'good' : 'neutral');
      return;
    }
    add(e, i, ends, weight, {
      kind: 'move', section: sectionOf(rival), faction: rival, names: [],
      steps: [[{ kind: 'link', fromZoneId: ends[0], zoneId: ends[1], faction: rival, tone: friendly ? 'good' : 'bad' }]],
      caption: fromTitle(state, e.actor, e.title),
    });
  };

  // ---- one event after another ----
  const show = (e: GameEvt, i: number): void => {
    const zone = e.zoneId && state.zones[e.zoneId] ? e.zoneId : undefined;
    const actor = e.actor === 'world' ? null : e.actor;
    switch (e.kind) {
      case 'claim': {
        if (!zone || !actor) return;
        add(e, i, [zone], 65, {
          kind: 'move', groupKind: 'claim', steps: [[{ kind: 'claim', zoneId: zone, faction: actor }]],
          caption: caption(state, actor, `claims ${name(zone)}`),
        }).owners.set(zone, actor);
        return;
      }
      case 'battle': {
        const b = e.data;
        const at = state.zones[b.zoneId] ? b.zoneId : zone;
        if (!at) return;
        const mine = b.attacker === me || b.defender === me;
        add(e, i, [at], mine ? 120 : 70, {
          kind: 'battle', faction: b.attacker, section: mine ? MY_BATTLES : sectionOf(b.attacker),
          steps: [[{
            kind: 'battle', zoneId: at, attacker: b.attacker, defender: b.defender, success: b.success,
            attackerUnits: b.attackerUnits, defenderUnits: b.defenderUnits,
          }]],
          intro: caption(state, b.attacker, `attacks ${name(at)}, held by`, b.defender),
          caption: caption(state, b.attacker, b.success ? `wins at ${name(at)} against` : `is beaten back at ${name(at)} by`, b.defender),
        });
        return;
      }
      case 'capture': {
        if (!zone || !actor) return;
        const from = e.data.previousOwner;
        const fx: RichEffect = { kind: 'capture', zoneId: zone, faction: actor, previousOwner: from, fromZoneId: e.data.fromZoneId };
        const text = caption(state, actor, `captures ${name(zone)}${from ? ' from' : ''}`, from);
        // A capture belongs to its own battle, even when other news came between the two.
        const fight = beats.filter(b => b.zoneIds.includes(zone) && isEpisode(b)).pop();
        if (fight?.kind === 'battle' && fight.faction === actor && fight.owners.size === 0) {
          fight.steps.push([fx]);
          fight.cues.push(e);
          fight.caption = text;
          fight.weight += 25;
          fight.owners.set(zone, actor);
          return;
        }
        add(e, i, [zone], from === me ? 120 : 95, {
          kind: 'move', steps: [[fx]], caption: text, section: from === me ? MY_BATTLES : sectionOf(actor),
        }).owners.set(zone, actor);
        return;
      }
      case 'move': {
        const path = e.data.path.filter(z => state.zones[z]);
        if (!actor || path.length < 2 || !path.some(visible)) return;
        add(e, i, path, 14, {
          kind: 'move', groupKind: 'move', focus: [path[0], path[path.length - 1]],
          steps: [[{ kind: 'move', path, faction: actor, unitType: e.data.unitType }]],
          caption: caption(state, actor, `moves ${UNIT_WORDS[e.data.unitType] ?? 'forces'} to ${name(path[path.length - 1])}`),
        });
        return;
      }
      case 'build': {
        if (!zone || !actor || !visible(zone)) return;
        add(e, i, [zone], 10, {
          kind: 'move', groupKind: 'build', steps: [[{ kind: 'build', zoneId: zone, faction: actor, unitType: e.data.unitType }]],
          caption: caption(state, actor, `deploys ${UNIT_WORDS[e.data.unitType] ?? 'forces'} to ${name(zone)}`),
        });
        return;
      }
      case 'threat': {
        const { by } = e.data;
        const at = state.zones[e.data.zoneId] ? e.data.zoneId : zone;
        if (!at) return;
        const held = (z: string): boolean => state.zones[z]?.controller === by;
        // The arrow comes from their side: a zone of theirs next door, or the way from their nearest one.
        const near = neighborsOf(at).find(held)
          ?? pathBetween(at, Object.keys(state.zones).filter(held).sort((a, b) => zoneDistance(at, a) - zoneDistance(at, b))[0] ?? at)[1];
        add(e, i, [at], 130, {
          kind: 'threat', focus: near ? [near, at] : [at], groupKind: 'threat', faction: by, section: sectionOf(by),
          steps: [[{ kind: 'threat', zoneId: at, fromZoneId: near, faction: by }]],
          caption: caption(state, by, `is massing next to ${name(at)}`),
        });
        return;
      }
      case 'zone_action': {
        if (!zone || !actor || actor === me) return;
        const mine = state.zones[zone].controller === me;
        if (!mine && !visible(zone)) return;
        add(e, i, [zone], mine ? 35 : 2, {
          kind: 'move', groupKind: mine ? undefined : 'work', steps: [[{ kind: 'work', zoneId: zone, faction: actor }]],
          caption: fromTitle(state, actor, e.title),
        });
        return;
      }
      case 'policy': {
        if (!actor || actor === me) return;
        // The player feels it but never learns who it was.
        if (isUntraced(e)) {
          if (e.target === me) headline({ ...e, actor: 'world' }, i, 36, null).section = WORLD;
          return;
        }
        if (e.target === me) return dealing(e, i, actor, 36, e.data.accepted && !HOSTILE.test(e.data.actionId));
        if (!zone || !visible(zone)) return;
        add(e, i, [zone], 2, {
          kind: 'move', groupKind: 'work', steps: [[{ kind: 'work', zoneId: zone, faction: actor }]],
          caption: fromTitle(state, actor, e.title),
        });
        return;
      }
      case 'deal':
      case 'sanction': {
        const rival = actor && actor !== me ? actor : e.target;
        if (!rival || rival === me || (actor !== me && e.target !== me) || e.importance < 2) return;
        const good = e.kind === 'deal' ? e.data.status === 'signed' || e.data.status === 'expired' : e.data.status === 'lifted';
        return dealing(e, i, rival, 30, good);
      }
      case 'tension': {
        if (e.importance < 2 || e.data.with === me) return;
        const levels = ['cooperation', 'competition', 'confrontation', 'crisis', 'conflict'];
        return dealing(e, i, e.data.with, 34, levels.indexOf(e.data.to) < levels.indexOf(e.data.from));
      }
      case 'crisis':
      case 'discovery':
      case 'environment':
      case 'world': {
        const tone = e.kind === 'crisis' ? 'crisis' : e.kind === 'discovery' ? 'discovery' : 'environment';
        const weight = e.kind === 'crisis' ? 60 : e.kind === 'discovery' ? 50 : e.kind === 'environment' ? 44 : 38;
        // Weather can close more zones than the one the event names.
        const closed = e.kind !== 'environment' || !zone ? [] : Object.keys(state.zones)
          .filter(z => z !== zone && (state.blockedZones?.[z] ?? 0) > (old?.blockedZones?.[z] ?? 0) && old);
        if (!zone) {
          if (e.importance >= 2) headline(e, i, weight, e.kind === 'crisis' ? null : pictureFor(e), e.kind === 'crisis' ? 'crisis' : 'neutral').section = WORLD;
          return;
        }
        const zones = [...closed, zone];
        add(e, i, zones, weight, {
          kind: 'news', section: WORLD, faction: 'world',
          steps: [zones.map(z => ({ kind: 'alert', zoneId: z, tone }))],
          caption: [{ text: e.title.includes(name(zone)) ? e.title : `${e.title}: ${list([zone, ...closed].map(name))}` }],
        });
        return;
      }
      case 'opportunity': {
        if (e.data.status !== 'offered' || !zone) return;
        add(e, i, [zone], 28, {
          kind: 'news', section: WORLD, faction: 'world', steps: [[{ kind: 'chance', zoneId: zone }]],
          caption: [{ text: e.title }],
        });
        return;
      }
      case 'goal': {
        if (actor && actor !== me && e.importance >= 2) headline(e, i, 90, null, 'crisis').section = WORLD;
        return;
      }
      case 'nuclear': {
        if (e.actor !== 'world' && e.scope === 'you') return;
        headline(e, i, 110, 'nuclear').section = NUCLEAR;
        return;
      }
      case 'income': {
        const mine = Object.values(state.zones).filter(z => z.controller === me).map(z => z.id);
        if (!e.title.startsWith('Income: ')) {
          // Money lost to a blockade or the like
          if (zone) {
            add(e, i, [zone], 42, {
              kind: 'news', section: WORLD, faction: 'world', caption: [{ text: e.title }],
              steps: [[{ kind: 'alert', zoneId: zone, tone: 'crisis' }]],
            });
          }
          return;
        }
        const text = e.title.replace('Income: ', '');
        if (mine.length === 0 || text === 'no change') return;
        const beat = add(e, i, mine, ALWAYS, {
          kind: 'income', section: INCOME, faction: me, names: [],
          steps: [[{ kind: 'income', zoneIds: mine, text, faction: me }]],
          caption: caption(state, me, `income: ${text}`),
        });
        // It touches nothing, so it holds no zone back.
        beat.zoneIds = [];
        return;
      }
    }
  };

  // The player's own orders have been seen already, unless this is about one of them.
  events.forEach((e, i) => {
    if (what === 'order' ? e.scope !== 'you' : e.scope === 'you' && e.kind !== 'discovery' && e.kind !== 'income') return;
    show(e, i);
  });
  if (what === 'order') return beats;
  const card = cardBeat(events);
  return [card, ...arrange(trim(beats, filmMs([card])))];
};

/** The new season. When it comes with ice on the move, the map shows that behind the card. */
const cardBeat = (events: GameEvt[]): Beat => {
  const ice = events.find(e => e.kind === 'environment' && !e.zoneId && e.importance < 2);
  const steps: RichEffect[][] = ice?.kind === 'environment'
    ? [[{ kind: 'wide', picture: 'ice', rising: ice.data.iceChange > 0 }]] : [];
  return {
    kind: 'card', order: -1, section: 0, weight: ALWAYS, zoneIds: [], focus: [], steps, cues: [], faction: 'world',
    caption: [{ text: ice?.title ?? 'The Arctic moves' }], before: new Map(), owners: new Map(), names: [],
  };
};

/** Leaves out the least important beats until the turn fits its time. */
const trim = (beats: Beat[], taken: number): Beat[] => {
  const kept = new Set<Beat>();
  const count = new Map<number, number>();
  [...beats].sort((a, b) => b.weight - a.weight).forEach(b => {
    const n = count.get(b.section) ?? 0;
    // Routine work is only worth showing when a rival did nothing else.
    if (n >= (CAPS[b.section] ?? Infinity) || (b.group?.startsWith('work') && n > 0)) return;
    count.set(b.section, n + 1);
    kept.add(b);
  });
  const byWeight = [...kept].sort((a, b) => a.weight - b.weight);
  for (const beat of byWeight) {
    if (taken + filmMs([...kept]) <= (beat.weight < ROUTINE ? FULL_MS : MAX_RAW_MS) || beat.weight >= ALWAYS) break;
    kept.delete(beat);
  }
  return beats.filter(b => kept.has(b));
};

/** Section by section, but never at the cost of the order in which things happened to one zone. */
const arrange = (beats: Beat[]): Beat[] => {
  const waits = (b: Beat, left: Beat[]): boolean => left.some(x => x.order < b.order
    && (isEpisode(x) || isEpisode(b)) && x.zoneIds.some(z => b.zoneIds.includes(z)));
  const left = [...beats].sort((a, b) => a.section - b.section || a.order - b.order);
  const out: Beat[] = [];
  // The earliest beat never waits, so this always finds one.
  while (left.length > 0) out.push(...left.splice(left.findIndex(b => !waits(b, left)), 1));
  return out;
};

/** The owner each zone shows when the film begins, where the events tell. */
export const startingOwners = (beats: Beat[]): Map<string, FactionId | null> => {
  const owners = new Map<string, FactionId | null>();
  beats.forEach(b => b.before.forEach((o, z) => {
    if (!owners.has(z)) owners.set(z, o);
  }));
  return owners;
};
