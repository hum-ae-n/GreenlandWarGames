import { factionColor } from '../../../ui/factionVisuals';
import { clamp, easeInOut, easeOut, hash, lerp, mix, span } from '../../map/util';
import { wave } from '../../title/ice';
import { snowfall } from '../../title/props';
import { COATS, FLAG_W, backdrop, beam, box, drawFlag, flagSprite, halo, person, pole, ridge, stars, veil, zoomed } from '../kit';
import type { Ctx, SceneMaker } from '../kit';

/** Tall windows with the ice outside. */
const windows = (w: number, wall: number, mine: boolean) => {
  const n = Math.max(3, Math.round(w / 62));
  const tall = Math.round(wall * 0.56);
  const wide = Math.round(Math.min(26, w / n - 16));
  const view = backdrop(wide, tall, mine ? [[0, '#2b5a92'], [0.7, '#9fd0e6'], [1, '#f2fbff']] : [[0, '#0a1226'], [0.7, '#22365a'], [1, '#5a7088']]);
  const hills = ridge(w, { tall: Math.round(tall * 0.34), seed: 5, rock: mine ? '#5a86a8' : '#1a2844', snow: mine ? '#ffffff' : '#6d809a' });
  return (ctx: Ctx, skip = -1): void => {
    for (let i = 0; i < n; i++) {
      if (i === skip) continue;
      const x = Math.round((w / n) * (i + 0.5) - wide / 2);
      const y = Math.round(wall * 0.14);
      box(ctx, x - 2, y - 2, wide + 4, tall + 4, mine ? '#8a6a48' : '#2c2a3a');
      ctx.drawImage(view, x, y);
      ctx.drawImage(hills, x, 0, wide, hills.height, x, y + tall - hills.height, wide, hills.height);
      box(ctx, x + wide / 2, y, 1, tall, mine ? '#8a6a48' : '#2c2a3a');
      box(ctx, x, y + tall * 0.4, wide, 1, mine ? '#8a6a48' : '#2c2a3a');
    }
  };
};

/** Somebody at a table, seen from the front: 13 wide, cut off at y. */
const seated = (ctx: Ctx, x: number, y: number, coat: string, i: number, t: number, clap = false): void => {
  const nod = Math.sin(t * 0.9 + i * 2.1) > 0.8 ? 1 : 0;
  box(ctx, x - 6, y - 9, 13, 9, coat);
  box(ctx, x - 5, y - 10, 11, 1, mix(coat, '#ffffff', 0.2));
  box(ctx, x - 1, y - 9, 3, 6, '#eef2f6');
  box(ctx, x, y - 8, 1, 5, mix(coat, '#c8393c', 0.6));
  box(ctx, x - 2, y - 17 + nod, 6, 7, ['#e3b796', '#c99572', '#8f6248', '#f0c9a8'][i % 4]);
  box(ctx, x - 3, y - 19 + nod, 8, 3, ['#2a2230', '#8a8f98', '#5a3d2a', '#d8dce2'][(i * 3) % 4]);
  box(ctx, x - 1, y - 14 + nod, 1, 1, '#1a1a24');
  box(ctx, x + 2, y - 14 + nod, 1, 1, '#1a1a24');
  if (clap) {
    const gap = Math.floor(t * 7 + i) % 2;
    box(ctx, x - 2 - gap, y - 7, 3, 3, '#e3b796');
    box(ctx, x + 1 + gap, y - 7, 3, 3, '#e3b796');
  }
};

// ---------------------------------------------------------------- diplomatic

