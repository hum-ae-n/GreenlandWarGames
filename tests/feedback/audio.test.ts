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

describe('title theme and cues', () => {
  const run = (seconds: number) => {
    for (let i = 0; i < seconds * 10; i++) {
      FakeAudioContext.last.currentTime += 0.1;
      vi.advanceTimersByTime(100);
    }
  };

  it('plays the whole title theme without a bad note', async () => {
    const { getChiptuneEngine } = await load();
    const warn = vi.spyOn(console, 'warn');
    const engine = getChiptuneEngine();
    engine.setMood('menu');
    engine.start();
    let quietest = Infinity;
    for (let section = 0; section < 10; section++) {
      const before = FakeAudioContext.last.starts;
      run(10.5);
      quietest = Math.min(quietest, FakeAudioContext.last.starts - before);
    }
    expect(quietest).toBeGreaterThan(20);
    expectSafeTimes();
    expect(warn).not.toHaveBeenCalled();
  });

  it('holds the song back while a cue plays, then lets it return', async () => {
    const { getChiptuneEngine } = await load();
    const engine = getChiptuneEngine();
    engine.start();
    expect(engine.playCue([{ at: 0, dur: 1, vol: 0.1, freq: 220 }], 5)).toBe(true);
    const after = FakeAudioContext.last.starts;
    run(3);
    expect(FakeAudioContext.last.starts).toBe(after);
    run(3);
    expect(FakeAudioContext.last.starts).toBeGreaterThan(after);
    expectSafeTimes();
  });

  it('brings the song in at once when a cue is stopped early', async () => {
    const { getChiptuneEngine } = await load();
    const engine = getChiptuneEngine();
    engine.playCue([{ at: 0, dur: 1, vol: 0.1, freq: 220 }], 60);
    const before = FakeAudioContext.last.starts;
    engine.stopCue();
    engine.stopCue();
    run(1);
    expect(FakeAudioContext.last.starts).toBeGreaterThan(before);
  });

  it('plays the noises of a scene until they are taken back, and none while muted', async () => {
    const { getChiptuneEngine, updateSettings } = await load();
    const engine = getChiptuneEngine();
    engine.start();
    const before = FakeAudioContext.last.starts;
    const stop = engine.playScene([{ at: 0, dur: 1, vol: 0.1, freq: 220 }, { at: 2, dur: 1, vol: 0.1, freq: 330 }]);
    expect(FakeAudioContext.last.starts).toBe(before + 2);
    stop();
    expect(() => stop()).not.toThrow();
    updateSettings({ muted: true });
    engine.playScene([{ at: 0, dur: 1, vol: 0.1, freq: 220 }])();
    expect(FakeAudioContext.last.starts).toBe(before + 2);
    expectSafeTimes();
  });

  it('carries the match song on after a scene instead of starting it again', async () => {
    const { getChiptuneEngine } = await load();
    const engine = getChiptuneEngine();
    const place = () => { const { currentSection, currentSectionBeat } = engine as unknown as { currentSection: number; currentSectionBeat: number }; return [currentSection, currentSectionBeat]; };
    engine.start();
    run(20);
    const [section, beat] = place();
    expect(section + beat).toBeGreaterThan(16);
    engine.playCue([{ at: 0, dur: 1, vol: 0.1, freq: 220 }], 3, true);
    expect(place()).toEqual([section, beat - (beat % 16)]);
    engine.playCue([{ at: 0, dur: 1, vol: 0.1, freq: 220 }], 3);
    expect(place()).toEqual([0, 0]);
  });

  it('leaves an ending cleanly: silence until then, and the next song from its beginning', async () => {
    const { getChiptuneEngine } = await load();
    const { endingMusic, leaveEndingMusic, skipEndingMusic } = await import('../../src/app/music');
    const { endingCue } = await import('../../src/features/ending/cue');
    const { READINGS } = await import('../../src/features/ending/reading');
    const warn = vi.spyOn(console, 'warn');
    const engine = getChiptuneEngine();
    engine.setMood('menu');
    engine.start();
    const pass = (seconds: number): number => {
      const before = FakeAudioContext.last.starts;
      run(seconds);
      return FakeAudioContext.last.starts - before;
    };
    for (const reading of READINGS) endingMusic('defeat', endingCue(reading), 10, false);
    pass(12);
    expect(pass(3), 'the song of defeat follows').toBeGreaterThan(0);
    endingMusic('defeat', endingCue({ type: 'nuclear_apocalypse', side: 'fall' }), 12, true);
    pass(1);
    expect(pass(60), 'nothing follows nuclear war').toBe(0);
    skipEndingMusic(true);
    pass(1);
    expect(pass(30), 'nor when it is skipped').toBe(0);
    leaveEndingMusic();
    engine.setMood('menu');
    expect(pass(3), 'the menu plays again').toBeGreaterThan(0);
    expectSafeTimes();
    expect(warn).not.toHaveBeenCalled();
  });

  it('makes no audio context for a cue before the first gesture', async () => {
    vi.stubGlobal('navigator', { userActivation: { hasBeenActive: false } });
    const Spy = vi.fn(() => new FakeAudioContext());
    vi.stubGlobal('AudioContext', Spy);
    const { getChiptuneEngine } = await load();
    expect(getChiptuneEngine().playCue([{ at: 0, dur: 1, vol: 0.1, freq: 220 }], 5)).toBe(false);
    expect(Spy).not.toHaveBeenCalled();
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
