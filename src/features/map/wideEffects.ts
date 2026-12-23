import type { Fx } from './effects';
import type { FxEnv } from './fxKit';
import type { Scene } from './scene';
import { iceRadius } from './terrain';
import { easeInOut, easeOut, hash, lerp, makeCanvas, span, TAU } from './util';

/**
 * Pictures that cover the whole map, for news that has no zone: ice, weather and nuclear steps.
 * They are drawn small and scaled up, so they cost little and match the pixel look.
 */

const BLOCK = 10;

/** The edge of the ice moves in or out while light runs over ice and water. */
export const iceFx = (scene: Scene, growing: boolean): Omit<Fx, 'ms'> => {
  const { globalIceExtent, season } = scene.state;
  const now = iceRadius(globalIceExtent, season);
  const before = now + (growing ? -46 : 46);
  return {
    area: [], wide: true, stillAt: 0.6,
    draw(ctx, t, env) {
      const fade = Math.min(span(t, 0, 0.12), 1 - span(t, 0.82, 1));
      const u = env.still ? 1 : easeInOut(span(t, 0.08, 0.8));
      const edge = lerp(before, now, u);
      // The band between the old edge and the new one
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(before, edge), 0, TAU);
      ctx.arc(0, 0, Math.min(before, edge), 0, TAU, true);
      ctx.fillStyle = growing ? `rgba(232,248,255,${0.4 * fade})` : `rgba(64,170,214,${0.42 * fade})`;
      ctx.fill();
      // A broken, blocky ice edge
      const n = Math.round((TAU * edge) / 30);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU;
        const r = edge + (hash(i, 31) - 0.5) * 26;
        const s = BLOCK * (0.8 + hash(i, 32) * 1.3);
        ctx.globalAlpha = fade * (0.55 + hash(i, 33) * 0.45);
        ctx.fillStyle = i % 3 ? '#f2fbff' : '#8fdcf4';
        ctx.fillRect(Math.cos(a) * r - s / 2, Math.sin(a) * r - s / 2, s, s * 0.7);
        if (growing || env.still) continue;
        // Chips drift off into open water.
        const d = ((env.ms / 1900 + hash(i, 34)) % 1);
        ctx.globalAlpha = fade * (1 - d) * 0.8;
        ctx.fillRect(Math.cos(a) * (r + d * 120), Math.sin(a) * (r + d * 120), s * 0.55, s * 0.4);
      }
      // Glints sweep outwards over ice and sea.
      if (!env.still) {
        for (let i = 0; i < 110; i++) {
          const a = hash(i, 41) * TAU;
          const r = hash(i, 42) * 820;
          const wave = Math.sin(env.ms / 380 - r / 90 + hash(i, 43));
          if (wave < 0.25) continue;
          ctx.globalAlpha = fade * (wave - 0.25) * 0.9;
          ctx.fillStyle = '#eafaff';
          const w = 14 + hash(i, 44) * 26;
          ctx.fillRect(Math.cos(a) * r - w / 2, Math.sin(a) * r, w, 5);
        }
      }
      ctx.globalAlpha = 1;
    },
  };
};

/** Wind-driven snow in three depths and a cold shade over everything. */
export const stormFx = (): Omit<Fx, 'ms'> => ({
  area: [], wide: true, stillAt: 0.5,
  draw(ctx, t, env) {
    const { w, h } = env.screen();
    const fade = Math.min(span(t, 0, 0.15), 1 - span(t, 0.82, 1));
    ctx.fillStyle = `rgba(16,34,54,${0.5 * fade})`;
    ctx.fillRect(0, 0, w, h);
    const gust = env.still ? 1 : 0.8 + 0.2 * Math.sin(env.ms / 640);
    const count = Math.min(230, Math.round((w * h) / 2400));
    for (let i = 0; i < count; i++) {
      const depth = hash(i, 51);
      const speed = 0.28 + depth * 0.75;
      const len = (26 + depth * 78) * gust;
      const span1 = w + 220;
      const x = ((hash(i, 52) * span1 + (env.still ? 0 : env.ms * speed)) % span1) - 110;
      const y = (hash(i, 53) * (h + 60) + (env.still ? 0 : env.ms * speed * 0.34)) % (h + 60) - 30;
      ctx.globalAlpha = fade * (0.18 + depth * 0.55);
      ctx.fillStyle = depth > 0.6 ? '#f4fbff' : '#a9cfe4';
      const thick = depth > 0.75 ? 4 : 2;
      // Three steps make a slanted streak without a costly path.
      for (let k = 0; k < 3; k++) ctx.fillRect(x + (k * len) / 3, y + (k * len) / 9, len / 3 + 1, thick);
    }
    ctx.globalAlpha = 1;
  },
});

let glow: HTMLCanvasElement | null = null;

/** Light coming in from the rim, drawn once and stretched. */
const rim = (): HTMLCanvasElement => {
  if (glow) return glow;
  glow = makeCanvas(48, 48);
  const ctx = glow.getContext('2d')!;
  const img = ctx.createImageData(48, 48);
  for (let y = 0; y < 48; y++) {
    for (let x = 0; x < 48; x++) {
      const d = Math.max(Math.abs(x - 23.5), Math.abs(y - 23.5)) / 23.5;
      const o = (y * 48 + x) * 4;
      img.data.set([196, 26, 34, 225 * Math.pow(Math.max(0, d - 0.55) / 0.45, 2.4)], o);
    }
  }
  ctx.putImageData(img, 0, 0);
  return glow;
};

/** A cold red edge closes in, or draws back when readiness eases. The light swells slowly and never blinks. */
export const nuclearFx = (rising: boolean): Omit<Fx, 'ms'> => ({
  area: [], wide: true, stillAt: 0.6,
  draw(ctx, t, env: FxEnv) {
    const { w, h } = env.screen();
    const fade = Math.min(span(t, 0, 0.18), 1 - span(t, 0.8, 1));
    const u = env.still ? 1 : easeOut(span(t, 0, 0.8));
    const level = rising ? u : 1 - u * 0.85;
    ctx.globalAlpha = fade;
    ctx.fillStyle = `rgba(3,8,18,${0.36 * (rising ? 1 : 0.6)})`;
    ctx.fillRect(0, 0, w, h);
    const swell = env.still ? 1 : 0.86 + 0.14 * Math.sin(env.ms / 330);
    ctx.globalAlpha = fade * level * swell;
    const out = (1 - level) * 0.5;
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(rim(), -w * out, -h * out, w * (1 + out * 2), h * (1 + out * 2));
    // A thin frame of warning blocks
    const s = Math.max(6, Math.min(w, h) * 0.014);
    ctx.fillStyle = '#ff6b61';
    const n = Math.floor(w / (s * 4));
    ctx.globalAlpha = fade * level * 0.85;
    for (let i = 0; i <= n; i++) {
      const x = ((i + (env.still ? 0 : (env.ms / 900) % 1)) / n) * w;
      ctx.fillRect(x, s, s * 2, s * 0.8);
      ctx.fillRect(w - x, h - s * 1.8, s * 2, s * 0.8);
    }
    ctx.globalAlpha = 1;
  },
});