/** The last signature, then the long table behind it. A rival's table has an empty chair in front. */
export const diplomatic: SceneMaker = art => {
  const mine = art.side === 'mine';
  const color = factionColor(art.lead);
  // With one or two partners the winner's own flag stands between theirs.
  const guests = art.partners.length > 2 ? art.partners : art.partners.length > 0 ? art.partners.flatMap(f => [f, art.lead]) : [art.lead];
  return [
    (w, h) => {
      const desk = backdrop(w, h, mine ? [[0, '#6b4528'], [1, '#2c1a10']] : [[0, '#33303c'], [1, '#121019']]);
      return (ctx, t, p) => {
        ctx.drawImage(desk, 0, 0);
        for (let i = 0; i < 9; i++) { ctx.globalAlpha = 0.12; box(ctx, 0, (h / 9) * i + wave(i) * 6, w, 1, '#000000'); }
        ctx.globalAlpha = 1;
        const pw = Math.round(Math.min(w * 0.8, 210));
        const ph = Math.round(Math.min(h * 0.74, 170));
        const x = Math.round((w - pw) / 2);
        const y = Math.round(h * 0.47 - ph / 2 - t * 1.4);
        box(ctx, x + 4, y + 5, pw, ph, '#0a0608');
        box(ctx, x, y, pw, ph, mine ? '#f6eedb' : '#c9c8cc');
        box(ctx, x, y, pw, 1, '#ffffff');
        ctx.drawImage(flagSprite(art.lead), x + pw / 2 - 12, y + 8);
        for (let r = 0; r < 9; r++) {
          if (y + 32 + r * 6 > y + ph * 0.66) break;
          box(ctx, x + 14, y + 32 + r * 6, (pw - 28) * (0.72 + hash(r, 3) * 0.28), 1, mine ? '#a3977d' : '#87868e');
        }
        const line = y + Math.round(ph * 0.82);
        box(ctx, x + pw * 0.4, line + 5, pw * 0.5, 1, '#6b6255');
        box(ctx, x + pw * 0.4, line - 1, 3, 5, '#6b6255');
        // The name, written as it is seen: loops first, then one long stroke.
        const done = span(p, 0.12, 0.66);
        const long = pw * 0.42;
        const pen = (k: number): [number, number] => [
          x + pw * 0.44 + long * k,
          line - Math.sin(k * 26) * 6 * (1 - k * 0.75) - (k > 0.86 ? (k - 0.86) * 60 : 0),
        ];
        for (let k = 0; k < done; k += 0.004) {
          const [a, b] = pen(k);
          box(ctx, a, b, 2, 2, mine ? '#1d3a8a' : '#20222c');
        }
        const lift = easeOut(span(p, 0.68, 0.84)) * 60;
        const [a, b] = pen(done);
        for (let k = 0; k < 46; k++) box(ctx, a + k * 0.8, b - k - lift, 4, 2, k < 5 ? '#d8b04a' : k < 34 ? color : '#1a2030');
        // The seal comes down and stays.
        const press = span(p, 0.8, 0.86);
        if (press > 0) {
          const sx = Math.round(x + pw * 0.2);
          const sy = line - 2;
          const r = 11 + Math.round((1 - press) * 10);
          ctx.globalAlpha = press;
          for (let dy = -r; dy <= r; dy++) box(ctx, sx - Math.sqrt(r * r - dy * dy), sy + dy, Math.sqrt(r * r - dy * dy) * 2, 1, '#b3312c');
          for (let dy = -6; dy <= 6; dy++) box(ctx, sx - (6 - Math.abs(dy)), sy + dy, (6 - Math.abs(dy)) * 2 + 1, 1, '#df6a5c');
          ctx.globalAlpha = 1;
        }
      };
    },
    (w, h) => {
      const wall = Math.round(h * (h > w ? 0.46 : 0.52));
      const paper = backdrop(w, wall, mine ? [[0, '#4c3322'], [1, '#8f6540']] : [[0, '#14131f'], [1, '#2a2838']]);
      const floor = backdrop(w, h - wall, mine ? [[0, '#7a4a30'], [1, '#2a160f']] : [[0, '#201d2a'], [1, '#08070d']]);
      const glass = windows(w, wall, mine);
      const seats = Math.max(5, Math.floor((w - 24) / 26));
      const table = wall + Math.round((h - wall) * 0.16);
      return (ctx, t, p) => {
        ctx.drawImage(paper, 0, 0);
        glass(ctx);
        ctx.drawImage(floor, 0, wall);
        if (mine) {
          ctx.globalAlpha = 0.1;
          for (let i = 0; i < 4; i++) { ctx.fillStyle = '#fff3cf'; ctx.beginPath(); ctx.moveTo(w * (0.1 + i * 0.26), wall * 0.2); ctx.lineTo(w * (0.2 + i * 0.26), wall * 0.2); ctx.lineTo(w * (0.36 + i * 0.26), h); ctx.lineTo(w * (0.16 + i * 0.26), h); ctx.fill(); }
          ctx.globalAlpha = 1;
        }
        // Flags behind the chairs, raised one after the other
        const count = Math.max(4, Math.floor(w / 34));
        const middle = Math.floor(count / 2);
        for (let i = 0; i < count; i++) {
          const f = i === middle ? art.lead : guests[(i < middle ? i : i - 1) % guests.length];
          const x = Math.round((w / count) * (i + 0.5) - 11);
          const up = easeOut(span(p, 0.03 + i * 0.05, 0.16 + i * 0.05));
          const top = table - 52 - (i === middle ? 9 : 0);
          pole(ctx, x, top, table - 4, 1, '#d8b04a');
          if (up > 0) drawFlag(ctx, f, x + 1, lerp(table - 22, top + 1, up), t * 0.5 + i, 1, 0.28);
        }
        const clap = mine && p > 0.62;
        for (let i = 0; i < seats; i++) {
          const x = Math.round(14 + ((w - 28) / (seats - 1)) * i);
          const boss = i === Math.floor(seats / 2);
          seated(ctx, x, table + 1 - (boss ? 2 : 0), boss ? mix(color, '#141b2e', 0.45) : mix(COATS[i % COATS.length], '#0a0d16', mine ? 0.1 : 0.45), i, t, clap && !boss);
        }
        const top = Math.round((h - wall) * 0.14);
        for (let y = 0; y < top; y++) box(ctx, 4 - y * 0.6, table + y, w - 8 + y * 1.2, 1, mine ? (y === 0 ? '#f0c890' : mix('#c98a52', '#8a5630', y / top)) : (y === 0 ? '#6b6a80' : mix('#3e3c50', '#2a2838', y / top)));
        box(ctx, 0, table + top, w, Math.round((h - wall) * 0.2), mine ? '#5c3820' : '#1a1824');
        for (let i = 0; i < seats; i++) {
          const x = Math.round(14 + ((w - 28) / (seats - 1)) * i);
          box(ctx, x - 5, table + 3, 10, 5, '#eef2f6');
          box(ctx, x - 3, table + 5, 6, 1, '#93a5b6');
          box(ctx, x + 8, table + 1, 3, 4, '#bfe6ff');
        }
        const chairs = Math.max(4, Math.round(w / 46));
        const low = table + top + Math.round((h - wall) * 0.28);
        for (let i = 0; i < chairs; i++) {
          const x = Math.round((w / chairs) * (i + 0.5));
          const empty = !mine && i === Math.floor(chairs / 2);
          if (empty) {
            // The one chair nobody sits in, pulled back from the table, with a card on the seat
            halo(ctx, x, low, 40, '#cfd8ff', 0.7);
            box(ctx, x - 15, low - 30, 30, 36, '#55516a');
            box(ctx, x - 12, low - 27, 24, 28, '#75708f');
            box(ctx, x - 15, low - 30, 30, 1, '#a9a4c4');
            box(ctx, x - 16, low + 6, 32, 6, '#48445a');
            box(ctx, x - 14, low + 12, 3, 13, '#2c2a38');
            box(ctx, x + 11, low + 12, 3, 13, '#2c2a38');
            ctx.drawImage(flagSprite(art.me), x - FLAG_W / 2, low - 20);
            continue;
          }
          const coat = mix(COATS[(i * 3 + 1) % COATS.length], '#05060c', mine ? 0.45 : 0.72);
          box(ctx, x - 10, low - 6, 20, 26, mix(mine ? '#3a2214' : '#15131d', '#000000', 0.2));
          box(ctx, x - 8, low - 13, 16, 10, coat);
          box(ctx, x - 4, low - 22, 8, 9, mix('#3a2a26', '#000000', mine ? 0.1 : 0.45));
        }
        if (!mine) veil(ctx, w, h, '#060818', 0.14);
      };
    },
  ];
};

