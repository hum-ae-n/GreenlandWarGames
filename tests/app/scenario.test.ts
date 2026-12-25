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
  it.each(SCENARIOS)('$name opens with the card of its act and a greeting of its own', info => {
    const { faction, ...options } = scenarioMatch(info);
    startMatch(faction, 5, options);
    closePanel();
    const { moment, queue, session } = getAppState();
    expect(session!.game.scenario).toBe(info.id);
    expect(moment).toMatchObject({ kind: 'act', key: `card:act_2:${info.startTurn - 1}` });
    expect(queue).toHaveLength(1);
    expect(queue[0]).toMatchObject({ kind: 'leader', leaderId: info.greeting.leader, message: info.greeting.text });
    while (getAppState().moment) closeMoment();

    // Coming back before the first order shows yesterday's news, and nothing that has to be answered.
    loadSession(structuredClone(getAppState().session!));
    closePanel();
    expect(getAppState().moment?.kind).toBe('briefing');
    while (getAppState().moment) closeMoment();
    dispatch({ type: 'end_turn' });
    expect(getAppState().session!.game.turn).toBe(info.startTurn + 1);
  });

  it('opens an ordinary match as before', () => {
    startMatch('eu', 5, {});
    closePanel();
    expect(getAppState().moment).toMatchObject({ kind: 'act', key: 'card:act_1:0' });
  });
});
