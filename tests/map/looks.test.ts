import { describe, expect, it, vi } from 'vitest';
import { FACTION_VISUALS, factionColor } from '../../src/ui/factionVisuals';
import { emptyProfile } from '../../src/features/career/profile';
import type { Profile } from '../../src/features/career/profile';
import { USUAL, loadLook } from '../../src/features/map/looks';
import type { Look, TerrainCell } from '../../src/features/map/looks';
import { MORE, openLook } from '../../src/features/map/looksMore';
import { MAP_STYLES, mapStyleOpen } from '../../src/features/map/styles';
import { lerp, rgb } from '../../src/features/map/util';
import type { Rgb } from '../../src/features/map/util';
import type { FactionId } from '../../src/types/game';

const LOOKS: Look[] = [USUAL, ...Object.values(MORE)];
const profile = (patch: Partial<Profile>): Profile => ({ ...emptyProfile(), ...patch });

describe('opening looks', () => {
  const open = (p: Profile): string[] => MAP_STYLES.filter(s => mapStyleOpen(p, s.id)).map(s => s.id);

  it('starts with the usual one and gives another for the first finished match', () => {
    expect(open(emptyProfile())).toEqual(['usual']);
    expect(open(profile({ played: 1 }))).toEqual(['usual', 'chart']);
    expect(open(profile({ played: 9, won: 1, endings: ['points', 'economic', 'military'] }))).toEqual(['usual', 'chart', 'night', 'war']);
  });

  it('says for each what it takes, and draws a locked or unknown one as the usual one', () => {
    MAP_STYLES.forEach(s => {
      expect(s.how.length).toBeGreaterThan(5);
      expect(s.line.length).toBeGreaterThan(20);
    });
    expect(MAP_STYLES.map(s => s.id)).toEqual(LOOKS.map(l => l.id));
    expect(openLook('war', emptyProfile())).toBe(USUAL);
    expect(openLook('chart', profile({ played: 1 }))).toBe(MORE.chart);
  });

  it('asks the stored career', async () => {
    vi.stubGlobal('localStorage', { getItem: () => null });
    expect(await loadLook('chart')).toBe(USUAL);
    vi.stubGlobal('localStorage', { getItem: () => JSON.stringify(profile({ played: 2 })) });
    expect(await loadLook('chart')).toBe(MORE.chart);
    vi.unstubAllGlobals();
  });
});

const over = (under: Rgb, top: Rgb, a: number): Rgb => [lerp(under[0], top[0], a), lerp(under[1], top[1], a), lerp(under[2], top[2], a)];
const parse = (css: string): { c: Rgb; a: number } => {
  const [r, g, b, a] = css.match(/[\d.]+/g)!.map(Number);
  return { c: [r, g, b], a };
};
const hue = ([r, g, b]: Rgb): number => (Math.atan2(Math.sqrt(3) * (g - b), 2 * r - g - b) * 180) / Math.PI;
const away = (a: Rgb, b: Rgb): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** Open sea, shallow water, lowland and ice, as this look paints them. */
const grounds = (look: Look): Rgb[] => {
  if (!look.cell) return ['#0f3c5e', '#226d8b', '#566f44', '#6896b0'].map(rgb);
  const cell: TerrainCell = { x: 5, y: 7, kind: 0, coast: 30, elev: 0, up: 0, pack: false, plate: 2, r: 0.2, dith: 0.5 };
  return [cell, { ...cell, coast: 3 }, { ...cell, kind: 1, elev: 0.4, up: 0.4 }, { ...cell, pack: true }].map(c => look.cell!(c, 'summer'));
};

describe.each(LOOKS.map(l => [l.id, l] as const))('in the look %s', (_, look) => {
  const powers = (Object.keys(FACTION_VISUALS) as FactionId[]).filter(f => f !== 'indigenous' && f !== 'nato');
  const fill = (f: FactionId, ground: Rgb): Rgb => {
    const wash = parse(look.owned.wash);
    return over(over(ground, wash.c, wash.a), rgb(factionColor(f)), look.owned.tint[0]);
  };

  it('no two owners look alike on any ground', () => {
    grounds(look).forEach(ground => powers.forEach((a, i) => powers.slice(i + 1).forEach(b => {
      expect(away(fill(a, ground), fill(b, ground)), `${a} and ${b}`).toBeGreaterThan(17);
    })));
  });

  it('an owner keeps the colour that the lists and the borders have', () => {
    powers.forEach(f => {
      // Averaged over the ground: what a zone looks like as a whole.
      const all = grounds(look).map(g => fill(f, g));
      const mean = [0, 1, 2].map(k => all.reduce((s, c) => s + c[k], 0) / all.length) as Rgb;
      const turn = Math.abs(((hue(mean) - hue(rgb(factionColor(f))) + 540) % 360) - 180);
      expect(turn, f).toBeLessThan(look === USUAL ? 180 : 45);
    });
  });

  it('names stand out from their edge', () => {
    const light = ([r, g, b]: Rgb): number => 0.299 * r + 0.587 * g + 0.114 * b;
    [look.names.owned, look.names.free].forEach(ink => expect(Math.abs(light(rgb(ink)) - light(parse(look.names.halo).c))).toBeGreaterThan(130));
  });

  it('the glass is a valid background', () => {
    if (look !== USUAL) expect(look.css).toMatch(/radial-gradient\(ellipse at center, transparent 58%, rgba\([\d.,]+\) 100%\)$/);
  });
});
