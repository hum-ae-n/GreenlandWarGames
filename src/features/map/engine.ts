import type { GameState } from '../../types/game';
import type { GameEvt } from '../../game/events';
import { getSettings, subscribeSettings } from '../settings/settingsStore';
import { Ambient } from './ambient';
import { Backdrop } from './backdrop';
import { Camera } from './camera';
import type { View } from './camera';
import { createFx } from './effects';
import type { Fx, RichEffect } from './effects';
import { Board } from './geometry';
import { attachInput } from './input';
import { drawLabels } from './labels';
import { drawMarks } from './marks';
import type { MarkState } from './marks';
import { Director, GLIDE_MS } from './director';
import type { Caption } from './playback';
import { Scene } from './scene';
import { drawStatic, worldTransform } from './staticLayer';
import { clamp, makeCanvas } from './util';

interface Running {
  fx: Fx;
  start: number;
  ms: number;
  zoneIds: string[];
  flipped: boolean;
  end: () => void;
}

export interface EngineCallbacks {
  onTap(zoneId: string | null): void;
  onHover(zoneId: string | null): void;
  onCaption(caption: Caption | null): void;
  /** The owners on display changed without a new game state. */
  onOwners(): void;
  onPlaying(playing: boolean): void;
}

/** Quiet scenery runs at half rate; camera moves and effects get every frame. */
const AMBIENT_MS = 32;
const FLASH_GAP_MS = 350;

/** Owns the canvases and the one animation loop of the map. */
export class MapEngine {
  readonly scene: Scene;
  readonly camera = new Camera();
  private layers: CanvasRenderingContext2D[] = [];
  private base: CanvasRenderingContext2D;
  private live: CanvasRenderingContext2D;
  private names: CanvasRenderingContext2D;
  private fx: CanvasRenderingContext2D;
  private ambient = new Ambient();
  private backdrop: Backdrop;
  /** View at which the zone and name canvases were last drawn. */
  private drawn: View = { x: 0, y: 0, z: 1 };
  private drawnAt = 0;
  /** View in the previous frame, to tell movement from rest. */
  private seen: View = { x: 0, y: 0, z: 1 };
  /** Smoothed frame time; slow machines get fewer redraws. */
  private pace = 16;
  private fxBox = '';
  private marks: MarkState = { selected: null, hovered: null, targets: [] };
  private running = new Set<Running>();
  private director: Director;
  private flashes = new Map<string, number>();
  private lastFlash = -1e9;
  private shakeNow = 0;
  private frame = 0;
  private last = 0;
  private lastLive = 0;
  private staticDirty = true;
  private liveDirty = true;
  private dpr = 1;
  private dead = false;
  private cleanups: (() => void)[] = [];

  constructor(private root: HTMLElement, private stage: HTMLElement, state: GameState, private cb: EngineCallbacks) {
    this.scene = new Scene(state, new Board(state.zones));
    this.backdrop = new Backdrop(stage, this.ambient);
    [this.base, this.live, this.names, this.fx] = ['base', 'live', 'names', 'fx'].map(name => {
      if (name === 'live') stage.appendChild(this.ambient.sky);
      const c = makeCanvas(1, 1);
      c.className = `living-map__canvas living-map__canvas--${name}`;
      c.setAttribute('aria-hidden', 'true');
      stage.appendChild(c);
      const ctx = c.getContext('2d')!;
      this.layers.push(ctx);
      return ctx;
    });
    this.fx.canvas.style.display = 'none';
    this.director = new Director(this, cb);
    Ambient.prepare();
    this.backdrop.refresh(this.scene, false);

    const observer = new ResizeObserver(() => this.resize());
    observer.observe(root);
    const visibility = (): void => (document.hidden ? this.sleep() : this.wake());
    document.addEventListener('visibilitychange', visibility);
    this.cleanups.push(
      () => observer.disconnect(),
      () => document.removeEventListener('visibilitychange', visibility),
      subscribeSettings(() => {
        this.liveDirty = true;
        this.wake();
      }),
      attachInput(root, {
        camera: this.camera,
        locked: () => this.director.busy,
        moved: () => this.wake(),
        tap: (x, y) => cb.onTap(this.zoneAt(x, y)),
        doubleTap: (x, y) => {
          this.camera.smoothZoom(1.9, x, y);
          this.wake();
        },
        hover: (x, y) => this.hover(this.zoneAt(x, y)),
        leave: () => this.hover(null),
      }),
    );
    this.resize();
  }

