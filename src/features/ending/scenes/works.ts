import { factionColor } from '../../../ui/factionVisuals';
import { clamp, easeInOut, easeOut, hash, lerp, mix, rgb, span } from '../../map/util';
import { wave } from '../../title/ice';
import { snowfall } from '../../title/props';
import { makeSky } from '../../title/sky';
import { FLAG_W, backdrop, box, drawFlag, flagSprite, floes, halo, landmarks, person, pole, reflect, ridge, stars, veil, zoomed } from '../kit';
import type { Ctx, SceneMaker } from '../kit';
import { PLANS } from '../timeline';

const BOXES = ['#e0483b', '#ffc93c', '#3f8fd0', '#4fb58a', '#e8894a', '#c9d3dc'];

const container = (ctx: Ctx, x: number, y: number, fill: string, w = 12, h = 5): void => {
  box(ctx, x, y, w, h, fill);
  box(ctx, x, y, w, 1, mix(fill, '#ffffff', 0.35));
  for (let i = 2; i < w; i += 3) box(ctx, x + i, y + 1, 1, h - 1, mix(fill, '#0a1424', 0.25));
};

/** A quay crane with its trolley at `out`, 0 over the land and 1 over the ship. */
const crane = (ctx: Ctx, x: number, y: number, tall: number, out: number, drop: number, color: string, load: string | null): void => {
  const dark = mix(color, '#0a1220', 0.4);
  box(ctx, x, y - tall, 3, tall, color);
  box(ctx, x + 14, y - tall, 3, tall, color);
  box(ctx, x, y - tall * 0.45, 17, 2, dark);
  box(ctx, x - 12, y - tall - 2, 58, 3, color);
  box(ctx, x - 12, y - tall + 1, 58, 1, dark);
  box(ctx, x + 6, y - tall - 14, 3, 12, color);
  for (let i = 0; i < 36; i++) box(ctx, x + 8 + i, y - tall - 13 + i * 0.32, 1, 1, dark);
  for (let i = 0; i < 18; i++) box(ctx, x + 7 - i, y - tall - 13 + i * 0.64, 1, 1, dark);
  const tx = x - 8 + out * 48;
  box(ctx, tx, y - tall + 1, 6, 3, '#dfe7ee');
  const low = 6 + drop * (tall - 16);
  box(ctx, tx + 1, y - tall + 4, 1, low, '#93a5b6');
  box(ctx, tx + 4, y - tall + 4, 1, low, '#93a5b6');
  if (load) container(ctx, tx - 3, y - tall + 4 + low, load);
  box(ctx, x + 7, y - tall - 16, 1, 1, '#ff6b61');
};

// ---------------------------------------------------------------- economic

