import type { GameState } from '../../types/game';
import type { GameEvt } from '../../game/events';
import type { Camera, View } from './camera';
import type { CaptionPart } from './captions';
import type { RichEffect } from './effects';
import type { FilmView } from './film';
import { filmMs, holdMs, planBeats, playMs, readMs, shownMs, startingOwners } from './playback';
import type { Beat } from './playback';
import type { Scene } from './scene';
import { CUT_MS, GLIDE_MS, LEAD_MS, STAGGER_MS, stepMs } from './timing';
import type { FilmKind } from './types';
import { clamp } from './util';

/** Share of a battle after which its result is known. */
const RESULT_AT = 0.74;
const FAST = 4;

/** What the director needs from the map. All its times are film time, which `setRate` speeds up. */
export interface MapStage {
  readonly scene: Scene;
  readonly camera: Camera;
  /** Nothing can or should be shown now. */
  readonly instant: boolean;
  /** Motion is reduced: no travel, only marks and captions. */
  readonly still: boolean;
  setRate(rate: number): void;
  /** Waits for film time to pass, but ends early when the signal aborts. */
  after(ms: number, signal: AbortSignal): Promise<void>;
  glide(to: View, ms: number): Promise<void>;
  resetCamera(ms?: number): Promise<void>;
  /** The film is over: back to the whole map, or to the zone the player has open. */
  rest(ms: number): Promise<void>;
  playEffect(effect: RichEffect, scale: number, keep: boolean): Promise<void>;
  /** Ends effects in their final state and stops the camera where it is. */
  land(): void;
  ownersChanged(): void;
}

export interface FilmCrew {
  onFilm(view: FilmView | null): void;
  onPlaying(playing: boolean): void;
  /** The moment an event is shown, for its sound. */
  onCue(evt: GameEvt): void;
}

/** Plays the events of a turn as a short film on the map. */
export class Director {
  private control: AbortController | null = null;
  private beat: AbortController | null = null;
  private view: FilmView | null = null;
  private lines = 0;

  constructor(private map: MapStage, private crew: FilmCrew) {}

  get busy(): boolean {
    return this.control !== null;
  }

  stop(): void {
    this.control?.abort();
  }

  /** Ends the beat on show in its final state. The film goes on with the next one. */
  next(): void {
    this.beat?.abort();
  }

  setFast(fast: boolean): void {
    if (!this.control || this.view?.fast === fast) return;
    this.map.setRate(fast ? FAST : 1);
    this.show({ fast });
  }

  async play(events: GameEvt[], outer: AbortSignal, what: FilmKind = 'turn', old: GameState | null = null): Promise<void> {
    this.stop();
    if (this.map.instant || outer.aborted) return;
    const { scene } = this.map;
    const beats = planBeats(events, scene.state, { what, old, visible: id => scene.couldSee(id) });
    if (beats.length === 0) return;

    const control = new AbortController();
    this.control = control;
    const stop = (): void => control.abort();
    outer.addEventListener('abort', stop);
    // On abort everything lands in its final state within the same tick.
    control.signal.addEventListener('abort', () => {
      this.beat?.abort();
      this.map.land();
      this.finish(control);
    });

    // Each zone keeps its old picture until its moment comes.
    beats.forEach(b => b.zoneIds.forEach(z => scene.held.add(z)));
    if (beats.some(b => b.steps.flat().some(e => e.kind === 'frost'))) scene.iceFrom = old;
    beats.forEach(b => b.steps.flat().forEach(e => { if (e.kind === 'route') scene.unopened.add(e.routeId); }));
    startingOwners(beats).forEach((owner, z) => scene.owners.set(z, owner));
    this.view = {
      what, dots: beats.map(b => ({ faction: b.faction })), index: 0, key: ++this.lines,
      faction: beats[0].faction, caption: beats[0].intro ?? beats[0].caption, card: beats[0].kind === 'card', news: null, fast: false,
    };
    this.crew.onPlaying(true);
    this.crew.onFilm(this.view);
    this.map.ownersChanged();

    try {
      await this.run(beats, control.signal, what);
    } finally {
      outer.removeEventListener('abort', stop);
      this.finish(control);
    }
  }

  private finish(control: AbortController): void {
    if (this.control !== control) return;
    this.control = null;
    this.beat = null;
    this.view = null;
    this.map.setRate(1);
    this.map.scene.release();
    this.crew.onFilm(null);
    this.crew.onPlaying(false);
    this.map.ownersChanged();
    void this.map.rest(control.signal.aborted ? 260 : 620);
  }