  destroy(): void {
    this.dead = true;
    this.director.stop();
    this.settle();
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.cleanups.forEach(fn => fn());
    this.layers.forEach(l => {
      // Frees the bitmap at once instead of waiting for collection.
      l.canvas.width = l.canvas.height = 0;
      l.canvas.remove();
    });
    this.backdrop.destroy();
  }

  // ---- state ----

  setState(next: GameState): void {
    if (next === this.scene.state) return;
    this.scene.setState(next);
    this.backdrop.refresh(this.scene, true);
    this.touch();
  }

  setMarks(patch: Partial<MarkState>): void {
    Object.assign(this.marks, patch);
    this.liveDirty = true;
    this.wake();
  }

  hover(id: string | null): void {
    if (id === this.marks.hovered) return;
    this.setMarks({ hovered: id });
    this.cb.onHover(id);
  }

  private zoneAt(x: number, y: number): string | null {
    return this.scene.board.zoneAt(this.camera.toWorld({ x, y }));
  }

  private touch(): void {
    this.staticDirty = true;
    this.liveDirty = true;
    this.wake();
  }

  ownersChanged(): void {
    this.touch();
    this.cb.onOwners();
  }

  /** Moves the pictures that are scaled by the page rather than redrawn. */
  private place(): void {
    const cam = this.camera;
    this.backdrop.place(cam);
    // Between redraws the drawn layers follow the camera as they are.
    const d = this.drawn;
    const k = cam.z / d.z;
    const same = k === 1 && d.x === cam.x && d.y === cam.y;
    const css = same ? '' : `translate(${(1 - k) * cam.w / 2 + (d.x - cam.x) * cam.z}px, ${(1 - k) * cam.h / 2 + (d.y - cam.y) * cam.z}px) scale(${k})`;
    [this.base, this.names, this.live].forEach(l => {
      l.canvas.style.transform = css;
    });
  }

  // ---- camera ----

  private resize(): void {
    const w = Math.max(1, this.root.clientWidth);
    const h = Math.max(1, this.root.clientHeight);
    this.dpr = clamp(window.devicePixelRatio || 1, 1, 2);
    this.fxBox = '';
    this.layers.forEach(l => {
      if (l === this.fx) return;
      // Scenery is soft and blocky, so it does not need the extra pixels.
      const scale = l === this.live ? 1 : this.dpr;
      l.canvas.width = Math.round(w * scale);
      l.canvas.height = Math.round(h * scale);
    });
    this.camera.resize(w, h);
    this.touch();
    // Draw now: setting the size cleared the canvases.
    if (!document.hidden) this.render(performance.now(), 0);
  }

  get instant(): boolean {
    return this.dead || document.hidden || getSettings().speed === 'instant';
  }

  speed(): number {
    return getSettings().speed === 'fast' ? 0.5 : 1;
  }

  glide(to: View, ms: number): Promise<void> {
    const cut = this.instant || getSettings().reducedMotion;
    const done = this.camera.glide(to, cut ? 0 : ms, performance.now());
    this.touch();
    return done;
  }

  focusZone(id: string, zoom?: number, ms = GLIDE_MS): Promise<void> {
    const geo = this.scene.board.get(id);
    if (!geo) return Promise.resolve();
    return this.glide({ ...geo.c, z: zoom ?? Math.max(this.camera.z, this.camera.fitZoom * 1.6) }, ms * this.speed());
  }

  resetCamera(ms = GLIDE_MS): Promise<void> {
    return this.glide({ x: 0, y: 0, z: this.camera.fitZoom }, ms * this.speed());
  }

