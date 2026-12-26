import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { LANDMARKS } from '../../src/game/landmarks';
import type { LandmarkId } from '../../src/game/landmarks';
import type { FactionId } from '../../src/types/game';

type Util = typeof import('../../src/features/map/util');

/** As a browser does it: the first question settles the pen, and every later one gets the same. */
class FakeCanvas extends EventTarget {
  width = 300;
  height = 150;
  asked: (CanvasRenderingContext2DSettings | undefined)[] = [];
  private pen: { canvas: FakeCanvas; settings?: CanvasRenderingContext2DSettings } | null = null;
  getContext(_kind: string, settings?: CanvasRenderingContext2DSettings) {
    this.asked.push(settings);
    return (this.pen ??= { canvas: this, settings });
  }
}
const settingsOf = (canvas: HTMLCanvasElement): CanvasRenderingContext2DSettings =>
  (canvas.getContext('2d') as unknown as { settings: CanvasRenderingContext2DSettings }).settings;

const COMPUTER = 'Mozilla/5.0 (X11; Linux x86_64) Chrome/140.0 Safari/537.36';
const PHONE = 'Mozilla/5.0 (Linux; Android 14; Phone) Chrome/140.0 Mobile Safari/537.36';

let page: EventTarget & { hidden: boolean; createElement: () => FakeCanvas };
let view: EventTarget;

/** The choice is read once, so every test loads the module anew. */
const load = (search = '', userAgent = COMPUTER): Promise<Util> => {
  vi.resetModules();
  vi.stubGlobal('location', { search });
  vi.stubGlobal('navigator', { userAgent });
  return import('../../src/features/map/util');
};

beforeEach(() => {
  page = Object.assign(new EventTarget(), { hidden: false, createElement: () => new FakeCanvas() });
  view = new EventTarget();
  vi.stubGlobal('document', page);
  vi.stubGlobal('window', view);
});
afterEach(() => { vi.unstubAllGlobals(); });

describe('where a picture lives', () => {
  it('is memory unless somebody asks for the screen', async () => {
    const { makeCanvas } = await load();
    expect(settingsOf(makeCanvas(4, 4)).willReadFrequently).toBe(true);
    expect(settingsOf(makeCanvas(4, 4, 'screen')).willReadFrequently).toBe(false);
  });

  it('is memory for everything on Android, where parts of pictures went missing', async () => {
    const { makeCanvas } = await load('', PHONE);
    expect(settingsOf(makeCanvas(4, 4, 'screen')).willReadFrequently).toBe(true);
  });

  it('can be forced from the address, both ways', async () => {
    const memory = await load('?pictures=memory');
    expect(settingsOf(memory.makeCanvas(4, 4, 'screen')).willReadFrequently).toBe(true);
    const card = await load('?seed=7&pictures=card', PHONE);
    expect(settingsOf(card.makeCanvas(4, 4)).willReadFrequently).toBe(false);
    const odd = await load('?pictures=oil');
    expect(settingsOf(odd.makeCanvas(4, 4)).willReadFrequently).toBe(true);
    expect(settingsOf(odd.makeCanvas(4, 4, 'screen')).willReadFrequently).toBe(false);
  });

  it('is settled before a caller asks for the pen in another way', async () => {
    const { makeCanvas } = await load();
    const canvas = makeCanvas(4, 4, 'memory', false);
    canvas.getContext('2d', { alpha: true, willReadFrequently: false });
    expect(settingsOf(canvas)).toEqual({ alpha: false, willReadFrequently: true });
  });

  it('holds for a canvas from the page too, the screen by default', async () => {
    const { penOf } = await load();
    const canvas = new FakeCanvas() as unknown as HTMLCanvasElement;
    expect(penOf(canvas)).toBe(canvas.getContext('2d'));
    expect(settingsOf(canvas)).toEqual({ alpha: true, willReadFrequently: false });
  });

  it('works where there is no address and no pen', async () => {
    const { makeCanvas } = await load();
    vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0 }) });
    expect(makeCanvas(3, 2).width).toBe(3);
  });
});