/** A port that comes alive at night. For a rival's win it does so on the far side of the water. */
export const economic: SceneMaker = art => {
  const mine = art.side === 'mine';
  const color = factionColor(art.lead);
  const steel = mix(color, '#c4ccd6', 0.25);
  return [
    (w, h) => {
      const air = backdrop(w, h, mine ? [[0, '#141a3a'], [0.6, '#4a3a5e'], [1, '#c9785a']] : [[0, '#070a16'], [0.7, '#161d33'], [1, '#2b3850']]);
      const n = Math.max(2, Math.round(Math.min(w / 110, h / 78)));
      return (ctx, t, p) => {
        ctx.drawImage(air, 0, 0);
        stars(ctx, w, h * 0.4, t, Math.round(w / 9), 0.6);
        const ground = Math.round(h * 0.86);
        box(ctx, 0, ground, w, h - ground, mine ? '#1c2030' : '#0b0f1b');
        const drop = easeInOut(span(p, 0.05, 0.8));
        const cx = Math.round(w / 2 - 26);
        for (const dx of [-3, 52]) {
          box(ctx, cx + dx, 0, 1, lerp(h * 0.1, ground - 60, drop), '#93a5b6');
        }
        box(ctx, cx - 6, lerp(h * 0.1, ground - 60, drop) - 4, 64, 5, '#dfe7ee');
        // The box in the colour of the winner, with its flag painted on the side
        const y = Math.round(lerp(h * 0.1, ground - 59, drop));
        box(ctx, cx - 14, y, 80, 34, mix(color, '#10182a', mine ? 0.05 : 0.45));
        box(ctx, cx - 14, y, 80, 2, mix(color, '#ffffff', mine ? 0.5 : 0.1));
        for (let i = 0; i < 13; i++) box(ctx, cx - 11 + i * 6, y + 3, 2, 29, mix(color, '#10182a', mine ? 0.25 : 0.6));
        ctx.globalAlpha = mine ? 1 : 0.7;
        ctx.drawImage(flagSprite(art.lead), cx + 26 - 24, y + 5, FLAG_W * 2, 24);
        ctx.globalAlpha = 1;
        for (let i = 0; i < Math.ceil(w / 82) + 1; i++) {
          const x = (i - 1) * 82 + ((cx - 14) % 82);
          box(ctx, x, ground - 25, 80, 25, mix(BOXES[(i * 2) % 6], '#10182a', mine ? 0.3 : 0.7));
          for (let k = 0; k < 13; k++) box(ctx, x + 3 + k * 6, ground - 23, 2, 22, mix(BOXES[(i * 2) % 6], '#10182a', mine ? 0.5 : 0.8));
        }
        if (p > 0.8) {
          const puff = span(p, 0.8, 1);
          ctx.globalAlpha = 0.5 * (1 - puff);
          for (let i = 0; i < 14; i++) box(ctx, cx + 26 + (i - 7) * (4 + puff * 7), ground - 27 - hash(i, 2) * 7 * puff, 5, 3, '#cfd8e2');
          ctx.globalAlpha = 1;
        }
        zoomed(ctx, n > 2 ? 2 : 1, w * 0.12, ground, () => person(ctx, 0, 0, { coat: '#e2a02f', arms: p > 0.1 && Math.floor(t * 3) % 2 === 0, hair: '#e2622f' }));
      };
    },
    (w, h) => {
      const shore = Math.round(h * (h > w ? 0.5 : 0.56));
      const air = backdrop(w, shore, mine ? [[0, '#0b1030'], [0.55, '#33305c'], [1, '#d0805e']] : [[0, '#05070f'], [0.6, '#0f1628'], [1, '#26324a']]);
      const sea = backdrop(w, h - shore, mine ? [[0, '#5d4a5e'], [0.5, '#1d2748'], [1, '#0a1128']] : [[0, '#17213a'], [1, '#04070f']]);
      const flakes = snowfall(Math.round((w * h) / 900));
      const size = mine ? 1 : 0.62;
      const cranes = Math.max(2, Math.floor(w / (mine ? 78 : 56)));
      const hills = ridge(w, { tall: Math.round(Math.min(shore * 0.24, 34)), seed: 14, rock: mine ? '#2a2548' : '#0d1322', snow: mine ? '#8d83ab' : '#36435a' });
      const blocks = Array.from({ length: Math.ceil(w / 17) }, (_, i) => ({
        x: i * 17 + Math.round(hash(i, 1) * 5), tall: Math.round((10 + hash(i, 2) * 26) * size), wide: 11 + Math.round(hash(i, 3) * 6),
      }));
      return (ctx, t, p) => {
        ctx.drawImage(air, 0, 0);
        stars(ctx, w, shore * 0.6, t, Math.round(w / 8), mine ? 0.7 : 0.9);
        ctx.drawImage(hills, 0, shore - hills.height + 2);
        // The lights come on from the middle outwards, block by block, on the beat.
        const lit = (x: number): number => span(p, 0.05 + (Math.abs(x / w - 0.5) * 2) * 0.55, 0.12 + (Math.abs(x / w - 0.5) * 2) * 0.55);
        blocks.forEach(({ x, tall, wide }, i) => {
          box(ctx, x, shore - tall, wide, tall, mine ? '#231f3c' : '#0a0f1c');
          box(ctx, x, shore - tall, wide, 1, mine ? '#5a5080' : '#202b42');
          if (lit(x) < 1) return;
          for (let r = 2; r < tall - 2; r += 4) for (let c = 2; c < wide - 2; c += 3) {
            const n = hash(i * 31 + c, r);
            if (n > (mine ? 0.32 : 0.5)) box(ctx, x + c, shore - tall + r, 1, 2, n > 0.9 && Math.sin(t * 2 + n * 60) > 0 ? '#fff5d8' : '#ffc86a');
          }
        });
        landmarks(ctx, t, w * 0.05, w * 0.95, shore, art.projects, color, mine ? 0 : 0.45);
        if (!mine) {
          // The flag of the winner on the tallest roof
          const x = Math.round(w * 0.5);
          box(ctx, x - 9, shore - 42, 20, 42, '#0d1424');
          box(ctx, x - 9, shore - 42, 20, 1, '#3a4760');
          for (let r = 0; r < 9; r++) for (let c = 0; c < 4; c++) if (hash(r, c + 70) > 0.35 && lit(x) >= 1) box(ctx, x - 6 + c * 4, shore - 38 + r * 4, 2, 2, '#ffc86a');
          pole(ctx, x, shore - 66, shore - 42, 1, '#8ea3b8');
          drawFlag(ctx, art.lead, x + 1, shore - 65, t, 1, 0.9);
        }
        for (let i = 0; i < cranes; i++) {
          const x = (w / cranes) * (i + 0.5) - 14;
          const on = lit(x);
          const beat = t * 0.32 + i * 0.37;
          const swing = 0.5 - 0.5 * Math.cos(beat * Math.PI);
          const drop = Math.max(0, Math.cos(beat * Math.PI * 2)) * 0.8;
          const draw = (): void => crane(ctx, 0, 0, 44, on >= 1 ? swing : 0.2, on >= 1 ? drop : 0.1, mix(steel, '#0a1020', on >= 1 ? (mine ? 0 : 0.3) : 0.65), on >= 1 ? BOXES[(i + Math.floor(beat / 2)) % 6] : null);
          ctx.save();
          ctx.translate(Math.round(x), shore);
          if (size < 1) ctx.scale(size, size);
          draw();
          ctx.restore();
          if (on >= 1) halo(ctx, x + 6 * size, shore - 48 * size, 12 * size, '#ffdf9a', 0.9);
        }
        ctx.drawImage(sea, 0, shore);
        box(ctx, 0, shore, w, mine ? 3 : 1, mine ? '#141228' : '#070b15');
        reflect(ctx, w, shore + (mine ? 3 : 1), h, t, 0.5);
        floes(ctx, w, shore + 6, h, t * 0.5, art.ice * 0.5, mine ? '#a99fc0' : '#4a5a74');
        // Flags along the quay
        const y = shore + Math.round((h - shore) * 0.34);
        if (mine) {
          // Our freighter, low in the water, with every box a different colour
          const left = Math.round(w / 2 - 66 + Math.sin(t * 0.3) * 1.5 + (1 - easeOut(span(p, 0, 0.4))) * w * 0.7);
          for (let c = 0; c < 8; c++) for (let r = 0; r < 2 + Math.floor(hash(c, 31) * 3); r++) container(ctx, left + 27 + c * 12, y - 17 - r * 5, BOXES[Math.floor(hash(c, r + 7) * 6)], 11, 5);
          box(ctx, left + 8, y - 36, 15, 24, '#e6ebf0');
          box(ctx, left + 5, y - 40, 21, 5, '#f7f9fb');
          for (let i = 0; i < 4; i++) box(ctx, left + 7 + i * 5, y - 38, 3, 2, '#ffd58a');
          for (let i = 0; i < 13; i++) box(ctx, left + (i > 8 ? i - 8 : 0), y - 12 + i, 132 - i * 0.7 - (i > 8 ? i - 8 : 0), 1, i === 0 ? '#ffffff' : i > 9 ? '#7a2420' : mix(color, '#141b2e', 0.25 + i / 26));
          for (let i = 0; i < 126; i += 3) if (wave(i * 0.4 + t * 2) > 0.4) box(ctx, left + 3 + i, y + 1, 3, 1, '#d8c9d6');
          pole(ctx, left + 2, y - 34, y - 11);
          drawFlag(ctx, art.lead, left + 2 - FLAG_W, y - 34, t, 1, 0.9);
        } else {
          // Our own quay: one crane that does not move, one lamp, and somebody on a bollard.
          const top = h - Math.round(h * 0.13);
          box(ctx, 0, top, w, h - top, '#0c1019');
          box(ctx, 0, top, w, 1, '#3a4760');
          crane(ctx, w * 0.62, top, Math.min(88, h * 0.36), 0.15, 0.05, '#34425a', null);
          const lx = Math.round(w * 0.24);
          box(ctx, lx, top - 30, 1, 30, '#3f4d63');
          box(ctx, lx, top - 30, 7, 1, '#3f4d63');
          const weak = Math.sin(t * 9) + Math.sin(t * 13.7) > -1.6 ? 1 : 0.35;
          box(ctx, lx + 5, top - 29, 3, 2, '#ffd58a');
          halo(ctx, lx + 6, top - 27, 15, '#ffc070', 0.65 * weak);
          box(ctx, lx + 14, top - 4, 6, 4, '#2a3448');
          person(ctx, lx + 15, top - 2, { coat: '#38435c' });

        }
        flakes(ctx, w, h, t * 0.6, 0);
      };
    },
  ];
};

