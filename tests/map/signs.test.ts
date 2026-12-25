import { describe, expect, it } from 'vitest';
import { Board } from '../../src/features/map/geometry';
import { LOW, TINY, unitRow } from '../../src/features/map/labelLayout';
import type { Box } from '../../src/features/map/labelLayout';
import { CROWDED_MARKS, crowdedState } from '../../src/features/map/devCrowd';
import { aroundOf, byOwner, isBusy, nameLines, planView } from '../../src/features/map/labels';
import { NO_MARKS, nextShown } from '../../src/features/map/marks';
import type { MarkState } from '../../src/features/map/marks';
import { flashpointMarks, intentMarks, projectMarks, supportMarks } from '../../src/features/map/objectiveMarks';
import { Scene } from '../../src/features/map/scene';
import { PLATES, SIGN_ORDER, factsOf, pickSigns, plateText, signWords, signsOf } from '../../src/features/map/signs';
import type { ZoneView } from '../../src/features/map/scene';
import type { ZoneFacts, ZoneSign } from '../../src/features/map/signs';
import { planZone } from '../../src/features/map/zonePlan';
import type { PlanInput, ZonePlan } from '../../src/features/map/zonePlan';
import { isLockedFor } from '../../src/game/ice';
import type { FactionId, GameState } from '../../src/types/game';
import { playMatch } from '../engine/bots';
import { game } from './helpers';

/** Hex radius of the whole map at 1440x900, 1366x768 with a zone open, 390x844, 360x640 and 844x390. */
const SIZES = [69, 45.8, 33.9, 31.3, 26.1];
/** The widest type face a browser might bring. */
const measure: PlanInput['measure'] = (s, h, short) => plateText(s, short).length * h * 0.66 * 0.74 + h * 1.23;

interface Disc { x: number; y: number; radius: number }
interface Placed { zone: string; what: string; box?: Box; disc?: Disc }

const boxes = (a: Box, b: Box): boolean => Math.abs(a.x - b.x) * 2 < a.w + b.w - 0.01 && Math.abs(a.y - b.y) * 2 < a.h + b.h - 0.01;
const discOn = (d: Disc, b: Box): boolean =>
  Math.hypot(Math.max(0, Math.abs(d.x - b.x) - b.w / 2), Math.max(0, Math.abs(d.y - b.y) - b.h / 2)) < d.radius - 0.01;
const discs = (a: Disc, b: Disc): boolean => Math.hypot(a.x - b.x, a.y - b.y) < a.radius + b.radius - 0.01;
const touch = (a: Placed, b: Placed): boolean => {
  if (a.box && b.box) return boxes(a.box, b.box);
  if (a.disc && b.disc) return discs(a.disc, b.disc);
  return a.disc ? discOn(a.disc, b.box!) : discOn(b.disc!, a.box!);
};

/** What the markers of these units cover: the pictures with their strength bars, and the number beside the last one. */
const unitsOf = (v: ZoneView, plan: ZonePlan, r: number, joined: boolean): Box[] => {
  const groups = joined ? byOwner(v.groups) : v.groups;
  if (!plan.units || !v.visible || groups.length === 0) return [];
  const { box, most } = plan.units;
  const shown = Math.min(most, groups.length);
  const many = groups.length > most ? 'more' : groups.some(g => g.count > 1) ? 'count' : 'nothing';
  const row = unitRow(r, box, shown, many);
  if (!row) return [];
  const left = row.at[0] - row.w / 2;
  const last = row.at[shown - 1];
  return [
    { x: (left + last + row.w / 2) / 2, y: row.y + row.w * 0.09, w: last + row.w / 2 - left, h: row.w * 0.8 },
    ...(many === 'count' ? [{ x: last + row.w * 0.5, y: row.y - row.w * 0.27, w: row.w * 0.52, h: row.w * 0.3 }] : []),
  ];
};

const placed = (zone: string, at: { x: number; y: number }, plan: ZonePlan, units: Box[] = []): { name: Placed; things: Placed[] } => {
  const move = (b: Box): Box => ({ ...b, x: b.x + at.x, y: b.y + at.y });
  const disc = (d: Disc): Disc => ({ x: d.x + at.x, y: d.y + at.y, radius: d.radius });
  return {
    name: { zone, what: 'name', box: move(plan.name) },
    things: [
      ...units.map(u => ({ zone, what: 'units', box: move(u) })),
      ...(plan.plate ? [{ zone, what: `plate ${plan.plate.sign.kind}`, box: move(plan.plate.box) }] : []),
      ...(plan.sign ? [{ zone, what: `sign ${plan.sign.sign.kind}`, disc: disc(plan.sign) }] : []),
      ...plan.pips.map(p => ({ zone, what: `dot ${p.sign.kind}`, disc: disc(p) })),
      ...(plan.count ? [{ zone, what: 'count', disc: disc(plan.count) }] : []),
      ...plan.row.map(i => ({ zone, what: 'row', box: move(i) })),
      ...plan.foot.map(f => ({ zone, what: 'riches', box: move({ x: f.x, y: f.y, w: f.size, h: f.size }) })),
    ],
  };
};

