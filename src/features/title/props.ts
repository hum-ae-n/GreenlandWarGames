import { hash } from '../map/util';

type Ctx = CanvasRenderingContext2D;

/** Puffs that grow and thin out as they trail behind a funnel. */
export const drawSmoke = (ctx: Ctx, t: number, x: number, y: number, wind = -1): void => {
  for (let i = 0; i < 12; i++) {
    const age = ((t * 0.32 + i / 12) % 1 + 1) % 1;
    const size = 2 + Math.round(age * 7);
    ctx.globalAlpha = 0.34 * (1 - age);
    ctx.fillStyle = age < 0.3 ? '#7f93a8' : '#a9bccd';
    const px = Math.round(x + wind * age * 46 + Math.sin(i * 2.4 + t) * 2);
    const py = Math.round(y - 3 - age * 15 - Math.sin(age * 3) * 5);
    ctx.fillRect(px - (size >> 1), py - (size >> 1), size, Math.max(2, size - 2));
    ctx.fillRect(px - (size >> 1) + 1, py - (size >> 1) - 1, Math.max(1, size - 2), 1);
  }
  ctx.globalAlpha = 1;
};

/** A searchlight that sweeps up and down ahead of the bow. */
export const drawLamp = (ctx: Ctx, t: number, x: number, y: number, reach: number): void => {
  const slope = 0.3 + Math.sin(t * 0.45) * 0.16;
  ctx.fillStyle = '#fff3cf';
  for (let i = 2; i < reach; i++) {
    const half = 1 + i * 0.13;
    ctx.globalAlpha = 0.2 * (1 - i / reach);
    ctx.fillRect(Math.round(x + i), Math.round(y + i * slope - half), 1, Math.round(half * 2));
    if (i % 2 === 0) ctx.fillRect(Math.round(x + i), Math.round(y + i * slope - half * 0.5), 1, Math.round(half));
  }
  ctx.globalAlpha = 1;
  ctx.fillRect(Math.round(x), Math.round(y) - 1, 2, 3);
};

/** Falling snow, near flakes larger and faster. Wraps around, so any moment can be drawn. */
export const snowfall = (count: number) => (ctx: Ctx, w: number, h: number, t: number, look: number): void => {
  ctx.fillStyle = '#eaf6fd';
  for (let i = 0; i < count; i++) {
    const near = hash(i, 11);
    const speed = 5 + near * 17;
    const x = hash(i, 12) * w + Math.sin(t * 0.7 + i) * 4 - t * (4 + near * 9) - look * near * 16;
    const y = hash(i, 13) * h + t * speed;
    const size = near > 0.86 ? 2 : 1;
    ctx.globalAlpha = 0.25 + near * 0.55;
    ctx.fillRect(Math.floor(((x % w) + w) % w), Math.floor(y % h), size, size);
  }
  ctx.globalAlpha = 1;
};