// ---------------------------------------------------------------- scientific

/** The record of the ice, then the aurora over the dome that read it. */
export const scientific: SceneMaker = art => {
  const mine = art.side === 'mine';
  const color = factionColor(art.lead);
  return [
    (w, h) => {
      const room = backdrop(w, h, [[0, '#050d18'], [1, '#0b2133']]);
      const line = art.iceLine.length > 1 ? art.iceLine : [art.ice, art.ice];
      const tint = mine ? '#6cf0e0' : '#8fa6c4';
      return (ctx, t, p) => {
        ctx.drawImage(room, 0, 0);
        const [x0, x1] = [Math.round(w * 0.1), Math.round(w * 0.9)];
        const tall = Math.min(h * 0.42, w * 0.5);
        const y0 = Math.round(h * 0.47 - tall / 2);
        const y1 = Math.round(y0 + tall);
        for (let i = 0; i <= 4; i++) box(ctx, x0, lerp(y0, y1, i / 4), x1 - x0, 1, '#173448');
        for (let i = 0; i <= 10; i++) box(ctx, lerp(x0, x1, i / 10), y0, 1, y1 - y0, '#102736');
        // 100% at the top line, 0% at the bottom one
        const at = (v: number): number => {
          const k = clamp(v, 0, 1) * (line.length - 1);
          const i = Math.min(line.length - 2, Math.floor(k));
          return lerp(y1, y0, lerp(line[i], line[i + 1], k - i) / 100);
        };
        const reach = span(p, 0.08, 0.86);
        for (let x = 0; x <= (x1 - x0) * reach; x++) {
          const v = x / (x1 - x0);
          const y = Math.round(at(v));
          ctx.globalAlpha = 0.16;
          box(ctx, x0 + x, y, 1, y1 - y, tint);
          ctx.globalAlpha = 1;
          box(ctx, x0 + x, y - 1, 1, 2, tint);
        }
        const hx = x0 + (x1 - x0) * reach;
        halo(ctx, hx, at(reach), 9, tint, 1);
        box(ctx, hx - 1, at(reach) - 1, 3, 3, '#ffffff');
        for (let i = 0; i < 24; i++) {
          const y = y1 + 8 + (i % 4) * 5;
          if (y < h - 6 && (t * 6 + i) % 24 > 5) box(ctx, x0 + Math.floor(i / 4) * ((x1 - x0) / 6), y, 6 + hash(i, Math.floor(t * 2)) * 18, 1, '#2f5a70');
        }
      };
    },
    (w, h) => {
      const shore = Math.round(h * (h > w ? 0.54 : 0.66));
      const sky = makeSky(w, shore, {
        low: rgb(mine ? '#4dffc0' : '#3f8f9a'), high: rgb(mine ? mix(color, '#8a5cff', 0.4) : '#3a4a7a'), sunAt: 0.2, sun: rgb(mine ? '#7fe0d0' : '#3a4a60'),
      });
      const picture = new ImageData(w, shore);
      const hills = ridge(w, { tall: Math.round(Math.min(shore * 0.34, 58)), seed: 52, rock: '#1b2d4a', snow: mine ? '#cfe4f2' : '#74859e', dip: true });
      const snow = backdrop(w, h - shore, mine ? [[0, '#a9cfe0'], [0.35, '#5f8db0'], [1, '#17304e']] : [[0, '#54688a'], [0.4, '#2c3d5c'], [1, '#0a1426']]);
      const flakes = snowfall(Math.round((w * h) / 800));
      return (ctx, t, p) => {
        const wake = easeOut(span(p, 0, 0.5));
        sky.paint(picture.data, t + 60, (mine ? 1.2 : 0.55) * (0.35 + 0.65 * wake), 0);
        ctx.putImageData(picture, 0, 0);
        ctx.drawImage(hills, 0, shore - hills.height + 2);
        ctx.drawImage(snow, 0, shore);
        // The lights of the sky on the snow
        for (let x = 0; x < w; x += 2) {
          for (let k = 0; k < 6; k++) {
            ctx.globalAlpha = Math.min(0.3, sky.glow[x] * 0.4) * (1 - k / 6);
            box(ctx, x, shore + ((h - shore) * k) / 9, 2, Math.ceil((h - shore) / 9), mine ? '#8affd6' : '#5f93a6');
          }
        }
        ctx.globalAlpha = 1;
        const dome = (cx: number, y: number, r: number, on: boolean): void => {
          for (let dy = 0; dy < r; dy++) {
            const half = Math.sqrt(r * r - dy * dy);
            const cold = mix('#dff1fa', '#5f86a4', 1 - dy / r);
            box(ctx, cx - half, y - dy, half * 2, 1, on ? mix(cold, '#ffd98f', 0.42) : mix(cold, '#0f1a2c', 0.55));
            box(ctx, cx + half * 0.45, y - dy, half * 0.55, 1, on ? mix(cold, '#a08a7a', 0.6) : mix(cold, '#0a1220', 0.72));
          }
          const rib = on ? '#fff3cf' : '#33445c';
          for (let k = -2; k <= 2; k++) for (let dy = 0; dy < r; dy++) box(ctx, cx + Math.sqrt(r * r - dy * dy) * k * 0.38, y - dy, 1, 1, rib);
          for (const q of [0.34, 0.68]) box(ctx, cx - Math.sqrt(1 - q * q) * r, y - r * q, Math.sqrt(1 - q * q) * r * 2, 1, rib);
          box(ctx, cx - r - 4, y, r * 2 + 8, 3, '#31455f');
          box(ctx, cx - 3, y - 7, 6, 7, on ? '#ffe9b0' : '#0d1728');
        };
        const y = shore + Math.round((h - shore) * 0.18);
        const r = Math.round(Math.min(w * 0.13, h * 0.17));
        const cx = Math.round(w * 0.5);
        if (mine) {
          const on = p > 0.14;
          if (on) halo(ctx, cx, y - r * 0.4, r * 1.9, '#ffd98f', 0.7);
          dome(cx, y, r, on);
          dome(cx - r * 1.9, y + 3, Math.round(r * 0.45), p > 0.24);
          dome(cx + r * 1.8, y + 2, Math.round(r * 0.55), p > 0.32);
          // A dish that turns towards the lights
          const dx = cx + r * 2.7;
          box(ctx, dx, y - 14, 2, 16, '#93a9be');
          const a = -0.9 + Math.sin(t * 0.4) * 0.25;
          for (let k = -7; k <= 7; k++) box(ctx, dx + Math.cos(a + Math.PI / 2) * k + Math.cos(a) * (3 - (k * k) / 16), y - 16 + Math.sin(a + Math.PI / 2) * k + Math.sin(a) * (3 - (k * k) / 16), 2, 2, '#e6f0f6');
          pole(ctx, cx - r * 2.7, y - 30, y + 2);
          drawFlag(ctx, art.lead, cx - r * 2.7 + 1, y - 30, t, 1, 0.8);
          landmarks(ctx, t, w * 0.05, w * 0.95, shore + 1, art.projects.filter(id => id !== 'research_city'), color, 0.2);
          [[-0.55, 12], [-0.42, 15], [0.4, 13], [0.62, 17]].forEach(([k, dy], i) =>
            person(ctx, cx + r * k * 2, y + dy, { coat: ['#e2622f', '#d9a03a', '#3f8fd0', '#c8393c'][i], hood: true, arms: p > 0.5 && Math.sin(t * 2 + i * 2) > 0.6 }));
        } else {
          // Theirs shines on the ridge. Ours has a bent mast and a generator that would not start.
          const fx = Math.round(w * 0.7);
          const fy = shore - 2;
          if (p > 0.12) halo(ctx, fx, fy - 8, 26, color, 0.8);
          dome(fx, fy, 14, p > 0.12);
          dome(fx - 24, fy + 1, 7, p > 0.2);
          pole(ctx, fx + 22, fy - 26, fy + 2);
          drawFlag(ctx, art.lead, fx + 23, fy - 26, t, 1, 0.8);
          landmarks(ctx, t, w * 0.05, w * 0.5, shore, art.projects, color, 0.4);
          dome(w * 0.3, y + 16, Math.round(r * 0.8), false);
          const mx = Math.round(w * 0.3 + r * 1.3);
          box(ctx, mx, y - 6, 2, 24, '#54657c');
          for (let i = 0; i < 14; i++) box(ctx, mx + i * 0.8, y - 6 - i * 0.6, 2, 1, '#54657c');
          person(ctx, w * 0.3 - r * 1.3, y + 26, { coat: '#4a5870', hood: true });
          box(ctx, w * 0.3 - r * 1.3 + 6, y + 21, 8, 5, '#3a475c');
        }
        flakes(ctx, w, h, t * 0.7, 0);
        if (!mine) veil(ctx, w, h, '#060a1a', 0.12);
      };
    },
  ];
};

