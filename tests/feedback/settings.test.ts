import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeStorage } from './fakes';

let storage: FakeStorage;

const load = async () => {
  vi.resetModules();
  return import('../../src/features/settings/settingsStore');
};

beforeEach(() => {
  storage = new FakeStorage();
  vi.stubGlobal('localStorage', storage);
  vi.stubGlobal('window', {});
});

afterEach(() => vi.unstubAllGlobals());

describe('settings', () => {
  it('starts from the defaults', async () => {
    const { getSettings } = await load();
    expect(getSettings()).toEqual({
      reducedMotion: false, droneShot: true, shake: true, flashes: true, speed: 'normal',
      musicVolume: 30, sfxVolume: 60, muted: false, confirmEndTurn: true, briefing: 'auto', scenes: 'on', intro: 'auto', shortcuts: true, mapStyle: 'usual', pictures: 'auto',
    });
  });

  it('follows the system reduced motion preference', async () => {
    vi.stubGlobal('window', { matchMedia: () => ({ matches: true }) });
    const { getSettings } = await load();
    expect(getSettings().reducedMotion).toBe(true);
  });

  it('keeps changes across a reload and tells subscribers', async () => {
    const first = await load();
    const listener = vi.fn();
    const stop = first.subscribeSettings(listener);
    first.updateSettings({ speed: 'instant', muted: true });
    stop();
    first.updateSettings({ musicVolume: 0 });
    expect(listener).toHaveBeenCalledTimes(1);
    const second = await load();
    expect(second.getSettings()).toMatchObject({ speed: 'instant', muted: true, musicVolume: 0, shake: true });
  });

  it('reads a look of the map that it does not know as the usual one', async () => {
    storage.data.set('arctic_dominion_settings', '{"mapStyle":"etch_a_sketch","speed":"fast"}');
    expect((await load()).getSettings()).toMatchObject({ mapStyle: 'usual', speed: 'fast' });
    storage.data.set('arctic_dominion_settings', '{"mapStyle":"war"}');
    expect((await load()).getSettings().mapStyle).toBe('war');
  });

  it('loads settings from before there was a choice of pictures, and reads one it does not know as automatic', async () => {
    const read = async (stored: object) => {
      storage.data.set('arctic_dominion_settings', JSON.stringify(stored));
      return (await load()).getSettings();
    };
    expect(await read({ speed: 'fast', mapStyle: 'war' })).toMatchObject({ pictures: 'auto', speed: 'fast', mapStyle: 'war' });
    expect((await read({ pictures: 'memory' })).pictures).toBe('memory');
    expect((await read({ pictures: 'polaroid' })).pictures).toBe('auto');
  });

  it('keeps the wish of whoever had switched off the opening before there were other scenes', async () => {
    const read = async (stored: object) => {
      storage.data.set('arctic_dominion_settings', JSON.stringify(stored));
      return (await load()).getSettings().scenes;
    };
    expect(await read({ intro: 'off' })).toBe('off');
    expect(await read({ intro: 'full' })).toBe('on');
    expect(await read({ intro: 'off', scenes: 'on' })).toBe('on');
    expect(await read({ scenes: 'first' })).toBe('first');
    expect(await read({ scenes: 'imax' })).toBe('on');
  });

  it('copes with damaged or blocked storage', async () => {
    storage.data.set('arctic_dominion_settings', '{bad');
    const damaged = await load();
    expect(damaged.getSettings().musicVolume).toBe(30);
    storage.mode = 'blocked';
    const blocked = await load();
    expect(() => blocked.updateSettings({ shake: false })).not.toThrow();
    expect(blocked.getSettings().shake).toBe(false);
  });
});