/** Everything that lies on something it should not. */
const clashes = (all: { name: Placed; things: Placed[] }[]): string[] => {
  const out: string[] = [];
  const things = all.flatMap(a => a.things);
  things.forEach((t, i) => {
    // The number stands on the corner of its own picture.
    const clear = (u: Placed): boolean => t.what !== 'units' || u.what !== 'units' || t.zone !== u.zone;
    all.forEach(({ name }) => { if (touch(t, name)) out.push(`${t.what} of ${t.zone} on the name of ${name.zone}`); });
    things.slice(i + 1).forEach(u => { if (clear(u) && touch(t, u)) out.push(`${t.what} of ${t.zone} on ${u.what} of ${u.zone}`); });
  });
  return out;
};

const marksOf = (state: GameState): MarkState => ({
  ...NO_MARKS, intents: intentMarks(state), projects: projectMarks(state), flashpoints: flashpointMarks(state), supports: supportMarks(state),
  // The bots do not announce much, so half the player's zones are under threat.
  threatened: Object.values(state.zones).filter((z, i) => z.controller === state.playerFaction && i % 2 === 0)
    .map(z => ({ zoneId: z.id, by: state.playerFaction === 'russia' ? 'usa' : 'russia', level: 'danger' })),
});

const boardOf = (state: GameState, marks: MarkState, r: number): { plans: Map<string, ZonePlan>; found: string[]; markers: number } => {
  const scene = new Scene(state, new Board(state.zones));
  const around = aroundOf(scene, marks);
  const views = scene.views();
  const plans = new Map(views.map(v => [v.geo.id, planView(scene, v, around, r, measure)]));
  const all = views.map(v => {
    const { id, c } = v.geo;
    return placed(id, { x: (c.x * r) / 100, y: (c.y * r) / 100 }, plans.get(id)!, unitsOf(v, plans.get(id)!, r, around.busy && !around.full.has(id)));
  });
  return { plans, found: clashes(all), markers: all.reduce((sum, a) => sum + a.things.filter(t => t.disc && t.disc.radius > r * 0.12 || t.what.startsWith('plate')).length, 0) };
};

const POWERS: FactionId[] = ['usa', 'russia', 'china', 'eu'];

describe('late boards of forty matches', () => {
  const states: GameState[] = [];
  for (let seed = 0; seed < 40; seed++)
    playMatch(POWERS[seed % 4], 4000 + seed, seed % 3 ? 'competent' : 'claimer', {
      onTurn: ({ game: state }) => { if ([13, 16, 18].includes(state.turn)) states.push(state); },
    });
  const boards = states.map(state => ({ state, marks: marksOf(state) }));

  it.each(SIZES)('have nothing on a name and no two things on each other at a radius of %s', r => {
    let signs = 0;
    boards.forEach(({ state, marks }) => {
      const { plans, found } = boardOf(state, marks, r);
      expect(found, `${state.playerFaction}, turn ${state.turn}`).toEqual([]);
      plans.forEach(p => {
        // At rest a zone has one plate and one sign, and the rest is a number.
        expect(p.row).toEqual([]);
        signs += Number(p.sign !== null) + Number(p.plate !== null);
      });
    });
    expect(boards.length).toBeGreaterThan(80);
    expect(signs / boards.length).toBeGreaterThan(6);
  });

  it.each(SIZES)('stay clear with a zone selected and its neighbours in full at a radius of %s', r => {
    boards.filter((_, i) => i % 4 === 0).forEach(({ state, marks }, i) => {
      const ids = Object.keys(state.zones);
      expect(boardOf(state, { ...marks, selected: ids[(i * 5) % ids.length], hovered: ids[(i * 11) % ids.length] }, r).found).toEqual([]);
    });
  });

  it('close only what is closed to the player: nothing for forty icebreakers', () => {
    let shut = 0;
    boards.forEach(({ state, marks }) => {
      const iced = (s: GameState): string[] => Object.keys(s.zones).filter(id =>
        signsOf(factsOf(s, id), marks, s.playerFaction, s.turn).some(x => x.kind === 'ice'));
      expect(iced(state)).toEqual(Object.keys(state.zones).filter(id => isLockedFor(state, state.playerFaction, id)));
      if (state.playerFaction === 'russia') expect(iced(state)).toEqual([]);
      shut += iced(state).length;
    });
    expect(shut).toBeGreaterThan(20);
  });
});

