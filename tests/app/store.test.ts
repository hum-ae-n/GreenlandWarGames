import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeStorage } from '../feedback/fakes';
import { createSession } from '../../src/game/session';
import type { GameSession } from '../../src/game/session';
import { runCommand } from '../../src/game/commands';
import { projectInfo } from '../../src/game/grandProjects';
import { knownLog } from '../../src/features/feedback/knownLog';
import type { GameEvt } from '../../src/game/events';

// A whole match is played here, which is slow on a busy machine.
vi.setConfig({ testTimeout: 60_000 });
vi.mock('../../src/audio/eventSounds', () => ({ playSound: vi.fn(), playEventSound: vi.fn() }));
vi.mock('../../src/app/music', () => ({
  followTension: vi.fn(), matchMusic: vi.fn(), menuMusic: vi.fn(), worstTension: () => 'cooperation',
}));
const storage = new FakeStorage();
vi.stubGlobal('localStorage', storage);
vi.stubGlobal('window', { localStorage: storage });

const { updateSettings } = await import('../../src/features/settings/settingsStore');
const { sceneKey } = await import('../../src/features/scenes');
const { oneScene } = await import('../../src/features/briefing/results');
const { isQuietTurn } = await import('../../src/features/briefing/quiet');
const store = await import('../../src/app/store');
const {
  getAppState, dispatch, closeMoment, closePanel, openDossier, openFrontPage, openPanel, loadSession, reopenCrisis, reviewBattle, setPresenter, skipToEnd, startMatch, openBriefing, dismissSlip, quit,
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

beforeEach(() => {
  setPresenter(null);
  // Every turn has its briefing here. What the quiet ones do instead has tests of its own below.
  // Cut scenes are off, except where they are what is tested.
  updateSettings({ briefing: 'full', scenes: 'off' });
});

describe('after End Turn (ISS-173)', () => {
  it('opens one briefing, after a scene or a card, and nothing but decisions behind it', () => {
    updateSettings({ scenes: 'on' });
    begin();
    const cards: string[] = [];
    for (let i = 0; i < 25 && getAppState().screen === 'playing'; i++) {
      dispatch({ type: 'end_turn' });
      if (getAppState().session!.game.outcome) break;
      let kinds = queued();
      if (['scene', 'pact', 'countdown'].includes(kinds[0])) {
        const { moment } = getAppState();
        const name = moment?.kind === 'scene' ? sceneKey(moment.scene) : kinds[0];
        cards.push(`${name} ${getAppState().session!.game.turn}`);
        // The leaders keep quiet when a new act or a card opens, and nothing of the kind comes twice.
        if (name !== 'scene:ambition' && !/scene:(route|broken|battle|tension|signed|zone)/.test(name)) expect(getAppState().queue[0]).not.toHaveProperty('leaderLine');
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
    // Act III can lose its place to a rarer scene of the same turn. No kind of scene comes twice; a pact can be formed anew.
    const scenes = cards.map(c => c.split(' ')[0]).filter(name => name.startsWith('scene:'));
    expect(new Set(scenes).size).toBe(scenes.length);
    expect(cards).toEqual(expect.arrayContaining(['scene:act_2 7']));
  });

  it('shows the scene of an act once, and none after a reload', () => {
    updateSettings({ scenes: 'on' });
    begin(({ game }) => { game.turn = 6; });
    while (getAppState().moment) closeMoment();
    dispatch({ type: 'end_turn' });
    expect(queued()[0]).toBe('scene');
    expect(getAppState().moment).toMatchObject({ scene: { kind: 'act', act: 2 } });
    // The tab was closed in the middle of it. It was seconds long, and it is over.
    loadSession(structuredClone(getAppState().session!));
    closePanel();
    expect(queued()[0]).toBe('briefing');
    expect([...storage.data.values()].some(text => text.includes('scene:act_2'))).toBe(true);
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

/** The seed of a match whose first turn is quiet. */
const quietStart = (change: (session: GameSession) => void = () => undefined): number => {
  for (let seed = 1; seed < 80; seed++) {
    const session = structuredClone(createSession('china', seed));
    change(session);
    const { session: after, events } = runCommand(session, { type: 'end_turn' });
    if (isQuietTurn(after, events)) return seed;
  }
  throw new Error('No quiet turn in 80 matches.');
};

describe('a quiet turn (ISS-262)', () => {
  beforeEach(() => updateSettings({ briefing: 'auto' }));

  it('opens no window, and its slip leaves with the first order', () => {
    begin(undefined, quietStart());
    dispatch({ type: 'end_turn' });
    expect(queued()).toEqual([]);
    expect(getAppState().slip?.turn?.events.length).toBeGreaterThan(0);
    // An order that is refused changes nothing.
    expect(dispatch({ type: 'fund_project', projectId: 'nothing' }).ok).toBe(false);
    expect(getAppState().slip).not.toBeNull();
    const zoneId = Object.keys(getAppState().session!.game.zones).find(id =>
      runCommand(getAppState().session!, { type: 'zone_action', actionId: 'claim', zoneId: id }).ok)!;
    expect(dispatch({ type: 'zone_action', actionId: 'claim', zoneId }).ok).toBe(true);
    expect(getAppState().slip).toBeNull();
  });

  it('turns into the whole briefing when asked, and can be put away', () => {
    begin(undefined, quietStart());
    dispatch({ type: 'end_turn' });
    openBriefing();
    expect(getAppState()).toMatchObject({ slip: null, moment: { kind: 'briefing', key: 'briefing:1' } });
    closeMoment();
    expect(queued()).toEqual([]);
    begin(undefined, quietStart());
    dispatch({ type: 'end_turn' });
    dismissSlip();
    expect(getAppState()).toMatchObject({ slip: null, moment: null });
  });

  it('is told in full when the player prefers that, and at the start of a guided match', () => {
    const seed = quietStart();
    updateSettings({ briefing: 'full' });
    begin(undefined, seed);
    dispatch({ type: 'end_turn' });
    expect(queued()).toEqual(['briefing']);

    updateSettings({ briefing: 'auto' });
    begin(session => { session.game.guided = true; }, seed);
    dispatch({ type: 'end_turn' });
    expect(queued()[0]).toBe('briefing');
  });
});

describe('one sequence after End turn', () => {
  beforeEach(() => updateSettings({ briefing: 'auto', scenes: 'on' }));
  const asked = (session: GameSession): void => {
    session.game.activeCrisis = { ...structuredClone(CRISIS), urgency: 'developing', turnsToRespond: 3, dueTurn: session.game.turn + 3, timeout: { text: '', consequences: {} } } as never;
  };

  it('has the account of the turn at the head of the question it ends with, and no page before it', () => {
    begin(asked);
    dispatch({ type: 'defer_crisis' });
    dispatch({ type: 'end_turn' });
    expect(getAppState().flow).toBe(true);
    expect(queued().filter(kind => kind !== 'scene')).toEqual(['crisis']);
    while (getAppState().moment?.kind === 'scene') closeMoment();
    const { moment } = getAppState();
    expect(moment?.kind === 'crisis' && moment.turn?.length).toBeGreaterThan(0);
    // Skip never passes a question.
    expect(skipToEnd()).toBe(false);
    expect(queued()).toEqual(['crisis']);
  });

  it('is skipped in one go to the map, and the note has the rest', () => {
    updateSettings({ briefing: 'full' });
    begin(({ game }) => { game.turn = 6; });
    while (getAppState().moment) closeMoment();
    dispatch({ type: 'end_turn' });
    expect(queued().length).toBeGreaterThan(1);
    if (queued().some(kind => kind === 'crisis' || kind === 'nuclear')) return;
    expect(skipToEnd()).toBe(true);
    expect(getAppState()).toMatchObject({ moment: null, queue: [], flow: false });
    expect(getAppState().slip?.turn?.events.length).toBeGreaterThan(0);
    expect(skipToEnd()).toBe(false);
  });
});

describe('a reload (ISS-372)', () => {
  const reload = (): void => {
    const kept = JSON.parse(JSON.stringify(getAppState().session!)) as GameSession;
    quit();
    loadSession(kept);
  };

  it('brings back the note of a quiet turn, not the whole briefing', () => {
    updateSettings({ briefing: 'auto' });
    begin(undefined, quietStart());
    dispatch({ type: 'end_turn' });
    reload();
    expect(queued()).toEqual([]);
    expect(getAppState().slip).toMatchObject({ key: 'slip:1' });
    expect(getAppState().slip?.turn?.events.length).toBeGreaterThan(0);
  });

  it('opens nothing once the note or the briefing has been closed', () => {
    updateSettings({ briefing: 'auto' });
    begin(undefined, quietStart());
    dispatch({ type: 'end_turn' });
    dismissSlip();
    reload();
    expect(getAppState()).toMatchObject({ slip: null, moment: null, queue: [] });

    updateSettings({ briefing: 'full' });
    begin(undefined, quietStart());
    dispatch({ type: 'end_turn' });
    closeMoment();
    reload();
    expect(getAppState()).toMatchObject({ slip: null, moment: null, queue: [] });
  });

  it('does not bring the note back over an order that has put it away', () => {
    updateSettings({ briefing: 'auto' });
    begin(undefined, quietStart());
    dispatch({ type: 'end_turn' });
    const zoneId = Object.keys(getAppState().session!.game.zones).find(id =>
      runCommand(getAppState().session!, { type: 'zone_action', actionId: 'claim', zoneId: id }).ok)!;
    dispatch({ type: 'zone_action', actionId: 'claim', zoneId });
    reload();
    expect(getAppState()).toMatchObject({ slip: null, moment: null });
  });

  it('keeps a briefing that was not read, and reads an older save as before', () => {
    updateSettings({ briefing: 'full' });
    begin(undefined, quietStart());
    dispatch({ type: 'end_turn' });
    reload();
    expect(getAppState().moment).toMatchObject({ kind: 'briefing', resumed: true });
    closeMoment();
    const old = structuredClone(getAppState().session!);
    delete old.game.heard;
    loadSession(old);
    expect(getAppState().moment).toMatchObject({ kind: 'briefing', resumed: true });
  });

  it('asks a question that is still open, and nothing else once the turn has been read', () => {
    updateSettings({ briefing: 'full' });
    begin(undefined, quietStart());
    dispatch({ type: 'end_turn' });
    closeMoment();
    const open = structuredClone(getAppState().session!);
    open.game.activeCrisis = structuredClone(CRISIS);
    loadSession(open);
    expect(queued()).toEqual(['crisis']);
  });
});

describe('an answer and what it brings (ISS-247)', () => {
  const choice = (consequences: object, more: object = {}) => ({ id: 'a', label: 'Do it', description: '', consequences, ...more });
  const withCrisis = (...choices: object[]) => (session: GameSession): void => {
    session.game.activeCrisis = { ...structuredClone(CRISIS), choices } as never;
  };
  const answer = () => dispatch({ type: 'resolve_crisis', choiceId: 'a' });

  it('tells an achievement, the leader, shots and a lost zone on one page', () => {
    begin(withCrisis(choice({
      achievementUnlock: 'peacemaker', leaderReaction: { leader: 'putin', context: 'threat' },
      triggerCombat: { zone: 'svalbard', attacker: 'russia' }, zoneControlChange: { zone: 'svalbard', newController: 'russia' },
    })));
    expect(answer().ok).toBe(true);
    expect(queued()).toEqual(['result']);
    const { moment } = getAppState();
    if (moment?.kind !== 'result') throw new Error('no result');
    expect(moment.result).toMatchObject({ subject: 'Test', title: 'Do it', achievements: ['peacemaker'], leaderLine: { leaderId: 'putin' } });
    expect(moment.result.battle?.zoneId).toBe('svalbard');
    expect(moment.result.details.join(' ')).toMatch(/Russia takes Svalbard.*exchange fire/);
    // The scene is there to be watched, and the page comes back after it.
    reviewBattle(moment.result.battle!);
    expect(getAppState().moment?.kind).toBe('battle');
    closeMoment();
    expect(getAppState().moment).toMatchObject({ kind: 'result', read: true });
    closeMoment();
    expect(queued()).toEqual([]);
  });

  it('leaves luck and a plain answer to the slip', () => {
    begin(withCrisis(choice({ legitimacyChange: 5 }, { successChance: 50, failureConsequences: { legitimacyChange: -5 } })));
    answer();
    expect(getAppState()).toMatchObject({ moment: null, slip: { result: { stamp: expect.stringMatching(/^It (worked|backfired)$/) } } });
    begin(withCrisis(choice({ legitimacyChange: 5, leaderReaction: { leader: 'putin', context: 'threat' } })));
    answer();
    expect(getAppState()).toMatchObject({ moment: null, slip: { result: { stamp: 'Decided', leaderLine: { leaderId: 'putin' } } } });
  });

  it('tells the first of two answers at the top of the second question', () => {
    begin(session => {
      withCrisis(choice({ legitimacyChange: 5 }))(session);
      session.game.nuclearPrompt = { level: 'defcon2', cause: 'A test' };
    });
    expect(queued()).toEqual(['nuclear', 'crisis']);
    expect(dispatch({ type: 'resolve_nuclear', choice: 'maintain' }).ok).toBe(true);
    expect(getAppState().moment).toMatchObject({ kind: 'crisis', told: { stamp: 'Holding' } });
    expect(queued()).toEqual(['crisis']);
  });

  it('keeps an open question through a reload, the title screen and an attempt to close it', () => {
    begin(session => {
      withCrisis(choice({ legitimacyChange: 5 }))(session);
      session.game.nuclearPrompt = { level: 'defcon2', cause: 'A test' };
    });
    const back = (): void => { const kept = structuredClone(getAppState().session!); quit(); loadSession(kept); closePanel(); };
    back();
    expect(queued()).toEqual(['nuclear', 'crisis']);
    dispatch({ type: 'resolve_nuclear', choice: 'maintain' });
    back();
    expect(queued()).toEqual(['crisis']);
    closeMoment();
    expect(queued()).toEqual(['crisis']);
    expect(dispatch({ type: 'end_turn' }).ok).toBe(false);
    answer();
    back();
    expect(queued()).toEqual([]);
  });

  it('shows the launch, and then the end', () => {
    begin(session => { session.game.nuclearPrompt = { level: 'defcon2', cause: 'A test' }; });
    dispatch({ type: 'resolve_nuclear', choice: 'escalate' });
    expect(getAppState().moment).toMatchObject({ kind: 'result', result: { stamp: 'Launch confirmed' } });
    closeMoment();
    expect(getAppState().screen).toBe('over');
  });
});

describe('an order and what it brings', () => {
  const achievement = (id: string) => ({ key: id, kind: 'achievement', achievementId: id }) as const;
  const line = { key: 'line', kind: 'leader', leaderId: 'putin', tone: 'threat', message: 'Hm.' } as const;
  const battle = { key: 'b', kind: 'battle', battle: {}, playerFaction: 'usa' } as never;

  it('is one scene, with rewards and the leader in it', () => {
    expect(oneScene([], line)).toEqual([line]);
    expect(oneScene([achievement('a')], null)).toEqual([achievement('a')]);
    expect(oneScene([achievement('a'), achievement('b')], line)).toMatchObject([{ kind: 'achievement', achievementId: 'a', more: { achievements: ['b'], leaderLine: { message: 'Hm.' } } }]);
    expect(oneScene([battle, achievement('a')], line)).toMatchObject([{ kind: 'battle', more: { achievements: ['a'], leaderLine: { leaderId: 'putin' } } }]);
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
  it('opens on the map, with the guide or without', () => {
    startMatch('usa', 5, { guided: true });
    expect(getAppState()).toMatchObject({ panel: null, screen: 'playing' });
    expect(getAppState().session!.game.guided).toBe(true);
    startMatch('usa', 5);
    expect(getAppState().panel).toBeNull();
    expect(queued()).toEqual([]);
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
