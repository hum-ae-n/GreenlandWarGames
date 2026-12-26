// Eight large, useless buildings, pixel by pixel. Pure drawing: no canvas is made here, so that no phone can lose one.
import type { LandmarkId } from '../../game/landmarks';
import type { FactionId } from '../../types/game';
import { factionColor } from '../../ui/factionVisuals';
import { hash, mix } from '../map/util';

type Size = 16 | 32;
/** Fills a block of cells. */
type Put = (x: number, y: number, w: number, h: number, color: string) => void;

interface Plan {
  /** What stands. It gets a dark edge, and snow on everything that faces the sky. */
  body: (b: Put) => void;
  /** Foot of the flag's pole and its height. */
  pole: [x: number, y: number, tall: number];
  /** Light, steam and hopes: only where nothing stands, and without an edge. */
  air?: (b: Put) => void;
}

const EDGE = '#07111f';
const GOLD = '#ffd24a';
const STONE = '#c9d3dd';
const SHADE = '#8b98a8';
const DARK = '#2c3a4a';
const CREAM = '#efe2c4';
const RED = '#d8453c';
const GLASS = '#6cc3e8';
const WHITE = '#f4f9fc';
const BRONZE = '#58b7a0';

/** Rows that grow by `step` cells on each side. */
const gable = (b: Put, middle: number, top: number, rows: number, step: number, color: string): void => {
  for (let i = 0; i < rows; i++) {
    const half = Math.round(1 + i * step);
    b(middle - half, top + i, half * 2, 1, color);
  }
};

