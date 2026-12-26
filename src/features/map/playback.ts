import type { FactionId, GameState } from '../../types/game';
import type { GameEvt } from '../../game/events';
import { SUPPORT } from '../../game/support';
import { ICE, SEA_ROUTES, breakersNeeded, closedSeasonLine } from '../../game/ice';
import { hasCard } from '../../game/acts';
import { neighborsOf, pathBetween, zoneDistance } from '../../game/adjacency';
import { isUntraced } from '../news/newsworthy';
import type { UnitType } from '../../game/military';
import { GROUP_WORDS, SHORT_WORDS, caption, firstSentence, fromTitle, list } from './captions';
import type { CaptionPart, GroupKind } from './captions';
import type { RichEffect, WidePicture } from './effects';
import type { NewsCard } from './film';
import { CARD_MS, GLIDE_MS, HOLD_MS, MAX_RAW_MS, NEWS_MS, QUIET_MS, READ_MS, pacedMs, stepMs } from './timing';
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
  /** Above 1 slows the effects down, below 1 speeds them up. */
  pace: number;
  /** Everything small in one picture. A turn with nothing but these is a quiet one. */
  quiet?: boolean;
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
const PRIZES = 8.5;
const INCOME = 9;
/** The last picture before the card of the countdown opens. */
const FINALE = 10;
/** Beats kept for each part: a leading rival, the smaller powers together, the world. */
const CAPS: Record<number, number> = { 1: 2, 2: 2, 3: 2, 4: 2, [OTHERS]: 2, [WORLD]: 2, [NUCLEAR]: 1 };
/** A fight between others is over sooner than one of the player's own. */
const THEIRS = 0.62;
const MAX_GROUP = 4;
/** Small effects shown together, and the time they share. */
const MAX_SMALL = 5;
const SMALL_MS = 1350;
/** Ice is news when its extent passes one of these steps. */
const ICE_STEP = 5;
/** From here on a story is worth the player's time on any turn. */
const MATTERS = 60;
const ALWAYS = 1000;

/** Policies that a target will not thank you for. */
const HOSTILE = /protest|council|force|campaign|patrol|exercise|intelligence|base/;

/** How long its words have to stand. */
export const readMs = (beat: Beat): number =>
  (beat.kind === 'card' ? CARD_MS : beat.news ? NEWS_MS : beat.kind === 'income' ? 0 : READ_MS);

/** How long its effects take, and the rest after them. */
export const shownMs = (beat: Beat): number => beat.steps.reduce((sum, step) => sum + stepMs(step), 0) * beat.pace;
export const holdMs = (beat: Beat): number => (beat.kind === 'card' ? 0 : HOLD_MS);

/** The whole map needs no waiting for the camera: the picture starts while it is still on its way. */
export const beatMs = (beat: Beat): number =>
  Math.max(shownMs(beat), readMs(beat)) + holdMs(beat) + (beat.focus.length > 0 ? GLIDE_MS : 0);

export const filmMs = (beats: Beat[]): number => beats.reduce((sum, b) => sum + beatMs(b), 0);

/** A turn that brought the player nothing but its income. */
export const isQuiet = (beats: Beat[]): boolean => beats.every(b => b.quiet || b.kind === 'card' || b.kind === 'income');

