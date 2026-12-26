import { describe, expect, it } from 'vitest';
import { ZONES } from '../../src/data/zones';
import { ZONE_FACTS, ZONE_LINES } from '../../src/data/zoneFacts';
import { drawLandmark } from '../../src/features/landmarks/art';
import { paintPlace } from '../../src/features/place/paint';
import { PLACE_SCENES, momentOf } from '../../src/features/place/scenes';
import type { PlaceMoment } from '../../src/features/place/scenes';
import { createSession } from '../../src/game/session';

const IDS = Object.keys(ZONES).sort();
const wordsOf = (text: string): number => text.split(/\s+/).filter(Boolean).length;

/** A pen that writes down what it is told, and nothing else. */
const pen = () => {
  const rects: string[] = [];
  const ctx = {
    fillStyle: '', globalAlpha: 1, rects,
    fillRect(x: number, y: number, w: number, h: number) { rects.push(`${this.fillStyle} ${x} ${y} ${w} ${h}`); },
    setTransform: () => undefined, save: () => undefined, restore: () => undefined, translate: () => undefined,
  };
  return ctx;
};
const draw = (id: string, moment: Partial<PlaceMoment> = {}, t = 2.4): string[] => {
  const ctx = pen();
  paintPlace(ctx as unknown as CanvasRenderingContext2D, PLACE_SCENES[id], { owner: 'usa', winter: false, ice: 0.3, navy: null, site: false, storm: false, ...moment }, t, drawLandmark);
  return ctx.rects;
};

describe('every place has a picture and a line', () => {
  it('and none is there for a zone that is not', () => {
    expect(Object.keys(PLACE_SCENES).sort()).toEqual(IDS);
    expect(Object.keys(ZONE_LINES).sort()).toEqual(IDS);
  });

  it('each place has one thing that no other has', () => {
    expect(new Set(Object.values(PLACE_SCENES).map(s => s.detail)).size).toBe(IDS.length);
  });

  it.each(IDS)('%s: the line has at most eight words and is not the long one', id => {
    expect(wordsOf(ZONE_LINES[id])).toBeLessThanOrEqual(8);
    expect(ZONE_LINES[id]).toMatch(/[.!?]$/);
    expect(ZONE_LINES[id]).not.toBe(ZONE_FACTS[id]);
  });

  it.each(IDS)('%s: can be painted from nothing at any moment, in whole numbers', id => {
    for (const winter of [false, true]) for (const ice of [0, 0.5, 1]) for (const t of [0, 1.7, 63.2]) {
      const rects = draw(id, { winter, ice, storm: winter && ice === 1 }, t);
      expect(rects.length).toBeGreaterThan(60);
      expect(rects.join()).not.toMatch(/NaN|undefined|Infinity/);
      rects.forEach(r => r.split(' ').slice(-4).forEach(n => expect(Number.isInteger(Number(n))).toBe(true)));
    }
    // The same moment is the same picture.
    expect(draw(id)).toEqual(draw(id));
  });

  it('shows the match: holder, season, ice, a warship, a building site, a landmark', () => {
    const plain = draw('kara');
    for (const change of [{ owner: 'russia' }, { owner: null }, { winter: true }, { ice: 0 }, { navy: 'china' }, { site: true }, { landmark: 'sauna' }] as Partial<PlaceMoment>[])
      expect(draw('kara', change)).not.toEqual(plain);
  });
});

describe('what of the match shows', () => {
  it('knows the holder and the season, and more ice in winter than in summer', () => {
    const { game } = createSession('usa', 7);
    for (const id of IDS) {
      const now = momentOf({ ...game, season: 'summer' }, id);
      expect(now.owner).toBe(game.zones[id].controller);
      expect(momentOf({ ...game, season: 'winter' }, id).ice).toBeGreaterThanOrEqual(now.ice);
      expect(now.ice).toBeGreaterThanOrEqual(0);
      expect(now.ice).toBeLessThanOrEqual(1);
    }
  });

  it('knows the landmark of the place', () => {
    const { game } = createSession('usa', 7);
    const built = { ...game, landmarks: [{ id: 'clock' as const, zoneId: 'alaska', by: 'usa' as const, turn: 4 }] };
    expect([momentOf(built, 'alaska').landmark, momentOf(built, 'kara').landmark, momentOf(game, 'alaska').landmark]).toEqual(['clock', undefined, undefined]);
  });

  it('shows no foreign warship that the player cannot see', () => {
    const { game } = createSession('usa', 7);
    const hidden = game.militaryUnits.find(u => u.owner !== 'usa' && momentOf(game, u.location).navy === null);
    expect(hidden).toBeDefined();
  });
});
