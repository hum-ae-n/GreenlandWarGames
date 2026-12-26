import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeStorage } from '../feedback/fakes';
import { cardOf } from '../../src/app/moments';
import { forwardHook } from '../../src/features/briefing/hook';
import { heldZones, turnWords } from '../../src/features/shortcuts/turnWords';
import type { GameEvt } from '../../src/game/events';
import { finishLines } from '../../src/game/finishLine';
import type { GameSession } from '../../src/game/session';
import { at, meet } from '../ambitions/helpers';

vi.mock('../../src/audio/eventSounds', () => ({ playSound: vi.fn(), playEventSound: vi.fn() }));
vi.mock('../../src/app/music', () => ({ followTension: vi.fn(), matchMusic: vi.fn(), menuMusic: vi.fn(), worstTension: () => 'cooperation' }));
const storage = new FakeStorage();
vi.stubGlobal('localStorage', storage);
vi.stubGlobal('window', { localStorage: storage });
const { closeMoment, closePanel, getAppState, loadSession } = await import('../../src/app/store');

const news = (session: GameSession, ...eventIds: string[]): void => {
  const turn = session.game.turn - 1;
  session.game.log = [...(session.game.log ?? []), ...eventIds.map((eventId, i): GameEvt => ({
    id: `n${i}`, turn, actor: 'world', scope: 'world', importance: 3, title: eventId, text: '', kind: 'world', data: { eventId },
  }) as GameEvt)];
};

const running = (): GameSession => {
  // Late enough for any clock to run.
  const session = at(14);
  session.game.activeCrisis = null;
  session.game.nuclearPrompt = null;
  meet(session, 'russia', 'hegemonic');
  return session;
};

describe('the card of a countdown', () => {
  beforeEach(() => storage.data.clear());

  it('opens once, before the briefing, and not again after a reload', () => {
    const session = running();
    news(session, 'final_countdown');
    loadSession(session);
    closePanel();
    expect(getAppState().moment).toMatchObject({ kind: 'countdown' });
    expect(getAppState().pages, 'a card is a page too').toBe(1);
    closeMoment();
    expect(getAppState().moment?.kind).toBe('briefing');
    loadSession(structuredClone(getAppState().session!));
    closePanel();
    expect(getAppState().moment?.kind).toBe('briefing');
  });

  it('stays away when the clock has been stopped, and comes back when only a scene stood in its way', () => {
    const stopped = at(10);
    news(stopped, 'final_countdown');
    if (!finishLines(stopped).some(line => line.running && !line.mine)) expect(cardOf(stopped)).toBeNull();
    const both = running();
    news(both, 'final_countdown', 'act_2');
    expect(cardOf(both)).toMatchObject({ kind: 'countdown' });
  });
});

describe('the words about a countdown', () => {
  it('come first in the briefing, and not at all on the slip beside the banner', () => {
    const session = running();
    const [line] = finishLines(session);
    expect(line.running).toBe(true);
    expect(forwardHook(session)).toMatchObject({ kind: 'finish', tone: 'bad', title: line.title, text: line.text });
    const beside = forwardHook(session, true);
    expect(beside.kind).not.toBe('finish');
    expect(beside.title).not.toContain(line.name);
  });

  it('are the first thing a screen reader hears after the turn', () => {
    const { game } = running();
    expect(turnWords(heldZones(game), game, 'Russia wins in 2 turns: Hegemony')).toMatch(/^Russia wins in 2 turns: Hegemony\. Turn \d+: you /);
  });
});
