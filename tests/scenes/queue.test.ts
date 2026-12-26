import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeStorage } from '../feedback/fakes';
import { ZONES } from '../../src/data/zones';
import { runCommand } from '../../src/game/commands';
import type { GameCommand, GameSession } from '../../src/game/session';
import { createSession } from '../../src/game/session';

vi.mock('../../src/audio/eventSounds', () => ({ playSound: vi.fn(), playEventSound: vi.fn() }));
vi.mock('../../src/app/music', () => ({ followTension: vi.fn(), matchMusic: vi.fn(), menuMusic: vi.fn(), worstTension: () => 'cooperation' }));
const storage = new FakeStorage();
vi.stubGlobal('localStorage', storage);
vi.stubGlobal('window', { localStorage: storage });

const { updateSettings } = await import('../../src/features/settings/settingsStore');
const { markSceneSeen } = await import('../../src/features/scenes');
const { closeMoment, dispatch, getAppState, loadSession, setPresenter, undoOrder } = await import('../../src/app/store');

const kinds = (): string[] => {
  const { moment, queue } = getAppState();
  return [...(moment ? [moment] : []), ...queue].map(m => (m.kind === 'scene' ? m.scene.kind : m.kind));
};
const claimIn = (session: GameSession): GameCommand => {
  const zoneId = Object.keys(ZONES).find(id => runCommand(session, { type: 'zone_action', actionId: 'claim', zoneId: id }).ok)!;
  return { type: 'zone_action', actionId: 'claim', zoneId };
};
const begin = (change: (session: GameSession) => void = () => undefined): GameSession => {
  const session = structuredClone(createSession('usa', 3));
  change(session);
  loadSession(session);
  return getAppState().session!;
};
/** On the last turn of the first act, with what a resumed match tells first out of the way. */
const beginNearAct = (): void => {
  begin(({ game }) => { game.turn = 6; });
  while (getAppState().moment) closeMoment();
};

beforeEach(() => {
  setPresenter(null);
  updateSettings({ scenes: 'on', speed: 'normal', briefing: 'full' });
});

describe('scenes in the queue', () => {
  it('open with the first claim, and not with the second', () => {
    const session = begin();
    expect(kinds()).toEqual([]);
    dispatch(claimIn(session));
    expect(kinds()[0]).toBe('zone');
    expect(kinds().filter(kind => kind === 'zone')).toHaveLength(1);
    // One press leads on, and nobody makes a speech after it.
    expect(kinds()).not.toContain('leader');
    while (getAppState().moment) closeMoment();
    dispatch(claimIn(getAppState().session!));
    expect(kinds()).not.toContain('zone');
  });

  it('are not brought back by Undo', () => {
    const session = begin();
    const claim = claimIn(session);
    dispatch(claim);
    while (getAppState().moment) closeMoment();
    if (!undoOrder()) return expect(getAppState().undo.why).not.toBe('');
    // The match itself is as it was. Only the player remembers.
    expect(getAppState().session!.game.cardsSeen ?? []).not.toContain('scene:zone');
    dispatch(claim);
    expect(kinds()).not.toContain('zone');
  });

  it('are not shown by a match that is resumed', () => {
    dispatch(claimIn(begin()));
    expect(kinds()[0]).toBe('zone');
    loadSession(structuredClone(getAppState().session!));
    expect(kinds()).not.toContain('zone');
  });

  it.each([{ speed: 'instant' }, { scenes: 'off' }] as const)('leave the queue exactly as it was with %o', setting => {
    beginNearAct();
    dispatch({ type: 'end_turn' });
    const [scene, ...rest] = kinds();
    expect(scene).toBe('act');
    updateSettings(setting);
    beginNearAct();
    dispatch({ type: 'end_turn' });
    expect(kinds()).toEqual(rest);
    expect(getAppState().session!.game.cardsSeen ?? []).not.toContain('scene:act_2');
    updateSettings({ speed: 'normal', scenes: 'on' });
  });

  it('come once in this browser when the player wants it so', () => {
    updateSettings({ scenes: 'first' });
    dispatch(claimIn(begin()));
    expect(kinds()[0]).toBe('zone');
    markSceneSeen('zone');
    dispatch(claimIn(begin()));
    expect(kinds()).not.toContain('zone');
  });

  it('give way when there is enough to turn over already', () => {
    beginNearAct();
    const { session } = getAppState();
    // A question that is open, a standoff and the briefing: three pages without any film.
    session!.game.activeCrisis = null;
    dispatch({ type: 'end_turn' });
    expect(kinds().length).toBeLessThanOrEqual(3);
    expect(kinds().filter(kind => ['zone', 'act', 'tension', 'route'].includes(kind)).length).toBeLessThanOrEqual(1);
  });

  it('take the place of the film before the first battle, and tell the map so', async () => {
    const seen: [string, boolean][] = [];
    setPresenter(async (_events, what, staged) => { seen.push([what, staged]); return true; });
    const session = begin(({ game }) => {
      game.militaryUnits.filter(u => u.owner === 'usa').forEach(u => { u.strength = 100; });
      game.factions.usa.resources.militaryReadiness = 100;
      game.factions.usa.resources.influencePoints = 300;
      game.factions.usa.resources.economicOutput = 300;
    });
    const units = session.game.militaryUnits.filter(u => u.owner === 'usa').map(u => u.id);
    const orders = Object.values(session.game.zones).filter(z => z.controller && z.controller !== 'usa').flatMap(zone =>
      (['strike', 'invasion'] as const).flatMap(operation => units.map((id): GameCommand => ({ type: 'operation', operation, zoneId: zone.id, unitIds: [id] }))));
    const attack = orders.find(order => {
      const { ok, events } = runCommand(session, order);
      return ok && events.some(e => e.kind === 'battle');
    });
    expect(attack, 'an order that leads to a battle').toBeDefined();
    dispatch(attack!);
    await vi.waitFor(() => expect(getAppState().presenting).toBeNull());
    expect(seen).toEqual([['order', true]]);
    expect(kinds().slice(0, 2)).toEqual(['battle', 'battle']);
    expect(getAppState().moment?.kind).toBe('scene');
  });
});