/** Everything at once in one place. */
const crowded: ZoneFacts = {
  id: 'north_pole', owner: 'usa', garrison: 188, visible: true, blocked: true, choke: true, ice: { kind: 'shut', needed: 14, missing: 11 },
};
const crowd: MarkState = {
  ...NO_MARKS,
  threatened: [{ zoneId: 'north_pole', by: 'russia', level: 'danger' }],
  supports: [
    { zoneId: 'north_pole', by: 'china', support: 100, voteTurn: 16, mine: true },
    { zoneId: 'north_pole', by: 'russia', support: 85, voteTurn: 17, mine: true },
  ],
  flashpoints: [{ zoneId: 'north_pole', leader: 'russia', turnsLeft: 4 }],
  projects: [{ projectId: 'x', zoneId: 'north_pole', faction: 'eu', paid: 2, stages: 5, finished: false }],
  intents: [
    { zoneId: 'north_pole', by: 'russia', kind: 'strike', exact: true },
    { zoneId: 'north_pole', by: 'eu', kind: 'court', exact: false },
  ],
};

describe('the fullest board of turn 17', () => {
  const state = crowdedState();
  const marks: MarkState = { ...NO_MARKS, ...CROWDED_MARKS };

  /** Hex radius at 1440x900 and 1366x768, with and without an open zone, and on phones. */
  it.each([73, 69, 62, ...SIZES.slice(1)])('has no plate, unit or sign on a name or on each other at a radius of %s', r => {
    expect(boardOf(state, marks, r).found).toEqual([]);
    Object.keys(state.zones).forEach(id => expect(boardOf(state, { ...marks, selected: id, hovered: id }, r).found, id).toEqual([]));
  });

  it('has far fewer things on it than the same board in the second act', () => {
    expect(isBusy(new Scene(state, new Board(state.zones)))).toBe(true);
    const before = boardOf({ ...state, turn: 14 }, marks, 69).markers;
    expect(boardOf(state, marks, 69).markers).toBeLessThanOrEqual(before - 8);
  });

  it('tells in full what it hides, wherever somebody points or zooms in', () => {
    const scene = new Scene(state, new Board(state.zones));
    scene.views().forEach(v => {
      const all = signsOf(factsOf(state, v.geo.id), marks, 'usa', state.turn).filter(s => s.kind !== 'choke' && (s.kind !== 'garrison' || s.size !== null));
      const shown = (m: MarkState, r: number): number => {
        const p = planView(scene, v, aroundOf(scene, m), r, measure);
        expect(p.pips).toEqual([]);
        return p.row.filter(i => 'sign' in i && i.sign.kind !== 'choke').length + Number(p.plate !== null) + Number(p.sign !== null && p.sign.sign.kind !== 'choke') + (p.count?.n ?? 0);
      };
      expect(shown({ ...marks, hovered: v.geo.id }, 69), v.geo.id).toBeGreaterThanOrEqual(all.length);
      expect(shown(marks, 130), v.geo.id).toBeGreaterThanOrEqual(all.length);
    });
  });

  it('puts the units of one owner together and forgets none', () => {
    const groups = [
      { owner: 'usa', type: 'aircraft', count: 1, strength: 90 }, { owner: 'russia', type: 'submarine', count: 2, strength: 50 }, { owner: 'usa', type: 'submarine', count: 3, strength: 50 },
    ] as const;
    expect(byOwner([...groups])).toEqual([{ owner: 'usa', type: 'aircraft', count: 4, strength: 60 }, { owner: 'russia', type: 'submarine', count: 2, strength: 50 }]);
    expect(groups[0].count).toBe(1);
  });
});