/** How long the film really takes at normal speed, after its lead-in. */
export const playMs = (beats: Beat[]): number => Math.min(pacedMs(filmMs(beats)), isQuiet(beats) ? QUIET_MS : Infinity);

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
      faction: e.actor, before: new Map(), owners: new Map(), pace: 1, names: target ? [name(target)] : [], ...rest, group,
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

  // ---- everything small, shown together ----
  interface Small { by: FactionId; sort: GroupKind | 'intent'; order: number; to?: string; fx?: RichEffect }
  const small: Small[] = [];
  /** Work in a zone that changes hands or sees a fight would only confuse what happens there. */
  const note = (by: FactionId, sort: Small['sort'], order: number, zones: string[], fx?: RichEffect): void => {
    if (sort !== 'claim' && zones.some(z => fought.has(z) || changes.has(z))) return;
    small.push({ by, sort, order, to: zones[zones.length - 1], fx });
  };

  const meanwhile = (): Beat | null => {
    if (small.length === 0) return null;
    // Each power once before any of them a second time, and pictures before mere words.
    const turnOf = (s: Small): number => small.filter(x => x.by === s.by && x.order < s.order).length;
    // Claims change the map, landmarks the points.
    const rank = (s: Small): number => (s.sort === 'claim' ? 2 : s.sort === 'landmark' ? 1 : 0);
    const picked = small.filter(s => s.fx)
      .sort((a, b) => rank(b) - rank(a) || turnOf(a) - turnOf(b) || a.order - b.order).slice(0, MAX_SMALL);
    const step = picked.map(s => s.fx!);
    const powers = [...new Set([...picked, ...small].map(s => s.by))];
    const sortsOf = (by: FactionId): Small['sort'][] => [...new Set(small.filter(s => s.by === by).map(s => s.sort))];
    const parts: CaptionPart[] = [];
    const [only] = powers;
    const [sort] = sortsOf(only);
    if (powers.length === 1 && sortsOf(only).length === 1 && sort !== 'intent') {
      parts.push(...caption(state, only, GROUP_WORDS[sort](list(small.map(s => name(s.to!))))));
    } else {
      powers.slice(0, powers.length > 3 ? 2 : 3).forEach((by, i, all) => {
        const more = powers.length > all.length;
        const end = i < all.length - 1 ? (i === all.length - 2 && !more ? ' and' : ',') : more ? ' and others are busy' : '';
        parts.push(...caption(state, by, `${SHORT_WORDS[sortsOf(by)[0]]}${end}`));
      });
    }
    const zones = [...new Set(step.flatMap(fx => (fx.kind === 'move' ? fx.path : 'zoneId' in fx ? [fx.zoneId] : [])))];
    const length = stepMs(step);
    // Every claim changes its zone here, whether there was room for its picture or not.
    const claims = small.filter(s => s.sort === 'claim');
    claims.forEach(s => { if (!zones.includes(s.to!)) zones.push(s.to!); });
    return {
      kind: 'move', order: Math.min(...small.map(s => s.order)), section: 0, weight: claims.length > 0 ? ALWAYS : 20, zoneIds: zones,
      focus: step.length === 1 ? zones.filter((_, i) => i === 0 || i === zones.length - 1) : [],
      steps: step.length > 0 ? [step] : [], cues: step.length > 0 ? [events[picked[0].order]] : [],
      faction: powers.length === 1 ? only : 'world', caption: parts,
      before: new Map(claims.map(s => [s.to!, null])), owners: new Map(claims.map(s => [s.to!, s.by])),
      pace: Math.min(1, SMALL_MS / Math.max(1, length)), quiet: true, names: [],
    };
  };

  // ---- one event after another ----
  const show = (e: GameEvt, i: number): void => {
    const zone = e.zoneId && state.zones[e.zoneId] ? e.zoneId : undefined;
    const actor = e.actor === 'world' ? null : e.actor;
    switch (e.kind) {
      case 'claim': {
        if (!zone || !actor) return;
        // A claim next door concerns the player, one far away is part of the background.
        if (!busy(zone) && !neighborsOf(zone).some(z => state.zones[z]?.controller === me)) {
          note(actor, 'claim', i, [zone], { kind: 'claim', zoneId: zone, faction: actor });
          return;
        }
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
          kind: 'battle', faction: b.attacker, section: mine ? MY_BATTLES : sectionOf(b.attacker), pace: mine ? 1 : THEIRS,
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
        // Nobody fought for it: the people voted.
        if (e.data.peaceful) {
          const mine = from === me || actor === me;
          add(e, i, [zone], mine ? 125 : 88, {
            kind: 'move', steps: [[{ kind: 'vote', zoneId: zone, faction: actor, previousOwner: from }]],
            caption: caption(state, actor, `wins the vote in ${name(zone)}${from ? ' from' : ''}`, from),
            section: mine ? MY_BATTLES : sectionOf(actor), pace: mine ? 1 : 0.8,
          }).owners.set(zone, actor);
          return;
        }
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
        note(actor, 'move', i, path, { kind: 'move', path, faction: actor, unitType: e.data.unitType });
        return;
      }
      case 'build': {
        if (!zone || !actor || !visible(zone)) return;
        note(actor, 'build', i, [zone], { kind: 'build', zoneId: zone, faction: actor, unitType: e.data.unitType });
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
        // The whole point of it is to be seen from everywhere.
        if (e.data.actionId === 'landmark') {
          note(actor, 'landmark', i, [zone], { kind: 'landmark', zoneId: zone, faction: actor });
          return;
        }
        if (visible(zone)) note(actor, 'work', i, [zone], { kind: 'work', zoneId: zone, faction: actor });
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
        if (zone && visible(zone)) note(actor, 'work', i, [zone], { kind: 'work', zoneId: zone, faction: actor });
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
        return dealing(e, i, e.data.with, 52, levels.indexOf(e.data.to) < levels.indexOf(e.data.from));
      }
      case 'crisis':
      case 'discovery':
      case 'environment':
      case 'world': {
        if (e.kind === 'world' && (e.data.eventId === 'ambition_declared' || e.data.eventId === 'final_countdown')) {
          const final = e.data.eventId === 'final_countdown';
          const who = actor ?? e.target;
          const realm = Object.values(state.zones).filter(z => z.controller === who).map(z => z.id);
          if (who && realm.length > 0) {
            // It touches no zone, so it holds none back. The dark covers the whole map, so the camera shows all of it.
            const beat = add(e, i, [], final ? 140 : 84, {
              kind: 'news', section: final ? FINALE : sectionOf(who), faction: who,
              steps: [[{ kind: 'realm', faction: who, zoneIds: realm, mood: final ? 'countdown' : 'ambition' }]],
              caption: fromTitle(state, who, e.title),
            });
            if (!final) beat.focus = realm;
          } else if (!final) headline(e, i, 84, null);
          return;
        }
        if (e.kind === 'world' && hasCard(e.data.eventId)) return;
        const route = e.kind === 'world' ? SEA_ROUTES.find(r => e.data.eventId === `route_${r.id}`) : undefined;
        if (route) {
          add(e, i, [...route.zones], 118, {
            kind: 'news', section: WORLD, faction: 'world', steps: [[{ kind: 'route', routeId: route.id }]],
            caption: [{ text: `${e.title}. ${closedSeasonLine(state) || `Shipping there pays ${Math.round((ICE.routes.shipping - 1) * 100)}% more`}` }],
          });
          return;
        }
        const tone = e.kind === 'crisis' ? 'crisis' : e.kind === 'discovery' ? 'discovery' : 'environment';
        const weight = e.kind === 'crisis' ? 60 : e.kind === 'discovery' ? 50 : e.kind === 'environment' ? 44 : 38;
        // Weather can close more zones than the one the event names.
        const closed = e.kind !== 'environment' || !zone ? [] : Object.keys(state.zones)
          .filter(z => z !== zone && (state.blockedZones?.[z] ?? 0) > (old?.blockedZones?.[z] ?? 0) && old);
        if (!zone) {
          if (e.importance >= 2) headline(e, i, weight + (e.importance > 2 ? 15 : 0), e.kind === 'crisis' ? null : pictureFor(e), e.kind === 'crisis' ? 'crisis' : 'neutral').section = WORLD;
          return;
        }
        const zones = [...closed, zone];
        const near = zones.some(z => state.zones[z].controller === me || neighborsOf(z).some(n => state.zones[n]?.controller === me));
        add(e, i, zones, weight + (near ? 10 : 0), {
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
        // The countdown at the end of the same film says it better, and says it once.
        const counted = events.some(x => x.kind === 'world' && x.data.eventId === 'final_countdown' && (x.actor === actor || x.target === actor));
        if (actor && actor !== me && e.importance >= 2 && !counted) headline(e, i, 90, null, 'crisis').section = WORLD;
        return;
      }
      case 'project': {
        const { projectId, status, paid, stages } = e.data;
        const own = events.some(x => x.kind === 'project' && x.data.status === 'lost' && x.data.projectId === projectId
          && (x.actor === me || x.target === me));
        // Losing a race is told with the winner's moment, and alone only when that moment is missing.
        if (status === 'lost') {
          const told = events.some(x => x.kind === 'project' && x.data.status === 'finished' && x.data.projectId === projectId);
          if (own && !told) headline(e, i, 80, null, 'crisis').section = PRIZES;
          return;
        }
        const at = zone ?? state.grandProjects?.find(p => p.id === projectId)?.zoneId;
        const done = status === 'finished';
        if (!actor) return;
        if (!at || !state.zones[at]) {
          headline(e, i, done ? 112 : 30, null, done && actor !== me ? 'crisis' : 'good').section = done ? PRIZES : sectionOf(actor);
          return;
        }
        const fx: RichEffect = { kind: 'project', zoneId: at, faction: actor, paid, stages, status };
        // The player has just paid for this stage and seen it.
        if (!done && actor === me) return;
        if (!done) {
          note(actor, 'project', i, [at], fx);
          return;
        }
        add(e, i, [at], 112, {
          kind: 'move', section: PRIZES, steps: [[fx]],
          caption: [...fromTitle(state, actor, e.title), ...(own ? [{ text: 'Your work on it is lost' }] : [])],
        });
        return;
      }
      case 'flashpoint': {
        const { status, winner } = e.data;
        if (!zone) return;
        const lead = winner ?? (status === 'opened' ? null : actor);
        const mine = lead === me || state.zones[zone].controller === me;
        if (status === 'lead' && !mine && lead) {
          note(lead, 'contest', i, [zone], { kind: 'flashpoint', zoneId: zone, faction: lead, status });
          return;
        }
        add(e, i, [zone], status === 'settled' ? 108 : status === 'opened' ? 60 : 70, {
          kind: 'news', section: status === 'settled' ? PRIZES : WORLD, faction: lead ?? 'world',
          steps: [[{ kind: 'flashpoint', zoneId: zone, faction: lead, status }]],
          caption: fromTitle(state, e.actor, e.title),
        });
        return;
      }
      case 'support': {
        const { status, by, against, support } = e.data;
        // A vote is told by the change of hands, and an end without one by the log.
        if (!zone || status === 'won' || status === 'faded') return;
        const answered = status === 'answered';
        const before = e.data.before ?? support + (answered ? SUPPORT.answer : -SUPPORT.gain);
        const share = (n: number): number => Math.min(1, Math.max(0, n / SUPPORT.needed));
        const fx: RichEffect = { kind: 'support', zoneId: zone, faction: by, from: share(before), to: share(support) };
        const mine = by === me || against === me;
        if (!mine) {
          if (!answered) note(by, 'support', i, [zone], fx);
          return;
        }
        // The player's own order has been seen when it was given.
        if (actor === me) return;
        add(e, i, [zone], answered ? 64 : 82 + support / 10, {
          kind: 'move', steps: [[fx]],
          caption: caption(state, answered ? against : by,
            answered ? `answers your campaign in ${name(zone)}: ${Math.round(support)}%` : `wins support in ${name(zone)}, your zone: ${Math.round(support)}%`),
        });
        return;
      }
      case 'reaction':
        return dealing(e, i, e.data.by, 64, e.data.mood === 'pleased');
      case 'intent':
        // Only that it changed. What it was may be more than the player knew.
        note(e.data.by, 'intent', i, []);
        return;
      // Left out on purpose: 'milestone' is told by the goal tray and the briefing, and the player's own orders,
      // finished research, answered crises, reports, achievements and the end of the match have places of their own.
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
        beat.focus = [];
        return;
      }
    }
  };

  if (what === 'order') {
    const battle = events.find((e): e is GameEvt<'battle'> => e.kind === 'battle' && e.data.attacker === me);
    return battle ? [musterBeat(battle, events, state, old ?? null)] : [];
  }
  // The player's own orders have been seen already, unless this is about one of them.
  events.forEach((e, i) => {
    if (e.scope !== 'you' || OWN_NEWS.includes(e.kind)) show(e, i);
  });
  const rest = meanwhile();
  const card = cardBeat(events, state, old ?? null);
  const film = arrange(trim(rest ? [rest, ...beats] : beats, filmMs([card])));
  // The film begins on the old map, also in a zone whose first change was left out for want of time.
  const begun = new Set<string>();
  film.forEach(b => [...b.before.keys()].filter(z => !begun.has(z)).forEach(z => {
    begun.add(z);
    b.before.set(z, ownerBefore(z, 0) ?? null);
  }));
  return [card, ...film];
};

