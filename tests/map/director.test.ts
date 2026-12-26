import { describe, expect, it } from 'vitest';
import { Camera } from '../../src/features/map/camera';
import { Director } from '../../src/features/map/director';
import type { MapStage } from '../../src/features/map/director';
import type { RichEffect } from '../../src/features/map/effects';
import type { FilmView } from '../../src/features/map/film';
import { Board } from '../../src/features/map/geometry';
import { planBeats, playMs } from '../../src/features/map/playback';
import { Scene } from '../../src/features/map/scene';
import { LEAD_MS, effectMs } from '../../src/features/map/timing';
import type { GameEvt } from '../../src/game/events';
import type { GameState } from '../../src/types/game';
import { battle, capture, claim, everywhere, game, income, news, realTurns } from './helpers';

/** A map with a clock that only moves when the test says so. */
class FakeStage implements MapStage {
  readonly camera = new Camera();
  readonly scene: Scene;
  instant = false;
  still = false;
  time = 0;
  rate = 1;
  effects: RichEffect[] = [];
  private waits = new Set<{ at: number; done: () => void }>();
  private running = new Set<() => void>();

  constructor(state: GameState) {
    this.scene = new Scene(state, new Board(state.zones));
    this.camera.resize(1000, 800);
  }

  setRate(rate: number): void {
    this.rate = rate;
  }

  after(ms: number, signal?: AbortSignal): Promise<void> {
    if (ms <= 0 || signal?.aborted) return Promise.resolve();
    return new Promise(resolve => {
      const wait = { at: this.time + ms, done: () => { if (this.waits.delete(wait)) resolve(); } };
      this.waits.add(wait);
      signal?.addEventListener('abort', wait.done);
    });
  }

  glide(_: unknown, ms: number): Promise<void> {
    return this.playFor(ms);
  }

  resetCamera(): Promise<void> {
    return Promise.resolve();
  }

  rest(): Promise<void> {
    return Promise.resolve();
  }

  playEffect(effect: RichEffect, scale: number): Promise<void> {
    this.effects.push(effect);
    return this.playFor(effectMs(effect) * scale);
  }

  private async playFor(ms: number): Promise<void> {
    const cut = new AbortController();
    const end = (): void => cut.abort();
    this.running.add(end);
    await this.after(ms, cut.signal);
    this.running.delete(end);
  }

  land(): void {
    [...this.running].forEach(end => end());
  }

  ownersChanged(): void {}

  /** Lets real time pass in small frames. Film time runs at the current rate. */
  async pass(ms: number): Promise<void> {
    for (let t = 0; t < ms; t += 20) {
      this.time += 20 * this.rate;
      [...this.waits].filter(w => w.at <= this.time).forEach(w => w.done());
      for (let i = 0; i < 12; i++) await Promise.resolve();
    }
  }
}

const set = (state: GameState = game) => {
  const stage = new FakeStage(state);
  const views: (FilmView | null)[] = [];
  const cues: GameEvt[] = [];
  const director = new Director(stage, { onFilm: v => views.push(v), onPlaying: () => {}, onCue: e => cues.push(e) });
  const outer = new AbortController();
  let over = false;
  const start = (events: GameEvt[], old: GameState | null = null): void => {
    void director.play(events, outer.signal, 'turn', old).then(() => { over = true; });
  };
  return { stage, views, cues, director, outer, start, now: () => views[views.length - 1], isOver: () => over };
};

// A claim next to the player's own zones and news of weight, so that each is told in full.
const turn = [claim('russia', 'high_arctic_west'), battle('china', 'alaska', 'usa'), capture('china', 'alaska', 'usa'), news('Rare earth prices spike', { importance: 3 }), income()];