// ---------------------------------------------------------------- peace

const medal = (ctx: Ctx, x: number, y: number, r: number, turn: number, mine: boolean): void => {
  const c = Math.cos(turn);
  const face = mine ? '#e8b83c' : '#8d8a7a';
  for (let dy = -r; dy <= r; dy++) {
    const half = Math.max(1, Math.abs(c) * Math.sqrt(r * r - dy * dy));
    box(ctx, x - half, y + dy, half * 2, 1, mix(face, dy < 0 ? '#fff6cf' : '#6b4312', Math.abs(dy / r) * 0.45));
    box(ctx, x - half, y + dy, Math.max(1, half * 0.16), 1, '#fff3c0');
  }
  if (Math.abs(c) < 0.25) return;
  // A star of the north, twelve points and no face on it
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const long = r * (i % 3 === 0 ? 0.7 : 0.42);
    for (let k = 0; k < long; k++) box(ctx, x + Math.sin(a) * k * c, y - Math.cos(a) * k, k < long * 0.4 ? 2 : 1, 1, mine ? '#8a5a14' : '#4d4a40');
  }
};

/** A medal turning in the light, then the hall it is given in. For a rival's win we sit in the last row. */
export const peace: SceneMaker = art => {
  const mine = art.side === 'mine';
  const color = factionColor(art.lead);
  return [
    (w, h) => {
      const velvet = backdrop(w, h, mine ? [[0, '#3a0f1e'], [0.6, '#7a1f34'], [1, '#2a0a16']] : [[0, '#0f1222'], [0.6, '#25304c'], [1, '#0b0e1a']]);
      const r = Math.round(Math.min(w, h) * 0.24);
      return (ctx, t, p) => {
        ctx.drawImage(velvet, 0, 0);
        for (let x = 0; x < w; x++) {
          const fold = Math.sin(x * 0.17 + Math.sin(x * 0.05) * 3);
          ctx.globalAlpha = Math.abs(fold) * 0.16;
          box(ctx, x, 0, 1, h, fold > 0 ? '#ffffff' : '#000000');
        }
        ctx.globalAlpha = 1;
        const cx = Math.round(w / 2);
        const cy = Math.round(lerp(h * 0.2, h * 0.5, easeOut(span(p, 0, 0.6))));
        halo(ctx, cx, cy, r * 2.1, mine ? '#ffe9a0' : '#b9c6e0', 0.8);
        for (const side of [-1, 1]) for (let k = 0; k < cy - r + 4; k++) box(ctx, cx + side * (cy - r + 4 - k) * 0.32 - 4, k, 9, 1, k % 9 < 6 ? color : mix(color, '#ffffff', 0.35));
        medal(ctx, cx, cy, r, (1 - easeOut(Math.min(1, p * 1.1))) * 9, mine);
        for (let i = 0; i < 6; i++) {
          const a = (t * 0.8 + hash(i, 1)) % 1;
          const s = Math.round(Math.sin(a * Math.PI) * 3);
          const x = cx + (hash(i, 2) - 0.5) * r * 1.7;
          const y = cy + (hash(i, 3) - 0.5) * r * 1.7;
          if (s < 1 || !mine) continue;
          box(ctx, x - s, y, s * 2 + 1, 1, '#ffffff');
          box(ctx, x, y - s, 1, s * 2 + 1, '#ffffff');
        }
      };
    },
    (w, h) => {
      const floor = Math.round(h * (h > w ? 0.48 : 0.55));
      const wall = backdrop(w, floor, mine ? [[0, '#2a1420'], [1, '#6b2c3a']] : [[0, '#0a0c18'], [1, '#1f2438']]);
      const hall = backdrop(w, h - floor, mine ? [[0, '#5a2a24'], [1, '#170a10']] : [[0, '#181a28'], [1, '#05060b']]);
      return (ctx, t, p) => {
        ctx.drawImage(wall, 0, 0);
        const cx = Math.round(w / 2);
        const wide = Math.round(Math.min(w * 0.62, 170));
        // Gold frame, curtains and the great window behind the stage
        box(ctx, cx - wide / 2 - 5, 8, wide + 10, floor - 8, mine ? '#c9983c' : '#4a4a5a');
        box(ctx, cx - wide / 2, 13, wide, floor - 13, mine ? '#2b4f86' : '#111a30');
        for (let i = 0; i < 5; i++) {
          const y = 18 + i * 9;
          ctx.globalAlpha = 0.5;
          for (let x = 0; x < wide; x += 2) if (wave(x * 0.05 + i * 4 + t * 0.12) > 0.45) box(ctx, cx - wide / 2 + x, y + Math.sin(x * 0.08 + t * 0.6 + i) * 5, 2, 7, mine ? '#7cf0c8' : '#31506a');
        }
        ctx.globalAlpha = 1;
        const open = easeInOut(span(p, 0, 0.26));
        for (const side of [-1, 1]) {
          const cw = Math.round(lerp(wide / 2 + 1, wide * 0.13, open));
          const x = side < 0 ? cx - wide / 2 : cx + wide / 2 - cw;
          for (let k = 0; k < cw; k++) box(ctx, x + k, 13, 1, floor - 13, k % 6 < 2 ? (mine ? '#c23a4a' : '#39415e') : k % 6 < 4 ? (mine ? '#962838' : '#2a3048') : (mine ? '#6b1a28' : '#1c2134'));
        }
        ctx.drawImage(hall, 0, floor);
        box(ctx, cx - wide / 2 - 14, floor - 4, wide + 28, 8, mine ? '#a8743c' : '#33364a');
        box(ctx, cx - wide / 2 - 14, floor - 4, wide + 28, 1, mine ? '#ffdf9a' : '#6b7088');
        if (open > 0.3) {
          for (const side of [-1, 1]) {
            const x = cx + side * wide * 0.27 - 8;
            pole(ctx, x, floor - 50, floor - 4, 1, '#d8b04a');
            drawFlag(ctx, art.lead, x + 1, floor - 49, t * 0.5, 1, 0.3);
          }
          // Three on the stage, and the medal between them
          person(ctx, cx - 17, floor - 4, { coat: '#2b3044', hair: '#d8dce2' });
          person(ctx, cx + 13, floor - 4, { coat: mix(color, '#141b2e', 0.35), arms: p > 0.5 });
          box(ctx, cx - 6, floor - 13, 10, 9, '#6b4524');
          box(ctx, cx - 7, floor - 14, 12, 1, '#c98a52');
          const lift = easeOut(span(p, 0.4, 0.56));
          medal(ctx, cx - 1, floor - 17 - lift * 12, 4, 0, mine);
          if (lift > 0) halo(ctx, cx - 1, floor - 17 - lift * 12, 16, mine ? '#ffe9a0' : '#aab6d6', lift);
        }
        beam(ctx, w * 0.08, 0, Math.atan2(floor - 14, cx - w * 0.08), Math.hypot(floor, cx) * 1.05, 16, '#fff3cf', mine ? 0.24 : 0.12);
        beam(ctx, w * 0.92, 0, Math.atan2(floor - 14, cx - w * 0.92), Math.hypot(floor, cx) * 1.05, 16, '#fff3cf', mine ? 0.24 : 0.12);
        // Rows of heads, the nearest the largest
        const rows = 4;
        for (let r = 0; r < rows; r++) {
          const s = 1 + r * 0.55;
          const y = floor + 14 + (h - floor - 14) * Math.pow((r + 0.6) / rows, 1.15);
          const gap = 15 * s;
          const n = Math.ceil(w / gap) + 1;
          const rise = mine ? easeOut(span(p, 0.55 + r * 0.05, 0.7 + r * 0.05)) * 7 * s : 0;
          for (let i = 0; i < n; i++) {
            const x = i * gap - (r % 2) * gap * 0.5;
            const free = !mine && r === rows - 1 && Math.abs(x - w * 0.5) < gap * 0.6;
            const coat = mix(COATS[(i * 5 + r) % COATS.length], '#04050a', (mine ? 0.3 : 0.62) + r * 0.08);
            const bob = Math.round(Math.abs(Math.sin(t * 6 + i * 1.7 + r)) * (mine && p > 0.6 ? 1.6 : 0));
            const top = y - rise - bob;
            box(ctx, x - 5 * s, top, 10 * s, h, free ? mix(factionColor(art.me), '#0a0d16', 0.62) : coat);
            box(ctx, x - 2.5 * s, top - 6 * s, 5 * s, 6 * s, mix(['#6b4a3a', '#3a2a26', '#8a8f98', '#5a3d2a'][(i + r) % 4], '#04050a', mine ? 0.25 : 0.55));
            if (!mine || p < 0.6 || hash(i, r + 4) < 0.4) continue;
            const up = Math.floor(t * 6 + i * 3 + r) % 2;
            box(ctx, x - 4 * s - up, top - 3 * s, 1.5 * s, 4 * s, '#caa083');
            box(ctx, x + 3 * s + up, top - 3 * s, 1.5 * s, 4 * s, '#caa083');
          }
        }
        if (!mine) veil(ctx, w, h, '#05060f', 0.12);
      };
    },
  ];
};