describe('the order of importance', () => {
  const signs = signsOf(crowded, crowd, 'usa', 16);

  it('is the one of the list, for everything that can stand on a zone', () => {
    expect(signs.map(s => s.kind)).toEqual([...SIGN_ORDER]);
    // An intention to attack says nothing new beside the attack itself.
    expect(signs.filter(s => s.kind === 'intent')).toHaveLength(1);
  });

  it('shows one plate and one sign at rest, counts the rest, and loses nothing when asked', () => {
    const rest = pickSigns(signs);
    expect(rest.plate?.kind).toBe('vote');
    expect(rest.sign?.kind).toBe('attack');
    // The second campaign is on the plate of the first.
    expect(rest.folded).toBe(5);
    expect(rest.plate).toMatchObject({ support: { by: 'china' }, rival: { by: 'russia', support: 85 } });
    const full = pickSigns(signs, { full: true });
    expect([full.plate!, full.sign!, ...full.rest]).toHaveLength(signs.length);
    expect(pickSigns(signs, { tiny: true })).toMatchObject({ plate: null, sign: { kind: 'attack' } });
  });

  it('puts what concerns the player first among things of a kind', () => {
    const marks: MarkState = { ...NO_MARKS, supports: [
      { zoneId: 'kara', by: 'china', support: 90, voteTurn: 18, mine: false }, { zoneId: 'kara', by: 'usa', support: 20, voteTurn: 19, mine: true },
    ] };
    const [first] = signsOf({ ...crowded, id: 'kara', owner: 'russia', blocked: false, choke: false, ice: null }, marks, 'usa', 16);
    expect(first).toMatchObject({ kind: 'campaign', mine: true, support: { by: 'usa' } });
  });

  it('has words for all of it, for the hover card and screen readers', () => {
    const lines = signs.map(s => signWords(game, 'north_pole', s));
    expect(new Set(lines).size).toBe(signs.length);
    lines.forEach(line => expect(line.length).toBeGreaterThan(6));
    expect(lines[1]).toBe('Votes this turn: China has 100% support here');
  });

  it('counts a garrison in the fog only when asked', () => {
    const fog = signsOf({ ...crowded, owner: 'russia', visible: false }, NO_MARKS, 'usa', 16);
    const known = (list: (ZoneSign | null)[]): boolean => list.some(s => s?.kind === 'garrison');
    expect(known([pickSigns(fog).plate])).toBe(false);
    const { plate } = pickSigns(fog, { full: true });
    expect(plate && plateText(plate, false)).toBe('RU ?');
  });
});

describe('the next step', () => {
  const next = ['svalbard', 'kara', 'laptev', 'alaska'];

  it('is one beacon and at most two arrows', () => {
    expect(nextShown({ ...NO_MARKS, next })).toEqual([{ id: 'svalbard', first: true }, { id: 'kara', first: false }, { id: 'laptev', first: false }]);
    expect(nextShown(NO_MARKS)).toEqual([]);
  });

  it('gives way to a plan and leaves a zone that is chosen', () => {
    expect(nextShown({ ...NO_MARKS, next, targets: ['kara'] })).toEqual([]);
    expect(nextShown({ ...NO_MARKS, next, selected: 'svalbard' }).map(z => z.id)).toEqual(['kara', 'laptev']);
  });
});

describe('the worst zone there is', () => {
  const signs = signsOf(crowded, crowd, 'usa', 16);
  const resources = (['oil', 'gas', 'minerals', 'fish', 'shipping'] as const).map(key => ({ key, amount: 9 }));

  it('keeps every sign inside its own hex and off its name, at every zoom', () => {
    for (let r = 17; r <= 300; r += r < 120 ? 0.5 : 5) for (const lines of [1, 2]) for (const full of [false, true]) for (const list of [signs, signs.filter(s => s.kind === 'garrison')]) {
      const plan = planZone({ signs: list, r, lines, full, open: true, worth: true, resources, measure });
      const { name, things } = placed('x', { x: 0, y: 0 }, plan);
      expect(clashes([{ name, things }]), `radius ${r}, ${lines} lines, full ${full}`).toEqual([]);
      things.forEach(({ what, box, disc }) => {
        // The two lower corners of a plate may stand on the border of a small map, never on what lies behind it.
        const spare = r < LOW ? r * 0.15 : 1;
        const bottom = box ? box.y + box.h / 2 : disc!.y + disc!.radius;
        expect(bottom, `${what} at ${r}`).toBeLessThanOrEqual(r * 0.866 + 0.01);
        if (disc) expect(Math.abs(disc.x) * 0.866 + Math.abs(disc.y) / 2 + disc.radius, `${what} at ${r}`).toBeLessThanOrEqual(r * 0.866 + 0.01);
        else expect(Math.abs(box!.x) + box!.w / 2, `${what} at ${r}`).toBeLessThanOrEqual(r - bottom / Math.sqrt(3) + spare);
      });
      if (!full && r >= TINY && r < 105) expect(plan.row).toEqual([]);
      expect(plan.plate === null || PLATES.includes(plan.plate.sign.kind)).toBe(true);
    }
  });

  it('shows all of it in full on a large map', () => {
    const plan = planZone({ signs, r: 150, lines: 2, full: true, open: true, worth: true, resources: [], measure });
    expect(plan.count).toBeNull();
    // Only the garrison and the coast may have to stay out, and those two are in words as well.
    expect(plan.row.length).toBeGreaterThanOrEqual(signs.length - 4);
  });

  it('knows how many lines a name takes', () => {
    expect([nameLines('nsr_east', 'Northern Sea Route East', 60), nameLines('kara', 'Kara Sea', 60), nameLines('nsr_east', 'x', 40)]).toEqual([2, 1, 1]);
  });
});