describe('sizes', () => {
  it('are whole numbers and never nothing', async () => {
    const { makeCanvas } = await load();
    const sizes = [[10.4, 9.6], [0, -3], [NaN, 0.2]].map(([w, h]) => makeCanvas(w, h)).map(c => [c.width, c.height]);
    expect(sizes).toEqual([[10, 10], [1, 1], [1, 1]]);
  });

  it('are set only when they change, because that wipes the picture', async () => {
    const { sizeCanvas } = await load();
    let wiped = 0;
    const canvas = { height: 5, get width() { return 8; }, set width(_: number) { wiped++; } } as unknown as HTMLCanvasElement;
    expect(sizeCanvas(canvas, 8.2, 4.9)).toBe(false);
    expect(wiped).toBe(0);
    expect(sizeCanvas(canvas, 9, 5)).toBe(true);
    expect(wiped).toBe(1);
  });
});

describe('the choice in Settings', () => {
  const chosen = async (pictures: unknown, search = '', agent = COMPUTER): Promise<Util> => {
    vi.stubGlobal('localStorage', { getItem: () => JSON.stringify({ speed: 'fast', pictures }) });
    return load(search, agent);
  };

  it('decides where pictures live when the address says nothing', async () => {
    const safe = await chosen('memory');
    expect(safe.penSettings('screen', true).willReadFrequently).toBe(true);
    expect(safe.picturesNow()).toEqual({ mode: 'memory', by: 'settings', memory: 'all' });
    const fast = await chosen('card', '', PHONE);
    expect(fast.penSettings('memory', true).willReadFrequently).toBe(false);
    expect(fast.picturesNow()).toEqual({ mode: 'card', by: 'settings', memory: 'none' });
  });

  it('gives way to the address', async () => {
    const util = await chosen('memory', '?pictures=card');
    expect(util.penSettings('memory', true).willReadFrequently).toBe(false);
    expect(util.picturesNow()).toMatchObject({ mode: 'card', by: 'address' });
  });

  it('leaves it to the game by default, and says so', async () => {
    expect((await chosen('auto', '', PHONE)).picturesNow()).toEqual({ mode: 'auto', by: 'game', memory: 'all' });
    expect((await chosen(undefined)).picturesNow()).toEqual({ mode: 'auto', by: 'game', memory: 'most' });
    expect((await chosen('polaroid')).picturesNow().mode).toBe('auto');
  });

  it('does without storage', async () => {
    vi.stubGlobal('localStorage', { getItem: () => { throw new Error('blocked'); } });
    expect((await load()).picturesNow().mode).toBe('auto');
  });

  it('holds until the page is loaded again', async () => {
    const util = await chosen('memory');
    util.makeCanvas(2, 2);
    vi.stubGlobal('localStorage', { getItem: () => '{"pictures":"card"}' });
    expect(util.picturesNow().mode).toBe('memory');
  });
});

describe('the eight landmarks', () => {
  /** Every cell that was painted, with the colour that stays on it. */
  const paint = async (id: LandmarkId, size: 16 | 32, look?: { winter?: boolean; owner?: FactionId }): Promise<Map<string, string>> => {
    const { drawLandmark } = await import('../../src/features/landmarks/art');
    const cells = new Map<string, string>();
    const pen = {
      fillStyle: '',
      fillRect(x: number, y: number, w: number, h: number) {
        [x, y, w, h].forEach(n => expect(Number.isInteger(n)).toBe(true));
        for (let i = x; i < x + w; i++) for (let j = y; j < y + h; j++) cells.set(`${i},${j}`, this.fillStyle);
      },
    };
    drawLandmark(pen as unknown as CanvasRenderingContext2D, id, 40, 60, size, look);
    return cells;
  };

  it.each(LANDMARKS.map(l => l.id))('%s has a picture at both sizes, with its foot where it was asked for', async id => {
    for (const size of [16, 32] as const) for (const winter of [false, true]) {
      const cells = [...(await paint(id, size, { winter, owner: 'usa' })).keys()].map(k => k.split(',').map(Number));
      expect(cells.length).toBeGreaterThan(size * size * 0.25);
      const [xs, ys] = [cells.map(c => c[0]), cells.map(c => c[1])];
      expect(Math.min(...xs)).toBeGreaterThanOrEqual(40 - size / 2);
      expect(Math.max(...xs)).toBeLessThan(40 + size / 2);
      expect(Math.max(...ys)).toBe(59);
      expect(Math.min(...ys)).toBeGreaterThanOrEqual(60 - size);
    }
  });

  it('look different from each other, in winter, and under another flag', async () => {
    const all = await Promise.all(LANDMARKS.map(async l => JSON.stringify([...await paint(l.id, 16, { owner: 'usa' })])));
    expect(new Set(all).size).toBe(8);
    for (const { id } of LANDMARKS) {
      const plain = [...await paint(id, 16, { owner: 'usa' })];
      expect([...await paint(id, 16, { owner: 'usa', winter: true })]).not.toEqual(plain);
      expect([...await paint(id, 16, { owner: 'russia' })]).not.toEqual(plain);
    }
  });
});