  private show(patch: Partial<FilmView>): void {
    if (!this.view) return;
    this.view = { ...this.view, ...patch };
    this.crew.onFilm(this.view);
  }

  private say(caption: CaptionPart[]): void {
    this.show({ caption, key: ++this.lines });
  }

  private async run(beats: Beat[], signal: AbortSignal, what: FilmKind): Promise<void> {
    const { map } = this;
    const { scene } = map;
    const raw = filmMs(beats);
    // An order is one short picture and needs no pressing.
    const rate = what === 'order' ? 1 : playMs(beats) / raw;
    if (map.still) void map.resetCamera(0);
    await map.after(LEAD_MS, signal);

    for (let i = 0; i < beats.length && !signal.aborted; i++) {
      const beat = beats[i];
      const control = new AbortController();
      this.beat = control;
      control.signal.addEventListener('abort', () => map.land());
      this.show({
        index: i, faction: beat.faction, caption: beat.intro ?? beat.caption, key: ++this.lines,
        card: beat.kind === 'card', news: beat.news ?? null,
      });
      await this.playBeat(beat, rate, control.signal);
      this.beat = null;
      if (signal.aborted) return;

      if (beat.kind === 'card') scene.iceFrom = null;
      // Whatever was cut short, each zone now shows who holds it at this point of the turn.
      beat.zoneIds.forEach(z => {
        const later = beats.slice(i + 1).find(b => b.zoneIds.includes(z));
        if (!later) {
          scene.owners.delete(z);
          scene.held.delete(z);
          return;
        }
        const owner = later.before.has(z) ? later.before.get(z) : beat.owners.get(z);
        if (owner !== undefined) scene.owners.set(z, owner);
      });
      map.ownersChanged();
    }
    if (what !== 'order' || signal.aborted) return;
    this.show({ cut: true });
    await map.after(CUT_MS, signal);
  }

  private async playBeat(beat: Beat, rate: number, signal: AbortSignal): Promise<void> {
    const { map } = this;
    if (beat.kind !== 'card') this.cue(beat, 0);
    // The whole map is a view to start from: its picture begins while the camera is on its way there.
    if (beat.focus.length === 0) void this.lookAt([], GLIDE_MS * rate);
    else if (map.still) await map.after(120, signal);
    else await this.lookAt(beat.focus, GLIDE_MS * rate);

    const pace = rate * beat.pace;
    for (const [index, step] of beat.steps.entries()) {
      if (signal.aborted) return;
      if (index > 0) this.cue(beat, index);
      if (index === 0 && beat.intro && map.still) {
        // A still picture shows the result from the start.
        this.say(beat.caption);
        this.crew.onCue(beat.cues[0]);
      } else if (index === 0 && beat.intro) {
        // The result line and its sound arrive together with the result plate.
        void map.after(stepMs(step) * RESULT_AT * pace, signal).then(() => {
          if (signal.aborted) return;
          this.say(beat.caption);
          this.crew.onCue(beat.cues[0]);
        });
      }
      await Promise.all(step.map(async (effect, k) => {
        await map.after(k * STAGGER_MS * pace, signal);
        if (!signal.aborted) await map.playEffect(effect, pace, true);
      }));
    }
    // Short pictures stay until their line can be read.
    await map.after((Math.max(0, readMs(beat) - shownMs(beat)) + holdMs(beat)) * rate, signal);
  }

  /** A battle is heard when it is decided, everything else when it appears. */
  private cue(beat: Beat, index: number): void {
    const evt = beat.cues[index];
    if (evt && !(index === 0 && beat.intro)) this.crew.onCue(evt);
  }

  /** Frames one or more zones, or the whole map when there are none. */
  private lookAt(ids: string[], ms: number): Promise<void> {
    const { scene, camera: cam } = this.map;
    const pts = ids.map(id => scene.board.get(id)?.c).filter(c => c !== undefined);
    if (pts.length === 0) return this.map.glide(cam.home, ms);
    const xs = pts.map(p => p.x);
    const ys = pts.map(p => p.y);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    // Close enough to see the action, also where the whole map is small.
    const nearest = Math.max(cam.fitZoom * 1.7, 0.85);
    const z = clamp(Math.min(cam.w / (x1 - x0 + 330), cam.h / (y1 - y0 + 340)), cam.fitZoom, nearest);
    return this.map.glide({ x: (x0 + x1) / 2, y: (y0 + y1) / 2, z }, ms);
  }
}

