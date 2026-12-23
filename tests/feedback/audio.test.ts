import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeAudioContext, FakeStorage, scheduled } from './fakes';

const load = async () => {
  vi.resetModules();
  const engine = await import('../../src/audio/ChiptuneEngine');
  const sounds = await import('../../src/audio/eventSounds');
  const settings = await import('../../src/features/settings/settingsStore');
  return { ...engine, ...sounds, ...settings };
};

const flush = () => new Promise<void>(resolve => queueMicrotask(resolve));

const moods = ['peaceful', 'tense', 'crisis', 'combat', 'menu', 'victory', 'defeat'] as const;
const factions = ['usa', 'russia', 'china', 'eu', 'canada', 'norway', 'denmark', 'nato'];

const expectSafeTimes = () => {
  expect(scheduled.length).toBeGreaterThan(0);
  expect(scheduled.filter(s => !(s.time >= 0 && s.time >= s.now))).toEqual([]);
};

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

describe('scheduling', () => {
  it('never schedules before now for any effect at time 0', async () => {
    const { getChiptuneEngine, SOUNDS, playSound } = await load();
    const warn = vi.spyOn(console, 'warn');
    const engine = getChiptuneEngine();
    for (const sfx of ['click', 'alert', 'success', 'warning', 'action'] as const) engine.playSfx(sfx);
    for (const id of Object.keys(SOUNDS) as (keyof typeof SOUNDS)[]) {
      expect(engine.playVoices(SOUNDS[id])).toBe(true);
      vi.advanceTimersByTime(600);
      vi.setSystemTime(Date.now() + 600);
      playSound(id);
      await flush();
    }
    // Very short notes and negative offsets are the cases that used to crash.
    engine.playVoices([{ at: -5, dur: 0.001, vol: 0.1, freq: 440 }, { at: 0, dur: 0.02, vol: 0.1, freq: 100, wave: 'noise' }]);
    expectSafeTimes();
    expect(warn).not.toHaveBeenCalled();
  });

  it('never schedules before now for music in every mood and faction', async () => {
    const { getChiptuneEngine } = await load();
    const warn = vi.spyOn(console, 'warn');
    const engine = getChiptuneEngine();
    for (const faction of factions) {
      for (const mood of moods) {
        engine.setFaction(faction);
        engine.setMood(mood);
        engine.start();
        engine.stop();
      }
    }
    expectSafeTimes();
    expect(warn).not.toHaveBeenCalled();
    expect(FakeAudioContext.last.buffers).toBeLessThanOrEqual(1);
  });

  it('skips missed notes when the clock jumps ahead', async () => {
    const { getChiptuneEngine } = await load();
    const engine = getChiptuneEngine();
    engine.start();
    const context = FakeAudioContext.last;
    const firstRun = context.starts;
    context.currentTime = 600;
    scheduled.length = 0;
    vi.advanceTimersByTime(100);
    expectSafeTimes();
    // About one lookahead of notes, not ten minutes of them.
    expect(context.starts - firstRun).toBeLessThan(firstRun * 2);
    expect(Math.max(...scheduled.map(s => s.time))).toBeLessThan(605);
  });

  it('drops sounds while suspended instead of queueing them', async () => {
    class Suspended extends FakeAudioContext {
      state = 'suspended';
      resume() {
        return Promise.resolve();
      }
    }
    vi.stubGlobal('AudioContext', Suspended);
    const { getChiptuneEngine, SOUNDS } = await load();
    const engine = getChiptuneEngine();
    expect(engine.playVoices(SOUNDS.claim)).toBe(false);
    engine.start();
    expect(engine.isActive()).toBe(true);
    expect(engine.isAudible()).toBe(false);
    expect(FakeAudioContext.last.starts).toBe(0);
  });
});

describe('failure safety', () => {
  const useEverything = async () => {
    const { getChiptuneEngine, playSound, updateSettings } = await load();
    const engine = getChiptuneEngine();
    expect(() => {
      engine.start();
      engine.setMood('combat');
      engine.setFaction('russia');
      engine.setVolume(0.5);
      engine.playSfx('success');
      playSound('victory');
      updateSettings({ muted: true });
      window.dispatchEvent(new Event('pointerdown'));
      vi.advanceTimersByTime(500);
      engine.stop();
    }).not.toThrow();
    await flush();
    expect(engine.isAudible()).toBe(false);
  };

  it('survives an AudioContext that throws on creation', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    vi.stubGlobal('AudioContext', class { constructor() { throw new Error('no audio'); } });
    await useEverything();
  });

  it('survives an AudioContext whose methods throw', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    vi.stubGlobal('AudioContext', class extends FakeAudioContext {
      createOscillator(): never { throw new Error('boom'); }
      createBufferSource(): never { throw new Error('boom'); }
    });
    const { getChiptuneEngine } = await load();
    const engine = getChiptuneEngine();
    expect(() => { engine.start(); engine.playSfx('click'); vi.advanceTimersByTime(500); engine.stop(); }).not.toThrow();
  });

  it('survives a missing AudioContext', async () => {
    vi.stubGlobal('AudioContext', undefined);
    await useEverything();
  });
});

describe('playing state and limits', () => {
  it('tells subscribers the truth', async () => {
    const { getChiptuneEngine, updateSettings } = await load();
    const engine = getChiptuneEngine();
    const seen: boolean[] = [];
    engine.subscribe(() => seen.push(engine.isAudible()));
    expect(engine.isAudible()).toBe(false);
    engine.start();
    updateSettings({ muted: true });
    updateSettings({ muted: false });
    engine.stop();
    expect(seen).toEqual([true, false, true, false]);
  });

  it('plays at most three sounds in half a second and keeps one place for the player', async () => {
    const { getChiptuneEngine, playEventSound } = await load();
    const spy = vi.spyOn(getChiptuneEngine(), 'playVoices');
    const evt = (id: string, kind: string, scope: 'you' | 'rival', data: object) => ({
      id, kind, scope, data, turn: 1, actor: scope === 'you' ? 'usa' : 'russia', importance: 2, title: id, text: id,
    }) as never;
    playEventSound(evt('a', 'crisis', 'rival', {}));
    playEventSound(evt('b', 'build', 'rival', {}));
    playEventSound(evt('c', 'research', 'rival', { status: 'completed' }));
    playEventSound(evt('d', 'claim', 'you', {}));
    await flush();
    expect(spy).toHaveBeenCalledTimes(3);
    playEventSound(evt('e', 'achievement', 'you', {}));
    await flush();
    expect(spy).toHaveBeenCalledTimes(3);
  });
});
