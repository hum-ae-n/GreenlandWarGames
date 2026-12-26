import { describe, expect, it, vi } from 'vitest';
import { finishLinesOf } from '../../src/game/finishLine';
import { landmarkWorth, nextLandmark } from '../../src/game/landmarks';
import { kindOf, nextStepOf } from '../../src/game/nextStep';
import { RULES, apOf } from '../../src/game/rules';
import type { GameSession } from '../../src/game/session';
import { runCommand } from '../../src/game/commands';
import { MAJOR_POWERS } from '../../src/game/victory';
import { openingOf, playOut, settle, theLine } from './followers';

vi.setConfig({ testTimeout: 900_000 });

const breathe = () => new Promise(resolve => setTimeout(resolve));

const purse = (session: GameSession, economicOutput: number, influencePoints: number): GameSession => {
  const copy = structuredClone(session);
  Object.assign(copy.game.factions[copy.game.playerFaction].resources, { economicOutput, influencePoints });
  return copy;
};

describe('evenings that differ (ISS-344)', () => {
  it('the line hardly ever asks for the same kind of order a third turn running, whatever the goal', async () => {
    const seen = new Map<string, number>();
    let asked = 0;
    let third = 0;
    let bought = 0;
    for (const [n, faction] of MAJOR_POWERS.entries()) for (let i = 0; i < 9; i++) {
      await breathe();
      const from = openingOf(faction, 700 + n * 20 + i, i % 3);
      if (!from) continue;
      // Hegemony is where campaigns used to repeat, so every third match declares it.
      if (i % 3 === 2) from.game.ambitions = { ...from.game.ambitions, [faction]: { id: 'hegemonic', declaredTurn: 7, stepsDone: 0 } };
      let last: string[] = [];
      playOut(from, theLine, i, { onTurn: before => {
        const session = settle(before);
        if (session.game.outcome) return;
        const step = finishLinesOf(session).length > 0 ? null : nextStepOf(session);
        if (step?.brim) bought++;
        const kind = step?.state === 'order' && step.order?.ok ? kindOf(step.order.command!) : null;
        if (!kind) { last = []; return; }
        asked++;
        seen.set(kind, (seen.get(kind) ?? 0) + 1);
        if (last.length === 2 && last.every(k => k === kind)) third++;
        last = [...last.slice(-1), kind];
      } });
    }
    console.log(`The line, ${asked} orders, ${third} of them a third of the same: ${[...seen].sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(', ')}. Money about to spill ${bought} times`);
    expect(asked).toBeGreaterThan(200);
    expect(third / asked).toBeLessThan(0.01);
    ['campaign', 'landmark', 'fortify', 'propose_deal', 'fund_project'].forEach(kind => expect([...seen.keys()]).toContain(kind));
    // No kind of work fills more than a third of the evenings.
    expect(Math.max(...seen.values()) / asked).toBeLessThan(0.34);
    expect(bought).toBeGreaterThan(10);
  });

  it('says what will not fit tonight, and names something to buy that can be bought', () => {
    let looked = 0;
    for (const faction of MAJOR_POWERS) {
      const full = purse(openingOf(faction, 41, 0)!, RULES.economyCap, 60);
      if (finishLinesOf(full).length > 0) continue;
      const step = nextStepOf(full)!;
      if (!step.brim) continue;
      looked++;
      const { what, spill, order } = step.brim;
      expect(what).toBe('economy');
      expect(spill).toBeGreaterThanOrEqual(10);
      expect(order.ok).toBe(true);
      expect(order.price).toMatch(/economy/);
      if (step.order && step.goal !== 'military') expect(kindOf(step.order.command!)).not.toBe(kindOf(order.command!));
      step.ideas?.forEach(idea => expect(kindOf(idea.command!)).not.toBe(kindOf(order.command!)));
      expect(runCommand(full, order.command!).ok).toBe(true);
      // There is an action left for it beside the order of the day.
      expect(apOf(full.game, faction)).toBeGreaterThan(step.order ? 1 : 0);
      // Nothing is said about a purse with room in it.
      expect(nextStepOf(purse(full, 60, 40))?.brim).toBeUndefined();
    }
    expect(looked).toBeGreaterThanOrEqual(3);
  });

  it('offers a landmark with its points, its name and its price once the treasury is full', () => {
    let found = 0;
    for (const faction of MAJOR_POWERS) {
      const session = purse(openingOf(faction, 42, 1)!, RULES.economyCap, 20);
      const step = finishLinesOf(session).length > 0 ? null : nextStepOf(session);
      const order = [step?.order, step?.brim?.order, ...(step?.ideas ?? [])].find(o => o?.command?.type === 'zone_action' && o.command.actionId === 'landmark');
      if (!order) continue;
      found++;
      expect(order.label).toMatch(/^Build landmark in /);
      expect(order.gain.startsWith(`+${landmarkWorth(session.game, order.zoneId!)} points for the ${nextLandmark(session.game, faction).name}`)).toBe(true);
      expect(order.price).toMatch(/^1 AP, \d+ economy$/);
    }
    expect(found).toBeGreaterThanOrEqual(2);
  });

  it('buys nothing on the last evening that does not count at once', () => {
    for (const faction of MAJOR_POWERS) {
      const session = purse(openingOf(faction, 43, 2)!, RULES.economyCap, 60);
      session.game.turn = RULES.maxTurns;
      const brim = finishLinesOf(session).length > 0 ? undefined : nextStepOf(session)?.brim;
      if (brim) expect(['landmark', 'fund_project']).toContain(kindOf(brim.order.command!));
    }
  });
});
