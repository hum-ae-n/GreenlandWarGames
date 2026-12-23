import { factionColor } from '../../../ui/factionVisuals';
import { clamp, easeInOut, easeOut, hash, lerp, mix, rgb, span } from '../../map/util';
import { wave } from '../../title/ice';
import { drawSmoke, snowfall } from '../../title/props';
import { SHIP_AT, SHIP_W, SHIP_WATER, shipSprite } from '../../title/ship';
import { makeSky } from '../../title/sky';
import {
  FLAG_H, backdrop, beam, box, drawFlag, farShip, floes, halo, landmarks, person, pole, reflect, ridge, shipColors, stars, veil, zoomed,
} from '../kit';
import type { Ctx, SceneMaker } from '../kit';

/** White water along a waterline. */
const foam = (ctx: Ctx, t: number, x: number, y: number, w: number): void => {
  for (let i = 0; i < w; i += 3) {
    const n = wave(i * 0.4 + t * 3);
    if (n > 0.35) box(ctx, x + i, y - (n > 0.75 ? 1 : 0), 3, 1, n > 0.6 ? '#e4f3fa' : '#94bed2');
  }
};

/** The large icebreaker with its flag at the stern, cut off at the waterline. */
const flagship = (ctx: Ctx, t: number, x: number, y: number, art: Parameters<SceneMaker>[0], dark: number, flag = true): void => {
  const left = Math.round(x - SHIP_W / 2);
  const top = y - SHIP_WATER + Math.round(Math.sin(t * 1.2) * 0.8);
  drawSmoke(ctx, t, left + SHIP_AT.funnel[0], top + SHIP_AT.funnel[1]);
  ctx.drawImage(shipSprite(shipColors(art.lead, dark)), 0, 0, SHIP_W, y + 2 - top, left, top, SHIP_W, y + 2 - top);
  if (flag) {
    pole(ctx, left + 7, top + 18, top + 48);
    drawFlag(ctx, art.lead, left + 6 - 22, top + 19, t);
  }
  foam(ctx, t, left + 6, y, SHIP_W - 14);
};

// ---------------------------------------------------------------- hegemonic

