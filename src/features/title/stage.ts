import { clamp, lerp, onPicturesLost, penOf, sizeCanvas, watchSize } from '../map/util';

/** One frame of a picture on the coarse grid. */
export interface Painter {
  /** t in seconds; look is where the pointer is, -1 to 1 each way, already smoothed. */
  draw(ctx: CanvasRenderingContext2D, t: number, look: { x: number; y: number }): void;
}

interface StageOptions {
  make: (w: number, h: number) => Painter;
  /** CSS pixels per picture pixel, from the size of the box. */
  grain?: (w: number, h: number) => number;
  /** Draws this one moment and stops. For players who want no motion. */
  still?: number | null;
  /** Seconds since the start. Without it the stage keeps its own time, which stands still in a hidden tab. */
  clock?: () => number;
  /** Follows the pointer. */
  looks?: boolean;
  /** Frames a second. The picture is coarse, so more would not show. */
  fps?: number;
}

export const sceneGrain = (w: number, h: number): number => clamp(Math.round(Math.min(w / 320, h / 215)), 2, 9);

/**
 * Keeps a canvas filled with a coarse pixel picture: sizes it to its parent, draws it at a steady pace,
 * rests while the tab is hidden, and paints it whole again when it may have been lost. Returns a function that ends it.
 */
export const runStage = (canvas: HTMLCanvasElement, options: StageOptions): (() => void) => {
  const box = canvas.parentElement;
  const ctx = penOf(canvas, 'memory');
  if (!box || !ctx) return () => undefined;
  const { make, grain = sceneGrain, still = null, clock, looks = false, fps = 30 } = options;
  const gap = 1000 / fps - 3;
  const target = { x: 0, y: 0 };
  const look = { x: 0, y: 0 };
  let painter: Painter | null = null;
  let size = '';
  let frame = 0;
  let drawnAt = -Infinity;
  let own = 0;

  const paint = (t: number): void => {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.imageSmoothingEnabled = false;
    painter?.draw(ctx, t, look);
  };

  const tick = (now: number): void => {
    frame = requestAnimationFrame(tick);
    if (now - drawnAt < gap) return;
    // After a pause the picture carries on where it stopped.
    const step = Math.min(now - drawnAt, 100) / 1000;
    drawnAt = now;
    own += Number.isFinite(step) ? step : 0;
    look.x = lerp(look.x, target.x, 0.09);
    look.y = lerp(look.y, target.y, 0.09);
    paint(clock ? clock() : own);
  };

  /** The whole picture as it should be now, from nothing. */
  const repaint = (): void => paint(still ?? (clock ? clock() : own));

  const wake = (): void => {
    cancelAnimationFrame(frame);
    if (still === null && !document.hidden) frame = requestAnimationFrame(tick);
  };

  const fit = (): void => {
    const { clientWidth: w, clientHeight: h } = box;
    if (!w || !h) return;
    const g = grain(w, h);
    const [cols, rows] = [Math.ceil(w / g), Math.ceil(h / g)];
    // A few pixels more or less, as when a phone hides its address bar, often leave the picture as it is.
    const next = `${cols}x${rows}`;
    if (next !== size) {
      size = next;
      sizeCanvas(canvas, cols, rows);
      painter = make(cols, rows);
    }
    canvas.style.width = `${canvas.width * g}px`;
    canvas.style.height = `${canvas.height * g}px`;
    // Also when the size is the old one: the box may have been out of sight.
    repaint();
  };

  const follow = (event: PointerEvent): void => {
    if (event.pointerType !== 'mouse') return;
    target.x = (event.clientX / window.innerWidth) * 2 - 1;
    target.y = (event.clientY / window.innerHeight) * 2 - 1;
  };

  fit();
  const unwatch = watchSize(box, fit);
  const unlose = onPicturesLost([canvas], repaint);
  wake();
  document.addEventListener('visibilitychange', wake);
  if (looks && still === null) window.addEventListener('pointermove', follow, { passive: true });

  return () => {
    cancelAnimationFrame(frame);
    unwatch();
    unlose();
    document.removeEventListener('visibilitychange', wake);
    window.removeEventListener('pointermove', follow);
  };
};