const LARGE: Record<LandmarkId, Plan> = {
  // A curtain two floors high, for a town that has one.
  opera: {
    pole: [15, 6, 6],
    body: b => {
      gable(b, 16, 6, 7, 2, CREAM);
      b(14, 9, 4, 3, GOLD);
      b(15, 10, 2, 1, '#8a5a34');
      b(3, 13, 26, 2, STONE);
      b(4, 15, 24, 13, '#d6c39c');
      for (const x of [5, 9, 21, 25]) {
        b(x, 15, 2, 13, WHITE);
        b(x + 1, 15, 1, 13, CREAM);
      }
      b(12, 16, 8, 12, '#4a1420');
      b(12, 16, 3, 12, RED);
      b(17, 16, 3, 12, RED);
      b(13, 17, 1, 11, '#a82c2c');
      b(18, 17, 1, 11, '#a82c2c');
      b(12, 16, 8, 1, GOLD);
      b(3, 28, 26, 1, STONE);
      b(2, 29, 28, 3, SHADE);
      b(2, 30, 28, 1, STONE);
      b(14, 28, 4, 4, RED);
    },
  },
  // The thermometer is higher than the house. That is the strategy.
  sauna: {
    pole: [6, 14, 6],
    body: b => {
      b(19, 8, 4, 8, SHADE);
      b(19, 8, 4, 1, DARK);
      gable(b, 13, 11, 6, 2.1, '#5d7a45');
      for (let y = 17; y < 32; y += 3) {
        b(3, y, 20, 2, '#a8743c');
        b(3, y + 2, 20, 1, '#6e4526');
      }
      b(2, 17, 1, 15, '#c48d50');
      b(23, 17, 1, 15, '#6e4526');
      b(6, 20, 5, 5, EDGE);
      b(7, 21, 3, 3, '#ffb64a');
      b(14, 20, 6, 12, '#54321c');
      b(15, 21, 4, 11, '#7d4f2b');
      b(18, 26, 1, 1, GOLD);
      b(26, 5, 4, 22, WHITE);
      b(27, 9, 2, 18, RED);
      b(25, 26, 6, 5, RED);
      b(26, 27, 1, 2, '#ff9f8a');
    },
    air: b => {
      b(20, 4, 4, 3, '#dcebf4');
      b(17, 1, 5, 3, '#c3d8e6');
      b(23, 2, 2, 2, '#c3d8e6');
    },
  },
  // Everything is ready for the cup.
  museum: {
    pole: [26, 14, 9],
    body: b => {
      b(2, 14, 28, 3, WHITE);
      b(2, 16, 28, 1, SHADE);
      b(4, 17, 24, 11, '#aebccb');
      for (const x of [5, 10, 20, 25]) {
        b(x, 18, 3, 8, DARK);
        b(x, 18, 3, 1, GOLD);
        b(x, 25, 3, 1, GOLD);
      }
      b(14, 19, 4, 9, EDGE);
      b(15, 20, 2, 8, GLASS);
      b(2, 28, 28, 2, STONE);
      b(1, 30, 30, 2, SHADE);
      b(12, 10, 8, 4, STONE);
      b(13, 11, 6, 1, GOLD);
    },
    // The cup itself is on its way.
    air: b => {
      for (const [x, y] of [[12, 1], [14, 1], [16, 1], [18, 1], [19, 2], [11, 3], [20, 4], [12, 5], [18, 5], [14, 6], [17, 6], [15, 8], [16, 9], [14, 9]]) b(x, y, 1, 1, GOLD);
    },
  },
  lighthouse: {
    pole: [16, 4, 4],
    body: b => {
      gable(b, 16, 4, 3, 1.2, RED);
      b(12, 7, 8, 4, DARK);
      b(13, 7, 6, 4, '#fff0a8');
      b(15, 7, 2, 4, WHITE);
      b(11, 11, 10, 1, SHADE);
      for (let i = 0; i < 4; i++) b(12 - (i > 1 ? 1 : 0), 12 + i * 4, 8 + (i > 1 ? 2 : 0), 4, i % 2 ? WHITE : RED);
      b(18, 12, 2, 16, '#00000040');
      b(15, 24, 2, 4, EDGE);
      b(7, 28, 18, 2, SHADE);
      b(4, 29, 24, 3, '#5a6472');
      b(7, 29, 5, 1, SHADE);
      b(22, 26, 4, 3, WHITE);
      b(22, 25, 4, 1, RED);
    },
    air: b => {
      for (let i = 0; i < 9; i++) {
        const tall = 2 + Math.floor(i / 3) * 2;
        b(11 - i, 9 - tall / 2, 1, tall, '#fff0a877');
        b(20 + i, 9 - tall / 2, 1, tall, '#fff0a877');
      }
    },
  },
  // Works in both directions, and says so.
  arch: {
    pole: [15, 7, 7],
    body: b => {
      b(5, 7, 22, 3, STONE);
      b(4, 10, 24, 1, WHITE);
      b(5, 11, 22, 21, '#d9cdb2');
      b(24, 11, 3, 21, '#b3a58a');
      b(4, 16, 24, 1, WHITE);
      b(12, 19, 8, 13, EDGE);
      b(13, 18, 6, 1, EDGE);
      b(14, 17, 4, 1, EDGE);
      b(14, 21, 4, 11, '#1b3350');
      // The two arrows.
      b(8, 13, 6, 1, RED);
      b(9, 12, 1, 3, RED);
      b(18, 13, 6, 1, RED);
      b(22, 12, 1, 3, RED);
      for (const x of [7, 22]) {
        b(x, 19, 3, 6, '#b3a58a');
        b(x + 1, 20, 1, 4, GOLD);
      }
      b(4, 29, 8, 3, STONE);
      b(20, 29, 8, 3, STONE);
    },
  },
  // Forty gates and the one flight.
  airport: {
    pole: [9, 4, 4],
    body: b => {
      b(8, 4, 3, 1, DARK);
      b(4, 5, 11, 1, STONE);
      b(5, 6, 9, 4, GLASS);
      b(5, 6, 2, 4, WHITE);
      b(9, 6, 1, 4, DARK);
      b(4, 10, 11, 1, SHADE);
      b(7, 11, 5, 12, STONE);
      b(10, 11, 2, 12, SHADE);
      gable(b, 20, 15, 3, 3.5, WHITE);
      b(12, 18, 18, 9, '#b9c6d3');
      b(13, 20, 16, 3, GLASS);
      for (let x = 16; x < 29; x += 4) b(x, 20, 1, 3, DARK);
      b(1, 23, 14, 9, '#8fa0b1');
      b(1, 27, 30, 5, '#4a5666');
      b(3, 30, 3, 1, WHITE);
      b(9, 30, 3, 1, WHITE);
      // The flight.
      b(13, 25, 15, 3, WHITE);
      b(28, 26, 2, 2, WHITE);
      b(13, 22, 3, 3, RED);
      b(17, 28, 7, 1, SHADE);
      b(18, 29, 4, 1, SHADE);
      for (let x = 18; x < 27; x += 2) b(x, 26, 1, 1, DARK);
    },
  },
  // It points north. From here that is a matter of taste.
  statue: {
    pole: [24, 27, 10],
    body: b => {
      b(9, 27, 15, 5, SHADE);
      b(10, 24, 13, 3, STONE);
      b(14, 28, 5, 2, GOLD);
      // Boots, coat, belt.
      b(13, 20, 3, 4, '#2f7f72');
      b(18, 20, 3, 4, '#2f7f72');
      b(12, 11, 10, 10, BRONZE);
      b(19, 11, 3, 10, '#3d9484');
      b(12, 16, 10, 1, GOLD);
      b(16, 12, 1, 9, '#2f7f72');
      // A hand on the hip.
      b(9, 12, 3, 2, BRONZE);
      b(8, 13, 2, 3, BRONZE);
      b(9, 16, 3, 1, BRONZE);
      // Head and hat.
      b(14, 5, 6, 6, '#7fd0bb');
      b(13, 3, 8, 2, '#2f7f72');
      b(17, 7, 1, 1, EDGE);
      b(19, 8, 2, 1, '#7fd0bb');
      // The arm of progress.
      b(21, 10, 3, 3, BRONZE);
      b(23, 7, 3, 4, BRONZE);
      b(25, 4, 3, 4, BRONZE);
      b(27, 1, 1, 4, '#7fd0bb');
    },
  },
  // Four faces, four times.
  clock: {
    pole: [16, 4, 4],
    body: b => {
      gable(b, 16, 4, 5, 1.6, '#3f6f8f');
      b(8, 9, 16, 1, GOLD);
      b(9, 10, 14, 11, '#a8604a');
      b(20, 10, 3, 11, '#83452f');
      b(11, 11, 10, 9, GOLD);
      b(12, 10, 8, 11, GOLD);
      b(12, 12, 8, 7, WHITE);
      b(13, 11, 6, 9, WHITE);
      b(15, 12, 1, 4, EDGE);
      b(16, 15, 3, 1, EDGE);
      b(8, 21, 16, 1, GOLD);
      b(10, 22, 12, 10, '#a8604a');
      b(19, 22, 3, 10, '#83452f');
      b(14, 26, 4, 6, EDGE);
      // Two more of them, with other opinions.
      for (const [x, hand] of [[3, 0], [24, 1]]) {
        b(x, 22, 5, 10, '#83452f');
        b(x, 21, 5, 1, GOLD);
        b(x + 1, 23, 3, 3, WHITE);
        b(x + 2, hand ? 24 : 23, 1, 2, EDGE);
      }
    },
  },
};

