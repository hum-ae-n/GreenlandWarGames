import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeAudioContext, FakeStorage, scheduled } from '../feedback/fakes';

const load = async () => {
  vi.resetModules();
  const engine = await import('../../src/audio/ChiptuneEngine');
  const sounds = await import('../../src/audio/eventSounds');
  return { ...engine, ...sounds };
};

const flush = () => new Promise<void>(resolve => queueMicrotask(resolve));

const evt = (kind: string, data: object, extra: object = {}) => ({
  id: kind, kind, data, turn: 1, actor: 'russia', scope: 'rival', importance: 2, title: kind, text: kind, ...extra,
}) as never;

beforeEach(() => {
  scheduled.length = 0;
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.stubGlobal('window', new EventTarget());
  vi.stubGlobal('localStorage', new FakeStorage());
  vi.stubGlobal('AudioContext', FakeAudioContext);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('every sound', () => {
  it('has audible voices, a safe gain and never schedules in the past', async () => {
    const { getChiptuneEngine, SOUNDS } = await load();
    const engine = getChiptuneEngine();
    engine.playSfx('click');
    FakeAudioContext.last.currentTime = 12;
    for (const [id, voices] of Object.entries(SOUNDS)) {
      expect(voices.length, id).toBeGreaterThan(0);
      for (const v of voices) {
        expect(v.dur, id).toBeGreaterThan(0);
        expect(v.vol, id).toBeGreaterThan(0);
        expect(v.vol, id).toBeLessThanOrEqual(0.35);
        expect(v.at, id).toBeGreaterThanOrEqual(0);
      }
      scheduled.length = 0;
      expect(engine.playVoices(voices), id).toBe(true);
      expect(scheduled.length, id).toBeGreaterThan(0);
      expect(scheduled.filter(s => s.time < s.now), id).toEqual([]);
    }
  });
});

describe('tick', () => {
  it('leaves all three places in the window to other sounds', async () => {
    const { getChiptuneEngine, playSound, SOUNDS } = await load();
    const spy = vi.spyOn(getChiptuneEngine(), 'playVoices');
    playSound('tick');
    playSound('claim');
    playSound('build');
    playSound('threat');
    await flush();
    expect(spy).toHaveBeenCalledTimes(4);
    expect(spy.mock.calls.filter(c => c[0] === SOUNDS.tick)).toHaveLength(1);
  });

  it('still sounds when the window is full, but not in a pile', async () => {
    const { getChiptuneEngine, playSound } = await load();
    playSound('claim');
    playSound('build');
    playSound('deal');
    await flush();
    const spy = vi.spyOn(getChiptuneEngine(), 'playVoices');
    playSound('tick');
    playSound('tick');
    expect(spy).toHaveBeenCalledTimes(1);
    vi.setSystemTime(Date.now() + 60);
    playSound('tick');
    expect(spy).toHaveBeenCalledTimes(2);
  });
});

describe('new event kinds', () => {
  const heard = async (event: never) => {
    const { getChiptuneEngine, playEventSound, SOUNDS } = await load();
    const spy = vi.spyOn(getChiptuneEngine(), 'playVoices');
    playEventSound(event, 'usa');
    await flush();
    const voices = spy.mock.calls[0]?.[0];
    return voices && Object.keys(SOUNDS).find(id => SOUNDS[id as keyof typeof SOUNDS] === voices);
  };

  it('warns only for threats against the player', async () => {
    expect(await heard(evt('threat', { by: 'russia', zoneId: 'z' }, { target: 'usa' }))).toBe('threat');
    expect(await heard(evt('threat', { by: 'russia', zoneId: 'z' }, { target: 'china' }))).toBeUndefined();
  });

  it('marks opportunities offered and taken', async () => {
    const world = { actor: 'world', scope: 'world', importance: 1 };
    expect(await heard(evt('opportunity', { status: 'offered' }, world))).toBe('alert');
    expect(await heard(evt('opportunity', { status: 'taken' }, { actor: 'usa', scope: 'you' }))).toBe('deal');
    expect(await heard(evt('opportunity', { status: 'expired' }, world))).toBeUndefined();
  });

  const you = { actor: 'usa', scope: 'you' };
  const world = { actor: 'world', scope: 'world' };

  it('gives each moment of a grand project its own sound', async () => {
    const stage = { projectId: 'polar_cable', paid: 2, stages: 4 };
    expect(await heard(evt('project', { ...stage, status: 'started' }, you))).toBe('stage');
    expect(await heard(evt('project', { ...stage, status: 'stage' }, you))).toBe('stage');
    expect(await heard(evt('project', { ...stage, status: 'finished' }, you))).toBe('projectDone');
    expect(await heard(evt('project', { ...stage, status: 'lost' }, you))).toBe('refusal');
    expect(await heard(evt('project', { ...stage, status: 'finished' }))).toBe('alert');
  });

  it('tells a contested zone won from one lost', async () => {
    expect(await heard(evt('flashpoint', { flashpointId: 'f', status: 'opened' }, world))).toBe('contestOpen');
    expect(await heard(evt('flashpoint', { flashpointId: 'f', status: 'settled', winner: 'usa' }, you))).toBe('contestWon');
    expect(await heard(evt('flashpoint', { flashpointId: 'f', status: 'settled', winner: 'russia' }, { target: 'usa' }))).toBe('refusal');
  });

  it('marks a goal reached, and does not sound the alarm for a crisis put off', async () => {
    expect(await heard(evt('milestone', { milestoneId: 'm' }, you))).toBe('milestone');
    expect(await heard(evt('crisis', { crisisId: 'c' }, you))).toBe('click');
    expect(await heard(evt('crisis', { crisisId: 'c' }, world))).toBe('crisis');
    expect(await heard(evt('crisis_resolved', { choiceId: 'timeout', rolled: false, success: false }, you))).toBe('refusal');
  });
});
