import type { FactionId, GameState } from '../../types/game';
import type { GameEvt } from '../../game/events';
import type { RichEffect } from './effects';

export interface CaptionPart {
  text: string;
  faction?: FactionId;
}

export interface Caption {
  key: number;
  faction: FactionId | 'world';
  parts: CaptionPart[];
}

export interface Beat {
  /** Place of the first event in the turn. */
  order: number;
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
  /** Owner of each zone once this beat is over. */
  owners: Map<string, FactionId | null>;
  /** Groups further events of the same sort into this beat. */
  group?: string;
  names: string[];
}

const MAX_BEATS = 7;
const MAX_GROUP = 3;

/** "A, B and C", or "A, B and 3 more". */
const list = (names: string[]): string => {
  const unique = [...new Set(names)];
  if (unique.length > 3) return `${unique.slice(0, 2).join(', ')} and ${unique.length - 2} more`;
  return unique.length < 2 ? (unique[0] ?? '') : `${unique.slice(0, -1).join(', ')} and ${unique[unique.length - 1]}`;
};

const factionName = (state: GameState, id: FactionId | 'world'): string =>
  id === 'world' ? 'The Arctic' : (state.factions[id]?.shortName ?? id);

const UNIT_WORDS: Record<string, string> = {
  surface_fleet: 'a surface fleet', submarine: 'a submarine', aircraft: 'an air wing', ground_forces: 'ground forces',
  icebreaker_combat: 'an armed icebreaker', missile_battery: 'a missile battery',
};

const caption = (state: GameState, actor: FactionId | 'world', rest: string, target?: FactionId, tail = ''): CaptionPart[] => {
  const parts: CaptionPart[] = [];
  if (actor !== 'world') parts.push({ text: factionName(state, actor).toUpperCase(), faction: actor });
  parts.push({ text: rest });
  if (target) parts.push({ text: factionName(state, target).toUpperCase(), faction: target });
  if (tail) parts.push({ text: tail });
  return parts;
};

type Verb = (names: string) => string;
const VERBS: Record<string, Verb> = {
  claim: n => `claims ${n}`,
  build: n => `reinforces ${n}`,
  move: n => `moves forces to ${n}`,
};

/** The player's own orders have been seen already, unless they are all there is to show. */
const toShow = (events: GameEvt[]): GameEvt[] => {
  const others = events.filter(e => e.scope !== 'you');
  return others.length > 0 ? others : events;
};

/**
 * Turns a turn's events into at most seven beats. Changes of ownership weigh more and are
 * grouped where possible; small moves are the first to go. Order in time is preserved.
 */
