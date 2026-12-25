import { hash, makeCanvas, mix } from '../map/util';

export interface ShipColors {
  hull: string;
  stripe: string;
  house: string;
  bridge: string;
}

export const SHIP_W = 122;
export const SHIP_H = 80;
/** Rows from the top of the sprite down to the sea. */
export const SHIP_WATER = 69;
/** Where things sit on the sprite, for smoke, lights and spray. */
export const SHIP_AT = { bow: 104, funnel: [39, 22], lamp: [82, 33], mast: [61, 2], stern: [9, 50] } as const;

const OUTLINE = '#060c18';
const LIT = '#ffd58a';

export const BREAKER: ShipColors = { hull: '#1b2740', stripe: '#d9e6f0', house: '#e2622f', bridge: '#e9eef2' };

const cache = new Map<string, HTMLCanvasElement>();

/** An icebreaker seen from the side, bow to the right, one canvas pixel per picture pixel. */
export const shipSprite = (colors: ShipColors): HTMLCanvasElement => {
  const key = Object.values(colors).join();
  const hit = cache.get(key);
  if (hit) return hit;

  const body = makeCanvas(SHIP_W, SHIP_H);
  // Kept in memory, not on the graphics card: some phones drop parts of small card-backed pictures.
  const c = body.getContext('2d', { willReadFrequently: true })!;
  const box = (x: number, y: number, w: number, h: number, fill: string): void => {
    c.fillStyle = fill;
    c.fillRect(x, y, w, h);
  };
  /** A block with light from above and shade below and behind. */
  const block = (x: number, y: number, w: number, h: number, fill: string): void => {
    box(x, y, w, h, fill);
    box(x, y, w, 1, mix(fill, '#ffffff', 0.5));
    box(x, y + 1, 2, h - 1, mix(fill, '#0a1424', 0.35));
    box(x, y + h - 1, w, 1, mix(fill, '#0a1424', 0.45));
  };
  const windows = (x: number, y: number, n: number, step: number, seed: number, w = 2, h = 2): void => {
    for (let i = 0; i < n; i++) box(x + i * step, y, w, h, hash(i, seed) > 0.24 ? LIT : '#33465f');
  };

  // Masts and wires
  box(61, 2, 1, 16, '#8ea3b8');
  box(57, 8, 9, 1, '#8ea3b8');
  box(59, 5, 5, 1, '#8ea3b8');
  box(22, 36, 1, 13, '#8ea3b8');
  for (let i = 0; i < 38; i++) if (i % 2 === 0) box(23 + i, Math.round(36 - i * 0.78), 1, 1, '#4a5d75');

  // Funnel, with a band in the colour of the house
  block(33, 24, 11, 26, colors.house);
  box(33, 28, 11, 4, colors.stripe);
  box(33, 24, 11, 2, '#141c2c');

  // House: three decks and a bridge that looks over the bow
  block(45, 36, 36, 14, colors.house);
  block(47, 28, 34, 9, colors.house);
  block(49, 18, 37, 11, colors.bridge);
  block(54, 13, 19, 6, colors.bridge);
  box(50, 22, 36, 4, '#0c1626');
  windows(51, 22, 9, 4, 1, 3, 3);
  windows(50, 31, 7, 4, 2);
  windows(48, 40, 8, 4, 3);
  windows(48, 45, 8, 4, 4, 2, 1);
  windows(56, 15, 4, 4, 5);
  box(81, 31, 5, 1, '#8ea3b8');

  // Boat, crane and the helicopter on its deck
  box(27, 40, 7, 1, '#8ea3b8');
  block(46, 34, 9, 3, '#ff9a4d');
  box(92, 34, 2, 12, '#ffc93c');
  for (let i = 0; i < 14; i++) box(92 - i, 34 - Math.floor(i / 3), 1, 2, i % 3 === 0 ? '#c9962a' : '#ffc93c');
  box(79, 31, 1, 6, '#6b7f95');
  block(10, 43, 9, 4, '#5f7892');
  box(3, 44, 8, 1, '#5f7892');
  box(2, 42, 1, 4, '#93a9be');
  box(16, 44, 3, 2, '#bfe6ff');
  box(8, 41, 15, 1, '#93a9be');
  box(6, 49, 22, 1, colors.stripe);

  // Hull: low aft, a rise to the bow, and the long slope that rides up on the ice
  for (let y = 38; y < SHIP_H - 2; y++) {
    const stern = y < 66 ? 5 : 5 + Math.round((y - 66) * 1.4);
    const bow = Math.round(118 - Math.max(0, y - 41) * 0.52);
    const from = y < 50 ? Math.max(stern, Math.round(80 + (50 - y) * 1.9)) : stern;
    if (bow <= from) continue;
    const shade = y > 66 ? '#7e2a2c' : y === 66 ? '#b9584c' : mix(colors.hull, '#04080f', Math.max(0, (y - 52) / 34));
    box(from, y, bow - from, 1, shade);
    box(bow - 2, y, 2, 1, mix(shade, '#8fd0ff', 0.4));
  }
  box(5, 50, 76, 1, mix(colors.hull, '#ffffff', 0.45));
  for (let i = 0; i < 12; i++) box(81 + i * 3, 49 - Math.round(i * 0.52) - (i > 0 ? 1 : 0), 3, 1, mix(colors.hull, '#ffffff', 0.45));
  // Three slashes near the bow, and a row of portholes
  for (let k = 0; k < 3; k++) for (let y = 52; y < 65; y++) box(89 + k * 6 - Math.round((y - 52) * 0.5), y, 3, 1, colors.stripe);
  for (let i = 0; i < 13; i++) box(14 + i * 5, 56, 1, 1, hash(i, 9) > 0.35 ? LIT : '#3b4f6a');
  // Rails
  for (let x = 6; x < 32; x += 3) box(x, 47, 1, 2, '#7d93aa');
  for (let x = 95; x < 115; x += 4) box(x, 41 - Math.round((x - 95) * 0.17), 1, 3, '#7d93aa');

  // One dark line around everything
  const sprite = makeCanvas(SHIP_W, SHIP_H);
  const s = sprite.getContext('2d', { willReadFrequently: true })!;
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) s.drawImage(body, dx, dy);
  s.globalCompositeOperation = 'source-in';
  s.fillStyle = OUTLINE;
  s.fillRect(0, 0, SHIP_W, SHIP_H);
  s.globalCompositeOperation = 'source-over';
  s.drawImage(body, 0, 0);
  cache.set(key, sprite);
  return sprite;
};
