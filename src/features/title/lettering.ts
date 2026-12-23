import { clamp, hash, makeCanvas, mix } from '../map/util';
import { BAYER } from './ice';

/** The name of the game, cut from ice. Letters are drawn on a coarse grid and carved at twice that. */
const GLYPHS: Record<string, string[]> = {
  A: ['..#####..', '.#######.', '###...###', '##.....##', '##.....##', '#########', '#########', '##.....##', '##.....##', '##.....##', '##.....##'],
  R: ['########.', '#########', '##.....##', '##.....##', '#########', '########.', '##..###..', '##...###.', '##....###', '##.....##', '##.....##'],
  C: ['.########', '#########', '###......', '##.......', '##.......', '##.......', '##.......', '##.......', '###......', '#########', '.########'],
  T: ['#########', '#########', '...###...', '...###...', '...###...', '...###...', '...###...', '...###...', '...###...', '...###...', '...###...'],
  I: ['###', '###', '###', '###', '###', '###', '###', '###', '###', '###', '###'],
  D: ['#######..', '########.', '##....###', '##.....##', '##.....##', '##.....##', '##.....##', '##.....##', '##....###', '########.', '#######..'],
  O: ['.#######.', '#########', '###...###', '##.....##', '##.....##', '##.....##', '##.....##', '##.....##', '###...###', '#########', '.#######.'],
  M: ['##.......##', '###.....###', '####...####', '#####.#####', '##.#####.##', '##..###..##', '##...#...##', '##.......##', '##.......##', '##.......##', '##.......##'],
  N: ['##.....##', '###....##', '####...##', '#####..##', '##.###.##', '##..#####', '##...####', '##....###', '##.....##', '##.....##', '##.....##'],
  // The pole star
  '*': [
    '.......##.......', '.......##.......', '...#...##...#...', '....#.####.#....', '.....######.....', '################',
    '.....######.....', '....#.####.#....', '...#...##...#...', '.......##.......', '.......##.......',
  ],
};

const CELL = 2;
const TALL = 11 * CELL;
const LEADING = 6 * CELL;
const DEEP = 5;
const SIDE = 3;
const TOP = 9;
export const LOGO_W = 76 * CELL + SIDE * 2;
export const LOGO_H = TOP + TALL * 2 + LEADING + DEEP + 7;

interface Letter {
  image: HTMLCanvasElement;
  x: number;
  y: number;
}

const FACE = ['#ffffff', '#eaf8ff', '#c6eafc', '#8fd0f5', '#57aee8', '#2f86c8'];
const FACE_WARM = ['#ffffff', '#fff6e6', '#ffe2b8', '#ffc07a', '#ff9552', '#e2622f'];

const carve = (glyph: string[], seed: number, ramp: string[]): HTMLCanvasElement => {
  const cols = glyph[0].length * CELL;
  const canvas = makeCanvas(cols + SIDE * 2, TOP + TALL + DEEP + 7);
  const c = canvas.getContext('2d')!;
  const on = (x: number, y: number): boolean => glyph[Math.floor(y / CELL)]?.[Math.floor(x / CELL)] === '#';
  const dot = (x: number, y: number, fill: string, w = 1, h = 1): void => {
    c.fillStyle = fill;
    c.fillRect(SIDE + x, TOP + y, w, h);
  };
  const each = (fn: (x: number, y: number) => void): void => {
    for (let y = 0; y < TALL; y++) for (let x = 0; x < cols; x++) if (on(x, y)) fn(x, y);
  };

  // Outline, then the block of ice behind the face
  each((x, y) => dot(x - 2, y - 2, '#040a16', 5, DEEP + 5));
  for (let d = DEEP; d > 0; d--) each((x, y) => dot(x, y + d, d > 3 ? '#0a2a47' : d > 1 ? '#124a72' : '#1c6b9c'));

  each((x, y) => {
    const v = y / (TALL - 1);
    const step = v * (ramp.length - 1) + BAYER[(y & 3) * 4 + (x & 3)] * 0.9 + (hash(x >> 1, seed + (y >> 2)) - 0.5) * 0.5;
    let fill = ramp[clamp(Math.round(step), 0, ramp.length - 1)];
    if (!on(x, y - 1) || !on(x - 1, y)) fill = '#ffffff';
    else if (!on(x, y + 1) || !on(x + 1, y)) fill = mix(fill, '#0f4a78', 0.45);
    dot(x, y, fill);
  });

  // A crack or two
  for (let n = 0; n < 2; n++) {
    let x = Math.floor(hash(seed, n + 3) * cols);
    let y = Math.floor(hash(seed, n + 5) * TALL * 0.4) + 3;
    for (let i = 0; i < 13; i++) {
      if (on(x, y)) {
        dot(x, y, '#3b86b4');
        if (on(x + 1, y)) dot(x + 1, y, '#ffffff');
      }
      y += 1;
      x += hash(seed * 7 + n, i) > 0.5 ? 1 : hash(seed * 7 + n, i) > 0.25 ? -1 : 0;
    }
  }

  // Snow on every ledge that faces up, icicles under the lowest edges
  for (let x = 0; x < cols; x++) {
    for (let y = 0; y < TALL; y++) {
      if (!on(x, y) || on(x, y - 1)) continue;
      const pile = y === 0 ? 1 + Math.round(Math.sin((x + seed * 3) * 0.55) * 1.1 + hash(x >> 1, seed) * 1.3) : 1;
      if (pile > 0) dot(x, y - pile, '#ffffff', 1, pile + 1);
    }
    if (hash(x, seed + 50) > 0.8 && on(x, TALL - 1)) {
      const drop = 1 + Math.floor(hash(x, seed + 51) * 5);
      dot(x, TALL + DEEP, '#8fd0f5', 1, drop);
      dot(x, TALL + DEEP + drop, '#ffffff');
    }
  }
  return canvas;
};