  zoomBy(factor: number): void {
    if (this.director.busy) return;
    this.camera.smoothZoom(factor, this.camera.w / 2, this.camera.h / 2);
    this.wake();
  }

  /** Pans just enough to bring a zone on screen, for keyboard use. */
  reveal(id: string): void {
    const geo = this.scene.board.get(id);
    if (!geo || this.director.busy) return;
    const p = this.camera.toScreen(geo.c);
    const m = 70 * this.camera.z;
    if (p.x > m && p.y > m && p.x < this.camera.w - m && p.y < this.camera.h - m) return;
    void this.glide({ ...geo.c, z: this.camera.z }, 260);
  }

  // ---- effects ----

  /** Runs one effect. In a turn the caller decides when the zone is released. */
  playEffect(effect: RichEffect, scale = this.speed(), keep = false): Promise<void> {
    const fx = this.instant ? null : createFx(effect, this.scene);
    if (!fx) return Promise.resolve();
    const still = getSettings().reducedMotion;
    return new Promise(resolve => {
      const run: Running = {
        fx,
        start: performance.now(),
        ms: still ? 900 * scale : fx.ms * scale,
        zoneIds: 'zoneId' in effect && (effect.kind === 'claim' || effect.kind === 'capture') ? [effect.zoneId] : [],
        flipped: false,
        end: () => {
          if (!this.running.delete(run)) return;
          if (!run.flipped) fx.flip?.();
          if (!keep) run.zoneIds.forEach(z => this.scene.owners.delete(z));
          if (run.zoneIds.length > 0) this.ownersChanged();
          resolve();
        },
      };
      this.running.add(run);
      fx.begin?.();
      if (fx.begin) this.ownersChanged();
      this.wake();
    });
  }

  /** Ends every effect and camera move now, in its final state. */
  settle(): void {
    [...this.running].forEach(r => r.end());
    this.camera.finish();
    this.setShake(0);
  }

  private flash = (key: string, now: number): boolean => {
    const s = getSettings();
    if (!s.flashes || s.reducedMotion) return false;
    const began = this.flashes.get(key);
    if (began !== undefined && now - began < FLASH_GAP_MS) return true;
    if (began !== undefined || now - this.lastFlash < FLASH_GAP_MS) return false;
    this.lastFlash = now;
    this.flashes.set(key, now);
    return true;
  };

  private setShake(px: number): void {
    const s = getSettings();
    const v = s.shake && !s.reducedMotion ? px : 0;
    if (v === 0 && this.shakeNow === 0) return;
    this.shakeNow = v;
    const a = performance.now() / 17;
    this.stage.style.transform = v > 0 ? `translate(${Math.sin(a * 1.9) * v}px, ${Math.cos(a * 2.3) * v}px)` : '';
  }

  // ---- turn playback ----

  playTurn(events: GameEvt[], signal: AbortSignal): Promise<void> {
    return this.director.play(events, signal);
  }

  // ---- loop ----

  /** The tab was hidden: finish what was going on, so that nobody waits for it. */
  private sleep(): void {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.settle();
  }

  private wake(): void {
    if (this.frame || this.dead || document.hidden) return;
    this.last = performance.now();
    this.frame = requestAnimationFrame(this.tick);
  }

  private tick = (): void => {
    this.frame = 0;
    if (this.dead) return;
    const now = performance.now();
    const dt = now - this.last;
    if (dt > 0) this.pace += (Math.min(dt, 200) - this.pace) * 0.12;
    this.render(now, Math.min(60, dt));
    this.last = now;
    const resting = getSettings().reducedMotion && this.running.size === 0
      && !this.staticDirty && !this.liveDirty && !this.camera.busy && !this.backdrop.painting;
    if (!resting && !document.hidden) this.frame = requestAnimationFrame(this.tick);
  };