/** What can happen to the player at the end of a turn without an order. */
const OWN_NEWS: GameEvt['kind'][] = ['discovery', 'income', 'project', 'flashpoint'];

/**
 * The player's own attack, up to the first shots and no further. How it ends is told by the battle scene,
 * so nothing here may depend on it.
 */
const musterBeat = (e: GameEvt<'battle'>, events: GameEvt[], state: GameState, old: GameState | null): Beat => {
  const { attacker, defender, zoneId, operation, attackerUnits } = e.data;
  const name = state.zones[zoneId]?.name ?? 'the Arctic';
  // The units that acted with this order, where they stood before it.
  const sent = (old?.militaryUnits ?? []).filter(u => u.owner === attacker && !u.acted
    && state.militaryUnits.find(now => now.id === u.id)?.acted !== false);
  const spare = [...attackerUnits];
  const groups = new Map<string, UnitType[]>();
  sent.forEach(u => {
    const k = spare.indexOf(u.type as UnitType);
    if (k < 0 || !state.zones[u.location]) return;
    spare.splice(k, 1);
    groups.set(u.location, [...groups.get(u.location) ?? [], u.type as UnitType]);
  });
  if (groups.size === 0) {
    const from = Object.values((old ?? state).zones).filter(z => z.controller === attacker && z.id !== zoneId)
      .sort((a, b) => zoneDistance(zoneId, a.id) - zoneDistance(zoneId, b.id))[0];
    if (from) groups.set(from.id, attackerUnits.slice(0, 3));
  }
  const routes = [...groups].map(([from, units]) => ({ path: from === zoneId ? [zoneId] : pathBetween(from, zoneId), units }));
  return {
    kind: 'battle', order: events.indexOf(e), section: MY_BATTLES, weight: ALWAYS, zoneIds: [zoneId],
    focus: [...new Set([...groups.keys(), zoneId])],
    steps: [[{ kind: 'muster', zoneId, faction: attacker, defender, operation, routes }]], cues: [], faction: attacker,
    caption: caption(state, attacker, ORDER_WORDS[operation]?.(name) ?? `attacks ${name}`),
    before: new Map(), owners: new Map(), pace: 1, names: [name],
  };
};

