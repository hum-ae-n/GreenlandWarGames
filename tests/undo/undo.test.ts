import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeStorage } from '../feedback/fakes';
import { runCommand } from '../../src/game/commands';
import { RULES } from '../../src/game/rules';
import { createSession } from '../../src/game/session';
import type { GameCommand, GameSession } from '../../src/game/session';
import { TECH_TREE } from '../../src/game/technology';
import { undoProblem } from '../../src/game/undo';
import type { FactionId } from '../../src/types/game';

vi.setConfig({ testTimeout: 400_000 });
vi.mock('../../src/audio/eventSounds', () => ({ playSound: vi.fn(), playEventSound: vi.fn() }));
vi.mock('../../src/app/music', () => ({ followTension: vi.fn(), matchMusic: vi.fn(), menuMusic: vi.fn(), worstTension: () => 'cooperation' }));
const storage = new FakeStorage();
vi.stubGlobal('localStorage', storage);
vi.stubGlobal('window', { localStorage: storage });

const store = await import('../../src/app/store');
const { closeMoment, closePanel, dispatch, getAppState, loadSession, quit, setPresenter, startMatch, undoOrder } = store;
const { loadAutosave } = await import('../../src/features/save/saveStore');

const POWERS: FactionId[] = ['usa', 'russia', 'china', 'eu'];

/** Every order that is worth trying, in an order that is the same for the same seed. */
const ideas = ({ game, economy }: GameSession, seed: number): GameCommand[] => {
  const zones = Object.keys(game.zones);
  const others = Object.keys(game.factions).filter(f => f !== game.playerFaction) as FactionId[];
  const list: GameCommand[] = [
    ...zones.flatMap(zoneId => (['claim', 'extract', 'fortify', 'explore', 'toll', 'negotiate', 'invest', 'pressure', 'patrol', 'intel', 'landmark'] as const)
      .map(actionId => ({ type: 'zone_action', actionId, zoneId }) as const)),
    ...zones.flatMap(zoneId => [{ type: 'campaign', zoneId }, { type: 'answer_campaign', zoneId }] as const),
    ...zones.map(zoneId => ({ type: 'build_unit', unitType: 'submarine', zoneId }) as const),
    ...others.flatMap(target => ['propose_treaty', 'goodwill_mission', 'influence_campaign'].map(actionId => ({ type: 'policy', actionId, target }) as const)),
    ...others.map(partner => ({ type: 'propose_deal', dealType: 'shipping_rights', partner }) as const),
    ...others.map(target => ({ type: 'impose_sanction', sanctionType: 'tariff', target }) as unknown as GameCommand),
    ...economy.tradeDeals.map(({ id }) => ({ type: 'cancel_deal', dealId: id }) as const),
    ...Object.keys(TECH_TREE).map(techId => ({ type: 'start_research', techId }) as const),
    { type: 'cancel_research' },
    ...(game.opportunities ?? []).flatMap(o => o.options.map(({ id }) => ({ type: 'take_opportunity', opportunityId: o.id, optionId: id }) as const)),
  ];
  const weight = (i: number): number => Math.imul(i + 1, 2654435761 ^ Math.imul(seed + 7, 40503)) >>> 0;
  return list.map((command, i) => ({ command, w: weight(i) })).sort((a, b) => a.w - b.w).map(row => row.command);
};

const free = (): void => {
  for (let i = 0; i < 40 && (getAppState().moment || getAppState().panel || getAppState().queue.length > 0); i++) {
    const { moment, session } = getAppState();
    closePanel();
    if (moment?.kind === 'crisis') dispatch({ type: 'resolve_crisis', choiceId: session!.game.activeCrisis!.choices[0].id });
    else if (moment?.kind === 'nuclear') dispatch({ type: 'resolve_nuclear', choice: 'deescalate' });
    else closeMoment();
  }
};

beforeEach(() => {
  setPresenter(null);
  storage.data.clear();
});

describe('taking back an order', () => {
  it('gives back the very same match over random orders of twenty matches', () => {
    let back = 0;
    let refused = 0;
    const reasons = new Map<string, number>();
    for (let seed = 1; seed <= 20; seed++) {
      startMatch(POWERS[seed % 4], seed);
      free();
      for (let turn = 1; turn <= 4 && getAppState().screen === 'playing'; turn++) {
        for (const command of ideas(getAppState().session!, seed * 31 + turn).slice(0, 16)) {
          if (getAppState().screen !== 'playing') break;
          const before = getAppState();
          const copy = structuredClone(before.session!);
          const kept = structuredClone(loadAutosave());
          if (!runCommand(before.session!, command).ok) continue;
          dispatch(command);
          free();
          if (getAppState().screen !== 'playing') break;
          const { undo } = getAppState();
          if (!undo.before) {
            refused++;
            reasons.set(undo.why.replace(/into .*\. /, 'into X. '), (reasons.get(undo.why.replace(/into .*\. /, 'into X. ')) ?? 0) + 1);
            expect(undo.why).toMatch(/\.$/);
            expect(undoOrder()).toBe(false);
            continue;
          }
          expect(undoOrder()).toBe(true);
          const after = getAppState();
          expect(after.session).toEqual(copy);
          expect(after.lastLineTurn).toBe(before.lastLineTurn);
          expect(loadAutosave()).toEqual(kept);
          expect(after.lastEvents).toEqual([]);
          expect(after.notice).toMatchObject({ title: expect.stringMatching(/^Taken back: ./), text: expect.stringMatching(/\.$/) });
          // One step, not two.
          expect(undoOrder()).toBe(false);
          expect(getAppState().undo.why).toBe('One regret at a time. That was it.');
          // The same order again, so that the match goes on.
          if (back++ % 3 === 0) { dispatch(command); free(); }
        }
        if (getAppState().screen !== 'playing') break;
        dispatch({ type: 'end_turn' });
        expect(getAppState().undo.before).toBeNull();
        free();
      }
      quit();
    }
    if (process.env.SHOW) console.log(back, refused, [...reasons]);
    expect(back).toBeGreaterThan(40);
    expect(refused).toBeGreaterThan(10);
  });
});