/** A convoy through open water. For a rival's win the player watches it pass from a small, dark shore. */
export const hegemonic: SceneMaker = art => {
  const mine = art.side === 'mine';
  const color = factionColor(art.lead);
  const sky = {
    low: rgb(mine ? color : mix(color, '#1a2440', 0.45)), high: rgb(mine ? '#6f6bff' : '#28304e'),
    sunAt: 0.5, sun: rgb(mine ? '#ffb06a' : '#5c6a86'),
  };
  return [
    (w, h) => {
      const shore = Math.round(h * 0.6);
      const air = backdrop(w, shore, mine
        ? [[0, '#14305c'], [0.6, '#4c6f9c'], [1, '#ffb87c']] : [[0, '#080d1b'], [0.7, '#1a2740'], [1, '#3b4a63']]);
      const sea = backdrop(w, h - shore, mine ? [[0, '#3a6f94'], [1, '#0d2947']] : [[0, '#1c2c42'], [1, '#060c18']]);
      return (ctx, t, p) => {
        ctx.drawImage(air, 0, 0);
        ctx.drawImage(sea, 0, shore);
        reflect(ctx, w, shore, h, t, 0.25);
        floes(ctx, w, shore, h, t * 6, Math.max(18, art.ice));
        const n = 2;
        const x = lerp(-SHIP_W * n * 0.75, Math.max(-8, w * 0.5 - SHIP_W * n * 0.62), easeOut(Math.min(1, p)));
        const y = shore + Math.round((h - shore) * 0.42) - SHIP_WATER * n;
        zoomed(ctx, n, x, y + Math.sin(t * 2) * 1.5, () => {
          ctx.drawImage(shipSprite(shipColors(art.lead, mine ? 0 : 0.45)), 0, 0, SHIP_W, SHIP_WATER + 3, 0, 0, SHIP_W, SHIP_WATER + 3);
          pole(ctx, 7, 14, 48);
          drawFlag(ctx, art.lead, 8, 15, t);
          foam(ctx, t * 1.4, 6, SHIP_WATER + 1, SHIP_W - 16);
          // Plates break at the bow and tumble aside.
          for (let i = 0; i < 9; i++) {
            const a = (t * 1.1 + hash(i, 8)) % 1;
            box(ctx, 108 - a * 34 - hash(i, 9) * 8, SHIP_WATER - 1 - Math.sin(a * Math.PI) * (4 + hash(i, 5) * 6), 4 + hash(i, 6) * 6, 2, i % 2 ? '#e6f4fa' : '#b9d8e6');
          }
        });
      };
    },
    (w, h) => {
      const shore = Math.round(h * (h > w ? 0.5 : 0.54));
      const air = makeSky(w, shore, sky);
      const picture = new ImageData(w, shore);
      const hills = ridge(w, { tall: Math.round(Math.min(shore * 0.42, w * 0.24)), seed: 9, rock: mine ? '#2a4468' : '#141c2e', snow: mine ? '#dfeaf6' : '#56627a', dip: true });
      const sea = backdrop(w, h - shore, mine ? [[0, '#2c6184'], [1, '#0a2340']] : [[0, '#17253a'], [1, '#050a15']]);
      const flakes = snowfall(Math.round((w * h) / 700));
      const y = shore + Math.round((h - shore) * (mine ? 0.3 : 0.2));
      const near = backdrop(w, Math.round(h * 0.16), [[0, '#1a2334'], [1, '#05080f']]);
      return (ctx, t, p) => {
        air.paint(picture.data, t + 20, mine ? 0.95 : 0.45, 0);
        ctx.putImageData(picture, 0, 0);
        ctx.drawImage(hills, 0, shore - hills.height + 2);
        landmarks(ctx, t, w * 0.06, w * 0.94, shore, art.projects, color, mine ? 0 : 0.5);
        // One light on the coast for every zone, coming on one after the other.
        const lit = Math.ceil(clamp(p * 1.5, 0, 1) * art.zones);
        for (let i = 0; i < lit; i++) {
          const x = w * (0.03 + (0.94 * (i + 0.5)) / art.zones);
          const up = shore - 2 - Math.round(hash(i, 17) * 5);
          halo(ctx, x, up, 5, mine ? '#ffd27a' : color, 0.9);
          box(ctx, x, up, 1, 2, mine ? '#fff0c4' : mix(color, '#ffffff', 0.4));
        }
        ctx.drawImage(sea, 0, shore);
        reflect(ctx, w, shore, h, t);
        floes(ctx, w, shore, h, t, art.ice, mine ? '#dcecf4' : '#7d90a8');
        const sail = t * 1.6;
        const dark = mine ? 0 : 0.35;
        const way = mine ? 1 : -1;
        [[0.12, 5, 0.5], [0.84, 4, 0.4], [0.36, 2, 0.3], [0.66, 1, 0.26]].forEach(([at, dy, slow]) => {
          const x = ((w * at + way * sail * slow * 3 + w * 3 + 40) % (w + 80)) - 40;
          farShip(ctx, x, shore + 2 + dy, color, { left: !mine, dark });
        });
        const enter = easeOut(span(p, 0, 0.5));
        const cx = w / 2 + way * (lerp(-w * 0.8, 0, enter) + Math.sin(t * 0.25) * 2);
        ctx.save();
        if (!mine) {
          ctx.translate(Math.round(cx) * 2, 0);
          ctx.scale(-1, 1);
        }
        flagship(ctx, t, cx, y + 6, art, dark);
        ctx.restore();
        if (!mine) {
          // The player's own shore: a hut, one lamp, one person who stopped to look.
          const top = h - near.height;
          for (let x = 0; x < w; x++) {
            const rise = Math.round(wave(x / 26 + 4) * 9 + wave(x / 5) * 2);
            ctx.drawImage(near, x, 0, 1, near.height, x, top + 6 - rise, 1, near.height + 6);
          }
          const hx = Math.round(w * 0.16);
          box(ctx, hx, top - 8, 22, 13, '#0d1420');
          for (let i = 0; i < 6; i++) box(ctx, hx - 2 + i * 2, top - 9 - i, 26 - i * 4, 1, '#8fa3ba');
          box(ctx, hx + 6, top - 3, 4, 4, '#ffc86a');
          halo(ctx, hx + 8, top - 1, 11, '#ffb04a', 0.7 + 0.1 * Math.sin(t * 7));
          person(ctx, hx + 32, top + 5, { coat: '#232c40', hood: true });
        }
        flakes(ctx, w, h, t, 0);
        if (!mine) veil(ctx, w, h, '#060a1a', 0.16);
      };
    },
  ];
};

