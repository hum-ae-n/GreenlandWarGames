import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeStorage } from '../feedback/fakes';
import { createSession } from '../../src/game/session';
import type { GameSession } from '../../src/game/session';
import { runCommand } from '../../src/game/commands';
import { projectInfo } from '../../src/game/grandProjects';
import { knownLog } from '../../src/features/feedback/knownLog';
import type { GameEvt } from '../../src/game/events';

vi.mock('../../src/audio/eventSounds', () => ({ playSound: vi.fn(), playEventSound: vi.fn() }));
vi.mock('../../src/app/music', () => ({
  followTension: vi.fn(), matchMusic: vi.fn(), menuMusic: vi.fn(), worstTension: () => 'cooperation',
}));
const storage = new FakeStorage();
vi.stubGlobal('localStorage', storage);
vi.stubGlobal('window', { localStorage: storage });

const store = await import('../../src/app/store');
const {
  getAppState, dispatch, closeMoment, closePanel, openDossier, openFrontPage, openPanel, loadSession, reopenCrisis, reviewBattle, setPresenter, startMatch,
} = store;

const queued = (): string[] => {
  const { moment, queue } = getAppState();
  return [...(moment ? [moment] : []), ...queue].map(m => m.kind);
};

const CRISIS: NonNullable<GameSession['game']['activeCrisis']> = {
  id: 'test', type: 'diplomatic_incident', title: 'Test', description: '', urgency: 'immediate', turnsToRespond: 1,
  choices: [{ id: 'a', label: 'A', description: '', consequences: {} }],
} as never;

const begin = (change: (session: GameSession) => void = () => undefined, seed = 3): void => {
  const session = structuredClone(createSession('china', seed));
  change(session);
  loadSession(session);
  closePanel();
};

beforeEach(() => setPresenter(null));

describe('after End Turn (ISS-173)', () => {
  it('opens one briefing, after the card of an act or a pact, and nothing but decisions behind it', () => {
    begin();
    const cards: string[] = [];
    for (let i = 0; i < 25 && getAppState().screen === 'playing'; i++) {
      dispatch({ type: 'end_turn' });
      if (getAppState().session!.game.outcome) break;
      let kinds = queued();
      if (kinds[0] === 'act' || kinds[0] === 'pact') {
        cards.push(`${kinds[0]} ${getAppState().session!.game.turn}`);
        // The leaders keep quiet on such a turn, and the card does not come twice.
        expect(getAppState().queue[0]).not.toHaveProperty('leaderLine');
        closeMoment();
        kinds = queued();
      }
      expect(kinds[0]).toBe('briefing');
      expect(kinds.slice(1).every(kind => kind === 'crisis' || kind === 'nuclear')).toBe(true);
      closeMoment();
      const { game } = getAppState().session!;
      if (game.nuclearPrompt) dispatch({ type: 'resolve_nuclear', choice: 'deescalate' });
      if (game.activeCrisis) dispatch({ type: 'resolve_crisis', choiceId: game.activeCrisis.choices[0].id });
      while (getAppState().moment) closeMoment();
    }
    expect(getAppState().screen).toBe('over');
    expect(cards).toEqual(expect.arrayContaining(['act 7', 'act 15']));
  });

  it('shows the card of an act once, also after a reload', () => {
    begin(({ game }) => { game.turn = 6; });
    while (getAppState().moment) closeMoment();
    dispatch({ type: 'end_turn' });
    expect(queued().slice(0, 2)).toEqual(['act', 'briefing']);
    // Closed the tab before looking at it: it comes back. After it has been closed it does not.
    loadSession(structuredClone(getAppState().session!));
    closePanel();
    expect(queued()[0]).toBe('act');
    closeMoment();
    loadSession(structuredClone(getAppState().session!));
    closePanel();
    expect(queued()[0]).toBe('briefing');
    const kept = [...storage.data.values()].some(text => text.includes('card:act_2'));
    expect(kept).toBe(true);
  });

  it('waits for the film, then shows the briefing', async () => {
    begin();
    let finish = (): void => undefined;
    setPresenter(() => new Promise(resolve => { finish = () => resolve(true); }));
    dispatch({ type: 'end_turn' });
    expect(getAppState()).toMatchObject({ presenting: 'turn', moment: null });
    // A second End Turn during the film changes nothing.
    expect(dispatch({ type: 'end_turn' }).ok).toBe(false);
    finish();
    await vi.waitFor(() => expect(getAppState().presenting).toBeNull());
    expect(getAppState().moment?.kind).toBe('briefing');
    expect(getAppState().session!.game.turn).toBe(2);
  });

  it('comes back, already read, from a battle and from the front page', () => {
    begin();
    dispatch({ type: 'end_turn' });
    openFrontPage(1);
    expect(getAppState()).toMatchObject({ panel: 'news', newsTurn: 1, moment: null });
    closePanel();
    expect(getAppState().moment).toMatchObject({ kind: 'briefing', read: true });
    reviewBattle({ zoneId: 'svalbard', attacker: 'china' } as never);
    expect(getAppState().moment?.kind).toBe('battle');
    closeMoment();
    expect(getAppState().moment).toMatchObject({ kind: 'briefing', read: true });
    closeMoment();
    expect(getAppState().moment?.kind === 'briefing').toBe(false);
  });
});