const SMALL: Record<LandmarkId, Plan> = {
  opera: {
    pole: [7, 3, 3],
    body: b => {
      gable(b, 8, 3, 3, 2.4, CREAM);
      b(7, 5, 2, 1, GOLD);
      b(2, 6, 12, 1, STONE);
      b(2, 7, 12, 7, CREAM);
      b(4, 7, 1, 7, '#b3a58a');
      b(11, 7, 1, 7, '#b3a58a');
      b(5, 8, 6, 6, RED);
      b(7, 9, 2, 5, '#4a1420');
      b(1, 14, 14, 2, SHADE);
      b(6, 14, 4, 2, RED);
    },
  },
  sauna: {
    pole: [2, 7, 4],
    body: b => {
      b(8, 4, 2, 4, SHADE);
      gable(b, 6, 6, 3, 2, '#5d7a45');
      b(1, 9, 10, 7, '#a8743c');
      b(1, 11, 10, 1, '#6e4526');
      b(1, 14, 10, 1, '#6e4526');
      b(3, 10, 2, 2, '#ffb64a');
      b(7, 10, 2, 6, '#54321c');
      b(13, 4, 2, 10, WHITE);
      b(13, 7, 1, 7, RED);
      b(12, 13, 3, 3, RED);
    },
    air: b => {
      b(8, 1, 3, 2, '#dcebf4');
      b(6, 0, 2, 1, '#c3d8e6');
    },
  },
  museum: {
    pole: [13, 8, 5],
    body: b => {
      b(5, 6, 5, 2, STONE);
      b(1, 8, 14, 1, WHITE);
      b(2, 9, 12, 5, '#aebccb');
      for (const x of [3, 11]) {
        b(x, 10, 2, 3, GOLD);
        b(x, 11, 2, 1, DARK);
      }
      b(7, 10, 2, 4, EDGE);
      b(1, 14, 14, 2, SHADE);
    },
    air: b => {
      for (const [x, y] of [[5, 1], [7, 1], [9, 1], [5, 3], [9, 3], [7, 4], [6, 5], [8, 5]]) b(x, y, 1, 1, GOLD);
    },
  },
  lighthouse: {
    pole: [8, 2, 2],
    body: b => {
      b(6, 2, 4, 1, RED);
      b(6, 3, 4, 2, '#fff0a8');
      b(5, 5, 6, 1, DARK);
      b(6, 6, 4, 2, RED);
      b(6, 8, 4, 2, WHITE);
      b(6, 10, 4, 2, RED);
      b(6, 12, 4, 2, WHITE);
      b(9, 6, 1, 8, '#00000040');
      b(2, 14, 12, 2, '#6f7a88');
      b(4, 14, 3, 1, STONE);
    },
    air: b => {
      b(3, 3, 2, 2, '#fff0a8aa');
      b(1, 2, 2, 4, '#fff0a866');
      b(11, 3, 2, 2, '#fff0a8aa');
      b(13, 2, 2, 4, '#fff0a866');
    },
  },
  arch: {
    pole: [7, 4, 3],
    body: b => {
      b(2, 4, 12, 1, WHITE);
      b(2, 5, 12, 11, '#d9cdb2');
      b(12, 5, 2, 11, '#b3a58a');
      b(3, 6, 3, 1, RED);
      b(10, 6, 3, 1, RED);
      b(2, 8, 12, 1, WHITE);
      b(6, 10, 4, 6, EDGE);
      b(7, 9, 2, 1, EDGE);
      b(1, 14, 5, 2, STONE);
      b(10, 14, 5, 2, STONE);
    },
  },
  airport: {
    pole: [4, 2, 2],
    body: b => {
      b(2, 2, 5, 1, STONE);
      b(2, 3, 5, 2, GLASS);
      b(3, 5, 3, 7, STONE);
      b(5, 5, 1, 7, SHADE);
      b(7, 8, 8, 1, WHITE);
      b(6, 9, 9, 3, GLASS);
      b(8, 9, 1, 3, DARK);
      b(1, 12, 14, 4, '#4a5666');
      b(5, 12, 9, 2, WHITE);
      b(5, 10, 1, 2, RED);
      b(8, 14, 3, 1, SHADE);
      b(12, 12, 1, 1, DARK);
    },
  },
  statue: {
    pole: [0, 15, 7],
    body: b => {
      b(4, 13, 8, 3, SHADE);
      b(5, 12, 6, 1, STONE);
      b(5, 10, 2, 2, '#2f7f72');
      b(9, 10, 2, 2, '#2f7f72');
      b(5, 5, 6, 5, BRONZE);
      b(9, 5, 2, 5, '#3d9484');
      b(5, 8, 6, 1, GOLD);
      b(6, 2, 4, 3, '#7fd0bb');
      b(6, 1, 4, 1, '#2f7f72');
      b(11, 4, 1, 2, BRONZE);
      b(12, 2, 2, 2, BRONZE);
      b(13, 0, 1, 2, '#7fd0bb');
    },
  },
  clock: {
    pole: [8, 2, 2],
    body: b => {
      gable(b, 8, 2, 2, 2, '#3f6f8f');
      b(3, 4, 10, 1, GOLD);
      b(4, 5, 8, 7, GOLD);
      b(5, 5, 6, 6, WHITE);
      b(7, 6, 1, 3, EDGE);
      b(8, 8, 2, 1, EDGE);
      b(4, 11, 8, 5, '#a8604a');
      b(10, 11, 2, 5, '#83452f');
      b(7, 13, 2, 3, EDGE);
      b(1, 13, 2, 3, '#83452f');
      b(13, 13, 2, 3, '#83452f');
    },
  },
};

