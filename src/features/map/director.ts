import type { FactionId } from '../../types/game';
import type { GameEvt } from '../../game/events';
import { getSettings } from '../settings/settingsStore';
import type { Camera, View } from './camera';
import { createFx } from './effects';
import type { RichEffect } from './effects';
import { playEventSound } from '../../audio/eventSounds';
import { planBeats, startingOwners } from './playback';
import type { Beat, Caption, CaptionPart } from './playback';
import type { Scene } from './scene';
import { clamp } from './util';

export const GLIDE_MS = 520;
/** Pause between two effects of the same step. */
const STAGGER = 260;
/** Share of a battle after which its result is known. */
const RESULT_AT = 0.74;

/** What the director needs from the map. */
export interface MapStage {
  readonly scene: Scene;
  readonly camera: Camera;
  readonly instant: boolean;
  speed(): number;
  glide(to: View, ms: number): Promise<void>;
  resetCamera(ms?: number): Promise<void>;
  playEffect(effect: RichEffect, scale: number, keep: boolean): Promise<void>;
  /** Ends effects and camera moves at once, in their final state. */
  settle(): void;
  ownersChanged(): void;
}

interface Listeners {
  onCaption(caption: Caption | null): void;
  onPlaying(playing: boolean): void;
}

/** Plays the events of a turn as a short film on the map. */
export class Director {
  private control: AbortController | null = null;
  private captionKey = 0;

  constructor(private map: MapStage, private cb: Listeners) {}

  get busy(): boolean {
    return this.control !== null;
  }

  stop(): void {
    this.control?.abort();
  }

  async play(events: GameEvt[], outer: AbortSignal): Promise<void> {
    this.stop();
    if (this.map.instant || outer.aborted) return;
    const { scene } = this.map;
    const beats = planBeats(events, scene.state, id => {
      const geo = scene.board.get(id);
      return !!geo && scene.isVisible(geo);
    });
    if (beats.length === 0) return;

    const control = new AbortController();
    const { signal } = control;
    this.control = control;
    const stop = (): void => control.abort();
    const hidden = (): void => {
      if (document.hidden) stop();
    };
    outer.addEventListener('abort', stop);
    document.addEventListener('visibilitychange', hidden);
    // On abort everything lands in its final state within the same tick.
    signal.addEventListener('abort', () => {
      this.map.settle();
      this.finish(control);
    });

    // Each zone keeps its old picture until its moment comes.
    const starting = startingOwners(events);
    beats.forEach(b => b.zoneIds.forEach(z => {
      scene.held.add(z);
      const o = starting.get(z);
      if (o !== undefined) scene.owners.set(z, o);
    }));
    this.cb.onPlaying(true);
    this.map.ownersChanged();

    try {
      await this.run(beats, signal);
    } finally {
      outer.removeEventListener('abort', stop);
      document.removeEventListener('visibilitychange', hidden);
      this.finish(control);
    }
  }

  private finish(control: AbortController): void {
    if (this.control !== control) return;
    this.control = null;
    this.map.scene.release();
    this.cb.onCaption(null);
    this.cb.onPlaying(false);
    this.map.ownersChanged();
    void this.map.resetCamera(control.signal.aborted ? 260 : 620);
  }

  /** Waits, but ends early when the playback is cancelled. */
  private wait(ms: number, signal: AbortSignal): Promise<void> {
    return new Promise(resolve => {
      if (signal.aborted || ms <= 0) return resolve();
      const done = (): void => {
        clearTimeout(timer);
        signal.removeEventListener('abort', done);
        resolve();
      };
      const timer = setTimeout(done, ms);
      signal.addEventListener('abort', done);
    });
  }

  private say(beat: Beat, parts: CaptionPart[]): void {
    this.cb.onCaption({ key: ++this.captionKey, faction: beat.faction, parts });
  }

  private async run(beats: Beat[], signal: AbortSignal): Promise<void> {
    const { map } = this;
    const { scene } = map;
    const still = getSettings().reducedMotion;
    const hold = still ? 500 : 320;
    const fxMs = (e: RichEffect): number => (still ? 900 : (createFx(e, scene)?.ms ?? 0));
    const raw = beats.reduce((sum, b) => sum + GLIDE_MS + hold
      + b.steps.reduce((s, st) => s + Math.max(700, ...st.map((e, i) => fxMs(e) + i * STAGGER)), 0), 0);
    // Four to ten seconds in all, the way back included: long turns are played quicker, short ones get time to read.
    const target = clamp(raw, 3400, 9000);
    const rate = Math.min(1, target / raw) * map.speed();
    const extra = (Math.max(0, target - raw) / beats.length) * map.speed();

    for (let i = 0; i < beats.length && !signal.aborted; i++) {
      const beat = beats[i];
      this.say(beat, beat.intro ?? beat.caption);
      // With reduced motion the picture stays on the whole map and only the marks change.
      if (still) await this.wait(120, signal);
      else await this.lookAt(beat.focus, GLIDE_MS * rate);
      for (const [index, step] of beat.steps.entries()) {
        if (signal.aborted) return;
        const hear = (): void => playEventSound(beat.cues[index], scene.state.playerFaction);
        if (!beat.intro || index > 0) {
          hear();
        } else {
          // The result line and its sound arrive together with the result plate.
          void this.wait(Math.max(...step.map(fxMs)) * RESULT_AT * rate, signal).then(() => {
            if (signal.aborted) return;
            this.say(beat, beat.caption);
            hear();
          });
        }
        if (step.length === 0) await this.wait(1100 * rate, signal);
        await Promise.all(step.map(async (e, k) => {
          await this.wait(k * STAGGER * rate, signal);
          if (!signal.aborted) await map.playEffect(e, rate, true);
        }));
      }
      if (signal.aborted) return;
      beat.zoneIds.forEach(z => {
        const later = beats.slice(i + 1).some(b => b.zoneIds.includes(z));
        if (!later) {
          scene.owners.delete(z);
          scene.held.delete(z);
        } else if (beat.owners.has(z)) scene.owners.set(z, beat.owners.get(z) as FactionId | null);
      });
      map.ownersChanged();
      await this.wait(hold * rate + extra, signal);
    }
  }

  /** Frames one or more zones, a little above the middle to leave room for the caption. */
  private lookAt(ids: string[], ms: number): Promise<void> {
    const { scene, camera: cam } = this.map;
    const pts = ids.map(id => scene.board.get(id)?.c).filter(c => c !== undefined);
    if (pts.length === 0) return this.map.glide({ x: 0, y: 0, z: cam.fitZoom }, ms);
    const xs = pts.map(p => p.x);
    const ys = pts.map(p => p.y);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const z = clamp(Math.min(cam.w / (x1 - x0 + 330), cam.h / (y1 - y0 + 380)), cam.fitZoom, cam.fitZoom * 1.7);
    return this.map.glide({ x: (x0 + x1) / 2, y: (y0 + y1) / 2 + 26, z }, ms);
  }
}
