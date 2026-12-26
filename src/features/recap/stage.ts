import { onPicturesLost, penOf, sizeCanvas, watchSize } from '../map/util';

/** Device pixels to draw at most. Large screens get a slightly softer picture and a smooth film. */
const MOST_PIXELS = 2.2e6;

export interface StageJob {
  resize(w: number, h: number, scale: number): void;
  /** Draws one frame; `dt` is in seconds since the last one. Returns true while there is something moving. */
  draw(ctx: CanvasRenderingContext2D, dt: number): boolean;
  /** Paints ahead between frames for some milliseconds. False when there is nothing left to paint. */
  prepare(ms: number): boolean;
}

export interface Stage {
  /** Draws a frame soon, and goes on as long as it moves. */
  wake(): void;
  stop(): void;
}

/** Keeps a canvas the size of its parent and draws only when there is something to draw. Rests in a hidden tab. */
export const runStage = (canvas: HTMLCanvasElement, job: StageJob, most = MOST_PIXELS): Stage => {
  const box = canvas.parentElement!;
  const ctx = penOf(canvas, 'screen', false)!;
  let frame = 0;
  let last = 0;
  let scale = 1;
  let ready = false;

  const tick = (now: number): void => {
    frame = 0;
    if (!ready) return;
    const dt = last ? Math.min(0.25, (now - last) / 1000) : 0;
    last = now;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.globalAlpha = 1;
    const moving = job.draw(ctx, dt);
    const painting = job.prepare(moving ? 4 : 10);
    // Drawing the last frame can close the whole thing.
    if (!ready) return;
    if (moving || painting) frame = requestAnimationFrame(tick);
    else last = 0;
  };
  const wake = (): void => {
    if (!frame) frame = requestAnimationFrame(tick);
  };
  const fit = (): void => {
    const { clientWidth: w, clientHeight: h } = box;
    if (!w || !h) return;
    scale = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(most / (w * h)));
    const [pw, ph] = [Math.round(w * scale), Math.round(h * scale)];
    if (!sizeCanvas(canvas, pw, ph) && ready) {
      // It may have been out of sight.
      wake();
      return;
    }
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    job.resize(w, h, scale);
    ready = true;
    wake();
  };
  fit();
  const unwatch = watchSize(box, fit);
  const unlose = onPicturesLost([canvas], wake);
  return {
    wake,
    stop: () => {
      unwatch();
      unlose();
      cancelAnimationFrame(frame);
      ready = false;
      // Hands the memory back at once.
      canvas.width = canvas.height = 1;
    },
  };
};
