import { describe, expect, it, vi } from 'vitest';
import { FakeStorage } from '../feedback/fakes';
import type { GameCommand, GameSession } from '../../src/game/session';
import type { FactionId } from '../../src/types/game';
import { Walker } from './walk';
import type { TurnWalk } from './walk';

vi.setConfig({ testTimeout: 60_000 });
vi.mock('../../src/audio/eventSounds', () => ({ playSound: vi.fn(), playEventSound: vi.fn() }));
vi.mock('../../src/app/music', () => ({ followTension: vi.fn(), matchMusic: vi.fn(), menuMusic: vi.fn(), worstTension: () => 'cooperation' }));

const line = vi.hoisted(() => ({
  /** Takes the bot's orders. Null while the store itself runs one. */
  take: null as ((command: GameCommand) => unknown) | null,
}));
vi.mock('../../src/game/commands', async original => {
  const actual = await original<typeof import('../../src/game/commands')>();
  return { ...actual, runCommand: (session: GameSession, command: GameCommand) => (line.take ? line.take(command) : actual.runCommand(session, command)) };
});
const storage = new FakeStorage();
// SCENES=off plays the same matches without cut scenes, to compare.
if (process.env.SCENES === 'off') storage.data.set('arctic_dominion_settings', '{"scenes":"off"}');
vi.stubGlobal('localStorage', storage);
vi.stubGlobal('window', { localStorage: storage });

const { getAppState, dispatch, closeMoment, closePanel, loadSession } = await import('../../src/app/store');
const { playMatch } = await import('../engine/bots');
const { createSession } = await import('../../src/game/session');

/** Scenes that came with an order, match by match. */
const ordered: string[][] = [];

const walk = (faction: FactionId, seed: number): TurnWalk[] => {
  const session = createSession(faction, seed);
  loadSession(session);
  closePanel();
  const walker = new Walker(faction, seed, getAppState, closeMoment, command => {
    const { take } = line;
    line.take = null;
    try { return dispatch(command); } finally { line.take = take; }
  });
  line.take = command => walker.order(command);
  try { playMatch(faction, seed, 'competent', { from: session }); } finally { line.take = null; }
  ordered.push(walker.orderScenes);
  return walker.turns;
};

const POWERS: FactionId[] = ['usa', 'russia', 'china', 'eu'];
/** More matches for a closer look: SEEDS=20 npx vitest run tests/app/screens.test.ts */
const SEEDS = Number(process.env.SEEDS ?? 2);

describe('from End turn to the next order (ISS-247, ISS-262)', () => {
  const turns = POWERS.flatMap(faction => Array.from({ length: SEEDS }, (_, i) => walk(faction, 11 + i)).flat());
  const spread = turns.reduce<Record<number, number>>((all, { screens }) => ({ ...all, [screens.length]: (all[screens.length] ?? 0) + 1 }), {});
  const isScene = (screen: string): boolean => screen.startsWith('scene ');
  if (process.env.SEEDS) {
    const scenes = [...turns.flatMap(t => t.screens.filter(isScene).map(s => s.slice(6))), ...ordered.flat()]
      .reduce<Record<string, number>>((all, kind) => ({ ...all, [kind]: (all[kind] ?? 0) + 1 }), {});
    console.log(turns.length, 'turns, by the number of screens', spread, 'scenes in', ordered.length, 'matches', scenes);
  }
  const story = ({ faction, seed, turn, screens }: TurnWalk): string => `${faction} ${seed} turn ${turn}: ${screens.join(', ')}`;

  it('plays enough to tell', () => {
    expect(turns.length).toBeGreaterThan(100);
  });

  it('is never more than three screens, results included', () => {
    expect(turns.filter(t => t.screens.length > 3).map(story)).toEqual([]);
  });

  it('is at most two on 85 of 100 turns', () => {
    const share = turns.filter(t => t.screens.length <= 2).length / turns.length;
    expect(share, turns.filter(t => t.screens.length > 2).map(story).join('\n')).toBeGreaterThanOrEqual(0.85);
  });

  it('waits for the player once at most, and a question is always the last step (one sequence)', () => {
    // A cut scene ends by itself. What an answer brought comes after it, and a second question can stand beside the first.
    const waiting = ({ screens }: TurnWalk): string[] => screens.filter(s => !isScene(s) && s !== 'result');
    turns.forEach(t => {
      const steps = waiting(t);
      if (steps.length > 1) expect(steps.every(s => s === 'crisis' || s === 'nuclear'), story(t)).toBe(true);
      const first = t.screens.findIndex(s => s === 'crisis' || s === 'nuclear');
      if (first >= 0) expect(t.screens.slice(first).every(s => ['crisis', 'nuclear', 'result'].includes(s)), story(t)).toBe(true);
    });
    // After the film: one more screen at most on nine turns of ten.
    expect(turns.filter(t => t.screens.length <= 1).length / turns.length).toBeGreaterThanOrEqual(0.9);
  });

  it('is none at all after a quiet turn', () => {
    expect(turns.some(t => t.screens.length === 0)).toBe(true);
  });

  it('never has a window for an achievement or a leader alone', () => {
    turns.forEach(t => t.screens.filter(s => !isScene(s)).forEach(kind => expect(['briefing', 'crisis', 'nuclear', 'result', 'pact', 'countdown']).toContain(kind)));
  });

  it('has at most one scene or card a turn, before everything else, and every kind once a match except the acts', () => {
    turns.forEach(t => {
      const big = t.screens.map((s, i) => ({ s, i })).filter(({ s }) => isScene(s) || s === 'pact' || s === 'countdown');
      expect(big.length, story(t)).toBeLessThanOrEqual(1);
      big.forEach(({ i }) => expect(i, story(t)).toBe(0));
    });
    const matches = POWERS.flatMap(faction => Array.from({ length: SEEDS }, (_, i) => turns.filter(t => t.faction === faction && t.seed === 11 + i)));
    matches.forEach((match, i) => {
      const seen = [...match.flatMap(t => t.screens.filter(isScene).map(s => s.slice(6))), ...ordered[i]].filter(kind => kind !== 'act');
      expect(new Set(seen).size, seen.join()).toBe(seen.length);
    });
  });
});