export const planBeats = (events: GameEvt[], state: GameState, visible: (zoneId: string) => boolean): Beat[] => {
  const beats: Beat[] = [];
  const me = state.playerFaction;
  const name = (id: string): string => state.zones[id]?.name ?? 'the Arctic';

  const add = (e: GameEvt, zoneIds: string[], base: number, steps: RichEffect[][], text: CaptionPart[], group?: string): Beat => {
    const zones = zoneIds.filter(z => state.zones[z]);
    // Join an earlier beat of the same kind, unless something else happened in that zone in between.
    if (group) {
      const i = beats.findIndex(b => b.group === group && b.focus.length < MAX_GROUP);
      if (i >= 0 && !beats.slice(i).some(b => zones.some(z => b.zoneIds.includes(z)))) {
        const b = beats[i];
        b.zoneIds.push(...zones);
        b.focus.push(zones[zones.length - 1]);
        b.names.push(name(zones[zones.length - 1]));
        b.steps[0].push(...steps[0]);
        b.weight += 4;
        b.caption = caption(state, b.faction, VERBS[e.kind](list(b.names)));
        return b;
      }
    }
    const beat: Beat = {
      order: beats.length, zoneIds: zones, focus: zones.slice(-1), steps, cues: [e], faction: e.actor, caption: text, group,
      weight: base + e.importance * 5 + (e.target === me ? 30 : 0), owners: new Map(), names: zones.slice(-1).map(name),
    };
    beats.push(beat);
    return beat;
  };

  toShow(events).forEach(e => {
    const zone = e.zoneId && state.zones[e.zoneId] ? e.zoneId : undefined;
    const actor = e.actor === 'world' ? null : e.actor;
    switch (e.kind) {
      case 'claim': {
        if (!zone || !actor) return;
        add(e, [zone], 45, [[{ kind: 'claim', zoneId: zone, faction: actor }]], caption(state, actor, `claims ${name(zone)}`), `claim:${actor}`)
          .owners.set(zone, actor);
        return;
      }
      case 'capture': {
        if (!zone || !actor) return;
        const fx: RichEffect = { kind: 'capture', zoneId: zone, faction: actor, previousOwner: e.data.previousOwner, fromZoneId: e.data.fromZoneId };
        const from = e.data.previousOwner;
        const text = caption(state, actor, `captures ${name(zone)}${from ? ' from' : ''}`, from ?? undefined);
        // A capture that follows its own battle belongs to the same beat.
        const last = beats[beats.length - 1];
        const own = last?.steps.length === 1 && last.steps[0][0].kind === 'battle' && last.faction === actor && last.zoneIds.includes(zone);
        if (own) {
          last.steps.push([fx]);
          last.cues.push(e);
          last.caption = text;
          last.weight += 25;
          last.owners.set(zone, actor);
        } else add(e, [zone], 75 + (from === me ? 30 : 0), [[fx]], text).owners.set(zone, actor);
        return;
      }
      case 'battle': {
        const b = e.data;
        const z = state.zones[b.zoneId] ? b.zoneId : zone;
        if (!z) return;
        const fx: RichEffect = {
          kind: 'battle', zoneId: z, attacker: b.attacker, defender: b.defender, success: b.success,
          attackerUnits: b.attackerUnits, defenderUnits: b.defenderUnits,
        };
        add(e, [z], 65 + (b.defender === me || b.attacker === me ? 30 : 0), [[fx]],
          caption(state, b.attacker, b.success ? `wins at ${name(z)} against` : `is beaten back at ${name(z)} by`, b.defender))
          .intro = caption(state, b.attacker, `attacks ${name(z)}, held by`, b.defender);
        return;
      }
      case 'move': {
        const path = e.data.path.filter(z => state.zones[z]);
        // What happens in the fog stays there.
        if (!actor || path.length < 2 || !path.some(visible)) return;
        const end = path[path.length - 1];
        add(e, path, 14, [[{ kind: 'move', path, faction: actor, unitType: e.data.unitType }]],
          caption(state, actor, `moves ${UNIT_WORDS[e.data.unitType] ?? 'forces'} to ${name(end)}`), `move:${actor}`);
        return;
      }
      case 'build': {
        if (!zone || !actor || !visible(zone)) return;
        add(e, [zone], 10, [[{ kind: 'build', zoneId: zone, faction: actor, unitType: e.data.unitType }]],
          caption(state, actor, `deploys ${UNIT_WORDS[e.data.unitType] ?? 'forces'} to ${name(zone)}`), `build:${actor}`);
        return;
      }
      case 'crisis':
      case 'discovery':
      case 'environment':
      case 'world': {
        const tone = e.kind === 'crisis' ? 'crisis' : e.kind === 'discovery' ? 'discovery' : 'environment';
        if (!zone && e.importance < 2) return;
        add(e, zone ? [zone] : [], e.kind === 'crisis' ? 60 : e.kind === 'discovery' ? 50 : 40,
          zone ? [[{ kind: 'alert', zoneId: zone, tone }]] : [[]], [{ text: e.title }]);
        return;
      }
      case 'nuclear': {
        if (e.importance > 1) add(e, [], 90, [[]], [{ text: e.title }]);
        return;
      }
    }
  });

  return beats
    .map(b => ({ b, w: b.weight + (b.owners.size > 0 ? 20 : 0) }))
    .sort((p, q) => q.w - p.w)
    .slice(0, MAX_BEATS)
    .map(x => x.b)
    .sort((p, q) => p.order - q.order);
};

/** Who held each zone before the first rival or world event touched it. */
export const startingOwners = (events: GameEvt[]): Map<string, FactionId | null> => {
  const owners = new Map<string, FactionId | null>();
  toShow(events).forEach(e => {
    if (!e.zoneId || owners.has(e.zoneId)) return;
    if (e.kind === 'claim') owners.set(e.zoneId, null);
    else if (e.kind === 'capture') owners.set(e.zoneId, e.data.previousOwner);
  });
  return owners;
};