const ORDER_WORDS: Partial<Record<string, (zone: string) => string>> = {
  invasion: z => `moves on ${z}`, strike: z => `launches a strike on ${z}`,
  blockade: z => `closes in on ${z}`, intercept: z => `goes out to meet the enemy in ${z}`,
};

/** Zones whose water closed or opened between two states. */
export const frostChanges = (old: GameState | null, state: GameState): { freezes: string[]; thaws: string[] } => {
  const changed = !old ? [] : Object.keys(state.zones)
    .filter(id => old.zones[id] && (breakersNeeded(old, id) > 0) !== (breakersNeeded(state, id) > 0));
  const frozen = (id: string): boolean => breakersNeeded(state, id) > 0;
  return { freezes: changed.filter(frozen), thaws: changed.filter(id => !frozen(id)) };
};

/** The season that begins. The ice joins it only when it has passed a round number, not for every small loss. */
const cardBeat = (events: GameEvt[], state: GameState, old: GameState | null): Beat => {
  const step = (s: GameState): number => Math.ceil(s.globalIceExtent / ICE_STEP);
  const told = events.some(e => e.kind === 'environment' && e.importance > 1 && e.data.iceChange !== 0);
  const news = old !== null && !told && step(old) !== step(state);
  const season = `${state.season === 'summer' ? 'Summer' : 'Winter'} ${state.year} begins`;
  const growing = old !== null && state.globalIceExtent > old.globalIceExtent;
  // The zones freeze or thaw in the same breath as the season turns, so this takes no time of its own.
  const { freezes, thaws } = frostChanges(old, state);
  const pictures: RichEffect[] = [
    ...(news ? [{ kind: 'wide', picture: 'ice', rising: growing } as const] : []),
    ...(freezes.length + thaws.length > 0 ? [{ kind: 'frost', freezes, thaws } as const] : []),
  ];
  return {
    kind: 'card', order: -1, section: -1, weight: ALWAYS, zoneIds: [], focus: [], cues: [], faction: 'world',
    steps: pictures.length > 0 ? [pictures] : [],
    caption: [{ text: news ? `${season}. Ice ${growing ? 'grows' : 'shrinks'} to ${Math.round(state.globalIceExtent)}%` : season }],
    before: new Map(), owners: new Map(), pace: 0.7, names: [],
  };
};

