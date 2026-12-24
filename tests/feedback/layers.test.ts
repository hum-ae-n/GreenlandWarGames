import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Intensity } from '../../src/audio/ChiptuneEngine';
import type { GameState } from '../../src/types/game';
import { FakeAudioContext, FakeStorage, scheduled } from './fakes';

const load = async () => {
  vi.resetModules();
  const engine = await import('../../src/audio/ChiptuneEngine');
  const settings = await import('../../src/features/settings/settingsStore');
  const music = await import('../../src/app/music');
  const intensity = await import('../../src/audio/intensity');
  return { ...engine, ...settings, ...music, ...intensity };
};

/** What the engine decided on each beat it played. */
interface Beat { beat: number; level: number }

/** Listens to the two private steps of the scheduler: the song, then the layers on top of it. */
const listen = (engine: object): Beat[] => {
  const beats: Beat[] = [];
  const inner = engine as unknown as {
    currentSectionBeat: number;
    playBeat(...args: unknown[]): void;
    playLayers(out: unknown, time: number, step: number, level: Intensity, beat: number): void;
  };
  const song = inner.playBeat.bind(inner);
  vi.spyOn(inner, 'playBeat').mockImplementation((...args) => {
    beats.push({ beat: inner.currentSectionBeat, level: 0 });
    song(...args);
  });
  const layers = inner.playLayers.bind(inner);
  vi.spyOn(inner, 'playLayers').mockImplementation((out, time, step, level, beat) => {
    beats[beats.length - 1].level = level;
    layers(out, time, step, level, beat);
  });
  return beats;
};

const run = (seconds: number) => {
  for (let i = 0; i < seconds * 10; i++) {
    FakeAudioContext.last.currentTime += 0.1;
    vi.advanceTimersByTime(100);
  }
};

const safeTimes = () => expect(scheduled.filter(s => !(s.time >= 0 && s.time >= s.now))).toEqual([]);

beforeEach(() => {
  scheduled.length = 0;
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
  vi.stubGlobal('window', new EventTarget());
  vi.stubGlobal('localStorage', new FakeStorage());
  vi.stubGlobal('AudioContext', FakeAudioContext);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('the layers of the match music', () => {
  it('come in and out at a bar line, and the song goes on where it was', async () => {
    const { getChiptuneEngine } = await load();
    const engine = getChiptuneEngine();
    const beats = listen(engine);
    engine.setFaction('russia');
    engine.start();
    for (const level of [1, 3, 2, 0, 3] as Intensity[]) {
      run(3.3);
      engine.setIntensity(level);
      run(5);
      expect(beats[beats.length - 1].level).toBe(level);
    }
    beats.slice(1).forEach((b, i) => {
      // Never back to the start: each beat follows the one before.
      expect(b.beat).toBe((beats[i].beat + 1) % 64);
      if (b.level !== beats[i].level) expect(b.beat % 16).toBe(0);
    });
    expect(new Set(beats.map(b => b.level))).toEqual(new Set([0, 1, 2, 3]));
    safeTimes();
  });

  it('each add notes, and the last turns add the most', async () => {
    const counts: number[] = [];
    for (const level of [0, 1, 2, 3] as Intensity[]) {
      const { getChiptuneEngine } = await load();
      const engine = getChiptuneEngine();
      engine.setIntensity(level);
      engine.start();
      run(20);
      counts.push(FakeAudioContext.last.starts);
      engine.stop();
    }
    expect(counts).toEqual([...counts].sort((a, b) => a - b));
    expect(new Set(counts).size).toBe(4);
    safeTimes();
  });

  it('pile up nothing after a minute in a background tab', async () => {
    const { getChiptuneEngine } = await load();
    const engine = getChiptuneEngine();
    engine.setIntensity(3);
    engine.start();
    run(5);
    const context = FakeAudioContext.last;
    const before = context.starts;
    run(1.2);
    const usual = context.starts - before;
    context.currentTime += 60;
    const then = context.starts;
    scheduled.length = 0;
    vi.advanceTimersByTime(100);
    expect(context.starts - then).toBeLessThan(usual * 2);
    expect(Math.max(...scheduled.map(s => s.time))).toBeLessThan(context.currentTime + 6);
    safeTimes();
  });

  it('stay silent when muted, leave the menu alone, and need no AudioContext', async () => {
    const first = await load();
    const engine = first.getChiptuneEngine();
    engine.start();
    first.updateSettings({ muted: true });
    const muted = FakeAudioContext.last.starts;
    engine.setIntensity(3);
    run(10);
    expect(FakeAudioContext.last.starts).toBe(muted);
    first.updateSettings({ muted: false });
    const beats = listen(engine);
    engine.setMood('menu');
    run(10);
    expect(beats.every(b => b.level === 0)).toBe(true);

    vi.stubGlobal('AudioContext', undefined);
    const { getChiptuneEngine } = await load();
    const warn = vi.spyOn(console, 'warn');
    expect(() => { getChiptuneEngine().setIntensity(2); getChiptuneEngine().start(); }).not.toThrow();
    expect(warn).not.toHaveBeenCalled();
  });
});

describe('the strength of the music', () => {
  it('reaches the engine when the game moves on', async () => {
    const { getChiptuneEngine, followTension, intensityOf } = await load();
    const set = vi.spyOn(getChiptuneEngine(), 'setIntensity');
    const game = { turn: 19, nuclearReadiness: 'peacetime', playerFaction: 'usa', relations: [] } as unknown as GameState;
    followTension(game, intensityOf(game));
    expect(set).toHaveBeenLastCalledWith(3);
  });

  const match = (turn: number, tension = 'competition', nuclearReadiness = 'peacetime') => ({
    turn, nuclearReadiness, playerFaction: 'usa', relations: [{ factions: ['usa', 'russia'], tensionLevel: tension, treaties: [] }],
  }) as unknown as GameState;

  it('follows the act, the worst tension and DEFCON, and keeps the top for the last three turns', async () => {
    const { intensityOf } = await load();
    expect([1, 6, 7, 14, 15, 17].map(turn => intensityOf(match(turn)))).toEqual([0, 0, 1, 1, 2, 2]);
    expect(intensityOf(match(2, 'crisis'))).toBe(1);
    expect(intensityOf(match(2, 'confrontation'))).toBe(0);
    expect(intensityOf(match(8, 'competition', 'defcon2'))).toBe(2);
    expect(intensityOf(match(16, 'conflict', 'defcon1'))).toBe(2);
    expect([18, 19, 20].map(turn => intensityOf(match(turn)))).toEqual([3, 3, 3]);
    expect(intensityOf({ ...match(20), outcome: {} as GameState['outcome'] } as GameState)).toBe(0);
  });
});
