import { describe, expect, it, vi } from 'vitest';
import { counterOf } from '../../src/game/countermoves';
import { apOf } from '../../src/game/rules';
import { MAJOR_POWERS } from '../../src/game/victory';
import { FOLLOWERS, answerIt, followMatch, openingOf, playOut } from '../spine/followers';
import type { FollowerName } from '../spine/followers';
import { playMatch } from './bots';

vi.setConfig({ testTimeout: 300_000 });

const breathe = () => new Promise(resolve => setTimeout(resolve));

describe('the scripted players of the simulation', () => {
  it('all finish their matches without an order that is refused, and the same seed gives the same match', async () => {
    for (const name of Object.keys(FOLLOWERS) as FollowerName[]) for (const [i, faction] of MAJOR_POWERS.entries()) {
      await breathe();
      const run = followMatch(faction, 40 + i, name);
      expect(run.problems, `${name}, ${faction}`).toEqual([]);
      expect(run.session.game.outcome, `${name}, ${faction}`).toBeTruthy();
      expect(run.events.at(-1)!.turn).toBe(run.session.game.outcome!.turn);
      if (i === 0) expect(followMatch(faction, 40, name).session.game.outcome).toEqual(run.session.game.outcome);
    }
  });

  it('differ in what they do with a day: the line stops after its order, the hammer when the actions are gone', async () => {
    const spent = { line: 0, hammer: 0 };
    for (const [i, faction] of MAJOR_POWERS.entries()) for (const name of ['line', 'hammer'] as const) {
      await breathe();
      const from = openingOf(faction, 60 + i, i % 3);
      if (!from) continue;
      let turns = 0;
      let actions = 0;
      let before = 0;
      playOut(from, FOLLOWERS[name], i, {
        onTurn: () => { turns++; before = 0; },
        onOrder: ({ game }) => {
          const left = apOf(game, faction);
          actions += Math.max(0, before - left);
          before = left;
        },
      });
      spent[name] += actions / turns;
    }
    expect(spent.hammer).toBeGreaterThan(spent.line * 1.3);
  });

  it('answer a rival that works against the goal when they can pay, and the competent one weighs it first', async () => {
    let raised = 0;
    let answered = 0;
    for (const [i, faction] of MAJOR_POWERS.entries()) {
      await breathe();
      const seen = new Set<string>();
      const { events, session } = playMatch(faction, 80 + i, 'competent', { onTurn: s => {
        const open = counterOf(s.game);
        if (!open) return;
        seen.add(open.offerId);
        if (answerIt(s)) expect(answerIt(s)).toMatchObject({ type: 'take_opportunity', opportunityId: open.offerId });
      } });
      expect(session.game.outcome).toBeTruthy();
      raised += seen.size;
      answered += events.filter(e => e.kind === 'opportunity' && e.data.status === 'taken' && seen.has(e.data.opportunityId)).length;
    }
    expect(raised).toBeGreaterThan(4);
    expect(answered / raised).toBeGreaterThan(0.5);
  });
});
