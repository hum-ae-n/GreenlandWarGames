import { describe, expect, it, vi } from 'vitest';
import { FakeStorage } from '../feedback/fakes';
import { SCENARIOS, scenarioMatch } from '../../src/data/scenarios';

vi.setConfig({ testTimeout: 60_000 });
vi.mock('../../src/audio/eventSounds', () => ({ playSound: vi.fn(), playEventSound: vi.fn() }));
vi.mock('../../src/app/music', () => ({ followTension: vi.fn(), matchMusic: vi.fn(), menuMusic: vi.fn(), worstTension: () => 'cooperation' }));
const storage = new FakeStorage();
vi.stubGlobal('localStorage', storage);
vi.stubGlobal('window', { localStorage: storage });
const { getAppState, startMatch, loadSession, closeMoment, closePanel, dispatch } = await import('../../src/app/store');

describe('starting a scenario', () => {
  it.each(SCENARIOS)('$name opens on the map, with nothing in the way', info => {
    const { faction, ...options } = scenarioMatch(info);
    startMatch(faction, 5, options);
    // The opening scene has said hello already (features/intro).
    const { session, ...app } = getAppState();
    expect(session!.game.scenario).toBe(info.id);
    expect(app).toMatchObject({ moment: null, queue: [], panel: null });

    // Coming back before the first order shows yesterday's news, and nothing that has to be answered.
    loadSession(structuredClone(getAppState().session!));
    closePanel();
    expect(getAppState().moment?.kind).toBe('briefing');
    while (getAppState().moment) closeMoment();
    dispatch({ type: 'end_turn' });
    expect(getAppState().session!.game.turn).toBe(info.startTurn + 1);
  });

  it.each([{}, { guided: true }])('opens an ordinary match in the same way: %o', options => {
    startMatch('eu', 5, options);
    expect(getAppState()).toMatchObject({ screen: 'playing', moment: null, queue: [], panel: null });
  });
});
