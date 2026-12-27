import type { GameState } from '../../types/game';
import type { GameEvt } from '../../game/events';
import { playEventSound } from '../../audio/eventSounds';
import { getSettings, subscribeSettings } from '../settings/settingsStore';
import { Ambient } from './ambient';
import { Backdrop } from './backdrop';
import { BoardPicture } from './boardPicture';
import { Camera, NO_PADS, Visit, affordable, joined } from './camera';
import type { Kept, Pads, View } from './camera';
import { createFx } from './effects';
import type { Fx, RichEffect } from './effects';
import { FlashLimit } from './fxKit';
import { Board } from './geometry';
import { attachInput, moveByKey } from './input';
import { drawLabels, isBusy } from './labels';
import { prepareArt } from './landmarkArt';
import { loadLook } from './looks';
import { NO_MARKS, drawMarks } from './marks';
import type { MarkState } from './marks';
import { Director } from './director';
import { Shot, eyeFor, poseCss, project, shotAllowed, unproject } from './orbit';
import type { Pose } from './orbit';
import { setFilm } from './film';
import { Scene } from './scene';
import { ShotView } from './shotView';
import { drawStatic, worldTransform } from './staticLayer';
import { GLIDE_MS } from './timing';
import type { MapStyleId } from './styles';
import type { PlayTurnOptions } from './types';
import { SHOW_ALL } from './types';
import type { Shown } from './types';
import { clamp, makeCanvas, onPicturesLost, picturesNow, sizeCanvas, watchSize } from './util';
import type { Vec } from './util';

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
/** On a slow machine nobody watches the floes while something happens on the map. */
const AMBIENT_FILM_MS = 260;
/** Effects are pictures of a second or two. On a phone they do with fewer pixels than the names. */
const EFFECT_SCALE = 1.5;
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
/** The flight to a zone, and from one to the next: longer for a longer way. */
const VISIT_MS: [number, number] = [350, 450];
/** No frame takes a flight further than this. */
const FLIGHT_STEP_MS = 48;
/** A device that needs this long for a frame of the drone shot, on average, does without it. Twice, and it is not tried again. */
const SHOT_LIMIT_MS = 70;
const SHOT_FRAMES = 12;
/** The sheet of the drone shot is painted anew at rest when the map has grown by this much since. */
const SHEET_GROWN = 1.25;
/** A card that grows or shrinks by less than this, in pixels, does not move the picture. */
const SETTLED = 24;
/** From this size on the whole board can still be read in what a sheet leaves. */
const PEEK_WHOLE = 0.3;
/** The buttons of the map give way to an open card here. Pinching works all the same. */
const LOW_PHONE = '(max-width: 767px) and (min-height: 501px) and (max-height: 700px)';
/** Room between a control and the board. */
const CLEAR = 4;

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
  /** Everything that lies flat, the names and effects not included. The drone shot tilts it. */
  private plane = document.createElement('div');
  private shot = new Shot();
  private shotView: ShotView;
  /** The zone that was opened last and has yet to be circled. */
  private shotFor: string | null = null;
  /** The middle of the zone that the shot turns around, on the board. */
  private pivot: Vec = { x: 0, y: 0 };
  /** Frames of the running sweep and the time they took, and how many sweeps were too much for this device. */
  private strain = { frames: 0, ms: 0, given: 0 };
  /** The zones, or their names and marks, have changed since the sheet of the shot was painted. */
  private sheetStale = false;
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
  /** The zone that is open, and the way back from it. */
  private visit = new Visit(this.camera);
  /** A finger has stopped the flight. Nothing takes it up again before the next zone is chosen. */
  private halted = false;
  /** A flight to a zone that is about to be opened, and the view it began from. */
  private lead: { zoneId: string; from: Kept } | null = null;
  /** Where the flight back is going. Whoever opens a zone before it is there comes from that view, and not from half way. */
  private homing: Kept | null = null;
  /** On the way to a zone or back. A phone does not wait until it has been slow for a while to take the one picture for that. */
  private flight = false;
  private phone = false;
  /** What the controls take, without regard to what the whole board can afford. */
  private taken: Pads = NO_PADS;
  /** The view the buttons of the zones were placed for. */
  private buttonsAt = '';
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
  /** A redraw under the one picture, a layer in each frame. `view` is what they all show. */
  private staged: { step: number; rough: boolean; view: Camera } | null = null;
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
    this.plane.className = 'living-map__plane';
    stage.appendChild(this.plane);
    this.backdrop = new Backdrop(this.plane, this.ambient);
    [this.base, this.live, this.names, this.fx] = ['base', 'live', 'names', 'fx'].map(name => {
      const parent = name === 'base' || name === 'live' ? this.plane : stage;
      if (name === 'live') parent.appendChild(this.ambient.sky);
      const c = makeCanvas(1, 1, 'screen');
      c.className = `living-map__canvas living-map__canvas--${name}`;
      c.setAttribute('aria-hidden', 'true');
      parent.appendChild(c);
      const ctx = c.getContext('2d')!;
      this.layers.push(ctx);
      return ctx;
    });
    this.fx.canvas.style.display = 'none';
    const flat = makeCanvas(1, 1, 'screen', false);
    flat.className = 'living-map__flat';
    flat.setAttribute('aria-hidden', 'true');
    this.plane.appendChild(flat);
    this.shotView = new ShotView(stage, this.plane, this.fx.canvas);
    this.flat = flat.getContext('2d')!;
    this.director = new Director(this, {
      onFilm: setFilm,
      onPlaying: cb.onPlaying,
      onCue: evt => playEventSound(evt, this.scene.state.playerFaction),
    });
    Ambient.prepare();
    this.backdrop.refresh(this.scene, false);

    const visibility = (): void => (document.hidden ? this.sleep() : this.wake());
    document.addEventListener('visibilitychange', visibility);
    // A press anywhere ends the shot. One on the map itself is told by the map, see `touched`.
    const pressed = (e: Event): void => {
      if (!this.shot.playing || (e instanceof KeyboardEvent && e.repeat)) return;
      const { target } = e;
      if (e.type === 'pointerdown' && target instanceof Element && this.root.contains(target) && !target.closest('[data-map-ui]')) return;
      this.endShot();
    };
    const presses = ['pointerdown', 'keydown', 'wheel'] as const;
    presses.forEach(name => document.addEventListener(name, pressed, { capture: true, passive: true }));
    this.cleanups.push(
      () => presses.forEach(name => document.removeEventListener(name, pressed, true)),
      // Another size, or another number of device pixels to each of the page.
      watchSize(root, () => this.resize()),
      onPicturesLost([...this.layers, this.flat].map(l => l.canvas), () => this.repaint()),
      () => document.removeEventListener('visibilitychange', visibility),
      subscribeSettings(() => {
        this.dress();
        if (!this.shotWanted) this.dropShot();
        this.liveDirty = true;
        this.wake();
      }),
      attachInput(root, {
        camera: this.camera,
        locked: () => this.director.busy,
        touched: () => {
          this.camera.stop();
          this.halted = true;
          this.shotFor = null;
          // The picture stands still under the finger, so that a tap meets what the player saw.
          this.shot.hold(this.time);
        },
        released: () => {
          this.shot.release(this.time);
          this.wake();
        },
        moved: () => {
          // What photo mode does to the camera is undone when it closes.
          if (!this.photo) this.took();
          this.wake();
        },
        tap: (x, y) => {
          if (!this.photo) cb.onTap(this.zoneAt(x, y));
        },
        doubleTap: (x, y) => {
          // The first of the two taps has opened the zone, and the camera is on its way there. Twice is not twice as much.
          if (this.visit.held) {
            this.halted = false;
            this.aimVisit();
            return;
          }
          this.took();
          this.camera.smoothZoom(1.9, x, y);
          this.wake();
        },
        hover: (x, y) => this.hover(this.zoneAt(x, y)),
        leave: () => this.hover(null),
      }),
    );
    this.resize();
    this.dress();
    this.wantArt();
  }

  /** The pictures of the landmarks come late. The board and the legend are drawn again when they are here. */
  private wantArt(): void {
    const { turn, landmarks = [] } = this.scene.state;
    prepareArt(turn, landmarks.length > 0, () => { if (!this.dead) this.ownersChanged(); });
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
    this.shotView.close();
    this.plane.remove();
    this.board.clear();
  }

  // ---- state ----

  setState(next: GameState): void {
    if (next === this.scene.state) return;
    this.scene.setState(next);
    this.scene.busy = isBusy(this.scene);
    this.backdrop.refresh(this.scene, true);
    this.ambient.schedule(this.scene);
    this.wantArt();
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

  /** The browser may have thrown pictures away: everything is painted again, from the ground up. */
  private repaint(): void {
    if (this.dead) return;
    this.dropShot();
    const old = this.backdrop;
    this.backdrop = new Backdrop(this.plane, this.ambient);
    this.backdrop.refresh(this.scene, false);
    old.destroy();
    // The sky belongs to both of them, and the old one has taken it along.
    this.plane.insertBefore(this.ambient.sky, this.live.canvas);
    this.board.forget();
    this.unflatten();
    this.fxBox = '';
    this.lastLive = 0;
    this.place();
    this.touch();
    if (!document.hidden) this.render(performance.now(), 0, true);
  }

  hover(id: string | null): void {
    if (id === this.marks.hovered || (id && this.photo)) return;
    this.setMarks({ hovered: id });
    this.cb.onHover(id);
  }

  private zoneAt(x: number, y: number): string | null {
    return this.scene.board.zoneAt(this.camera.toWorld(this.shot.posed ? unproject({ x, y }, this.pose) : { x, y }));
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
    sizeCanvas(canvas, w, h);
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
  private controls(w: number, h: number): Pads {
    if (this.peeking || this.root.classList.contains('is-photo') || !window.matchMedia('(max-width: 767px), (max-height: 500px)').matches) {
      return NO_PADS;
    }
    const want = { ...NO_PADS, top: this.cover };
    const buttons = this.root.querySelector<HTMLElement>('.living-map__zoom');
    if (buttons && buttons.offsetWidth > 0) {
      // In a row they take the lower edge, in a column the right one. An open card has pushed them inwards.
      if (buttons.offsetWidth > buttons.offsetHeight) want.bottom = h - buttons.offsetTop - this.camera.room.bottom + CLEAR;
      else want.right = w - buttons.offsetLeft - this.camera.room.right + CLEAR;
    }
    return want;
  }

  /** Everything that lies on the map now: the controls and the card. */
  private get covered(): Pads {
    const { room } = this.camera;
    // A low phone has no room for the card, the zone and the buttons: see LivingMap.css.
    const bare = room.bottom > 0 && window.matchMedia(LOW_PHONE).matches;
    return joined(bare ? { ...this.taken, bottom: 0 } : this.taken, room);
  }

  /** What lies over the map from outside, so that the board is framed clear of it. */
  setCover(top: number): void {
    if (Math.abs(top - this.cover) < 1) return;
    this.cover = top;
    this.resize();
  }

  // ---- the drone shot ----

  private get shotWanted(): boolean {
    return this.strain.given < 2 && !this.dead
      && shotAllowed(getSettings(), window.matchMedia('(prefers-reduced-motion: reduce)').matches, picturesNow().mode === 'memory');
  }

  /** How the board lies now. The chosen hexagon stays where the flat map has it, so everything about framing holds as it is. */
  private get pose(): Pose {
    const { camera: cam, shot } = this;
    return { yaw: shot.yaw, tilt: shot.tilt, ...cam.toScreen(this.pivot), eye: eyeFor(cam.w, cam.h) };
  }

  /** Where a point of the board is on the screen, at any angle. */
  private onScreen(p: Vec): Vec {
    const at = this.camera.toScreen(p);
    return this.shot.posed ? project(at, this.pose) : at;
  }

  /** The flight to a zone is over and nothing else is going on: now it is circled. */
  private maybeShoot(): void {
    const { visit, camera: cam } = this;
    if (!this.shotFor || this.shot.phase !== 'off' || cam.busy) return;
    const geo = this.scene.board.get(this.shotFor);
    if (!geo || visit.zoneId !== this.shotFor || !visit.held || this.halted || this.peeking || this.photo || this.director.busy || !this.shotWanted) {
      this.shotFor = null;
      return;
    }
    if (this.running.size > 0 || this.scene.veiled || this.backdrop.changing) return;
    this.shotFor = null;
    this.pivot = geo.c;
    this.shotView.open(this.ambient.sky);
    this.strain = { ...this.strain, frames: 0, ms: 0 };
    this.shot.begin(this.time);
    this.root.dataset.shot = this.shot.phase;
  }

  /** The rest of the shot in a blink. */
  private endShot(): void {
    this.shotFor = null;
    this.shot.settle(this.time);
    this.wake();
  }

  /** Back to the plain map. */
  private levelShot(): void {
    this.shotFor = null;
    this.shot.level(this.time);
    this.wake();
  }

  /** Back to the plain map in this very frame. */
  private dropShot(): void {
    this.shotFor = null;
    if (!('shot' in this.root.dataset)) return;
    this.shot.drop();
    this.closeShot();
  }

  /** The shot is over: the usual layers take their place again. */
  private closeShot(): void {
    delete this.root.dataset.shot;
    this.shotView.close();
    if (this.stage.classList.contains('is-posed')) {
      this.stage.classList.remove('is-posed');
      Object.assign(this.fx.canvas.style, { transform: '', transformOrigin: '' });
      this.buttonsAt = '';
      this.liveDirty = true;
      // They were hidden and may show an older board, or be in the middle of a redraw.
      if (this.drawnAt === 0 || this.staged || this.namesDirty || this.staticDirty || this.isStale) {
        this.staticDirty = false;
        this.staged = { step: 0, rough: true, view: this.camera };
        while (!this.paintStep(performance.now(), SHOW_ALL));
        // Long ago, so that a flight that goes on may redraw them when it needs to.
        this.drawnAt = 1;
      }
      this.place();
    }
    this.wake();
  }

  /** Moves the shot on. True while the board is seen at an angle: the usual layers are hidden then. */
  private runShot(now: number, moved: boolean): boolean {
    const { shot, shotView: view, camera: cam, scene } = this;
    if (!('shot' in this.root.dataset)) return false;
    shot.update(this.time);
    const live = !shot.moving && !moved && now - this.lastLive >= (this.pace > 22 ? AMBIENT_MS * 3 : AMBIENT_MS * 2);
    // On a flight the sheet stays as long as it reaches: it shows more of the board than the layers, which end at the old view.
    if (shot.flat && !(cam.gliding && view.covers(cam))) shot.drop();
    if (shot.phase === 'off' && shot.cloud <= 0) {
      this.closeShot();
      return false;
    }
    this.root.dataset.shot = shot.phase;
    if (shot.phase === 'cloud' && shot.cloud >= 1
      && view.prepare(scene, cam, cam.toScreen(this.pivot), eyeFor(cam.w, cam.h), this.dpr, this.backdrop, this.ambient, this.shotMarks, now)) {
      this.unflatten();
      this.stage.classList.add('is-posed');
      this.sheetStale = false;
      shot.uncover(this.time);
    }
    if (!shot.posed) {
      if (this.staticDirty) view.reset();
      view.paintAir(shot, scene.look);
      return false;
    }
    if (shot.phase === 'sweep') {
      // The first frames pay for the pictures.
      if (++this.strain.frames > 3) this.strain.ms += now - this.last;
      if (this.strain.frames > SHOT_FRAMES && this.strain.ms / (this.strain.frames - 3) > SHOT_LIMIT_MS) {
        this.strain.given++;
        shot.settle(this.time);
      }
    }
    if (this.staticDirty || this.sheetStale || (shot.phase === 'rest' && !cam.busy && view.grown(cam) > SHEET_GROWN)) this.repaintSheet(now);
    else if (this.namesDirty) {
      this.namesDirty = false;
      this.drawnAt = 0;
      view.paintUprights(scene, this.dpr, this.shotMarks);
      view.paintLive(scene, this.ambient, this.shotMarks, now);
    } else if (this.liveDirty || live) {
      this.liveDirty = false;
      this.lastLive = now;
      view.paintLive(scene, this.ambient, this.shotMarks, now);
    } else if (shot.phase === 'rest' && !moved && (this.drawnAt === 0 || this.staged || this.isStale)) {
      // Nothing to do for a moment: the hidden layers get ready for when they are needed, one in each frame.
      this.staged ??= { step: 0, rough: false, view: cam };
      this.paintStep(now, SHOW_ALL);
      this.liveDirty = false;
    }
    view.place(this.pose, shot, cam, this.visit.zoneId, scene.look);
    this.backdrop.place(cam);
    return true;
  }

  private get isStale(): boolean {
    const { drawn, camera: cam } = this;
    return drawn.z !== cam.z || drawn.x !== cam.x || drawn.y !== cam.y;
  }

  private repaintSheet(now: number): void {
    const { shotView: view, camera: cam, scene } = this;
    this.staticDirty = this.sheetStale = this.namesDirty = this.liveDirty = false;
    this.drawnAt = 0;
    this.staged = null;
    this.board.forget();
    view.reset();
    while (!view.prepare(scene, cam, cam.toScreen(this.pivot), eyeFor(cam.w, cam.h), this.dpr, this.backdrop, this.ambient, this.shotMarks, now));
  }

  /** On its way round the arrow of the next step would point anywhere but down. */
  private get shotMarks(): MarkState {
    return this.shot.playing ? { ...this.shownMarks, next: [] } : this.shownMarks;
  }

  // ---- a zone from close by ----

  /** What the card of the open zone covers. It lies on the map, and the map keeps its size. */
  setRoom({ right, bottom }: { right: number; bottom: number }): void {
    const { camera: cam } = this;
    if (cam.room.right === right && cam.room.bottom === bottom) return;
    cam.room = right || bottom ? { ...NO_PADS, right, bottom } : NO_PADS;
    // The buttons of the map step aside, see LivingMap.css.
    this.root.style.setProperty('--card-right', `${right}px`);
    this.root.style.setProperty('--card-bottom', `${bottom}px`);
    // Not a class: React writes those anew.
    this.root.toggleAttribute('data-card', right + bottom > 0);
    if (this.visit.zoneId && this.visit.held) this.aimVisit();
    // Without a visit only the whole board makes room, and takes it back.
    else if (cam.isFitted && !this.peeking && !this.photo && !this.director.busy) void this.glide(cam.home, PEEK_MS);
  }

  /** The open zone, or null when there is none. Goes there, on to the next one, or back to where the camera was. */
  setVisit(id: string | null): void {
    const { visit } = this;
    if (id === visit.zoneId) return;
    if (id) {
      const lead = this.lead?.zoneId === id ? this.lead.from : this.peeking?.back ?? this.here;
      // A flight to another place does not count for this one.
      if (this.lead?.zoneId !== id) this.camera.stop();
      this.lead = null;
      this.halted = false;
      this.levelShot();
      this.shotFor = id;
      visit.open(id, lead);
      this.aimVisit();
      return;
    }
    const back = visit.close();
    this.levelShot();
    if (!back) return;
    if (this.peeking) this.peeking.back = back;
    // After a film the camera goes home by itself.
    else if (!this.director.busy) this.flyBack(back, VISIT_MS[1]);
  }

  private flyBack(to: Kept, ms: number): void {
    void this.fly(this.camera.kept(to), ms);
    this.homing = to;
  }

  /** The view the map has, or is about to have again. */
  private get here(): Kept {
    return this.homing ?? this.camera.keep();
  }

  /** The player moves the map: from here on the camera stays where they put it. */
  private took(): void {
    this.visit.took();
    this.lead = null;
    this.homing = null;
    this.levelShot();
  }

  private fly(to: View, ms: number): Promise<void> {
    const done = this.glide(to, ms);
    this.flight = this.camera.gliding;
    return done;
  }

  /** Puts the open zone into the middle of what is free. Whatever changes on the way there bends the flight, it never adds a second one. */
  private aimVisit(cut = false, from?: number): void {
    const { camera: cam, visit } = this;
    const geo = this.scene.board.get(visit.zoneId);
    if (!geo || !visit.held || this.halted || this.peeking || this.photo || this.director.busy) return;
    const to = cam.near(geo.c, this.covered, from);
    if (cut && !cam.gliding) {
      cam.set(to);
      return;
    }
    if (cam.steer(to, this.time)) return this.wake();
    const way = Math.hypot((to.x - cam.x) * cam.z, (to.y - cam.y) * cam.z);
    if (way < SETTLED && Math.abs(to.z / cam.z - 1) < 0.12) return;
    void this.fly(to, clamp(VISIT_MS[0] + way / 6, ...VISIT_MS));
  }

  /**
   * A sheet is about to take the lower part of the map, or has just done so: the call comes when the map has its new size
   * in the page. What is left shows the zone that matters. Null gives the whole map back, and the view it had.
   */
  peek(on: { zoneId: string | null } | null, ms = PEEK_MS): void {
    if (on || this.peeking) this.dropShot();
    if (on) {
      this.peeking = this.peeking
        ? { ...this.peeking, zoneId: on.zoneId, then: null }
        : { zoneId: on.zoneId, then: null, back: this.here };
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
    const open = this.visit.held ? this.visit.zoneId : null;
    if (open && (!then || then.zoneId === open)) {
      this.halted = false;
      this.aimVisit();
    } else if (!then) this.flyBack(back, ms);
    else if (then.zoneId) {
      void this.focusZone(then.zoneId, then.zoom, ms);
      // The way back leads to where the map was before the sheet.
      if (this.lead) this.lead.from = back;
    } else void this.glide(cam.home, ms);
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
    const { camera: cam } = this;
    const same = w === cam.w && h === cam.h;
    this.dpr = clamp(window.devicePixelRatio || 1, 1, 2);
    this.fxBox = '';
    this.layers.forEach(l => {
      if (l === this.fx) return;
      // Scenery is soft and blocky, so it does not need the extra pixels.
      const scale = l === this.live ? 1 : this.dpr;
      sizeCanvas(l.canvas, w * scale, h * scale);
    });
    this.phone = window.matchMedia('(pointer: coarse)').matches;
    this.taken = this.controls(w, h);
    cam.resize(w, h, affordable(w, h, this.taken), anchor);
    // The open zone stays in the middle: gently when only the controls have moved.
    if (!anchor) this.aimVisit(!same);
    this.touch();
    // Draw now: a new size has cleared the canvases.
    if (!document.hidden) this.render(performance.now(), 0, true);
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
    this.homing = null;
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
    // The open zone is being looked at already.
    else if (id === this.visit.zoneId && this.visit.held && !this.halted) return Promise.resolve();
    const { camera: cam } = this;
    if (!this.peeking && !this.director.busy) {
      this.halted = false;
      if (id === this.visit.zoneId) this.visit.open(id);
      // Most of the time the zone is opened a moment later. The flight is the same one then.
      else if (!this.lead || !cam.gliding) this.lead = { zoneId: id, from: this.here };
      else this.lead.zoneId = id;
    }
    return this.fly(cam.near(geo.c, this.covered, zoom), ms);
  }

  resetCamera(ms = GLIDE_MS): Promise<void> {
    if (this.peeking) this.peeking.then = { zoneId: null };
    if (!this.director.busy) this.took();
    return this.glide(this.camera.home, ms);
  }

  /** The film is over. The board is whole again, or shows the zone that is still open. */
  rest(ms: number): Promise<void> {
    const { camera: cam, visit } = this;
    if (!visit.zoneId || this.peeking) return this.glide(cam.home, ms);
    visit.returnTo({ x: 0, y: 0, share: 1, fitted: true });
    this.halted = false;
    const geo = this.scene.board.get(visit.zoneId);
    return this.glide(geo ? cam.near(geo.c, this.covered, cam.fitZoom) : cam.home, ms);
  }

  /** Middle of a zone in page pixels, or null when it is off screen. */
  screenOf(id: string): { x: number; y: number } | null {
    const geo = this.scene.board.get(id);
    if (!geo) return null;
    const p = this.onScreen(geo.c);
    if (p.x < 0 || p.y < 0 || p.x > this.camera.w || p.y > this.camera.h) return null;
    const box = this.root.getBoundingClientRect();
    return { x: box.left + p.x, y: box.top + p.y };
  }

  zoomBy(factor: number): void {
    if (this.director.busy) return;
    this.took();
    this.camera.smoothZoom(factor, this.camera.w / 2, this.camera.h / 2);
    this.wake();
  }

  /** Pans just enough to bring a zone on screen, for keyboard use. */
  reveal(id: string): void {
    const geo = this.scene.board.get(id);
    if (!geo || this.director.busy) return;
    const { camera: cam } = this;
    const p = this.onScreen(geo.c);
    const m = Math.min(70 * cam.z, 60);
    const { top, right, bottom, left } = this.covered;
    if (p.x > left + m && p.y > top + m && p.x < cam.w - right - m && p.y < cam.h - bottom - m) return;
    void this.glide(cam.aim(geo.c, cam.z, this.covered), 260);
  }

  // ---- photo mode ----

  get photoReady(): boolean {
    return !this.dead && !this.director.busy && !this.scene.veiled;
  }

  /** Starts photo mode or changes what it shows. Null ends it and puts the camera back. */
  setPhoto(show: Shown | null): void {
    this.dropShot();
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
    this.dropShot();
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
    this.dropShot();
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
    // Opening the card can hold up the first frame of a flight. It starts later then, instead of beginning half way.
    this.time += (this.flight || this.shot.moving ? Math.min(dt, FLIGHT_STEP_MS) : dt) * this.hurry * (getSettings().speed === 'fast' ? 2 : 1);
    [...this.timers].filter(t => t.at <= this.time).forEach(t => t.done());
    if (dt > 0) this.pace += (Math.min(dt, 200) - this.pace) * 0.12;
    this.render(now, Math.min(60, dt));
    this.last = now;
    const resting = getSettings().reducedMotion && this.running.size === 0 && this.timers.size === 0
      && this.buttonsAt === this.viewKey && !this.staticDirty && !this.liveDirty && !this.namesDirty && !this.staged && !this.rough && !this.camera.busy && !this.backdrop.painting;
    if (!resting && !document.hidden) this.frame = requestAnimationFrame(this.tick);
  };

  private get viewKey(): string {
    const { x, y, z, w, h } = this.camera;
    return `${x},${y},${z},${w},${h}${this.shot.posed ? `,${this.shot.yaw},${this.shot.tilt}` : ''}`;
  }

  /** The buttons of the zones follow once the map has come to rest: see LivingMap.css for the sum. */
  private placeButtons(): void {
    const key = this.viewKey;
    if (key === this.buttonsAt) return;
    this.buttonsAt = key;
    const { x, y, z } = this.camera;
    const { style } = this.root;
    style.setProperty('--view-x', x.toFixed(2));
    style.setProperty('--view-y', y.toFixed(2));
    style.setProperty('--view-z', z.toFixed(4));
    if (!this.shot.posed && !this.leaning) return;
    // At an angle each button gets the place on the flat board that the sum turns into the right one on the screen.
    this.leaning = this.shot.posed;
    this.root.querySelectorAll<HTMLElement>('.living-map__zones [data-zone]').forEach(b => {
      const geo = this.scene.board.get(b.dataset.zone);
      const li = b.parentElement;
      if (!geo || !li) return;
      const p = this.leaning ? this.camera.toWorld(this.onScreen(geo.c)) : geo.c;
      li.style.setProperty('--x', p.x.toFixed(1));
      li.style.setProperty('--y', p.y.toFixed(1));
    });
    if (this.leaning) this.root.dataset.view = `${Math.round(x)},${Math.round(y)},${z.toFixed(4)}`;
  }

  /** The buttons were placed for a board at an angle. */
  private leaning = false;

  /** `whole`: the pictures are gone or have a new size, so all of them are painted in this frame. */
  private render(now: number, dt: number, whole = false): void {
    const s = getSettings();
    const cam = this.camera;
    cam.update(this.time, dt);
    const moved = cam.x !== this.seen.x || cam.y !== this.seen.y || cam.z !== this.seen.z;
    this.seen = { x: cam.x, y: cam.y, z: cam.z };

    if (this.backdrop.painting && this.backdrop.paint(6)) this.place();

    // While the camera moves on a slow machine, the last picture is shifted and scaled instead of redrawn.
    this.flight = this.flight && cam.gliding;
    if (!cam.gliding && !this.halted) this.homing = null;
    this.maybeShoot();
    if (this.runShot(now, moved)) {
      this.rested = moved ? 0 : this.rested + Math.min(dt, 45);
      // Whoever clicks on a button by its place, as a script does, must not meet the zone that was there a moment ago.
      this.placeButtons();
      this.renderEffects(now);
      return;
    }
    const slow = this.pace > 22 || (this.flight && this.phone);
    this.rested = moved ? 0 : this.rested + Math.min(dt, 45);
    // A drag pauses between two pointer events; that is not its end.
    const moving = moved || (slow && (this.rested < SETTLE_MS || this.root.classList.contains('is-dragging')));
    const stale = this.drawn.z !== cam.z || this.drawn.x !== cam.x || this.drawn.y !== cam.y;
    const due = this.staticDirty || (this.rough && !moving)
      || (stale && (!moving || (moved && (slow ? now - this.drawnAt > (cam.z < this.drawn.z * 0.98 ? REDRAW_ZOOM_MS : REDRAW_MS) && this.farOff : true))));
    const show = this.photo ?? SHOW_ALL;
    if (this.staticDirty) this.board.forget();
    if (whole || this.staticDirty) this.staged = null;

    /** Every layer now shows the same view. */
    let redrawn = false;
    /** This frame has painted enough. What is left waits for the next one. */
    let full = false;
    if (!whole && this.flatView && (this.staged || due)) {
      // The layers lie hidden under the one picture, so each of them can have a frame of its own.
      this.staged ??= { step: 0, rough: moved, view: Object.create(cam, Object.fromEntries((['x', 'y', 'z'] as const).map(k => [k, { value: cam[k] }]))) as Camera };
      this.staticDirty = false;
      full = true;
      redrawn = this.paintStep(now, show);
    } else if (due && !whole && slow && moving && !this.backdrop.changing) {
      // The way has just begun: this frame puts what there is into one picture, and the layers are painted under it.
      full = true;
    } else if (due && !whole && !stale && !moving && !this.rough) {
      // The view is the same and only the board has changed: the zones now, names and marks in the next two frames.
      this.staticDirty = false;
      full = this.namesDirty = this.liveDirty = true;
      drawStatic(this.base, this.scene, cam, this.dpr, show);
      this.drawnAt = performance.now();
    } else if (due) {
      this.staged = { step: 0, rough: moved, view: cam };
      this.staticDirty = false;
      while (!redrawn) redrawn = this.paintStep(now, show);
      full = true;
    } else if (this.namesDirty && !stale && !this.liveDirty) {
      this.namesDirty = false;
      full = true;
      this.drawNames();
    } else if (!slow && !stale && !this.namesDirty && this.rested > READY_MS && this.running.size === 0) this.board.prepare(this.scene, cam, this.dpr, show);

    // What answers a tap comes first, and the names after it.
    const live = !full && !stale
      && (this.liveDirty || (!s.reducedMotion && now - this.lastLive >= (!slow ? AMBIENT_MS : this.running.size > 0 ? AMBIENT_FILM_MS : AMBIENT_MS * 2.5)));
    if (live) this.drawLive(cam, now);

    const flat = this.staged !== null || (slow && moving && !this.backdrop.changing);
    if (!flat && this.flatView) {
      this.unflatten();
      this.place();
    } else if (flat && !this.staged && (redrawn || live || this.flatShort || !this.flatView)) this.flatten();
    if (moved || redrawn || flat) this.place();
    if (!moved && !cam.busy && !this.root.classList.contains('is-dragging')) this.placeButtons();
    this.renderEffects(now);
  }

  /** Paints the next layer for the view that was settled at the first one. True when all three are done. */
  private paintStep(now: number, show: Shown): boolean {
    const { view, rough, step } = this.staged!;
    this.staged!.step++;
    if (step === 0) {
      // Copying the picture of the board costs more than painting it where canvases live in memory, and there is one step a frame.
      if (rough && view === this.camera) this.board.draw(this.base, this.scene, view, this.dpr, show);
      else drawStatic(this.base, this.scene, view, this.dpr, show);
      return false;
    }
    if (step === 1) {
      this.namesDirty = false;
      this.rough = rough;
      this.drawNames(view);
      return false;
    }
    this.drawLive(view, now);
    this.staged = null;
    this.drawn = { x: view.x, y: view.y, z: view.z };
    this.drawnAt = performance.now();
    // Where the camera stands, for the checks in a browser: a zone's place on screen follows from it.
    this.root.dataset.view = `${Math.round(view.x)},${Math.round(view.y)},${view.z.toFixed(4)}`;
    return true;
  }

  private drawLive(view: Camera, now: number): void {
    const still = getSettings().reducedMotion;
    this.liveDirty = false;
    this.lastLive = now;
    this.ambient.draw(this.live, view, 1, now, still);
    drawMarks(this.live, this.scene, view, 1, now, still, this.shownMarks);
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

  private drawNames(view = this.camera): void {
    drawLabels(this.names, this.scene, view, this.dpr, this.shownMarks, this.photo ?? SHOW_ALL, this.rough);
  }

  /** Keeps the effect canvas just large enough for what is playing. Returns its corner on screen and its scale. */
  private fitEffects(): { x: number; y: number; scale: number } {
    const cam = this.camera;
    const m = 230 * cam.z;
    const wide = [...this.running].some(r => r.fx.wide);
    const scale = wide ? WIDE_SCALE : this.phone ? Math.min(EFFECT_SCALE, this.dpr) : this.dpr;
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
      if (!sizeCanvas(canvas, w * scale, h * scale)) {
        this.fx.setTransform(1, 0, 0, 1, 0, 0);
        this.fx.clearRect(0, 0, canvas.width, canvas.height);
      }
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
    // What happens on the ground lies on it.
    if (this.shot.posed) Object.assign(ctx.canvas.style, { transformOrigin: '0 0', transform: poseCss(this.pose, box) });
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