/** One row of cells of one colour. */
type Run = [x: number, y: number, w: number, color: string];
const kept = new Map<string, Run[]>();

const compose = (id: LandmarkId, size: Size, winter: boolean, owner: FactionId | undefined): Run[] => {
  const { body, pole: [px, py, tall], air } = (size === 32 ? LARGE : SMALL)[id];
  const cells = new Array<string | undefined>(size * size).fill(undefined);
  const at = (x: number, y: number): string | undefined => (x < 0 || y < 0 || x >= size || y >= size ? undefined : cells[y * size + x]);
  const block = (accept: (x: number, y: number) => boolean): Put => (x, y, w, h, color) => {
    for (let j = Math.max(0, y); j < Math.min(size, y + h); j++) for (let i = Math.max(0, x); i < Math.min(size, x + w); i++) {
      if (!accept(i, j)) continue;
      const under = at(i, j);
      // A shadow darkens what is there.
      cells[j * size + i] = color === '#00000040' ? under && mix(under, EDGE, 0.25) : color;
    }
  };
  const put = block(() => true);
  body(put);
  if (winter) {
    const open = cells.map((c, i) => !!c && i >= size && !cells[i - size]);
    open.forEach((yes, i) => {
      const y = Math.floor(i / size);
      if (!yes || y > size - 3) return;
      cells[i] = WHITE;
      if (size === 32 && cells[i + size] && hash(i, 5) > 0.45) cells[i + size] = '#d5e4ef';
    });
  }
  put(px, py - tall, 1, tall, STONE);
  const color = factionColor(owner ?? null);
  // To the side with more room.
  const [w, h] = size === 32 ? [6, 4] : [4, 2];
  const left = px + 1 + w >= size;
  put(left ? px - w : px + 1, py - tall, w, h, color);
  put(left ? px - w : px + 1, py - tall, w, 1, mix(color, '#ffffff', 0.4));
  const solid = cells.slice();
  solid.forEach((c, i) => {
    if (c) return;
    const x = i % size;
    if ((x > 0 && solid[i - 1]) || (x < size - 1 && solid[i + 1]) || solid[i - size] || solid[i + size]) cells[i] = EDGE;
  });
  air?.(block((x, y) => !at(x, y)));
  // Snow that nobody has cleared away.
  if (winter) for (let x = 0; x < size; x++) if (hash(x, size) > 0.4) cells[(size - 1) * size + x] = WHITE;
  const runs: Run[] = [];
  for (let y = 0; y < size; y++) for (let x = 0; x < size;) {
    const c = at(x, y);
    let w = 1;
    while (x + w < size && at(x + w, y) === c) w++;
    if (c) runs.push([x, y, w, c]);
    x += w;
  }
  return runs;
};

/** Paints a landmark with whole pixels, its foot at the middle of the lower edge. `size` is 16 (map) or 32 (cards and scenes). */
export const drawLandmark = (
  ctx: CanvasRenderingContext2D, id: LandmarkId, x: number, y: number, size: Size, look: { winter?: boolean; owner?: FactionId } = {},
): void => {
  const key = `${id}${size}${look.winter ? 'w' : ''}${look.owner ?? ''}`;
  let runs = kept.get(key);
  if (!runs) kept.set(key, runs = compose(id, size, !!look.winter, look.owner));
  const [left, top] = [Math.round(x) - size / 2, Math.round(y) - size];
  for (const [i, j, w, color] of runs) {
    ctx.fillStyle = color;
    ctx.fillRect(left + i, top + j, w, 1);
  }
};
