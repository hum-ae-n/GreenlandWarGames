import type { GameState } from '../../types/game';
import type { GameEvt } from '../../game/events';
import { playEventSound } from '../../audio/eventSounds';
import { getSettings, subscribeSettings } from '../settings/settingsStore';
import { Ambient } from './ambient';
import { Backdrop } from './backdrop';
import { BoardPicture } from './boardPicture';
import { Camera, NO_PADS, affordable } from './camera';
import type { Pads, View } from './camera';
import { createFx } from './effects';
import type { Fx, RichEffect } from './effects';
import { FlashLimit } from './fxKit';
import { Board } from './geometry';
import { attachInput, moveByKey } from './input';
import { drawLabels, isBusy } from './labels';
import { loadLook } from './looks';
import { NO_MARKS, drawMarks } from './marks';
import type { MarkState } from './marks';
import { Director } from './director';
import { setFilm } from './film';
import { Scene } from './scene';
import { drawStatic, worldTransform } from './staticLayer';
import { GLIDE_MS } from './timing';
import type { MapStyleId } from './styles';
import type { PlayTurnOptions } from './types';
import { SHOW_ALL } from './types';
import type { Shown } from './types';
import { clamp, makeCanvas } from './util';

interface Running {
  fx: Fx;
  /** Film time at which it began, and the real time. */
  start: number;
  realStart: number;
  ms: number;
  zoneIds: string[];
  flipped: boolean;
  end: () => void;
}

export interface PictureParts {
  scene: Scene;
  camera: Camera;
  backdrop: Backdrop;
  ambient: Ambient;
  marks: MarkState;
  /** Time of the scenery on screen. */
  now: number;
  still: boolean;
  /** The effect canvas while something plays on it. */
  effects: HTMLCanvasElement | null;
}

export interface EngineCallbacks {
  onTap(zoneId: string | null): void;
  onHover(zoneId: string | null): void;
  /** The owners on display changed without a new game state. */
  onOwners(): void;
  onPlaying(playing: boolean): void;
}

/** Quiet scenery runs at half rate; camera moves and effects get every frame. */
const AMBIENT_MS = 32;
/** On a slow machine: how long the camera must rest before the picture is drawn anew, and the least time between redraws on the way. */
const SETTLE_MS = 130;
const REDRAW_MS = 900;
/** The same on a flight that zooms out: the last picture is soon too small for it. */
const REDRAW_ZOOM_MS = 200;
/** Half the size of the board in world units. */
const BOARD_X = 560;
const BOARD_Y = 530;
/** A board at rest for this long gets its picture for the next flight. */
const READY_MS = 250;
/** Pictures over the whole map are drawn at this share of the size and scaled up. */
const WIDE_SCALE = 0.4;
/** A sheet takes the lower part of a phone, and the map moves over in this long. */
const PEEK_MS = 240;
/** From this size on the whole board can still be read in what a sheet leaves. */
const PEEK_WHOLE = 0.3;
/** Room between a control and the board. */
const CLEAR = 4;

/** A view to come back to. The zoom is a share of the one that fits the map, which changes with its size. */
interface Kept {
  x: number;
  y: number;
  share: number;
  fitted: boolean;
}