describe('what cannot be taken back', () => {
  const run = (session: GameSession, command: GameCommand): string | null => {
    const { session: after, events, ok } = runCommand(session, command);
    expect(ok, command.type).toBe(true);
    return undoProblem(session, after, command, events);
  };
  const rich = (faction: FactionId = 'usa'): GameSession => {
    const session = createSession(faction, 5);
    Object.assign(session.game.factions[faction].resources, { influencePoints: 200, economicOutput: 200 });
    return session;
  };
  const own = ({ game }: GameSession): string => Object.values(game.zones).find(z => z.controller === game.playerFaction)!.id;

  it('an order that rolled dice, and one that did not can', () => {
    const session = rich();
    expect(run(session, { type: 'zone_action', actionId: 'explore', zoneId: own(session) })).toBe('The dice have been rolled. They remember.');
    expect(run(session, { type: 'zone_action', actionId: 'fortify', zoneId: own(session) })).toBeNull();
    expect(run(session, { type: 'start_research', techId: Object.values(TECH_TREE).find(t => t.prerequisites.length === 0)!.id })).toBeNull();
  });

  it('a report that has been read', () => {
    const session = rich();
    const zoneId = Object.values(session.game.zones).find(z => z.controller === 'russia')!.id;
    expect(run(session, { type: 'zone_action', actionId: 'intel', zoneId })).toMatch(/report/);
  });

  it('a claim from which a rival\'s forces can be counted, but not one that only looks at water', () => {
    const claims = POWERS.flatMap(faction => {
      const session = rich(faction);
      return Object.values(session.game.zones).filter(z => !z.controller)
        .map(z => ({ type: 'zone_action', actionId: 'claim', zoneId: z.id }) as const)
        .filter(c => runCommand(session, c).ok).map(c => run(session, c));
    });
    const refused = claims.filter(answer => answer !== null);
    expect(refused.length).toBeGreaterThan(0);
    expect(claims.length).toBeGreaterThan(refused.length);
    refused.forEach(answer => expect(answer).toMatch(/^You have looked into .+\. It looked back\.$/));
    // The same claim, when no great power holds what it looks at.
    const session = rich('china');
    const blocked = Object.keys(session.game.zones).map(zoneId => ({ type: 'zone_action', actionId: 'claim', zoneId }) as const)
      .find(c => runCommand(session, c).ok && run(session, c) !== null)!;
    expect(blocked).toBeDefined();
    Object.values(session.game.zones).forEach(z => { if (z.controller && POWERS.includes(z.controller)) z.controller = 'norway'; });
    expect(run(session, blocked)).toBeNull();
  });

  it('an answer, and the end of a turn', () => {
    const session = rich();
    session.game.activeCrisis = {
      id: 'c', type: 'diplomatic_incident', title: 'Test', description: '', urgency: 'immediate', turnsToRespond: 1,
      choices: [{ id: 'a', label: 'A', description: '', consequences: {} }],
    } as never;
    expect(run(session, { type: 'resolve_crisis', choiceId: 'a' })).toMatch(/You have answered/);
    expect(run(rich(), { type: 'end_turn' })).toMatch(/The turn is over/);
  });
});

describe('the store', () => {
  it('forgets the last order at the end of the turn, on loading and in a new match', () => {
    const order = (): void => {
      const { game } = getAppState().session!;
      const zoneId = Object.values(game.zones).find(z => z.controller === game.playerFaction)!.id;
      expect(dispatch({ type: 'zone_action', actionId: 'fortify', zoneId }).ok).toBe(true);
      expect(getAppState().undo).toMatchObject({ before: expect.any(Object), why: '' });
    };
    startMatch('usa', 5);
    free();
    expect(getAppState().undo).toMatchObject({ before: null, why: expect.stringMatching(/Nothing to regret/) });
    order();
    dispatch({ type: 'end_turn' });
    expect(getAppState().undo.before).toBeNull();
    free();
    order();
    loadSession(structuredClone(getAppState().session!));
    expect(getAppState().undo.before).toBeNull();
    free();
    startMatch('usa', 5);
    free();
    order();
    startMatch('usa', 6);
    expect(getAppState().undo.before).toBeNull();
    expect(getAppState().session!.game.turn).toBeLessThan(RULES.maxTurns);
  });

  it('does nothing while a film plays or a window is open', async () => {
    startMatch('usa', 5);
    free();
    const { game } = getAppState().session!;
    const zoneId = Object.values(game.zones).find(z => z.controller === 'usa')!.id;
    dispatch({ type: 'zone_action', actionId: 'fortify', zoneId });
    const ordered = getAppState().session;
    store.showMoment({ key: 'x', kind: 'leader', leaderId: 'putin', tone: 'taunt', message: 'Well.' });
    expect(undoOrder()).toBe(false);
    expect(getAppState().session).toBe(ordered);
    free();
    expect(undoOrder()).toBe(true);
    expect(getAppState().session!.game.log).toEqual(game.log);
  });
});
