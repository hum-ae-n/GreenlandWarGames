import { landmarkWorth } from '../../game/landmarks';
import type { FactionId } from '../../types/game';
import { factionColor } from '../../ui/factionVisuals';
import type { Fx } from './effects';
import { ring, sparks } from './fxKit';
import type { ZoneGeo } from './geometry';
import { drawBuilding } from './landmarkDraw';
import { outlined } from './labels';
import type { Scene } from './scene';
import { dim } from './turnEffects';
import { easeIn, easeInOut, easeOut, easeOutBack, hash, mix, span } from './util';

const FONT = "system-ui, 'Segoe UI', Roboto, sans-serif";
/** The building in world units, and how far below the middle of the zone its foot stands. */
const SIZE = 104;
const FOOT = 50;
const FLOORS = 4;

/** Something large and useless is unveiled: the scaffolding comes down, the snow flies up, and so do the points. */
export const landmarkFx = (scene: Scene, geo: ZoneGeo, faction: FactionId): Omit<Fx, 'ms'> => {
  const { c, id } = geo;
  const color = factionColor(faction);
  const foot = c.y + FOOT;
  const built = scene.state.landmarks?.find(l => l.zoneId === id);
  const points = `+${landmarkWorth(scene.state, id)}`;
  const mine = faction === scene.state.playerFaction;
  const look = { winter: scene.state.season === 'winter', owner: faction };
  return {
    area: [c],
    stillAt: 0.72,
    begin: () => void scene.rising.add(id),
    flipAt: 0.9,
    flip: () => {
      scene.rising.delete(id);
      scene.raised.add(id);
    },
    draw(ctx, t, env) {
      const fade = Math.min(span(t, 0, 0.08), 1 - span(t, 0.9, 1));
      ctx.globalAlpha = fade;
      dim(ctx, geo, 0.72);
      const up = env.still ? 1 : easeInOut(span(t, 0.04, 0.24));
      const down = env.still ? 1 : span(t, 0.34, 0.56);
      // While the sheets are up it can only be guessed at.
      if (built && up >= 1) {
        const land = 1 + Math.sin(span(t, 0.42, 0.56) * Math.PI) * (env.still ? 0 : 0.07);
        ctx.globalAlpha = fade * span(t, 0.24, 0.36);
        drawBuilding(ctx, built.id, c.x, foot, SIZE * land, look);
        ctx.globalAlpha = fade;
      }
      if (down < 1) {
        const w = SIZE * 0.94;
        const floor = (SIZE * 0.92) / FLOORS;
        for (let i = 0; i < FLOORS; i++) {
          const rise = span(up, i / FLOORS, (i + 1) / FLOORS);
          if (rise <= 0) continue;
          // The upper floors go first, and each one tips a little.
          const drop = easeIn(span(down, (FLOORS - 1 - i) * 0.12, 0.64 + (FLOORS - 1 - i) * 0.12));
          const y = foot - floor * (i + rise) + drop * (floor * i + 26);
          ctx.globalAlpha = fade * (1 - drop * drop);
          ctx.fillStyle = mix(color, '#0a1424', 0.45);
          ctx.fillRect(c.x - w / 2 + 6, y, w - 12, floor * rise * (1 - drop * 0.8));
          ctx.fillStyle = '#e0a33c';
          [0, 0.5, 1].forEach(k => ctx.fillRect(c.x - w / 2 + (w - 5) * k, y, 5, floor * rise));
          ctx.fillStyle = '#8a5a34';
          ctx.fillRect(c.x - w / 2 - 5 + (hash(i, 3) - 0.5) * drop * 34, y - 2, w + 10, 6);
        }
        ctx.globalAlpha = fade;
      }
      if (!env.still && down > 0.25) {
        const u = span(t, 0.42, 0.82);
        // Snow off the ground, to both sides.
        for (let i = 0; i < 16; i++) {
          const side = i % 2 ? 1 : -1;
          const far = 20 + hash(i, 41) * 62;
          const s = (6 + hash(i, 42) * 9) * (1 - u * 0.55);
          ctx.globalAlpha = fade * (1 - u) * 0.95;
          ctx.fillStyle = i % 3 ? '#f4fbff' : '#c5dfee';
          ctx.fillRect(c.x + side * (18 + easeOut(u) * far) - s / 2, foot - 4 - Math.sin(u * Math.PI) * (10 + hash(i, 43) * 26) - s / 2, s, s);
        }
        ctx.globalAlpha = fade;
        ring(ctx, { x: c.x, y: foot - 20 }, 40 + easeOut(u) * 90, mix(color, '#ffffff', 0.3), (1 - u) * 0.8, 6 * (1 - u) + 1);
        sparks(ctx, { x: c.x, y: c.y - 34 }, span(t, 0.5, 0.86), 77, 14, 74, ['#ffd24a', color, '#ffffff'], 34);
        ctx.globalAlpha = fade;
      }
      const show = env.still ? 1 : span(t, 0.5, 0.62);
      if (show > 0) {
        const size = Math.max(30, 19 * env.px) * Math.max(0.2, env.still ? 1 : easeOutBack(show));
        ctx.font = `800 ${size}px ${FONT}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        outlined(ctx, points, c.x, c.y - 44 - (env.still ? 0 : easeOut(span(t, 0.5, 0.95)) * 30), mine ? '#7ff0a8' : mix(color, '#ffffff', 0.5), size * 0.24);
      }
      ctx.globalAlpha = 1;
    },
  };
};
