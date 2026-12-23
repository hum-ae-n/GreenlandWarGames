import type { FactionId } from '../../types/game';
import { factionColor } from '../../ui/factionVisuals';
import { clamp, easeIn, easeInOut, easeOut, lerp, span } from '../map/util';
import type { Painter } from '../title/stage';
import { makeVignette } from '../title/vignettes';
import type { Shot } from './timeline';
import { GRADES, drawWorld, drawZones } from './world';
import type { Eye } from './world';

type Pt = [x: number, y: number];

/** Home waters of each power, and the way its flight takes over the pole. */
const HOMES: Partial<Record<FactionId, Pt>> = { usa: [-430, 470], russia: [440, 330], china: [-250, 640], eu: [400, -420] };
const ROUTES: Partial<Record<FactionId, [Pt, Pt, Pt]>> = {
  usa: [[-760, 900], [-420, 330], [30, -60]],
  russia: [[900, 620], [420, 120], [-40, 10]],
  china: [[60, 1290], [-330, 560], [10, -50]],
  eu: [[640, -1120], [300, -420], [-20, 40]],
};

const curve = ([a, b, c]: [Pt, Pt, Pt], t: number): Pt => {
  const s = 1 - t;
  return [0, 1].map(i => s * s * a[i] + 2 * s * t * b[i] + t * t * c[i]) as Pt;
};

const heading = (from: Pt, to: Pt): number => Math.atan2(to[0] - from[0], -(to[1] - from[1]));

/** Ice before the thaw and at the start of the match, as distances from the pole. */
const FROZEN = 860;
const NOW = 455;

/** The whole scene as a painter on the scene's own clock. */
export const makeFilm = (faction: FactionId, shots: readonly Shot[], still: boolean) => (w: number, h: number): Painter => {
  const picture = new ImageData(w, h);
  const grade = GRADES[faction] ?? GRADES.usa!;
  const route = ROUTES[faction] ?? ROUTES.usa!;
  const closing = makeVignette(faction, w, h, h > w ? 0.38 : 0.47);
  const color = factionColor(faction);
  const mapUp = (Math.max(w, h * 0.9) * 0.62 * 1500) / Math.min(h * 1.04, w * 1.25);

  const world = (ctx: CanvasRenderingContext2D, eye: Eye, melt: number, broken: number, t: number, look = grade): void => {
    drawWorld(picture, eye, melt, broken, look, t);
    ctx.putImageData(picture, 0, 0);
  };

  /** Streaks of cloud rushing past, which give the flight its speed. */
  const rush = (ctx: CanvasRenderingContext2D, t: number, power: number): void => {
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < 34; i++) {
      const p = (t * (0.7 + (i % 5) * 0.16) + i * 0.137) % 1;
      const a = (i * 2.399) % (Math.PI * 2);
      const r = (0.12 + p * p) * Math.max(w, h) * 0.75;
      const y = h * 0.42 + Math.sin(a) * r * 0.75;
      if (y < h * 0.36) continue;
      ctx.globalAlpha = power * p * 0.5;
      ctx.fillRect(Math.round(w / 2 + Math.cos(a) * r), Math.round(y), 1 + Math.round(p * 3), 1);
    }
    ctx.globalAlpha = 1;
  };

  const flight = (ctx: CanvasRenderingContext2D, t: number, p: number): void => {
    const way = lerp(0.04, 0.93, p < 0.5 ? p * 0.92 : 0.46 + (p - 0.5) * 1.08);
    const at = curve(route, way);
    const next = curve(route, way + 0.06);
    const eye = {
      x: at[0], y: at[1], turn: heading(at, next),
      up: lerp(150, 74, easeInOut(Math.min(1, p * 1.5))) + easeIn(span(p, 0.7, 1)) * 120,
      tilt: 0.16 + Math.sin(p * 5) * 0.03 + easeIn(span(p, 0.65, 1)) * 0.35,
    };
    world(ctx, eye, lerp(FROZEN, NOW, easeInOut(span(p, 0.18, 0.95))), easeInOut(span(p, 0.25, 0.95)), t);
    if (!still) rush(ctx, t, 1 - p * 0.4);
  };

  const rival = (ctx: CanvasRenderingContext2D, t: number, p: number, id: FactionId): void => {
    const home = HOMES[id] ?? HOMES.usa!;
    const turn = heading(home, [0, 0]);
    const back = 330 - easeOut(p) * 90;
    const drift = (p - 0.5) * 0.5;
    world(ctx, {
      x: home[0] - Math.sin(turn + drift) * back, y: home[1] + Math.cos(turn + drift) * back,
      turn: turn + drift, up: 190, tilt: 0.5,
    }, NOW, 0.7, t, GRADES[id] ?? grade);
    // Its colour lies over its own waters
    ctx.fillStyle = factionColor(id);
    ctx.globalAlpha = 0.16;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#040a16';
    ctx.globalAlpha = 0.34;
    ctx.fillRect(0, 0, w, h);
    ctx.globalAlpha = 1;
    // A blade of colour opens each cut
    const wipe = span(p, 0, 0.16);
    if (wipe < 1 && !still) {
      ctx.fillStyle = factionColor(id);
      for (let y = 0; y < h; y++) {
        const x = easeOut(wipe) * (w + h) - y * 0.5;
        ctx.fillRect(Math.round(x), y, Math.ceil((1 - wipe) * w * 0.6) + 2, 1);
      }
    }
  };

  const map = (ctx: CanvasRenderingContext2D, t: number, p: number): void => {
    const rise = still ? 1 : easeInOut(span(p, 0, 0.52));
    world(ctx, {
      x: 0, y: lerp(210, 0, rise), up: lerp(150, mapUp, rise * rise), turn: (1 - rise) * 1.1, tilt: lerp(0.42, Math.PI / 2, rise),
    }, NOW, 0.35, t);
    if (rise > 0.985) drawZones(ctx, w, h, mapUp, still ? 1 : span(p, 0.48, 0.74), faction);
  };

  return {
    draw(ctx, t) {
      const shot = shots.find(s => t < s.to) ?? shots[shots.length - 1];
      const p = clamp((t - shot.from) / (shot.to - shot.from), 0, 1);
      const time = still ? 4 : t;
      if (shot.kind === 'flight') flight(ctx, time, still ? 0.72 : p);
      else if (shot.kind === 'rival') rival(ctx, time, still ? 0.6 : p, shot.rival ?? 'russia');
      else if (shot.kind === 'stakes') {
        closing.draw(ctx, still ? 5 : t - shot.from + 3, { x: 0, y: 0 });
        const open = span(p, 0, 0.12);
        if (open < 1 && !still) {
          ctx.fillStyle = color;
          const half = Math.round((1 - easeOut(open)) * h * 0.5);
          ctx.fillRect(0, 0, w, half);
          ctx.fillRect(0, h - half, w, half);
        }
      } else map(ctx, time, p);
    },
  };
};
