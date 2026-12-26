/** Small maths and colour helpers shared by the map files. */

export interface Vec {
  x: number;
  y: number;
}

export const TAU = Math.PI * 2;

export const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
/** Progress of t through the window a..b, clamped to 0..1. */
export const span = (t: number, a: number, b: number): number => clamp((t - a) / (b - a), 0, 1);

export const easeInOut = (t: number): number => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
export const easeOut = (t: number): number => 1 - Math.pow(1 - t, 3);
export const easeIn = (t: number): number => t * t * t;
export const easeOutBack = (t: number): number => 1 + 2.7 * Math.pow(t - 1, 3) + 1.7 * Math.pow(t - 1, 2);

/** Repeatable 0..1 value from whole numbers. Scenery only; rules use the seeded generator. */
export const hash = (a: number, b = 0): number => {
  let h = Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

export type Rgb = [number, number, number];

export const rgb = (hex: string): Rgb => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

export const rgba = (hex: string, alpha: number): string => {
  const [r, g, b] = rgb(hex);
  return `rgba(${r},${g},${b},${clamp(alpha, 0, 1)})`;
};

/** Mixes two colours; t = 0 gives the first. */
export const mix = (a: string, b: string, t: number): string => {
  const p = rgb(a);
  const q = rgb(b);
  return '#' + p.map((v, i) => Math.round(lerp(v, q[i], t)).toString(16).padStart(2, '0')).join('');
};

const widths = new Map<string, number>();

/** How wide a text is at this size. Measured once: asking the browser for every name in every redraw took a third of it. */
export const textWidth = (ctx: CanvasRenderingContext2D, text: string, size: number, weight: number, face: string): number => {
  const key = `${weight}|${face}|${text}`;
  let width = widths.get(key);
  if (width === undefined) {
    ctx.font = `${weight} 100px ${face}`;
    widths.set(key, width = ctx.measureText(text).width / 100);
  }
  return width * size;
};

/** 'memory': sprites, tiles, caches, everything that is drawn once and copied. 'screen': a canvas on the page that is redrawn all the time. */
export type CanvasUse = 'memory' | 'screen';

/** The address can force one way for the whole game: ?pictures=memory or ?pictures=card. */
export const picturesFrom = (search: string): 'memory' | 'card' | null => {
  const wish = new URLSearchParams(search).get('pictures');
  return wish === 'memory' || wish === 'card' ? wish : null;
};

/** The same three ways as a choice in Settings, for whoever cannot type an address. 'auto' leaves it to the game. */
export type Pictures = 'auto' | 'memory' | 'card';

/** Where the settings are kept. Only this one field is read here, so that the title needs nothing else for it. */
export const SETTINGS_KEY = 'arctic_dominion_settings';

const chosen = (): 'memory' | 'card' | null => {
  try {
    const { pictures } = JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}') as { pictures?: unknown };
    return pictures === 'memory' || pictures === 'card' ? pictures : null;
  } catch {
    return null;
  }
};

/** Settled when the page asks for its first picture, and kept until it is loaded again: a canvas cannot move house. */
let settled: { forced: 'memory' | 'card' | null; by: 'address' | 'settings' | 'game'; android: boolean } | null = null;

const settle = (): NonNullable<typeof settled> => {
  if (settled) return settled;
  const address = typeof location === 'undefined' ? null : picturesFrom(location.search ?? '');
  const setting = address ? null : chosen();
  return (settled = {
    forced: address ?? setting, by: address ? 'address' : setting ? 'settings' : 'game',
    android: typeof navigator !== 'undefined' && /Android/.test(navigator.userAgent ?? ''),
  });
};

/** What this page does with its pictures, and who decided it. Without a choice, phones with Android have all of them in memory. */
export const picturesNow = (): { mode: Pictures; by: 'address' | 'settings' | 'game'; memory: 'all' | 'most' | 'none' } => {
  const { forced, by, android } = settle();
  return { mode: forced ?? 'auto', by, memory: forced === 'card' ? 'none' : forced === 'memory' || android ? 'all' : 'most' };
};