describe('resuming (ISS-164)', () => {
  it('tells what the last turn brought before asking an open question, and changes nothing', () => {
    const played = runCommand(createSession('china', 3), { type: 'end_turn' }).session;
    const saved = structuredClone(played);
    saved.game.activeCrisis = CRISIS;
    const before = structuredClone(saved);
    loadSession(saved);
    closePanel();
    expect(queued()).toEqual(['briefing', 'crisis']);
    expect(getAppState().moment).toMatchObject({ kind: 'briefing', resumed: true });
    expect(getAppState().session).toEqual(before);
  });

  it('has no briefing on the first turn', () => {
    begin();
    expect(queued()).toEqual([]);
    openPanel('objectives');
    expect(getAppState().panel).toBe('objectives');
    closePanel();
  });
});

describe('a crisis that can wait', () => {
  const patient = (session: GameSession): void => {
    session.game.activeCrisis = {
      ...structuredClone(CRISIS), urgency: 'developing', turnsToRespond: 2, dueTurn: session.game.turn + 1,
      timeout: { text: 'Too late.', consequences: {} },
    } as never;
  };

  it('stays away for the rest of the turn once it is put off, and comes back when asked', () => {
    begin(patient);
    expect(queued()).toEqual(['crisis']);
    expect(dispatch({ type: 'defer_crisis' }).ok).toBe(true);
    closeMoment();
    expect(queued()).toEqual([]);
    reopenCrisis();
    expect(queued()).toEqual(['crisis']);
    reopenCrisis();
    expect(queued()).toEqual(['crisis']);
    // Closing it again is allowed: it was already put off this turn.
    closeMoment();
    expect(queued()).toEqual([]);
  });

  it('asks again on the next turn', () => {
    begin(patient);
    dispatch({ type: 'defer_crisis' });
    closeMoment();
    dispatch({ type: 'end_turn' });
    expect(queued()).toContain('crisis');
  });

  it('cannot be closed before it is answered or put off', () => {
    begin(patient);
    closeMoment();
    expect(queued()).toEqual(['crisis']);
  });
});

describe('rivals with faces', () => {
  it('opens the file on a rival, but never on top of a decision', () => {
    begin();
    openDossier('russia');
    expect(getAppState()).toMatchObject({ panel: 'dossier', dossierOf: 'russia' });
    openDossier('usa');
    expect(getAppState().dossierOf).toBe('usa');
    closePanel();
    begin(session => { session.game.activeCrisis = CRISIS; });
    openDossier('russia');
    expect(getAppState().panel).toBeNull();
  });

  it('opens one scene for a finished project, whoever it was taken from', () => {
    begin(session => {
      const { game } = session;
      game.turn = 9;
      Object.assign(game.factions.china.resources, { economicOutput: 300, influencePoints: 200 });
      game.grandProjects = [{
        id: 'polar_cable', paid: { china: projectInfo('polar_cable')!.stages - 1, russia: 2 }, lastPaid: {},
      }];
    });
    closeMoment();
    expect(dispatch({ type: 'fund_project', projectId: 'polar_cable' }).ok).toBe(true);
    expect(queued()).toEqual(['project']);
  });
});

describe('a new match', () => {
  it('leaves How to play closed when the guide is on, and opens it when it is not', () => {
    startMatch('usa', 5, { guided: true });
    expect(getAppState()).toMatchObject({ panel: null, screen: 'playing' });
    expect(getAppState().session!.game.guided).toBe(true);
    startMatch('usa', 5);
    expect(getAppState().panel).toBe('help');
    closePanel();
    expect(queued()).toEqual(['act', 'leader']);
  });

  it('starts at the chosen level', () => {
    startMatch('eu', 5, { difficulty: 'commander' });
    expect(getAppState().session!.game.difficulty).toBe('commander');
  });
});

describe('the log the player reads', () => {
  const evt = (over: object): GameEvt => ({
    id: '1', turn: 1, actor: 'russia', scope: 'rival', importance: 1, title: '', text: '', kind: 'build', zoneId: 'z',
    data: { unitType: 'submarine', unitId: 'u' }, ...over,
  }) as never;
  const campaign = (accepted: boolean, target = 'usa') =>
    evt({ kind: 'policy', target, zoneId: undefined, data: { actionId: 'influence_campaign', accepted } });

  it('hides private acts out of sight and keeps the ones that were seen', () => {
    expect(knownLog([evt({})], 'usa', { z: 'russia' })).toHaveLength(0);
    expect(knownLog([evt({ seen: true })], 'usa', { z: 'russia' })).toHaveLength(1);
    expect(knownLog([evt({ kind: 'claim', data: {} })], 'usa', { z: 'russia' })).toHaveLength(1);
  });

  it('never names who is behind an untraced campaign', () => {
    expect(knownLog([campaign(true)], 'usa', {})[0]).toMatchObject({ actor: 'world', scope: 'world' });
    expect(knownLog([campaign(true, 'eu')], 'usa', {})).toHaveLength(0);
    expect(knownLog([campaign(false)], 'usa', {})[0].actor).toBe('russia');
  });
});
