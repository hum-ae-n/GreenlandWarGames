import { describe, expect, it } from 'vitest';
import { previewCommand, runCommand } from '../../src/game/commands';
import { TIMEOUT_CHOICE, canWait, crisisPending, crisisTurnsLeft, deferralCost, scaleDamage, stepCrisis } from '../../src/game/commands/crisis';
import { createBoatsInIceCrisis, generateCrisis } from '../../src/game/drama';
import { RULES } from '../../src/game/rules';
import { createSession } from '../../src/game/session';
import type { GameSession } from '../../src/game/session';
import { must, rich } from '../commands/helpers';

const later = { type: 'defer_crisis' } as const;

/** Three turns to answer, and a timeout that takes legitimacy. */
const waiting = (turns = 3): GameSession => {
  const s = rich('usa');
  s.game.activeCrisis = {
    id: 'c1', type: 'test', title: 'Oil on the water', description: '', urgency: 'urgent', turnsToRespond: turns,
    dueTurn: s.game.turn + turns - 1,
    choices: [{ id: 'tug', label: 'Send a tug', description: '', consequences: { economicChange: -10 } }],
    timeout: { text: 'The slick reaches the beach.', consequences: { legitimacyChange: -12 } },
  };
  return s;
};

describe('putting a crisis off', () => {
  it('costs more each time, holds up the turn until it is decided, and counts down', () => {
    let s = waiting();
    expect(runCommand(s, { type: 'end_turn' }).ok).toBe(false);
    const prices: number[] = [];
    const lefts: number[] = [];
    while (crisisTurnsLeft(s.game.activeCrisis!) > 1) {
      const price = deferralCost(s.game.activeCrisis!).ip!;
      expect(previewCommand(s, later).cost.ip).toBe(price);
      const before = s.game.factions.usa.resources.influencePoints;
      s = must(s, later).session;
      expect(before - s.game.factions.usa.resources.influencePoints).toBe(price);
      expect(crisisPending(s.game)).toBe(false);
      prices.push(price);
      stepCrisis(s.game);
      s.game.turn++;
      expect(crisisPending(s.game)).toBe(true);
      lefts.push(crisisTurnsLeft(s.game.activeCrisis!));
    }
    expect(prices).toEqual([RULES.crises.deferCost, RULES.crises.deferCost * 2]);
    expect(lefts).toEqual([2, 1]);
  });

  it('still takes an answer on the turn it was put off', () => {
    const { session } = must(waiting(), later);
    expect(must(session, { type: 'resolve_crisis', choiceId: 'tug' }).session.game.activeCrisis).toBeNull();
  });

  it('is free on the last turn, and then brings exactly what the card said', () => {
    const s = waiting(1);
    expect(deferralCost(s.game.activeCrisis!).ip).toBe(0);
    const { session } = must(s, later);
    session.game.eventQueue = [];
    const before = session.game.factions.usa.resources.legitimacy;
    stepCrisis(session.game);
    expect(session.game.activeCrisis).toBeNull();
    expect(session.game.factions.usa.resources.legitimacy).toBe(before - 12);
    const over = session.game.eventQueue.find(e => e.kind === 'crisis_resolved')!;
    expect(over).toMatchObject({ title: 'Oil on the water: time ran out', data: { choiceId: TIMEOUT_CHOICE, success: false } });
    expect(over.text).toMatch(/^The slick reaches the beach\. Result: .*12/);
  });

  it('runs its course through End Turn', () => {
    const s = must(must(waiting(2), later).session, { type: 'end_turn' }).session;
    expect(s.game.activeCrisis).toMatchObject({ id: 'c1', turnsToRespond: 1, deferred: 1 });
    const end = must(must(s, later).session, { type: 'end_turn' });
    expect(end.session.game.activeCrisis?.id).not.toBe('c1');
    expect(end.events.filter(e => e.kind === 'crisis_resolved' && e.data.choiceId === TIMEOUT_CHOICE)).toHaveLength(1);
  });

  const refusals: [string, (s: GameSession) => void, RegExp][] = [
    ['nothing open', s => { s.game.activeCrisis = null; }, /no crisis/],
    ['cannot wait', s => { delete s.game.activeCrisis!.timeout; }, /cannot wait/],
    ['immediate', s => { s.game.activeCrisis!.urgency = 'immediate'; }, /cannot wait/],
    ['twice', s => { s.game.activeCrisis!.deferredTurn = s.game.turn; }, /already put it off/],
    ['poor', s => { s.game.factions.usa.resources.influencePoints = 4; }, /Needs 10 influence, you have 4/],
  ];
  it.each(refusals)('is refused with a reason and changes nothing: %s', (_name, change, reason) => {
    const s = waiting();
    change(s);
    const before = JSON.stringify(s);
    const result = runCommand(s, later);
    expect(result).toMatchObject({ ok: false, reason: expect.stringMatching(reason), events: [] });
    expect(JSON.stringify(result.session)).toBe(before);
  });
});

describe('the crises themselves', () => {
  it('a guided match has the boats in the ice at the end of turn 2, others have nothing then', () => {
    const s = createSession('usa', 5, { guided: true });
    s.game.turn = 2;
    const mild = generateCrisis(s.game)!;
    expect(mild.type).toBe('boats_in_ice');
    const losses = [...mild.choices.map(c => c.consequences), mild.timeout!.consequences];
    losses.forEach(c => {
      expect(c.legitimacyChange ?? 0).toBeGreaterThan(-6);
      expect(c.economicChange ?? 0).toBeGreaterThan(-20);
      expect(c.unitLoss ?? null).toBeNull();
    });
    s.game.guided = false;
    expect(generateCrisis(s.game)).toBeNull();
  });

  it('reach the player with the full number of turns, and can be answered on each of them', () => {
    const s = createSession('usa', 5, { guided: true });
    s.game.turn = 2;
    stepCrisis(s.game);
    s.game.turn = 3;
    const crisis = s.game.activeCrisis!;
    expect(canWait(crisis)).toBe(true);
    expect(crisisTurnsLeft(crisis)).toBe(createBoatsInIceCrisis(s.game).turnsToRespond);
    expect(crisis.dueTurn).toBe(4);
  });

  it('severity makes losses bigger or smaller and leaves gains alone', () => {
    const c = { legitimacyChange: -10, economicChange: 20, tensionChange: [{ faction: 'russia' as const, amount: 10 }, { faction: 'china' as const, amount: -10 }] };
    expect(scaleDamage(c, 1.5)).toMatchObject({ legitimacyChange: -15, economicChange: 20, tensionChange: [{ amount: 15 }, { amount: -10 }] });
    expect(scaleDamage({ economicChange: -1 }, 0.25)).toEqual({ economicChange: -1 });
    expect(scaleDamage(c, 1)).toBe(c);
  });
});