// ---------------------------------------------------------------- military

/** Ships at anchor under searchlights. Nobody fires: that is the point. */
export const military: SceneMaker = art => {
  const mine = art.side === 'mine';
  const color = factionColor(art.lead);
  const glow = mine ? '#5cf0a8' : '#ff8f7a';
  return [
    (w, h) => {
      const r = Math.round(Math.min(w * 0.4, h * 0.36));
      const cx = Math.round(w / 2);
      const cy = Math.round(h * 0.47);
      const room = backdrop(w, h, mine ? [[0, '#07131a'], [1, '#0c2428']] : [[0, '#120b12'], [1, '#24141a']]);
      return (ctx, t, p) => {
        ctx.drawImage(room, 0, 0);
        halo(ctx, cx, cy, r * 1.5, glow, 0.35);
        ctx.fillStyle = mix(glow, '#04100c', 0.88);
        for (let dy = -r; dy <= r; dy++) {
          const half = Math.round(Math.sqrt(r * r - dy * dy));
          ctx.fillRect(cx - half, cy + dy, half * 2, 1);
        }
        for (const q of [1, 0.66, 0.33]) for (let i = 0; i < 220; i++) {
          const a = (i / 220) * Math.PI * 2;
          box(ctx, cx + Math.cos(a) * r * q, cy + Math.sin(a) * r * q, 1, 1, mix(glow, '#04100c', q === 1 ? 0.2 : 0.62));
        }
        box(ctx, cx - r, cy, r * 2, 1, mix(glow, '#04100c', 0.7));
        box(ctx, cx, cy - r, 1, r * 2, mix(glow, '#04100c', 0.7));
        const sweep = t * 2.4;
        for (let k = 0; k < 26; k++) {
          const a = sweep - k * 0.035;
          ctx.globalAlpha = 0.5 * (1 - k / 26);
          for (let q = 3; q < r; q += 2) box(ctx, cx + Math.cos(a) * q, cy + Math.sin(a) * q, 2, 2, glow);
        }
        ctx.globalAlpha = 1;
        // The other fleets thin out while the ring in the middle stays.
        for (let i = 0; i < 16; i++) {
          if (p > 0.15 + (i / 16) * 0.72 && i > 2) continue;
          const a = hash(i, 3) * Math.PI * 2;
          const q = r * (0.5 + hash(i, 4) * 0.42);
          const seen = 1 - (((sweep - a) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2) / (Math.PI * 2);
          ctx.globalAlpha = 0.35 + 0.65 * seen;
          box(ctx, cx + Math.cos(a) * q - 1, cy + Math.sin(a) * q - 1, 3, 3, '#e9f6ff');
        }
        ctx.globalAlpha = 1;
        for (let i = 0; i < 9; i++) {
          const a = (i / 9) * Math.PI * 2 + 0.3;
          box(ctx, cx + Math.cos(a) * r * 0.2 - 1, cy + Math.sin(a) * r * 0.16 - 1, 3, 3, color);
        }
        for (let y = 0; y < h; y += 3) { ctx.globalAlpha = 0.12; box(ctx, 0, y, w, 1, '#000000'); }
        ctx.globalAlpha = 1;
      };
    },
    (w, h) => {
      const shore = Math.round(h * (h > w ? 0.5 : 0.56));
      const air = backdrop(w, shore, mine ? [[0, '#050b1c'], [0.6, '#0e2444'], [1, '#2f5273']] : [[0, '#0b070f'], [0.6, '#221728'], [1, '#4a2b36']]);
      const hills = ridge(w, { tall: Math.round(Math.min(shore * 0.3, 44)), seed: 33, rock: mine ? '#16263f' : '#150f1a', snow: mine ? '#7f9ab8' : '#5a4650', dip: true });
      const sea = backdrop(w, h - shore, mine ? [[0, '#1d405f'], [1, '#071629']] : [[0, '#2c1c28'], [1, '#08050b']]);
      const flakes = snowfall(Math.round((w * h) / 800));
      const row = Math.max(4, Math.round(w / 46));
      return (ctx, t, p) => {
        ctx.drawImage(air, 0, 0);
        stars(ctx, w, shore * 0.7, t, Math.round(w / 6), 0.8);
        const on = easeInOut(span(p, 0.04, 0.3));
        for (let i = 0; i < 4; i++) {
          const x = w * (0.14 + i * 0.24);
          const a = -Math.PI / 2 + Math.sin(t * (0.34 + i * 0.07) + i * 1.9) * 0.55;
          beam(ctx, x, shore - 4, a, h * 0.95 * on, h * 0.07, mine ? '#d9f1ff' : '#ffc9b8', 0.3 * span(p, 0.03 + i * 0.05, 0.12 + i * 0.05));
        }
        ctx.drawImage(hills, 0, shore - hills.height + 2);
        landmarks(ctx, t, w * 0.04, w * 0.96, shore, art.projects, color, 0.25);
        ctx.drawImage(sea, 0, shore);
        reflect(ctx, w, shore, h, t, 0.4);
        floes(ctx, w, shore, h, t * 0.4, art.ice * 0.8, mine ? '#b9d2e2' : '#8d7480');
        // Two lines of ships at anchor, all facing the same way.
        for (let i = 0; i < row; i++) farShip(ctx, (w / row) * (i + 0.5) - 17, shore + 3, color, { left: !mine, tall: (i * 5) % 4, dark: 0.35 });
        for (let i = 0; i < row - 1; i++) {
          const bob = Math.round(Math.sin(t * 1.1 + i * 2) * 0.7);
          farShip(ctx, (w / row) * (i + 1) - 17, shore + 15 + bob, color, { left: !mine, tall: (i * 3) % 5, dark: 0.12 });
          box(ctx, (w / row) * (i + 1) + (mine ? 13 : -13), shore + 14 + bob, 1, 6, '#93a5b6');
        }
        const y = shore + Math.round((h - shore) * 0.52);
        ctx.save();
        if (!mine) {
          ctx.translate(w, 0);
          ctx.scale(-1, 1);
        }
        flagship(ctx, t * 0.6, w / 2, y, art, mine ? 0 : 0.3, mine);
        ctx.restore();
        if (!mine) {
          pole(ctx, w / 2 + SHIP_W / 2 - 8, y - SHIP_WATER + 18, y - 21);
          drawFlag(ctx, art.lead, w / 2 + SHIP_W / 2 - 7, y - SHIP_WATER + 19, t * 0.7);
          // Their light finds the player's quay, stays a moment, and moves on.
          const a = Math.sin(t * 0.7) * 0.5;
          beam(ctx, w / 2 - 18, y - 34, Math.PI / 2 + 0.55 + a * 0.6, h * 0.55, h * 0.09, '#ffe0d2', 0.24 * on);
          box(ctx, 0, h - 14, w, 14, '#0a0710');
          box(ctx, 0, h - 14, w, 1, '#4d3a46');
          for (let i = 0; i < w / 40; i++) box(ctx, 14 + i * 40, h - 19, 4, 5, '#1d1420');
          person(ctx, w * 0.24, h - 14, { coat: '#2b2433', hood: true });
          person(ctx, w * 0.24 + 9, h - 14, { coat: '#231d2b', hood: true });
        }
        flakes(ctx, w, h, t, 0);
      };
    },
  ];
};

// ---------------------------------------------------------------- total defeat

/** The last flag comes down, is folded, and goes home in a small boat. */
export const totalDefeat: SceneMaker = art => {
  const grey = ['#0c1220', '#26334a', '#5b6b82'];
  return [
    (w, h) => {
      const air = backdrop(w, h, [[0, grey[0]], [0.6, grey[1]], [1, grey[2]]]);
      const flakes = snowfall(Math.round((w * h) / 380));
      const n = Math.max(3, Math.round(Math.min(w / 62, h / 48)));
      return (ctx, t, p) => {
        ctx.drawImage(air, 0, 0);
        const x = Math.round(w / 2 - FLAG_H * n * 0.8);
        box(ctx, x - n * 2, 0, n * 2, h, '#7d8b9c');
        box(ctx, x - n * 2, 0, Math.ceil(n / 2), h, '#aab6c4');
        // The rope runs, a little at a time.
        const pull = (Math.floor(t * 1.6) + easeOut(Math.min(1, (t * 1.6) % 1 * 1.6))) / 1.6;
        for (let y = -8; y < h; y += 6) box(ctx, x + n, y + ((pull * 16) % 6), 1, 4, '#cfd8e2');
        const y = lerp(-FLAG_H * n * 0.35, h * 0.62, clamp(pull / 3.6, 0, 1));
        drawFlag(ctx, art.me, x + n * 2, y, t, n, 0.55 + 0.1 * Math.sin(t * 2) - 0.2 * clamp(p, 0, 1));
        flakes(ctx, w, h, t * 1.5, 0);
        veil(ctx, w, h, '#0a1020', 0.14);
      };
    },
    (w, h) => {
      const shore = Math.round(h * (h > w ? 0.5 : 0.56));
      const air = backdrop(w, shore, [[0, '#0d1424'], [0.6, '#2b3a52'], [1, '#7c8a9c']]);
      const hills = ridge(w, { tall: Math.round(Math.min(shore * 0.36, 52)), seed: 71, rock: '#26334a', snow: '#aab8c8' });
      const sea = backdrop(w, h - shore, [[0, '#3a4d64'], [1, '#0c1524']]);
      const flakes = snowfall(Math.round((w * h) / 420));
      const mound = (x: number): number => Math.round(h * 0.76 - Math.exp(-Math.pow((x - w * 0.42) / (w * 0.26), 2)) * h * 0.13 + wave(x / 17) * 4);
      return (ctx, t, p) => {
        ctx.drawImage(air, 0, 0);
        ctx.drawImage(hills, 0, shore - hills.height + 2);
        ctx.drawImage(sea, 0, shore);
        reflect(ctx, w, shore, h, t, 0.28);
        floes(ctx, w, shore, h, t * 0.5, art.ice, '#b7c6d2');
        // The boat, waiting on the right and leaving at the end
        const away = easeInOut(span(t, 7.2, 22));
        const bx = lerp(Math.min(w * 0.74, w - 62), w * 1.15, away);
        const by = lerp(h * 0.7, shore + 8, away) + Math.sin(t * 1.4) * 1.2;
        // It is large while it waits and small once it is far out.
        zoomed(ctx, away > 0.6 ? 1 : 2, bx, by, () => {
          box(ctx, 0, -4, 34, 4, '#2c3a50');
          box(ctx, 3, 0, 28, 3, '#1a2536');
          box(ctx, 0, -5, 34, 1, '#93a5b6');
          box(ctx, 23, -13, 7, 8, '#8394a8');
          box(ctx, 24, -11, 4, 3, '#ffd58a');
        });
        for (let x = 0; x < w; x++) {
          const y = mound(x);
          box(ctx, x, y, 1, h - y, '#8fa0b4');
          box(ctx, x, y, 1, 2, '#e3ebf2');
          box(ctx, x, y + 9 + Math.round(wave(x / 9) * 5), 1, h - y, '#54657c');
          box(ctx, x, y + 26, 1, h - y, '#2a3850');
        }
        const px = Math.round(w * 0.42);
        const foot = mound(px) + 1;
        const top = foot - Math.round(Math.min(h * 0.44, 120));
        pole(ctx, px, top, foot, 2, '#a9b6c4');
        const down = easeInOut(span(p, 0.02, 0.52));
        const fy = lerp(top + 14, foot - 34, down);
        if (p < 0.6) drawFlag(ctx, art.me, px + 2, fy, t, 2, 0.8 - 0.55 * down);
        // Then they carry it to the boat.
        const walk = easeInOut(span(p, 0.64, 1.02));
        const at = (offset: number): [number, number] => {
          const x = lerp(px + offset, bx + 20 + offset * 0.7, walk);
          return [x, walk > 0.86 ? lerp(mound(Math.min(w - 1, Math.max(0, x))), by, span(walk, 0.86, 1)) : mound(Math.min(w - 1, Math.max(0, Math.round(x)))) + 1];
        };
        const step = walk > 0 && walk < 1 ? Math.floor(t * 5) % 2 : 0;
        const [ax, ay] = at(-16);
        const [cx, cy] = at(15);
        zoomed(ctx, 2, ax, ay - step, () => person(ctx, 0, 0, { coat: '#3b465c', hood: true }));
        zoomed(ctx, 2, cx, cy - (walk > 0 && walk < 1 ? 1 - step : 0), () => person(ctx, 0, 0, { coat: '#6a5a72', hood: true, arms: p < 0.58 }));
        if (p >= 0.58) box(ctx, cx - 5, cy - 13, 10, 5, factionColor(art.me));
        flakes(ctx, w, h, t, 0);
      };
    },
  ];
};

// ---------------------------------------------------------------- climate

const BEAR = [
  '..............ww....',
  '.....wwwwwww.wwwww..',
  '...wwwwwwwwwwwwwwkw.',
  '..wwwwwwwwwwwwwwwwwk',
  '..wwwwwwwwwwwwwwss..',
  '..wwwwwwwwwwwww.....',
  '..swwwwwwwwwwws.....',
  '..sws.sss..sws......',
  '..sws.sws..sws......',
  '..ssw.ssw..ssw......',
];

/** Open water to the horizon under a sun that does not set, and one bear on what is left. */
export const climate: SceneMaker = () => [
  (w, h) => {
    const shore = Math.round(h * 0.52);
    const air = backdrop(w, shore, [[0, '#7a5a86'], [0.45, '#e08a74'], [1, '#ffd9a0']]);
    const sea = backdrop(w, h - shore, [[0, '#d98f78'], [0.4, '#6f6a86'], [1, '#1f3854']]);
    const r = Math.round(Math.min(w, h) * 0.17);
    return (ctx, t, p) => {
      ctx.drawImage(air, 0, 0);
      const cy = shore - r * 0.55;
      halo(ctx, w / 2, cy, r * 2.4, '#fff2c8', 0.7);
      for (let dy = -r; dy <= r; dy++) {
        if (cy + dy > shore) break;
        const half = Math.sqrt(r * r - dy * dy);
        box(ctx, w / 2 - half + Math.sin(dy * 0.5 + t * 2) * 0.8, cy + dy, half * 2, 1, '#fff6da');
      }
      ctx.drawImage(sea, 0, shore);
      reflect(ctx, w, shore, h, t, 0.55, 1);
      // The last plate breaks and goes.
      const left = 1 - easeInOut(span(p, 0.1, 0.95));
      for (let i = 0; i < 7; i++) {
        const size = 26 * left * (0.5 + hash(i, 2));
        if (size < 1.5) continue;
        const x = w * 0.5 + (i - 3) * (16 + (1 - left) * 26);
        const y = shore + (h - shore) * (0.42 + hash(i, 7) * 0.12) + Math.sin(t * 1.5 + i) * 1;
        box(ctx, x - size / 2, y, size, 3, '#f4fbff');
        box(ctx, x - size / 2, y + 3, size, 2, '#8fb2c8');
      }
    };
  },
  (w, h) => {
    const shore = Math.round(h * (h > w ? 0.42 : 0.46));
    const air = backdrop(w, shore, [[0, '#4d4a78'], [0.5, '#c97d86'], [1, '#ffcf9a']]);
    const sea = backdrop(w, h - shore, [[0, '#c4867c'], [0.3, '#55698c'], [1, '#12304c']]);
    return (ctx, t) => {
      ctx.drawImage(air, 0, 0);
      halo(ctx, w * 0.72, shore - 8, 44, '#fff0c4', 0.6);
      for (let dy = -9; dy <= 6; dy++) box(ctx, w * 0.72 - Math.sqrt(81 - dy * dy), shore - 8 + dy, Math.sqrt(81 - dy * dy) * 2, 1, '#fff6da');
      ctx.drawImage(sea, 0, shore);
      reflect(ctx, w, shore, h, t, 0.42, 2);
      for (let i = 0; i < 40; i++) {
        const v = hash(i, 5);
        const y = shore + 4 + v * (h - shore - 6);
        const x = (hash(i, 6) * w + t * (2 + v * 5)) % w;
        ctx.globalAlpha = 0.25 + 0.3 * Math.sin(t * 1.4 + i);
        if (ctx.globalAlpha > 0.05) box(ctx, x, y, 5 + v * 12, 1, '#ffd9b0');
      }
      ctx.globalAlpha = 1;
      const n = 2;
      const drift = Math.sin(t * 0.18) * 7;
      const bob = Math.round(Math.sin(t * 0.9) * 1.4);
      const x = Math.round(w / 2 + drift);
      const y = Math.round(shore + (h - shore) * 0.42) + bob;
      const half = 33;
      box(ctx, x - half + 4, y, half * 2 - 8, 2, '#ffffff');
      box(ctx, x - half, y + 2, half * 2, 3, '#eaf5fa');
      box(ctx, x - half + 2, y + 5, half * 2 - 5, 3, '#9fc3d6');
      box(ctx, x - half + 8, y + 8, half * 2 - 18, 4, '#5e8ba6');
      for (let i = 0; i < 4; i++) {
        const fall = (t * 0.7 + i * 0.31) % 1;
        box(ctx, x - half + 9 + i * 15, y + 6 + fall * 6, 1, 2, '#e6f6fd');
      }
      // Now and then it lifts its head and looks at us, then back at the horizon.
      const look = Math.sin(t * 0.55) > 0.72 ? 1 : 0;
      zoomed(ctx, n, x - 20, y - 10 * n + 2, () => {
        BEAR.forEach((row, r) => [...row].forEach((ch, c) => {
          if (ch === '.') return;
          const lift = c > 11 && r < 5 ? -look : 0;
          box(ctx, c, r + lift, 1, 1, ch === 'k' ? '#20242e' : ch === 's' ? '#c9b8a8' : r < 2 ? '#fffaf0' : '#f1e6d6');
        }));
      });
      // The bear on the water
      ctx.globalAlpha = 0.2;
      box(ctx, x - 16, y + 14, 32, 3, '#f1e6d6');
      box(ctx, x - 12, y + 19, 22, 2, '#f1e6d6');
      ctx.globalAlpha = 1;
    };
  },
];
