import type { Ambient } from './ambient';
import type { Backdrop } from './backdrop';
import type { Camera, View } from './camera';
import type { ZoneGeo } from './geometry';
import { zonePainter } from './labels';
import type { Lettering, Look } from './looks';
import { drawMarks } from './marks';
import type { MarkState } from './marks';
import { poseCss, project, reachOf, TILT_FLY, TILT_REST } from './orbit';
import type { Pose, Shot } from './orbit';
import type { Scene } from './scene';
import { drawBoard, drawGraticule, drawPlace, placesOn, worldTransform } from './staticLayer';
import { SHOW_ALL } from './types';
import { clamp, lerp, makeCanvas, mix, sizeCanvas, span } from './util';
import type { Vec } from './util';

/** Most pixels of the sheet with the ground and the zones, and of the one with water, ships and outlines on top of it. */
const SHEET_PIXELS = 5e6;
const LIVE_PIXELS = 1.2e6;
/** No graphics card has trouble with a picture of this length. */
const LONGEST = 4000;
/** The box of a zone's names and units, in hexagon radii. */
const CARD_W = 2.5;
const CARD_H = 2.2;

/** What stands upright on the sheet: a zone with its name and units, or the name of a country. */
interface Upright {
  at: Vec;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  /** Size on screen. */
  w: number;
  h: number;
  /** How far below its place on the board the middle of the picture stands, on the flat map. */
  dy: number;
  geo: ZoneGeo | null;
  layer: number;
}

const div = (name: string): HTMLDivElement => {
  const e = document.createElement('div');
  e.className = `living-map__${name}`;
  e.setAttribute('aria-hidden', 'true');
  return e;
};

/** Part of the world, as a camera of its own that looks straight down on it. */
const windowOn = (cam: Camera, x: number, y: number, w: number, h: number): Camera =>
  Object.create(cam, Object.fromEntries(Object.entries({ x, y, w, h, z: cam.z }).map(([k, value]) => [k, { value }]))) as Camera;

/**
 * The pictures of the drone shot. The ground with all that lies flat on it is painted once, as far as the shot will see, and
 * the browser tilts and turns that sheet. Whatever has letters or a front stands on it as a small picture of its own that only
 * moves and never turns. So a frame of the shot paints nothing at all.
 */
export class ShotView {
  private sheet: CanvasRenderingContext2D;
  private live: CanvasRenderingContext2D;
  private cards = div('cards');
  private haze = div('haze');
  private cloud = div('cloud');
  private uprights: Upright[] = [];
  private spare: Upright[] = [];
  /** The part of the world that the sheet shows, and the zoom it was made for. */
  private area: Camera | null = null;
  private step = 0;

  constructor(private stage: HTMLElement, private plane: HTMLElement, private effects: HTMLElement) {
    const add = (use: 'memory' | 'screen', name: string): CanvasRenderingContext2D => {
      const c = makeCanvas(1, 1, use);
      c.className = `living-map__sheet living-map__sheet--${name}`;
      c.setAttribute('aria-hidden', 'true');
      return c.getContext('2d')!;
    };
    this.sheet = add('memory', 'ground');
    this.live = add('screen', 'live');
    this.cloud.append(div('puffs'));
  }

  /** Puts the pictures into the page. The sky lies between the two sheets. */
  private mount(sky: HTMLElement): void {
    if (this.sheet.canvas.isConnected) return;
    this.plane.insertBefore(this.sheet.canvas, sky);
    sky.after(this.live.canvas);
    this.stage.insertBefore(this.haze, this.effects);
    this.stage.insertBefore(this.cards, this.effects);
    this.stage.append(this.cloud);
  }

  /** Forgets what was painted. The next `prepare` begins at the beginning. */
  reset(): void {
    this.step = 0;
    this.area = null;
  }

  /** Everything is painted. */
  get ready(): boolean {
    return this.step >= 3;
  }

  /** Paints one part in each call, so that no frame takes long. True when all of it is there. */
  prepare(scene: Scene, cam: Camera, pivot: Vec, eye: number, dpr: number, backdrop: Backdrop, ambient: Ambient, marks: MarkState, now: number): boolean {
    if (this.ready) return true;
    if (this.step === 0) {
      const r = reachOf(cam.w, cam.h, pivot, eye);
      const pad = 24;
      const [a, b] = [cam.toWorld({ x: r.left - pad, y: r.top - pad }), cam.toWorld({ x: r.right + pad, y: r.bottom + pad })];
      this.area = windowOn(cam, (a.x + b.x) / 2, (a.y + b.y) / 2, (b.x - a.x) * cam.z, (b.y - a.y) * cam.z);
      this.paintGround(scene, backdrop, dpr);
    } else if (this.step === 1) {
      const { sheet, area } = this;
      worldTransform(sheet, area!, sheet.canvas.width / area!.w);
      drawGraticule(sheet, 1 / area!.z, scene.look.grid);
      scene.look.places.draw?.(sheet, 1 / area!.z);
      drawBoard(sheet, scene, area!.z, SHOW_ALL);
    } else {
      this.paintUprights(scene, dpr, marks);
      this.paintLive(scene, ambient, marks, now);
    }
    this.step++;
    return this.ready;
  }