interface Peek {
  zoneId: string | null;
  back: Kept;
  /** Somebody asked for another place while the sheet was up. It wins over `back`. */
  then: { zoneId: string | null; zoom?: number } | null;
}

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
  /** Everything in one picture, for camera moves on a slow machine: blending five of them takes most of a frame there. */
  private flat: CanvasRenderingContext2D;
  /** View the flat picture was made at. Null while it is not in use. */
  private flatView: View | null = null;
  /** Time since the camera last moved. A long frame counts only a little, or it would pass for a rest. */
  private rested = 1000;
  private fxBox = '';
  /** What photo mode shows. Null outside it. */
  private photo: Shown | null = null;
  /** While a sheet covers the lower part of the map. */
  private peeking: Peek | null = null;
  /** How far something that is not part of the map lies over its upper edge, such as the goals of a phone. */
  private cover = 0;
  /** The camera to go back to after photo mode. The zoom is a share of the one that fits the map. */
  private beforePhoto: View | null = null;
  private marks: MarkState = NO_MARKS;
  private running = new Set<Running>();
  private timers = new Set<{ at: number; done: () => void }>();
  /** Film time: runs with the clock, faster on request. Effects, glides and waits all use it. */
  private time = 0;
  private hurry = 1;
  private namesDirty = false;
  /** The zones as they were painted last, for camera moves. */
  private board = new BoardPicture();
  /** What is on show was drawn on the move and is not sharp. */
  private rough = false;
  private director: Director;
  private flashes = new FlashLimit();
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
    this.scene.busy = isBusy(this.scene);
    this.ambient.quiet = this.scene.unopened;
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
    const flat = makeCanvas(1, 1);
    flat.className = 'living-map__flat';
    flat.setAttribute('aria-hidden', 'true');
    stage.insertBefore(flat, this.fx.canvas);
    this.flat = flat.getContext('2d', { alpha: false })!;
    this.director = new Director(this, {
      onFilm: setFilm,
      onPlaying: cb.onPlaying,
      onCue: evt => playEventSound(evt, this.scene.state.playerFaction),
    });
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
        this.dress();
        this.liveDirty = true;
        this.wake();
      }),
      attachInput(root, {
        camera: this.camera,
        locked: () => this.director.busy,
        moved: () => this.wake(),
        tap: (x, y) => {
          if (!this.photo) cb.onTap(this.zoneAt(x, y));
        },
        doubleTap: (x, y) => {
          this.camera.smoothZoom(1.9, x, y);
          this.wake();
        },
        hover: (x, y) => this.hover(this.zoneAt(x, y)),
        leave: () => this.hover(null),
      }),
    );
    this.resize();
    this.dress();
  }

  /** The look asked for last. */
  private wanted: MapStyleId = 'usual';

  /** Paints the board in the look that the settings ask for. */
  private dress(): void {
    const id = getSettings().mapStyle;
    if (id === this.wanted) return;
    this.wanted = id;
    void loadLook(id).then(look => {
      // Another choice may have come in between.
      if (this.dead || id !== this.wanted || look === this.scene.look) return;
      this.scene.look = look;
      this.backdrop.refresh(this.scene, false);
      this.place();
      this.root.style.setProperty('--map-glass', look.css ?? null);
      this.root.style.setProperty('--map-deep', look.css ? look.deep : null);
      this.root.dataset.look = look.id;
      this.touch();
    });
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
    this.flat.canvas.width = this.flat.canvas.height = 0;
    this.flat.canvas.remove();
    this.backdrop.destroy();
    this.board.clear();
  }

  // ---- state ----

  setState(next: GameState): void {
    if (next === this.scene.state) return;
    this.scene.setState(next);
    this.scene.busy = isBusy(this.scene);
    this.backdrop.refresh(this.scene, true);
    this.ambient.schedule(this.scene);
    this.touch();
  }

  setMarks(patch: Partial<MarkState>): void {
    const next = this.marks.next[0];
    this.namesDirty = true;
    this.marks = { ...this.marks, ...patch };
    this.liveDirty = true;
    this.wake();
    if (this.peeking && !this.peeking.zoneId && this.marks.next[0] !== next) void this.aimPeek();
  }

  hover(id: string | null): void {
    if (id === this.marks.hovered || (id && this.photo)) return;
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

  /** Where a picture made at `d` belongs now, as an offset and a scale. */
  private follow(d: View): { x: number; y: number; k: number } {
    const cam = this.camera;
    const k = cam.z / d.z;
    return { x: (1 - k) * cam.w / 2 + (d.x - cam.x) * cam.z, y: (1 - k) * cam.h / 2 + (d.y - cam.y) * cam.z, k };
  }

  /** Moves the pictures that are scaled by the page rather than redrawn. */
  private place(): void {
    if (this.flatView) {
      const { x, y, k } = this.follow(this.flatView);
      const m = this.flatMargin;
      this.flat.canvas.style.transform = `translate(${x - m.x * k}px, ${y - m.y * k}px) scale(${k / this.flatScale})`;
      return;
    }
    this.backdrop.place(this.camera);
    // Between redraws the drawn layers follow the camera as they are.
    const { x, y, k } = this.follow(this.drawn);
    const css = k === 1 && x === 0 && y === 0 ? '' : `translate(${x}px, ${y}px) scale(${k})`;
    [this.base, this.names, this.live].forEach(l => {
      l.canvas.style.transform = css;
    });
  }

  private get flatScale(): number {
    return Math.min(1.25, this.dpr);
  }

  private get flatMargin(): { x: number; y: number } {
    return { x: Math.round(this.camera.w * 0.2), y: Math.round(this.camera.h * 0.2) };
  }

  /** The flat picture no longer reaches every edge of the screen. */
  private get flatShort(): boolean {
    if (!this.flatView) return true;
    const { w, h } = this.camera;
    const { x, y, k } = this.follow(this.flatView);
    const m = this.flatMargin;
    return x - m.x * k > 0 || y - m.y * k > 0 || x + (w + m.x) * k < w || y + (h + m.y) * k < h;
  }

  /** Puts everything into one picture. */
  private flatten(): void {
    const cam = this.camera;
    const m = this.flatMargin;
    const scale = this.flatScale;
    const { canvas } = this.flat;
    const w = Math.round((cam.w + m.x * 2) * scale);
    const h = Math.round((cam.h + m.y * 2) * scale);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    this.flat.setTransform(scale, 0, 0, scale, 0, 0);
    this.flat.fillStyle = this.scene.look.deep;
    this.flat.fillRect(0, 0, w, h);
    const corner = { x: -m.x, y: -m.y };
    this.backdrop.drawGround(this.flat, cam, corner);
    this.backdrop.drawSky(this.flat, cam, corner);
    const { x, y, k } = this.follow(this.drawn);
    [this.base, this.live, this.names].forEach(l => {
      this.flat.imageSmoothingEnabled = l !== this.live;
      this.flat.drawImage(l.canvas, m.x + x, m.y + y, cam.w * k, cam.h * k);
    });
    this.flatView = { x: cam.x, y: cam.y, z: cam.z };
    this.stage.classList.add('is-flat');
  }

  private unflatten(): void {
    if (!this.flatView) return;
    this.flatView = null;
    this.stage.classList.remove('is-flat');
  }

  // ---- camera ----

  /** What the controls over the map take from its edges. Only small screens have to give way to them. */
  private pads(w: number, h: number): Pads {
    if (this.peeking || this.root.classList.contains('is-photo') || !window.matchMedia('(max-width: 767px), (max-height: 500px)').matches) {
      return NO_PADS;
    }
    const want = { ...NO_PADS, top: this.cover };
    const buttons = this.root.querySelector<HTMLElement>('.living-map__zoom');
    if (buttons && buttons.offsetWidth > 0) {
      // In a row they take the lower edge, in a column the right one.
      if (buttons.offsetWidth > buttons.offsetHeight) want.bottom = h - buttons.offsetTop + CLEAR;
      else want.right = w - buttons.offsetLeft + CLEAR;
    }
    return affordable(w, h, want);
  }

  /** What lies over the map from outside, so that the board is framed clear of it. */
  setCover(top: number): void {
    if (Math.abs(top - this.cover) < 1) return;
    this.cover = top;
    this.resize();
  }

  /**
   * A sheet is about to take the lower part of the map, or has just done so: the call comes when the map has its new size
   * in the page. What is left shows the zone that matters. Null gives the whole map back, and the view it had.
   */
  peek(on: { zoneId: string | null } | null, ms = PEEK_MS): void {
    if (on) {
      const cam = this.camera;
      this.peeking = this.peeking
        ? { ...this.peeking, zoneId: on.zoneId, then: null }
        : { zoneId: on.zoneId, then: null, back: { x: cam.x, y: cam.y, share: cam.z / cam.fitZoom, fitted: cam.isFitted } };
      this.resize(true);
      void this.aimPeek();
      return;
    }
    const peek = this.peeking;
    if (!peek) return;
    this.peeking = null;
    this.resize(true);
    const { camera: cam } = this;
    const { back, then } = peek;
    const home = cam.home;
    if (!then) void this.glide(back.fitted ? home : { x: back.x, y: back.y, z: back.share * cam.fitZoom }, ms);
    else if (then.zoneId) void this.focusZone(then.zoneId, then.zoom ?? cam.fitZoom * Math.max(1.6, back.share), ms);
    else void this.glide(home, ms);
  }

  /** The zone that a sheet leaves in view: the one asked for, else the next step, else the one the map was looking at. */
  private aimPeek(): Promise<void> {
    const peek = this.peeking;
    if (!peek) return Promise.resolve();
    const cam = this.camera;
    if (cam.fitZoom >= PEEK_WHOLE) return this.glide(cam.home, PEEK_MS);
    const { board } = this.scene;
    const seen = (p: { x: number; y: number }): number => Math.hypot(p.x - peek.back.x, p.y - peek.back.y);
    const geo = board.get(peek.zoneId) ?? board.get(this.marks.next[0])
      ?? [...board.zones].sort((a, b) => seen(a.c) - seen(b.c))[0];
    if (!geo) return Promise.resolve();
    // The arrow of the next step stands above its zone, so the middle of the picture is a little above the zone's.
    return this.glide(cam.aim({ x: geo.c.x, y: geo.c.y - 19 }, clamp(cam.h / 235, 0.34, 0.62)), PEEK_MS);
  }

  private resize(anchor = false): void {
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
    this.camera.resize(w, h, this.pads(w, h), anchor);
    this.touch();
    // Draw now: setting the size cleared the canvases.
    if (!document.hidden) this.render(performance.now(), 0);
  }

  get instant(): boolean {
    return this.dead || document.hidden || getSettings().speed === 'instant';
  }

  get still(): boolean {
    return getSettings().reducedMotion;
  }

  setRate(rate: number): void {
    this.hurry = rate;
  }

  /** Waits for film time to pass. Without a running loop nothing would ever wake it, so it returns at once then. */
  after(ms: number, signal: AbortSignal): Promise<void> {
    if (ms <= 0 || signal.aborted || this.instant) return Promise.resolve();
    return new Promise(resolve => {
      const timer = {
        at: this.time + ms,
        done: () => {
          if (!this.timers.delete(timer)) return;
          signal.removeEventListener('abort', timer.done);
          resolve();
        },
      };
      this.timers.add(timer);
      signal.addEventListener('abort', timer.done);
      this.wake();
    });
  }

  glide(to: View, ms: number): Promise<void> {
    const cut = this.instant || getSettings().reducedMotion;
    const done = this.camera.glide(to, cut ? 0 : ms, this.time);
    // The zones are the same as before, so they are not painted for this: a cut shows in the next frame by itself.
    this.liveDirty = true;
    this.wake();
    return done;
  }

  focusZone(id: string, zoom?: number, ms = GLIDE_MS): Promise<void> {
    const geo = this.scene.board.get(id);
    if (!geo) return Promise.resolve();
    // With a sheet up, the place is remembered for when the map has its room back.
    if (this.peeking) this.peeking.then = { zoneId: id, zoom };
    return this.glide(this.camera.aim(geo.c, zoom ?? Math.max(this.camera.z, this.camera.fitZoom * 1.6)), ms);
  }

  resetCamera(ms = GLIDE_MS): Promise<void> {
    if (this.peeking) this.peeking.then = { zoneId: null };
    return this.glide(this.camera.home, ms);
  }

  /** Middle of a zone in page pixels, or null when it is off screen. */
  screenOf(id: string): { x: number; y: number } | null {
    const geo = this.scene.board.get(id);
    if (!geo) return null;
    const p = this.camera.toScreen(geo.c);
    if (p.x < 0 || p.y < 0 || p.x > this.camera.w || p.y > this.camera.h) return null;
    const box = this.root.getBoundingClientRect();
    return { x: box.left + p.x, y: box.top + p.y };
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

  // ---- photo mode ----

  get photoReady(): boolean {
    return !this.dead && !this.director.busy && !this.scene.veiled;
  }

  /** Starts photo mode or changes what it shows. Null ends it and puts the camera back. */
  setPhoto(show: Shown | null): void {
    const { camera: cam } = this;
    if (show && !this.photo) {
      this.hover(null);
      this.beforePhoto = { x: cam.x, y: cam.y, z: cam.z / cam.fitZoom };
      this.resize();
      // The whole map, clear of the line at the bottom of the picture.
      if (cam.isFitted) cam.set({ x: 0, y: 14 / cam.z, z: cam.fitZoom * 0.94 });
    }
    this.photo = show;
    if (!show && this.beforePhoto) {
      const { x, y, z } = this.beforePhoto;
      this.beforePhoto = null;
      cam.stop();
      // The map has its old size again.
      this.resize();
      cam.set({ x, y, z: z * cam.fitZoom });
    }
    this.touch();
  }

  moveByKey(key: string): boolean {
    if (!moveByKey(this.camera, key)) return false;
    this.wake();
    return true;
  }

  /** Everything a picture of the map is made of, as it stands now. */
  get parts(): PictureParts {
    const { scene, camera, backdrop, ambient } = this;
    return {
      scene, camera, backdrop, ambient, marks: this.shownMarks, now: this.lastLive, still: this.still,
      effects: this.running.size > 0 ? this.fx.canvas : null,
    };
  }

  // ---- effects ----

  /** Runs one effect. In a turn the caller decides when the zone is released. */
  playEffect(effect: RichEffect, scale = 1, keep = false): Promise<void> {
    const fx = this.instant ? null : createFx(effect, this.scene);
    if (!fx) return Promise.resolve();
    const still = getSettings().reducedMotion;
    return new Promise(resolve => {
      const run: Running = {
        fx,
        start: this.time,
        realStart: performance.now(),
        ms: still && !keep ? 900 : fx.ms * scale,
        zoneIds: 'zoneId' in effect && (effect.kind === 'claim' || effect.kind === 'capture' || effect.kind === 'vote') ? [effect.zoneId] : [],
        flipped: false,
        end: () => {
          if (!this.running.delete(run)) return;
          const turned = !run.flipped && fx.flip !== undefined;
          if (turned) fx.flip!();
          if (!keep) run.zoneIds.forEach(z => this.scene.owners.delete(z));
          if (turned || run.zoneIds.length > 0) this.ownersChanged();
          resolve();
        },
      };
      this.running.add(run);
      fx.begin?.();
      if (fx.begin) this.ownersChanged();
      this.wake();
    });
  }

  /** Ends every effect now, in its final state, and stops the camera where it is. */
  land(): void {
    [...this.running].forEach(r => r.end());
    this.camera.stop();
    this.setShake(0);
  }

  /** Ends every effect, camera move and wait now, in its final state. */
  private settle(): void {
    this.camera.finish();
    this.land();
    [...this.timers].forEach(t => t.done());
  }

  private setShake(px: number): void {
    const s = getSettings();
    const v = s.shake && !s.reducedMotion ? px : 0;
    if (v === 0 && this.shakeNow === 0) return;
    this.shakeNow = v;
    const a = performance.now() / 17;
    this.stage.style.transform = v > 0 ? `translate(${Math.sin(a * 1.9) * v}px, ${Math.cos(a * 2.3) * v}px)` : '';
  }

  // ---- turn playback ----

  playTurn(events: GameEvt[], signal: AbortSignal, { what, state }: PlayTurnOptions = {}): Promise<void> {
    // The new state may come here before it comes through the props. The old one is what the film begins with.
    if (state) this.setState(state);
    // The film of an attack stops short of the result, and so must the map around it.
    if (what === 'order') this.veil(this.scene.state);
    return this.director.play(events, signal, what, this.scene.before);
  }

  veil(state: GameState): void {
    this.setState(state);
    this.scene.veil();
    this.ownersChanged();
  }

  unveil(events: GameEvt[] = []): void {
    if (!this.scene.veiled) return;
    this.scene.unveil();
    events.forEach(e => {
      if (e.kind !== 'capture' || e.data.peaceful || !e.zoneId || e.actor === 'world') return;
      void this.playEffect({
        kind: 'capture', zoneId: e.zoneId, faction: e.actor, previousOwner: e.data.previousOwner, fromZoneId: e.data.fromZoneId,
      });
    });
    this.ownersChanged();
  }

  /** Nothing is marked while a film plays or a result is still to come. */
  private get shownMarks(): MarkState {
    // A picture shows the board. What answers the pointer or invites an order belongs to the interface.
    if (this.photo) return this.photo.marks ? { ...this.marks, selected: null, hovered: null, targets: [], claimable: [], next: [] } : NO_MARKS;
    return this.director.busy || this.scene.veiled ? NO_MARKS : this.marks;
  }

  nextBeat(): void {
    this.director.next();
  }

  setFast(fast: boolean): void {
    this.director.setFast(fast);
  }

  // ---- loop ----

  /** The tab was hidden: finish what was going on, so that nobody waits for it. */
  private sleep(): void {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.director.stop();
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
    this.time += dt * this.hurry * (getSettings().speed === 'fast' ? 2 : 1);
    [...this.timers].filter(t => t.at <= this.time).forEach(t => t.done());
    if (dt > 0) this.pace += (Math.min(dt, 200) - this.pace) * 0.12;
    this.render(now, Math.min(60, dt));
    this.last = now;
    const resting = getSettings().reducedMotion && this.running.size === 0 && this.timers.size === 0
      && !this.staticDirty && !this.liveDirty && !this.rough && !this.camera.busy && !this.backdrop.painting;
    if (!resting && !document.hidden) this.frame = requestAnimationFrame(this.tick);
  };

  private render(now: number, dt: number): void {
    const s = getSettings();
    const cam = this.camera;
    cam.update(this.time, dt);
    const moved = cam.x !== this.seen.x || cam.y !== this.seen.y || cam.z !== this.seen.z;
    this.seen = { x: cam.x, y: cam.y, z: cam.z };

    if (this.backdrop.painting && this.backdrop.paint(6)) this.place();

    // While the camera moves on a slow machine, the last picture is shifted and scaled instead of redrawn.
    const slow = this.pace > 22;
    this.rested = moved ? 0 : this.rested + Math.min(dt, 45);
    // A drag pauses between two pointer events; that is not its end.
    const moving = moved || (slow && (this.rested < SETTLE_MS || this.root.classList.contains('is-dragging')));
    const stale = this.drawn.z !== cam.z || this.drawn.x !== cam.x || this.drawn.y !== cam.y;
    const redraw = this.staticDirty || (this.rough && !moving)
      || (stale && (!moving || (moved && (slow ? now - this.drawnAt > (cam.z < this.drawn.z * 0.98 ? REDRAW_ZOOM_MS : REDRAW_MS) && this.farOff : true))));
    if (redraw) {
      if (this.staticDirty) this.board.forget();
      this.staticDirty = false;
      this.namesDirty = false;
      this.drawn = { x: cam.x, y: cam.y, z: cam.z };
      this.rough = moved;
      const show = this.photo ?? SHOW_ALL;
      if (moved) this.board.draw(this.base, this.scene, cam, this.dpr, show);
      else drawStatic(this.base, this.scene, cam, this.dpr, show);
      this.drawNames();
      this.drawnAt = performance.now();
      // Where the camera stands, for the checks in a browser: a zone's place on screen follows from it.
      this.root.dataset.view = `${Math.round(cam.x)},${Math.round(cam.y)},${cam.z.toFixed(4)}`;
    } else if (this.namesDirty && !stale) {
      this.namesDirty = false;
      this.drawNames();
    } else if (!slow && !stale && this.rested > READY_MS && this.running.size === 0) this.board.prepare(this.scene, cam, this.dpr, this.photo ?? SHOW_ALL);
    const live = redraw || (this.liveDirty && !stale)
      || (!stale && !s.reducedMotion && now - this.lastLive >= (slow ? AMBIENT_MS * 2.5 : AMBIENT_MS));
    if (live) {
      this.liveDirty = false;
      this.lastLive = now;
      this.ambient.draw(this.live, cam, 1, now, s.reducedMotion);
      drawMarks(this.live, this.scene, cam, 1, now, s.reducedMotion, this.shownMarks);
    }

    const flat = slow && moving && !this.backdrop.changing;
    if (!flat && this.flatView) {
      this.unflatten();
      this.place();
    } else if (flat && (redraw || live || this.flatShort)) this.flatten();
    if (moved || redraw || flat) this.place();
    this.renderEffects(now);
  }

  /** The drawn zones have been shifted or scaled so far that part of the board is missing, or that it is a blur. */
  private get farOff(): boolean {
    const { x, y, k } = this.follow(this.drawn);
    const { w, h } = this.camera;
    if (k > 1.6 || k < 0.62) return true;
    // What of the board is on screen, against what the picture covers. A drag is patient, or it would redraw all the time.
    const spare = k < 0.98 ? 0.12 : 0.42;
    const a = this.camera.toScreen({ x: -BOARD_X, y: -BOARD_Y });
    const b = this.camera.toScreen({ x: BOARD_X, y: BOARD_Y });
    return x > Math.max(0, a.x) + w * spare || y > Math.max(0, a.y) + h * spare
      || x + w * k < Math.min(w, b.x) - w * spare || y + h * k < Math.min(h, b.y) - h * spare;
  }

  private drawNames(): void {
    drawLabels(this.names, this.scene, this.camera, this.dpr, this.shownMarks, this.photo ?? SHOW_ALL, this.rough);
  }

  /** Keeps the effect canvas just large enough for what is playing. Returns its corner on screen and its scale. */
  private fitEffects(): { x: number; y: number; scale: number } {
    const cam = this.camera;
    const m = 230 * cam.z;
    const wide = [...this.running].some(r => r.fx.wide);
    const scale = wide ? WIDE_SCALE : this.dpr;
    const pts = wide ? [{ x: 0, y: 0 }, { x: cam.w, y: cam.h }] : [...this.running].flatMap(r => r.fx.area).map(p => cam.toScreen(p));
    const step = 64;
    const snap = (v: number, max: number, up: boolean): number =>
      clamp((up ? Math.ceil(v / step) : Math.floor(v / step)) * step, 0, max);
    const x = snap(Math.min(...pts.map(p => p.x)) - m, cam.w, false);
    const y = snap(Math.min(...pts.map(p => p.y)) - m, cam.h, false);
    const w = Math.max(1, snap(Math.max(...pts.map(p => p.x)) + m, cam.w, true) - x);
    const h = Math.max(1, snap(Math.max(...pts.map(p => p.y)) + m, cam.h, true) - y);
    const { canvas } = this.fx;
    const box = `${x},${y},${w},${h},${scale}`;
    if (box !== this.fxBox) {
      this.fxBox = box;
      canvas.width = Math.round(w * scale);
      canvas.height = Math.round(h * scale);
      Object.assign(canvas.style, { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px`, imageRendering: wide ? 'pixelated' : '' });
    } else {
      this.fx.setTransform(1, 0, 0, 1, 0, 0);
      this.fx.clearRect(0, 0, canvas.width, canvas.height);
    }
    return { x, y, scale };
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
      const t = clamp((this.time - r.start) / r.ms, 0, 1);
      const at = still ? r.fx.stillAt : t;
      if (!r.flipped && r.fx.flip && at >= (r.fx.flipAt ?? 1)) {
        r.flipped = true;
        r.fx.flip();
        this.ownersChanged();
      }
      ctx.save();
      worldTransform(ctx, this.camera, box.scale, box);
      r.fx.draw(ctx, at, {
        px: 1 / this.camera.z,
        ms: now - r.realStart,
        still,
        flash: key => this.flashes.ask(`${r.realStart}:${r.zoneIds}:${key}`, now),
        shake: v => {
          shake = Math.max(shake, v);
        },
        screen: () => {
          ctx.setTransform(box.scale, 0, 0, box.scale, 0, 0);
          return { w: this.camera.w, h: this.camera.h };
        },
      });
      ctx.restore();
      if (t >= 1) r.end();
    });
    this.setShake(shake);
  }
}