/**
 * The one place that decides where a picture lives: the address first, then Settings, then this. Some phones lose parts of small pictures that live on the
 * graphics card, so whatever is drawn once and copied stays in ordinary memory. What is redrawn every frame may go to the
 * card, except on Android, where the fault was seen: a picture in memory that is drawn on a canvas in memory never touches
 * the card on its way. docs/v3/qa/round10-pictures.cjs measures what that costs.
 */
export const penSettings = (use: CanvasUse, alpha: boolean): CanvasRenderingContext2DSettings => {
  const { forced, android } = settle();
  return { alpha, willReadFrequently: forced ? forced === 'memory' : use === 'memory' || android };
};

/** The pen of a canvas that React made. Call it before anything else asks for one: the first to ask settles where it lives. */
export const penOf = (canvas: HTMLCanvasElement, use: CanvasUse = 'screen', alpha = true): CanvasRenderingContext2D | null =>
  canvas.getContext('2d', penSettings(use, alpha));

/** Whole-number size, at least 1x1. Its pen is asked for at once, so the choice made here holds for every later getContext('2d'). */
export const makeCanvas = (w: number, h: number, use: CanvasUse = 'memory', alpha = true): HTMLCanvasElement => {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w) || 1);
  c.height = Math.max(1, Math.round(h) || 1);
  // Stand-ins for a canvas in tests may have no pen.
  if (typeof c.getContext === 'function') penOf(c, use, alpha);
  return c;
};

/**
 * Calls back when a picture may need another size: its box changed, or the page now has more or fewer device pixels to a
 * CSS pixel, which a box of the same size does not tell. Returns a function that ends it.
 */
export const watchSize = (box: Element, fit: () => void): (() => void) => {
  const observer = new ResizeObserver(fit);
  observer.observe(box);
  let ratio: MediaQueryList | null = null;
  const follow = (): void => {
    ratio?.removeEventListener('change', changed);
    // This question is about one ratio only, so each answer needs a new one.
    ratio = window.matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`);
    ratio.addEventListener('change', changed);
  };
  const changed = (): void => {
    follow();
    fit();
  };
  follow();
  return () => {
    observer.disconnect();
    ratio?.removeEventListener('change', changed);
  };
};

/** Gives a canvas a whole-number size. Leaves it alone when it has that size already, because setting it wipes the picture. */
export const sizeCanvas = (canvas: HTMLCanvasElement, w: number, h: number): boolean => {
  const [pw, ph] = [Math.max(1, Math.round(w) || 1), Math.max(1, Math.round(h) || 1)];
  if (canvas.width === pw && canvas.height === ph) return false;
  canvas.width = pw;
  canvas.height = ph;
  return true;
};

/**
 * Calls back when pictures may be gone: a restored context, the tab in view again, the page back from the browser's cache.
 * Returns a function that ends it. Nothing cancels `contextlost`: for a 2D canvas, unlike WebGL, that would forbid the return.
 */
export const onPicturesLost = (canvases: readonly HTMLCanvasElement[], redraw: () => void): (() => void) => {
  const list = [...canvases];
  const seen = (): void => {
    if (!document.hidden) redraw();
  };
  const shown = (event: PageTransitionEvent): void => {
    if (event.persisted) redraw();
  };
  const page = typeof document !== 'undefined' && typeof document.addEventListener === 'function' ? document : null;
  const view = typeof window !== 'undefined' && typeof window.addEventListener === 'function' ? window : null;
  for (const canvas of list) canvas.addEventListener?.('contextrestored', redraw);
  page?.addEventListener('visibilitychange', seen);
  view?.addEventListener('pageshow', shown);
  return () => {
    for (const canvas of list) canvas.removeEventListener?.('contextrestored', redraw);
    page?.removeEventListener('visibilitychange', seen);
    view?.removeEventListener('pageshow', shown);
  };
};