  private paintGround(scene: Scene, backdrop: Backdrop, dpr: number): void {
    const area = this.area!;
    const scale = Math.min(dpr, Math.sqrt(SHEET_PIXELS / (area.w * area.h)), LONGEST / Math.max(area.w, area.h));
    const { canvas } = this.sheet;
    sizeCanvas(canvas, area.w * scale, area.h * scale);
    this.sheet.setTransform(scale, 0, 0, scale, 0, 0);
    this.sheet.globalAlpha = 1;
    this.sheet.fillStyle = scene.look.deep;
    this.sheet.fillRect(0, 0, area.w, area.h);
    backdrop.drawEndless(this.sheet, area);
  }

  paintLive(scene: Scene, ambient: Ambient, marks: MarkState, now: number): void {
    const { area } = this;
    if (!area) return;
    const scale = Math.min(1, Math.sqrt(LIVE_PIXELS / (area.w * area.h)));
    sizeCanvas(this.live.canvas, area.w * scale, area.h * scale);
    ambient.draw(this.live, area, scale, now, false, false);
    drawMarks(this.live, scene, area, scale, now, false, marks);
  }

  paintUprights(scene: Scene, dpr: number, marks: MarkState): void {
    const { area } = this;
    if (!area) return;
    this.spare.push(...this.uprights);
    this.uprights = [];
    const r = 100 * area.z;
    const near = (p: Vec): boolean => {
      const at = area.toScreen(p);
      return at.x > -r && at.y > -r && at.x < area.w + r && at.y < area.h + r;
    };
    const take = (at: Vec, w: number, h: number, geo: ZoneGeo | null, dy = 0): CanvasRenderingContext2D => {
      let one = this.spare.pop();
      if (!one) {
        const canvas = makeCanvas(1, 1);
        canvas.className = 'living-map__card';
        one = { at, canvas, ctx: canvas.getContext('2d')!, w, h, dy, geo, layer: -1 };
      }
      Object.assign(one, { at, w, h, dy, geo });
      if (!sizeCanvas(one.canvas, w * dpr, h * dpr)) {
        one.ctx.setTransform(1, 0, 0, 1, 0, 0);
        one.ctx.clearRect(0, 0, one.canvas.width, one.canvas.height);
      }
      Object.assign(one.canvas.style, { width: `${one.canvas.width / dpr}px`, height: `${one.canvas.height / dpr}px` });
      if (!one.canvas.isConnected) this.cards.append(one.canvas);
      this.uprights.push(one);
      return one.ctx;
    };
    const { look } = scene;
    placesOn(look, area.z).filter(near).forEach(p => {
      const box = placeBox(p, area.z);
      const ctx = take(p, box.w, box.h, null);
      const s = area.z * dpr;
      ctx.setTransform(s, 0, 0, s, ctx.canvas.width / 2, ctx.canvas.height / 2);
      drawPlace(ctx, p, area.z, look);
    });
    const paint = zonePainter(scene, marks, r, dpr, SHOW_ALL);
    scene.views().filter(v => near(v.geo.c)).forEach(v => {
      const [w, h] = [2 * Math.round((r * CARD_W) / 2), 2 * Math.round((r * CARD_H) / 2)];
      const ctx = take(v.geo.c, w, h, v.geo);
      ctx.setTransform(dpr, 0, 0, dpr, ctx.canvas.width / 2, ctx.canvas.height / 2);
      const begins = paint(ctx, v);
      if (begins === null) return;
      // The foot moves up with the lower border when the board leans back. In one piece it would stand on the next zone's name.
      const top = Math.round(h / 2 + begins);
      const foot = take(v.geo.c, w, h - top, v.geo, top / 2);
      foot.setTransform(1, 0, 0, 1, 0, 0);
      foot.drawImage(ctx.canvas, 0, -Math.round(top * dpr));
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, Math.round(top * dpr), ctx.canvas.width, ctx.canvas.height);
    });
    this.spare.forEach(s => s.canvas.remove());
  }

  /** Puts everything where it belongs in this frame. Nothing is painted here. */
  place(pose: Pose, shot: Shot, cam: Camera, chosen: string | null, look: Look): void {
    this.paintAir(shot, look);
    const { area } = this;
    if (!area) return;
    this.plane.style.transform = poseCss(pose);
    const k = cam.z / area.z;
    const corner = cam.toScreen({ x: area.x - area.w / 2 / area.z, y: area.y - area.h / 2 / area.z });
    [this.sheet.canvas, this.live.canvas].forEach(c => {
      c.style.transform = `translate(${corner.x.toFixed(3)}px, ${corner.y.toFixed(3)}px) scale(${((area.w * k) / c.width).toFixed(5)}, ${((area.h * k) / c.height).toFixed(5)})`;
    });
    // Leaning back brings the rows closer together, so what stands on them gets smaller too, except where the drone looks.
    const lean = span(pose.tilt, TILT_REST, TILT_FLY);
    const seen = this.uprights.map(u => ({ u, p: project(cam.toScreen(u.at), pose) }));
    seen.sort((a, b) => a.p.y - b.p.y);
    seen.forEach(({ u, p }, i) => {
      const main = u.geo !== null && u.geo.id === chosen;
      const size = k * lerp(1, main ? 0.92 : clamp(p.k * 0.8, 0.5, 0.86), lean);
      const { style } = u.canvas;
      // At rest on whole pixels, where letters are sharp.
      const [x, y] = [p.x - (u.w * size) / 2, p.y + u.dy * k * p.k * Math.cos(pose.tilt) - (u.h * size) / 2].map(v => (shot.phase === 'rest' && k === 1 ? Math.round(v) : Number(v.toFixed(2))));
      style.transform = `translate(${x}px, ${y}px) scale(${size.toFixed(4)})`;
      style.opacity = String(clamp((p.k - 0.42) / 0.14, 0, 1).toFixed(2));
      const layer = main ? 99 : i;
      if (layer !== u.layer) style.zIndex = String(u.layer = layer);
    });
  }

  /** The cloud and the haze, which are there without a sheet as well. */
  paintAir(shot: Shot, look: Look): void {
    const lean = shot.posed ? span(shot.tilt, TILT_REST, TILT_FLY) : 0;
    this.haze.style.opacity = lean.toFixed(3);
    this.cloud.style.opacity = shot.cloud.toFixed(3);
    this.cloud.style.display = shot.cloud > 0 ? '' : 'none';
    if (shot.cloud > 0) {
      // Growing all the while: the drone falls through it.
      const way = shot.phase === 'cloud' ? shot.cloud * 0.5 : 1 - shot.cloud * 0.5;
      (this.cloud.firstChild as HTMLElement).style.transform = `scale(${(1 + way * 0.9).toFixed(3)})`;
    }
    if (this.air === look.id) return;
    this.air = look.id;
    this.stage.style.setProperty('--map-air', mix(look.deep, '#dbe8ee', 0.62));
  }

  private air = '';

  /** Puts the pictures into the page. The cloud comes before anything is painted. */
  open(sky: HTMLElement): void {
    this.reset();
    this.mount(sky);
  }

  close(): void {
    this.reset();
    this.plane.style.transform = '';
    [this.sheet.canvas, this.live.canvas, this.haze, this.cards, this.cloud].forEach(e => e.remove());
    // The memory goes back at once: these are the largest pictures of the map.
    [this.sheet.canvas, this.live.canvas].forEach(c => sizeCanvas(c, 1, 1));
    [...this.uprights, ...this.spare].forEach(u => {
      sizeCanvas(u.canvas, 1, 1);
      u.canvas.remove();
    });
    this.uprights = [];
    this.spare = [];
  }

  /** The sheet fills the whole flat map, wherever that has moved to. */
  covers(cam: Camera): boolean {
    const { area } = this;
    if (!area) return false;
    const [a, b] = [area.toScreen(cam.toWorld({ x: 0, y: 0 })), area.toScreen(cam.toWorld({ x: cam.w, y: cam.h }))];
    return a.x >= 0 && a.y >= 0 && b.x <= area.w && b.y <= area.h;
  }

  /** How much larger the map is now than the sheet was made for. */
  grown(cam: View): number {
    return this.area ? cam.z / this.area.z : 1;
  }
}

const placeBox = ({ text, size, angle = 0 }: Lettering, z: number): { w: number; h: number } => {
  const [w, h] = [text.length * size * 1.15 * z + 12, size * 1.5 * z + 8];
  const [c, s] = [Math.abs(Math.cos(angle)), Math.abs(Math.sin(angle))];
  return { w: 2 * Math.ceil((w * c + h * s) / 2), h: 2 * Math.ceil((w * s + h * c) / 2) };
};