  private render(now: number, dt: number): void {
    const s = getSettings();
    const cam = this.camera;
    cam.update(now, dt);
    const moved = cam.x !== this.seen.x || cam.y !== this.seen.y || cam.z !== this.seen.z;
    this.seen = { x: cam.x, y: cam.y, z: cam.z };

    if (this.backdrop.painting && this.backdrop.paint(6)) this.place();

    // While the camera moves on a slow machine, the last picture is shifted and scaled instead of redrawn.
    const slow = this.pace > 22;
    const stale = this.drawn.z !== cam.z || this.drawn.x !== cam.x || this.drawn.y !== cam.y;
    const redraw = this.staticDirty || (stale && (!moved || now - this.drawnAt > (slow ? 260 : 0)));
    if (redraw) {
      this.staticDirty = false;
      this.drawn = { x: cam.x, y: cam.y, z: cam.z };
      this.drawnAt = now;
      drawStatic(this.base, this.scene, cam, this.dpr);
      drawLabels(this.names, this.scene, cam, this.dpr);
      this.place();
    } else if (moved) this.place();
    if (redraw || (this.liveDirty && !stale) || (!stale && !s.reducedMotion && now - this.lastLive >= (slow ? AMBIENT_MS * 2.5 : AMBIENT_MS))) {
      this.liveDirty = false;
      this.lastLive = now;
      this.ambient.draw(this.live, cam, 1, now, s.reducedMotion);
      drawMarks(this.live, this.scene, cam, 1, now, s.reducedMotion, this.marks);
    }
    this.renderEffects(now);
  }

  /** Keeps the effect canvas just large enough for what is playing. Returns its corner on screen. */
  private fitEffects(): { x: number; y: number } {
    const cam = this.camera;
    const m = 230 * cam.z;
    const pts = [...this.running].flatMap(r => r.fx.area).map(p => cam.toScreen(p));
    const step = 64;
    const snap = (v: number, max: number, up: boolean): number =>
      clamp((up ? Math.ceil(v / step) : Math.floor(v / step)) * step, 0, max);
    const x = snap(Math.min(...pts.map(p => p.x)) - m, cam.w, false);
    const y = snap(Math.min(...pts.map(p => p.y)) - m, cam.h, false);
    const w = Math.max(1, snap(Math.max(...pts.map(p => p.x)) + m, cam.w, true) - x);
    const h = Math.max(1, snap(Math.max(...pts.map(p => p.y)) + m, cam.h, true) - y);
    const { canvas } = this.fx;
    const box = `${x},${y},${w},${h}`;
    if (box !== this.fxBox) {
      this.fxBox = box;
      canvas.width = Math.round(w * this.dpr);
      canvas.height = Math.round(h * this.dpr);
      Object.assign(canvas.style, { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px` });
    } else {
      this.fx.setTransform(1, 0, 0, 1, 0, 0);
      this.fx.clearRect(0, 0, canvas.width, canvas.height);
    }
    return { x, y };
  }

  private renderEffects(now: number): void {
    const ctx = this.fx;
    if (this.running.size === 0) {
      if (ctx.canvas.style.display !== 'none') {
        ctx.canvas.style.display = 'none';
        this.setShake(0);
        this.flashes.clear();
      }
      return;
    }
    ctx.canvas.style.display = '';
    const box = this.fitEffects();
    const still = getSettings().reducedMotion;
    let shake = 0;
    [...this.running].forEach(r => {
      const ms = now - r.start;
      const t = clamp(ms / r.ms, 0, 1);
      const at = still ? r.fx.stillAt : t;
      if (!r.flipped && r.fx.flip && at >= (r.fx.flipAt ?? 1)) {
        r.flipped = true;
        r.fx.flip();
        this.ownersChanged();
      }
      ctx.save();
      worldTransform(ctx, this.camera, this.dpr, box);
      r.fx.draw(ctx, at, {
        px: 1 / this.camera.z,
        ms,
        still,
        flash: key => this.flash(`${r.start}:${r.zoneIds}:${key}`, now),
        shake: v => {
          shake = Math.max(shake, v);
        },
      });
      ctx.restore();
      if (t >= 1) r.end();
    });
    this.setShake(shake);
  }
}