// ---------------------------------------------------------------- points

const DIGITS = ['###,#.#,#.#,#.#,###', '.#.,##.,.#.,.#.,###', '###,..#,###,#..,###', '###,..#,.##,..#,###', '#.#,#.#,###,..#,..#', '###,#..,###,..#,###', '###,#..,###,#.#,###', '###,..#,..#,.#.,.#.', '###,#.#,###,#.#,###', '###,#.#,###,..#,###'].map(d => d.split(','));

const digits = (ctx: Ctx, n: number, right: number, y: number, fill: string, size = 1): void => {
  [...String(Math.round(n))].reverse().forEach((ch, i) =>
    DIGITS[Number(ch)]?.forEach((row, r) => [...row].forEach((dot, c) => dot === '#' && box(ctx, right - (i + 1) * 4 * size + c * size + size, y + r * size, size, size, fill))));
};

/** A clock at the last minute, the whole match run again as a race of four bars, and the lamp that lights for the winner. */
export const points: SceneMaker = art => {
  const mine = art.side === 'mine';
  const night: [number, string][] = mine ? [[0, '#071029'], [0.6, '#14345a'], [1, '#4a86a8']] : [[0, '#06080f'], [0.6, '#141b2c'], [1, '#2f3b52']];
  const order = art.table.map(row => row.faction);
  const longest = Math.max(1, ...order.map(f => art.race[f]?.length ?? 1));
  const top = Math.max(1, ...order.flatMap(f => art.race[f] ?? [0]));

  const board = (w: number, h: number) => {
    const wall = backdrop(w, h, night);
    const land = ridge(w, { tall: Math.round(h * 0.16), seed: 23, rock: '#101a2c', snow: mine ? '#9fb8cf' : '#4c5a70' });
    // Beside the result only the middle of the picture is seen, so the board keeps to it.
    const wide = Math.round(w > h ? w * (w / h > 1.9 ? 0.45 : 0.58) : Math.min(w - 16, 300));
    const left = Math.round((w - wide) / 2);
    const row = Math.round(clamp(h * 0.1, 20, 30));
    const head = Math.round(h * 0.4 - row * 2);
    /** at: how far through the match, 0 to 1. */
    return (ctx: Ctx, t: number, at: number, win: number): void => {
      ctx.drawImage(wall, 0, 0);
      stars(ctx, w, h * 0.4, t, Math.round(w / 7), 0.7);
      ctx.drawImage(land, 0, h - land.height - Math.round(h * 0.08));
      box(ctx, 0, h - Math.round(h * 0.08) - 1, w, h, mine ? '#8fb4cc' : '#2a364a');
      const deep = head + row * 4 + 10;
      // The board on its two legs
      for (const x of [left + 14, left + wide - 18]) box(ctx, x, deep, 5, h - deep - h * 0.06, '#24324a');
      box(ctx, left - 5, head - 9, wide + 10, row * 4 + 19, '#33445e');
      box(ctx, left - 3, head - 7, wide + 6, row * 4 + 15, '#070c16');
      const now = order.map(f => {
        const line = art.race[f] ?? [0];
        const k = clamp(at, 0, 1) * (longest - 1);
        const i = Math.min(line.length - 1, Math.floor(k));
        return { f, n: lerp(line[i], line[Math.min(line.length - 1, i + 1)], k - Math.floor(k)) };
      });
      const ranks = at >= 1 ? now : [...now].sort((a, b) => b.n - a.n);
      now.forEach(({ f, n }) => {
        // Rows glide to their new place instead of jumping.
        const place = at >= 1 ? now.findIndex(r => r.f === f) : now.reduce((sum, other) => sum + (other.f === f ? 0 : clamp((other.n - n) / (top * 0.02) * 0.5 + 0.5, 0, 1)), 0);
        const y = Math.round(head + place * row);
        const first = ranks[0].f === f;
        const dim = win > 0 && !first ? 0.6 * win : 0;
        const c = mix(factionColor(f), '#0a101c', dim);
        ctx.globalAlpha = 1 - dim * 0.7;
        ctx.drawImage(flagSprite(f), left + 2, y + Math.round((row - 14) / 2));
        ctx.globalAlpha = 1;
        const full = wide - 62;
        box(ctx, left + 32, y + 3, full, row - 6, '#121b2b');
        const long = Math.round((n / top) * full);
        box(ctx, left + 32, y + 3, long, row - 6, c);
        box(ctx, left + 32, y + 3, long, 2, mix(c, '#ffffff', 0.4));
        box(ctx, left + 32 + long - 2, y + 3, 2, row - 6, '#ffffff');
        digits(ctx, n, left + wide - 2, y + Math.round((row - 10) / 2), first ? '#ffffff' : '#9fb3cc', 2);
        if (win > 0 && first) {
          ctx.globalAlpha = 0.28 * win * (0.6 + 0.4 * Math.sin(t * 5));
          box(ctx, left - 3, y, wide + 6, row, mine ? '#ffe9a0' : factionColor(f));
          ctx.globalAlpha = 1;
        }
      });
      // One lamp for every turn
      const count = Math.max(1, longest - 1);
      for (let i = 0; i < count; i++) box(ctx, left + ((i + 0.5) * wide) / count - 1, head - 5, 3, 2, i / count < at ? '#ffc93c' : '#2a364a');
    };
  };

  return [
    (w, h) => {
      const wall = backdrop(w, h, night);
      const r = Math.round(Math.min(w * 0.34, h * 0.32));
      return (ctx, t, p) => {
        ctx.drawImage(wall, 0, 0);
        const cx = Math.round(w / 2);
        const cy = Math.round(h * 0.46);
        for (const [q, fill] of [[r + 5, '#2c3b54'], [r + 1, '#0a101c'], [r - 2, mine ? '#eaf3f8' : '#aab8c8']] as const)
          for (let dy = -q; dy <= q; dy++) box(ctx, cx - Math.sqrt(q * q - dy * dy), cy + dy, Math.sqrt(q * q - dy * dy) * 2, 1, fill);
        for (let i = 0; i < 60; i++) {
          const a = (i / 60) * Math.PI * 2;
          const big = i % 5 === 0;
          for (let k = 0; k < (big ? 7 : 3); k++) box(ctx, cx + Math.sin(a) * (r - 5 - k), cy - Math.cos(a) * (r - 5 - k), big ? 2 : 1, big ? 2 : 1, '#16202f');
        }
        // The second hand jumps on the beat, and the last jump brings all three to twelve.
        const beats = t / PLANS.points.beat;
        const jumps = Math.min(4, 1 + Math.floor(beats) + easeOut(Math.min(1, (beats % 1) * 5)));
        const hand = (a: number, long: number, wide: number, fill: string): void => {
          for (let k = -6; k < long; k++) box(ctx, cx + Math.sin(a) * k - wide / 2, cy - Math.cos(a) * k - wide / 2, wide, wide, fill);
        };
        hand(-0.015 * (4 - jumps), r * 0.5, 4, '#16202f');
        hand(-0.05 * (4 - jumps), r * 0.74, 3, '#16202f');
        hand(-((4 - jumps) / 60) * Math.PI * 2, r * 0.82, 1, '#d8322e');
        box(ctx, cx - 3, cy - 3, 6, 6, '#d8322e');
        if (p > 0.97) halo(ctx, cx, cy, r, '#ffffff', 0.4);
      };
    },
    (w, h) => {
      const paint = board(w, h);
      return (ctx, t, p) => paint(ctx, t, span(p, 0.03, 0.96), 0);
    },
    (w, h) => {
      const paint = board(w, h);
      const flakes = snowfall(Math.round((w * h) / 700));
      return (ctx, t, p) => {
        const win = easeOut(span(p, 0, 0.2));
        paint(ctx, t, 1, win);
        const ground = h - Math.round(h * 0.08);
        const px = Math.round(w * 0.5);
        const rise = easeInOut(span(p, 0.06, 0.6));
        const peak = Math.round(h * 0.4 + clamp(h * 0.1, 20, 30) * 2) + 16;
        pole(ctx, px, Math.min(peak, ground - 40), ground, 2);
        drawFlag(ctx, art.lead, px + 2, lerp(ground - 20, Math.min(peak, ground - 40) + 2, rise), t, 1, 0.9);
        const crowd = Math.round(w / 13);
        for (let i = 0; i < crowd; i++) {
          const x = (i + 0.5) * (w / crowd) + hash(i, 3) * 4;
          if (Math.abs(x - px) < 12) continue;
          const glad = mine ? hash(i, 8) > 0.3 : hash(i, 8) > 0.86;
          person(ctx, x, ground + 3 + (i % 3) * 2 - (glad ? Math.round(Math.abs(Math.sin(t * 5 + i)) * 2 * Math.max(0, 1 - t / 12)) : 0),
            { coat: ['#3b4d6b', '#6b3f4a', '#3f6b57', '#7a6236'][i % 4], hood: i % 3 === 0, arms: glad && Math.sin(t * 3 + i) > 0 });
        }
        flakes(ctx, w, h, t, 0);
        if (!mine) veil(ctx, w, h, '#060a1a', 0.18);
      };
    },
  ];
};