describe('a picture that may be gone', () => {
  const persisted = (yes: boolean): Event => Object.assign(new Event('pageshow'), { persisted: yes });

  it('is painted again after a restored context, in a tab that comes back, and on a page from the cache', async () => {
    const { onPicturesLost } = await load();
    const [a, b] = [new FakeCanvas(), new FakeCanvas()];
    const redraw = vi.fn();
    onPicturesLost([a, b] as unknown as HTMLCanvasElement[], redraw);
    b.dispatchEvent(new Event('contextrestored'));
    expect(redraw).toHaveBeenCalledTimes(1);
    page.hidden = true;
    page.dispatchEvent(new Event('visibilitychange'));
    expect(redraw).toHaveBeenCalledTimes(1);
    page.hidden = false;
    page.dispatchEvent(new Event('visibilitychange'));
    expect(redraw).toHaveBeenCalledTimes(2);
    view.dispatchEvent(persisted(false));
    expect(redraw).toHaveBeenCalledTimes(2);
    view.dispatchEvent(persisted(true));
    expect(redraw).toHaveBeenCalledTimes(3);
  });

  it('may come back: nobody cancels the loss', async () => {
    const { onPicturesLost } = await load();
    const canvas = new FakeCanvas();
    onPicturesLost([canvas] as unknown as HTMLCanvasElement[], () => undefined);
    expect(canvas.dispatchEvent(new Event('contextlost', { cancelable: true }))).toBe(true);
  });

  it('is left alone once nobody listens', async () => {
    const { onPicturesLost } = await load();
    const canvas = new FakeCanvas();
    const redraw = vi.fn();
    onPicturesLost([canvas] as unknown as HTMLCanvasElement[], redraw)();
    canvas.dispatchEvent(new Event('contextrestored'));
    page.dispatchEvent(new Event('visibilitychange'));
    view.dispatchEvent(persisted(true));
    expect(redraw).not.toHaveBeenCalled();
  });

  it('asks for nothing that is not there', async () => {
    vi.stubGlobal('document', undefined);
    vi.stubGlobal('window', undefined);
    const { onPicturesLost } = await load();
    expect(() => onPicturesLost([], () => undefined)()).not.toThrow();
  });
});

describe('the code of the game', () => {
  const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap(entry =>
    entry.isDirectory() ? files(join(dir, entry.name)) : /\.tsx?$/.test(entry.name) ? [join(dir, entry.name)] : []);
  const code = files('src').filter(f => !/dev\w*\.tsx$/.test(f) && !f.endsWith(join('map', 'util.ts')));

  it('makes hidden canvases in one place only', () => {
    expect(code.filter(f => /createElement\(\s*['"]canvas['"]|new OffscreenCanvas/.test(readFileSync(f, 'utf8')))).toEqual([]);
  });

  it('gets the pen of a canvas on the page from penOf', () => {
    // Every <canvas> has a ref. Its file may not ask for a pen by itself.
    const own = code.filter(f => /<canvas/.test(readFileSync(f, 'utf8')) && /\.getContext\(/.test(readFileSync(f, 'utf8')));
    expect(own).toEqual([]);
  });
});