/**
 * What matters to the player is told in full, as far as the time allows. A minor story comes up only on a turn without
 * one of those, in place of the small things. The ticker, the toasts and the briefing have all of it.
 */
const trim = (beats: Beat[], taken: number): Beat[] => {
  const kept = new Set<Beat>();
  const count = new Map<number, number>();
  const minor = (b: Beat): boolean => !b.quiet && b.weight < MATTERS;
  const heavy = beats.some(b => !b.quiet && !minor(b) && b.section !== INCOME);
  const claims = beats.some(b => b.quiet && b.owners.size > 0);
  const [story] = heavy || claims ? [] : beats.filter(minor).sort((a, b) => b.weight - a.weight);
  if (story) story.quiet = true;
  [...beats].filter(b => (b.quiet ? !story || b === story : !minor(b))).sort((a, b) => b.weight - a.weight).forEach(b => {
    const n = count.get(b.section) ?? 0;
    if (n >= (CAPS[b.section] ?? Infinity)) return;
    count.set(b.section, n + 1);
    kept.add(b);
  });
  const byWeight = [...kept].sort((a, b) => a.weight - b.weight);
  for (const beat of byWeight) {
    if (taken + filmMs([...kept]) <= MAX_RAW_MS || beat.weight >= ALWAYS) break;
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