// ---------------------------------------------------------------- nuclear

/**
 * A quiet station, one slow light over the whole picture, and ash. No fire and nobody in sight.
 * The light rises over more than a second and falls over two, once. With flashes off it goes dim instead of bright.
 */
export const nuclear: SceneMaker = art => {
  const place = (w: number, h: number, after: boolean) => {
    const shore = Math.round(h * (h > w ? 0.54 : 0.62));
    const air = backdrop(w, shore, after ? [[0, '#3a3634'], [0.6, '#5c5550'], [1, '#857a70']] : [[0, '#050c1f'], [0.6, '#0f2747'], [1, '#3d6a88']]);
    const hills = ridge(w, { tall: Math.round(Math.min(shore * 0.26, 40)), seed: 88, rock: after ? '#39342f' : '#152540', snow: after ? '#6f675e' : '#8fa9c4', dip: true });
    const snow = backdrop(w, h - shore, after ? [[0, '#8a8178'], [0.4, '#5d554e'], [1, '#2a2623']] : [[0, '#7fa3bd'], [0.4, '#3d6285'], [1, '#0f2340']]);
    const cx = Math.round(w * 0.5);
    return (ctx: Ctx, t: number, lamp: boolean): void => {
      ctx.drawImage(air, 0, 0);
      if (!after) stars(ctx, w, shore * 0.8, t, Math.round(w / 4));
      ctx.drawImage(hills, 0, shore - hills.height + 2);
      ctx.drawImage(snow, 0, shore);
      const y = shore + Math.round((h - shore) * 0.22);
      const dark = after ? '#2f2a27' : '#0d1626';
      box(ctx, cx - 24, y - 12, 30, 13, dark);
      for (let i = 0; i < 7; i++) box(ctx, cx - 27 + i * 2, y - 13 - i, 36 - i * 4, 1, after ? '#a0968b' : '#cfe0ec');
      box(ctx, cx - 14, y - 7, 5, 4, lamp ? '#ffd58a' : '#1a1715');
      if (lamp) halo(ctx, cx - 12, y - 5, 12, '#ffc070', 0.8);
      box(ctx, cx + 26, y - 46, 1, 47, after ? '#6b635b' : '#8ea3b8');
      for (let i = 0; i < 6; i++) box(ctx, cx + 26 - (6 - i) * 0.6, y - 8 * i, (6 - i) * 1.2 + 1, 1, after ? '#6b635b' : '#8ea3b8');
      if (lamp && t % 1.6 < 0.4) box(ctx, cx + 26, y - 48, 1, 1, '#ff6b61');
      pole(ctx, cx + 44, y - 30, y + 2, 1, after ? '#6b635b' : '#c3d0db');
    };
  };
  const ash = (ctx: Ctx, w: number, h: number, t: number, power: number): void => {
    for (let i = 0; i < Math.round((w * h) / 420); i++) {
      const near = hash(i, 11);
      const y = (hash(i, 13) * h + t * (3 + near * 7)) % h;
      const x = (hash(i, 12) * w + Math.sin(t * 0.5 + i) * 6 + w) % w;
      ctx.globalAlpha = (0.2 + near * 0.45) * power;
      box(ctx, x, y, near > 0.88 ? 2 : 1, 1, near > 0.5 ? '#c9c0b6' : '#6b645d');
    }
    ctx.globalAlpha = 1;
  };
  const light = art.flashes ? '#ffffff' : '#8f8a86';
  return [
    (w, h) => {
      const paint = place(w, h, false);
      return (ctx, t) => {
        paint(ctx, t, true);
        drawFlag(ctx, art.me, Math.round(w * 0.5) + 45, Math.round(h * (h > w ? 0.54 : 0.62)) + Math.round((h - Math.round(h * (h > w ? 0.54 : 0.62))) * 0.22) - 30, t, 1, 0.3);
        veil(ctx, w, h, '#03060d', 1 - span(t, 0, 0.9));
        veil(ctx, w, h, light, easeInOut(span(t, 1.7, 3)));
      };
    },
    (w, h) => (ctx, t) => {
      box(ctx, 0, 0, w, h, light);
      veil(ctx, w, h, '#9a9189', easeInOut(span(t, 0.2, 2)));
    },
    (w, h) => {
      const paint = place(w, h, true);
      return (ctx, t) => {
        paint(ctx, t, false);
        ash(ctx, w, h, t, span(t, 0, 1));
        veil(ctx, w, h, '#9a9189', 1 - easeOut(span(t, 0, 2)));
        veil(ctx, w, h, '#0c0a09', 0.22 * span(t, 1, 3.4));
      };
    },
  ];
};
