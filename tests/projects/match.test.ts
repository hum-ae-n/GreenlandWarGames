import { describe, expect, it, vi } from 'vitest';
import { previewCommand, runCommand } from '../../src/game/commands';
import { flashpointPoints } from '../../src/game/flashpoints';
import { fundingIdeas, projectPoints } from '../../src/game/grandProjects';
import { RULES } from '../../src/game/rules';
import { createSession } from '../../src/game/session';
import type { GameSession } from '../../src/game/session';
import { MAJOR_POWERS } from '../../src/game/victory';
import type { FactionId } from '../../src/types/game';
import { playMatch } from '../engine/bots';

vi.setConfig({ testTimeout: 180_000 });

/** The competent bot, which also pays for every project worth paying for. */
const playBuilder = (faction: FactionId, seed: number, onTurn: (s: GameSession) => void): GameSession => {
  let s = createSession(faction, seed);
  while (!s.game.outcome) {
    onTurn(s);
    for (const { projectId, value } of fundingIdeas(s.game, faction)) {
      const command = { type: 'fund_project', projectId } as const;
      if (value >= 45 && previewCommand(s, command).ok) s = runCommand(s, command).session;
    }
    s = playMatch(faction, seed, 'competent', { from: s, untilTurn: s.game.turn + 1 }).session;
  }
  return s;
};

describe('whole matches with projects and contests', () => {
  it('give a builder something to spend on, and stay under a third of the winning total', () => {
    let turns = 0;
    let full = 0;
    let extra = 0;
    let total = 0;
    MAJOR_POWERS.forEach(faction => {
      for (let seed = 1; seed <= 6; seed++) {
        const { game } = playBuilder(faction, seed, s => {
          const r = s.game.factions[faction].resources;
          if (s.game.turn === 1) return;
          turns++;
          if (r.economicOutput >= RULES.economyCap || r.influencePoints >= RULES.influenceCap) full++;
        });
        const top = MAJOR_POWERS.reduce((a, b) => (game.factions[a].victoryPoints >= game.factions[b].victoryPoints ? a : b));
        extra += projectPoints(game, top) + flashpointPoints(game, top);
        total += game.factions[top].victoryPoints;
      }
    });
    expect(full / turns).toBeLessThan(0.2);
    expect(extra / total).toBeLessThan(1 / 3);
    expect(extra).toBeGreaterThan(0);
  });

  it('are the same twice for the same seed', () => {
    const run = (): string => JSON.stringify(playBuilder('eu', 4, () => undefined));
    expect(run()).toBe(run());
  });

  it('can be finished from a save made before any of this existed', () => {
    const old = playMatch('russia', 9, 'competent', { untilTurn: 8 }).session;
    const { game } = structuredClone(old);
    (['grandProjects', 'projectGrants', 'flashpoints', 'extraActionUntil', 'difficulty', 'guided', 'rivalMinds'] as const)
      .forEach(key => { delete (game as unknown as Record<string, unknown>)[key]; });
    // A crisis from that time has neither a deadline nor a timeout, so it has to be answered at once.
    game.activeCrisis = {
      id: 'old', type: 'old', title: 'An old crisis', description: '', urgency: 'urgent', turnsToRespond: 2,
      choices: [{ id: 'x', label: 'Answer', description: '', consequences: {} }],
    };
    const loaded = JSON.parse(JSON.stringify({ ...old, game })) as GameSession;
    expect(runCommand(loaded, { type: 'defer_crisis' }).reason).toMatch(/cannot wait/);
    const answered = runCommand(loaded, { type: 'resolve_crisis', choiceId: 'x' });
    expect(answered.ok).toBe(true);
    expect(playMatch('russia', 9, 'competent', { from: answered.session }).session.game.outcome).toBeTruthy();
  });
});