describe('the turn director', () => {
  it('plays every beat in four to ten seconds and gives each event its sound', async () => {
    const s = set();
    s.start(turn);
    expect(s.now()?.card).toBe(true);
    expect(s.now()?.dots).toHaveLength(5);
    await s.stage.pass(4000);
    expect(s.isOver()).toBe(false);
    await s.stage.pass(6000);
    expect(s.isOver()).toBe(true);
    expect(s.now()).toBeNull();
    expect(s.cues.map(e => e.kind)).toEqual(['claim', 'battle', 'capture', 'world', 'income']);
  });

  it('steps to the next beat and leaves the finished one in its final state', async () => {
    const s = set();
    s.start(turn);
    await s.stage.pass(400);
    s.director.next();
    await s.stage.pass(20);
    expect(s.now()?.index).toBe(1);
    // The zone is still free until its beat is over.
    expect(s.stage.scene.ownerOf('high_arctic_west')).toBeNull();
    s.director.next();
    expect(s.stage.scene.held.has('high_arctic_west')).toBe(true);
    await s.stage.pass(20);
    expect(s.now()?.index).toBe(2);
    expect(s.stage.scene.held.has('high_arctic_west')).toBe(false);
    // The next battle is untouched by it.
    expect(s.stage.scene.held.has('alaska')).toBe(true);
    for (let i = 0; i < 3; i++) {
      s.director.next();
      await s.stage.pass(20);
    }
    expect(s.isOver()).toBe(true);
  });

  it('runs four times as fast until it is let go', async () => {
    const s = set();
    s.start(turn);
    s.director.setFast(true);
    expect(s.now()?.fast).toBe(true);
    await s.stage.pass(2600);
    expect(s.isOver()).toBe(true);
    // The next film starts at normal speed.
    expect(s.stage.rate).toBe(1);

    const t = set();
    t.start(turn);
    t.director.setFast(true);
    await t.stage.pass(400);
    t.director.setFast(false);
    expect(t.stage.rate).toBe(1);
    await t.stage.pass(2200);
    expect(t.isOver()).toBe(false);
  });

  it('ends at once on skip all, with nothing held back', async () => {
    const s = set();
    s.start(turn);
    await s.stage.pass(2500);
    s.outer.abort();
    expect(s.director.busy).toBe(false);
    expect(s.now()).toBeNull();
    expect(s.stage.scene.owners.size + s.stage.scene.held.size).toBe(0);
    await s.stage.pass(20);
    expect(s.isOver()).toBe(true);
  });

  it('shows nothing when effects are off', async () => {
    const s = set();
    s.stage.instant = true;
    s.start(turn);
    await s.stage.pass(20);
    expect(s.isOver()).toBe(true);
    expect(s.views).toEqual([]);
  });

  it('tells how a battle ended from the start when motion is reduced', async () => {
    const s = set();
    s.stage.still = true;
    s.start([battle('china', 'alaska', 'usa', false)]);
    await s.stage.pass(1950);
    expect(s.now()?.caption.map(p => p.text).join(' ')).toContain('is beaten back');
  });
});

describe('the film of an order', () => {
  const attack = (): GameEvt[] => {
    const fight = battle('usa', 'chukchi_ru', 'russia');
    return [{ ...fight, scope: 'you', data: { ...fight.data, operation: 'invasion', attackerUnits: ['surface_fleet'] } } as GameEvt, capture('usa', 'chukchi_ru', 'russia')];
  };
  const after = { ...game, zones: { ...game.zones, chukchi_ru: { ...game.zones.chukchi_ru, controller: 'usa' as const } } };

  it('keeps the old picture until the scene has told the result, watched or skipped', async () => {
    for (const way of ['watch', 'skip', 'hold', 'instant'] as const) {
      const s = set();
      s.stage.scene.setState(after);
      s.stage.scene.veil();
      s.stage.instant = way === 'instant';
      let over = false;
      void s.director.play(attack(), s.outer.signal, 'order', game).then(() => { over = true; });
      if (way === 'hold') s.director.setFast(true);
      await s.stage.pass(way === 'watch' ? 3600 : 900);
      if (way === 'skip') s.outer.abort();
      await s.stage.pass(20);
      expect(over).toBe(true);
      expect(s.stage.scene.ownerOf('chukchi_ru')).toBe('russia');
      expect(s.cues).toEqual([]);
      expect(s.stage.effects.every(e => e.kind === 'muster')).toBe(true);
      s.stage.scene.unveil();
      expect(s.stage.scene.ownerOf('chukchi_ru')).toBe('usa');
    }
  });

  it('never outlives the next state of the match', () => {
    const s = set();
    s.stage.scene.setState(after);
    s.stage.scene.veil();
    s.stage.scene.setState({ ...after });
    expect(s.stage.scene.veiled).toBe(false);
  });
});

describe('real turns', () => {
  it('end with every zone in its true owner\'s colour, watched, stepped through or skipped', async () => {
    for (const { before, after, events } of realTurns('usa', 77, 10)) {
      for (const way of ['watch', 'step', 'skip']) {
        const s = set(before.game);
        s.stage.scene.setState(after.game);
        s.start(events, before.game);
        // The film begins on the old map.
        planBeats(events, after.game, { visible: id => s.stage.scene.couldSee(id), old: before.game })
          .flatMap(b => b.zoneIds)
          .forEach(z => expect(s.stage.scene.ownerOf(z)).toBe(before.game.zones[z].controller));
        if (way === 'watch') await s.stage.pass(10500);
        else if (way === 'skip') {
          await s.stage.pass(1500);
          s.outer.abort();
          await s.stage.pass(20);
        } else {
          for (let i = 0; i < 20; i++) {
            await s.stage.pass(140);
            s.director.next();
          }
        }
        expect(s.isOver()).toBe(true);
        Object.values(after.game.zones).forEach(z => expect(s.stage.scene.ownerOf(z.id)).toBe(z.controller));
      }
    }
  });

  it('take at most ten seconds at normal speed', () => {
    realTurns('eu', 5, 12).forEach(({ events, after }) => {
      const ms = playMs(planBeats(events, after.game, { visible: everywhere }));
      expect(ms + LEAD_MS).toBeGreaterThanOrEqual(3000);
      expect(ms + LEAD_MS).toBeLessThanOrEqual(10000);
    });
  });
});