const LINES = [['A', 'R', 'C', 'T', 'I', 'C', '*'], ['D', 'O', 'M', 'I', 'N', 'I', 'O', 'N']];

let letters: Letter[] | null = null;

const build = (): Letter[] => LINES.flatMap((line, row) => {
  let x = 0;
  return line.map((char, i) => {
    const glyph = GLYPHS[char];
    const letter = { image: carve(glyph, row * 10 + i + 1, char === '*' ? FACE_WARM : FACE), x, y: row * (TALL + LEADING) };
    x += (glyph[0].length + 2) * CELL;
    return letter;
  });
});

/** How long the letters take to land, in seconds. */
export const LOGO_SETTLED = 1.25;

const fall = (t: number): number => {
  if (t <= 0) return 1;
  if (t < 0.3) return 1 - (t / 0.3) * (t / 0.3);
  // One small bounce
  const b = (t - 0.3) / 0.16;
  return b < 1 ? 0.07 * (1 - Math.pow(b * 2 - 1, 2)) : 0;
};

/** Draws the name at t seconds after it starts to fall. */
export const drawLogo = (ctx: CanvasRenderingContext2D, t: number): void => {
  letters ??= build();
  ctx.clearRect(0, 0, LOGO_W, LOGO_H);
  const landed: Letter[] = [];
  letters.forEach((letter, i) => {
    const since = t - i * 0.055;
    if (since <= 0) return;
    ctx.drawImage(letter.image, letter.x, Math.round(letter.y - fall(since) * (letter.y + TALL * 1.6)));
    if (since > 0.3) landed.push(letter);
    const dust = since - 0.3;
    if (dust > 0 && dust < 0.55) {
      for (let k = 0; k < 16; k++) {
        const way = (hash(k, i) - 0.5) * 60;
        const x = letter.x + letter.image.width / 2 + way * dust * 1.7;
        const y = letter.y + TOP + TALL + 3 - dust * (18 + hash(k, i + 40) * 40) + dust * dust * 90;
        ctx.fillStyle = k % 3 ? '#d8f0fb' : '#7cc6f0';
        ctx.globalAlpha = 1 - dust / 0.55;
        ctx.fillRect(Math.round(x), Math.round(y), k % 4 ? 1 : 2, k % 4 ? 1 : 2);
      }
      ctx.globalAlpha = 1;
    }
  });

  // Every few seconds light runs over the ice
  const sweep = ((t - 1.6) % 8) / 0.9;
  if (landed.length === letters.length && sweep > 0 && sweep < 1) {
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = '#ffffff';
    const at = sweep * (LOGO_W + 80) - 40;
    for (let y = 0; y < LOGO_H; y++) {
      ctx.globalAlpha = 0.45;
      ctx.fillRect(Math.round(at - y * 0.5), y, 10, 1);
      ctx.globalAlpha = 0.25;
      ctx.fillRect(Math.round(at - y * 0.5) + 14, y, 4, 1);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }
};