// ---------------------------------------------------------------- regime collapse

/** A telephone nobody answers, and then the room it stands in: a lamp, an empty chair, and lights in the square below. */
export const regime: SceneMaker = art => {
  const color = factionColor(art.me);
  return [
    (w, h) => {
      const wall = backdrop(w, h, [[0, '#120e14'], [0.6, '#2a1c1c'], [1, '#3d2618']]);
      const n = Math.max(3, Math.round(Math.min(w / 70, h / 56)));
      return (ctx, t) => {
        ctx.drawImage(wall, 0, 0);
        const desk = Math.round(h * 0.62);
        box(ctx, 0, desk, w, h - desk, '#4a2c1a');
        box(ctx, 0, desk, w, 2, '#a86c3c');
        halo(ctx, w * 0.5, desk - n * 12, n * 26, '#ffb868', 0.5);
        const ring = t % 1.5 < 0.8;
        const shake = ring ? (Math.floor(t * 22) % 2) : 0;
        zoomed(ctx, n, w / 2 - 15 * n, desk - 15 * n, () => {
          box(ctx, 3, 7, 24, 9, '#a3282a');
          box(ctx, 1, 13, 28, 4, '#7a1c20');
          box(ctx, 5, 5, 20, 3, '#c23a36');
          for (let i = 0; i < 9; i++) box(ctx, 11 + (i % 3) * 3, 9 + Math.floor(i / 3) * 2, 2, 1, '#f0d9c8');
          const y = ring ? -1 - shake : 0;
          box(ctx, 1, 1 + y, 28, 3, '#c23a36');
          box(ctx, 1, 2 + y, 7, 4, '#a3282a');
          box(ctx, 22, 2 + y, 7, 4, '#a3282a');
          box(ctx, 2, 1 + y, 26, 1, '#e8776a');
          box(ctx, 25, 11, 2, 2, ring && Math.floor(t * 5) % 2 === 0 ? '#ffe08a' : '#4a1214');
        });
        if (ring) for (let k = 1; k < 4; k++) for (const side of [-1, 1]) {
          ctx.globalAlpha = 0.5 - k * 0.12;
          for (let a = -0.6; a <= 0.6; a += 0.06) box(ctx, w / 2 + side * Math.cos(a) * n * (16 + k * 4 + shake), desk - n * 11 + Math.sin(a) * n * (16 + k * 4), 1, 1, '#ffd9a0');
        }
        ctx.globalAlpha = 1;
      };
    },
    (w, h) => {
      const floor = Math.round(h * (h > w ? 0.52 : 0.64));
      const wall = backdrop(w, floor, [[0, '#0f0b12'], [1, '#2c1d22']]);
      const boards = backdrop(w, h - floor, [[0, '#3a2219'], [1, '#0e0809']]);
      const gw = Math.round(Math.min(w * 0.62, 176));
      const gh = Math.round(Math.min(floor * 0.68, 104));
      const gx = Math.round(w / 2 - gw / 2);
      const gy = Math.round(floor * 0.1);
      const night = backdrop(gw, gh, [[0, '#080d1e'], [0.65, '#1d2440'], [1, '#5a3a3c']]);
      const flakes = snowfall(46);
      return (ctx, t, p) => {
        ctx.drawImage(wall, 0, 0);
        // The window, and the square behind it filling with lights
        ctx.save();
        ctx.beginPath();
        ctx.rect(gx, gy, gw, gh);
        ctx.clip();
        ctx.translate(gx, gy);
        ctx.drawImage(night, 0, 0);
        stars(ctx, gw, gh * 0.5, t, 24, 0.7);
        for (let i = 0; i < 9; i++) {
          const tall = 20 + hash(i, 4) * 26;
          box(ctx, i * (gw / 9), gh * 0.78 - tall, gw / 9 - 1, tall, '#0f1326');
          for (let k = 0; k < 5; k++) if (hash(i, k + 9) > 0.6) box(ctx, i * (gw / 9) + 3 + (k % 3) * 5, gh * 0.78 - tall + 4 + k * 4, 2, 2, '#c98a4a');
        }
        const full = 0.35 + 0.65 * easeOut(clamp(p * 1.1, 0, 1));
        for (let r = 0; r < 6; r++) for (let i = 0; i < (gw / 5) * full; i++) {
          const x = (hash(i, r + 20) * (gw + 10) + Math.sin(t * 0.7 + i) * 2) % (gw + 6);
          const y = gh * 0.74 + r * gh * 0.05;
          const hop = Math.abs(Math.sin(t * 2.6 + r * 0.5)) * 1.6;
          box(ctx, x, y - hop, 4, 9, mix('#1a1a2a', '#3a2c34', hash(i, r)));
          box(ctx, x + 1, y - 2 - hop, 2, 2, '#7a5444');
          if (hash(i, r + 60) > 0.55) {
            box(ctx, x + 1, y - 6 - hop, 1, 2, '#ffe0a0');
            ctx.globalAlpha = 0.25;
            box(ctx, x, y - 7 - hop, 3, 4, '#ffb860');
            ctx.globalAlpha = 1;
          }
        }
        // Signs without a word on them: the picture would not know which
        for (let i = 0; i < 6; i++) {
          const x = gw * (0.1 + i * 0.16) + Math.sin(t + i * 2) * 2;
          const y = gh * 0.62 - Math.abs(Math.sin(t * 2.6 + i)) * 2;
          box(ctx, x + 6, y + 8, 1, 14, '#6b5444');
          box(ctx, x, y, 14, 9, ['#e8e4da', '#d8b04a', '#c8d4e0'][i % 3]);
          box(ctx, x + 2, y + 3, 9, 1, '#4a4450');
          box(ctx, x + 2, y + 5, 6, 1, '#4a4450');
        }
        flakes(ctx, gw, gh, t, 0);
        ctx.restore();
        const frame = '#4e3528';
        box(ctx, gx - 4, gy - 4, gw + 8, 4, frame);
        box(ctx, gx - 4, gy + gh, gw + 8, 4, frame);
        for (let i = 0; i <= 3; i++) box(ctx, gx - 4 + ((gw + 4) / 3) * i, gy, 4, gh, frame);
        box(ctx, gx - 4, gy + gh * 0.36, gw + 8, 2, frame);
        for (const side of [-1, 1]) for (let k = 0; k < 16; k++) box(ctx, side < 0 ? gx - 20 + k : gx + gw + 4 + k, gy - 6, 1, floor - gy + 2, k % 5 < 2 ? '#5a1f28' : '#421620');
        ctx.drawImage(boards, 0, floor);
        // The light from outside on the floor
        ctx.globalAlpha = 0.1 + 0.03 * Math.sin(t * 2.6);
        ctx.fillStyle = '#ffb070';
        ctx.beginPath();
        ctx.moveTo(gx, floor); ctx.lineTo(gx + gw, floor); ctx.lineTo(gx + gw * 1.2, h); ctx.lineTo(gx - gw * 0.2, h);
        ctx.fill();
        ctx.globalAlpha = 1;

        // Chair turned aside, desk, papers, a flag in its stand
        const dy = floor + Math.round((h - floor) * 0.3);
        const cx = Math.round(w / 2);
        const turn = easeOut(Math.min(1, t / 3)) * 5 + Math.sin(t * 0.8) * Math.max(0, 1 - t / 7) * 3;
        box(ctx, cx - 30 + turn, dy - 50, 24, 42, '#1c1318');
        box(ctx, cx - 28 + turn, dy - 48, 20, 36, '#3a2028');
        box(ctx, cx - 28 + turn, dy - 48, 20, 1, '#8a5a50');
        const fx = cx - Math.round(Math.min(w * 0.36, 92));
        pole(ctx, fx, floor - 58, floor + 8, 1, '#b8923c');
        drawFlag(ctx, art.me, fx + 1, floor - 57, t * 0.4, 1, 0.12);
        const half = Math.round(Math.min(w * 0.36, 74));
        box(ctx, cx - half - 3, dy - 14, half * 2 + 6, 4, '#8a5630');
        box(ctx, cx - half - 3, dy - 14, half * 2 + 6, 1, '#d8955a');
        box(ctx, cx - half, dy - 10, half * 2, 30, '#4a2c1a');
        box(ctx, cx - half + 5, dy - 6, half * 0.6, 22, '#3a2114');
        box(ctx, cx + half * 0.4 - 5, dy - 6, half * 0.6, 22, '#3a2114');
        box(ctx, cx - 6, dy - 4, 12, 7, color);
        for (let i = 0; i < 5; i++) box(ctx, cx - 14 + i * 7, dy - 16 + (i % 2), 9, 2, i % 2 ? '#f0ece0' : '#cfc8b8');
        for (let i = 0; i < 7; i++) box(ctx, cx - half + hash(i, 6) * half * 2, dy + 24 + hash(i, 7) * (h - dy - 30) * 0.7, 9, 3, i % 2 ? '#b8b0a0' : '#8f887a');
        // The lamp somebody forgot
        const lx = cx + Math.round(half * 0.62);
        halo(ctx, lx, dy - 26, 40, '#ffc070', 0.9);
        box(ctx, lx - 4, dy - 16, 9, 2, '#b8923c');
        box(ctx, lx, dy - 26, 1, 10, '#b8923c');
        for (let i = 0; i < 7; i++) box(ctx, lx - 5 - i * 0.7, dy - 33 + i, 11 + i * 1.4, 1, i < 5 ? '#2f8a5a' : '#8ff0b8');
        // The telephone, off its hook and still blinking
        const tx = cx - Math.round(half * 0.72);
        box(ctx, tx, dy - 19, 12, 5, '#a3282a');
        box(ctx, tx + 14, dy - 16, 8, 2, '#c23a36');
        if (t % 1.2 < 0.4) box(ctx, tx + 9, dy - 18, 1, 1, '#ffe08a');
      };
    },
  ];
};
