import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createSession } from '../../src/game/session';
import { FakeStorage } from './fakes';

let storage: FakeStorage;

const load = async () => {
  vi.resetModules();
  return import('../../src/features/save/saveStore');
};

beforeEach(() => {
  storage = new FakeStorage();
  vi.stubGlobal('localStorage', storage);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('saving', () => {
  it('round trips a session through the autosave', async () => {
    const save = await load();
    const session = createSession('canada', 1234);
    expect(save.hasAutosave()).toBe(false);
    expect(save.loadAutosave()).toEqual({ status: 'none' });
    expect(save.autosave(session)).toEqual({ ok: true });
    const fresh = await load();
    expect(fresh.hasAutosave()).toBe(true);
    expect(fresh.loadAutosave()).toEqual({ status: 'ok', session });
    expect(fresh.autosaveInfo().summary).toMatchObject({ faction: 'canada', turn: session.game.turn });
  });

  it('clears the autosave when the match is over', async () => {
    const save = await load();
    const session = createSession('usa', 1);
    save.autosave(session);
    session.game.gameOver = true;
    save.autosave(session);
    expect(save.hasAutosave()).toBe(false);
  });

  it('overwrites and deletes slots independently', async () => {
    const save = await load();
    const first = createSession('usa', 1);
    const second = createSession('china', 2);
    save.saveSlot(1, first);
    save.saveSlot(2, first);
    save.saveSlot(1, second);
    expect(save.loadSlot(1)).toEqual({ status: 'ok', session: second });
    expect(save.loadSlot(2)).toEqual({ status: 'ok', session: first });
    expect(save.deleteSlot(1)).toBe(true);
    expect(save.listSlots().map(s => s.status)).toEqual(['empty', 'ok', 'empty']);
  });

  it.each([
    ['not json', '{oops', 'damaged'],
    ['not an object', '42', 'damaged'],
    ['no version', '{"session":{}}', 'damaged'],
    ['another version', '{"version":99,"savedAt":1,"session":{}}', 'incompatible'],
    ['missing parts', '{"version":1,"savedAt":1,"session":{"game":{"turn":1}}}', 'damaged'],
  ])('reports a save that is %s without throwing', async (_name, raw, status) => {
    const save = await load();
    storage.data.set('arctic_dominion_autosave', raw);
    storage.data.set('arctic_dominion_slot_3', raw);
    expect(save.loadAutosave()).toMatchObject({ status, message: expect.any(String) });
    expect(save.listSlots()[2]).toMatchObject({ status });
    expect(save.hasAutosave()).toBe(true);
  });

  it('keeps going when storage is full, and says so once', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const save = await load();
    const session = createSession('usa', 1);
    storage.mode = 'full';
    expect(save.autosave(session)).toMatchObject({ ok: false, message: expect.any(String) });
    expect(save.autosave(session)).toEqual({ ok: false });
    expect(save.saveSlot(1, session)).toEqual({ ok: false });
    expect(save.isSavingAvailable()).toBe(false);
    storage.mode = 'ok';
    expect(save.autosave(session)).toEqual({ ok: true });
    expect(save.isSavingAvailable()).toBe(true);
  });

  it('never throws when storage is blocked', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const save = await load();
    storage.mode = 'blocked';
    const session = createSession('usa', 1);
    expect(save.isSavingAvailable()).toBe(false);
    expect(save.autosave(session).ok).toBe(false);
    expect(save.loadAutosave()).toMatchObject({ status: 'unavailable' });
    expect(save.hasAutosave()).toBe(false);
    expect(save.listSlots().every(s => s.status === 'unavailable')).toBe(true);
    expect(save.deleteSlot(1)).toBe(false);
    expect(() => save.clearAutosave()).not.toThrow();
  });
});
