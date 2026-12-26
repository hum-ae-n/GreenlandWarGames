import { describe, expect, it } from 'vitest';
import { AMBITIONS, ambitionChoices, ambitionLean, ambitionOf, ambitionSteps, checkAmbition, declareAmbition, exposedBonus, mayChoose, stepAmbitions } from '../../src/game/ambitions';
import type { AmbitionId } from '../../src/game/ambitions';
import { previewCommand, runCommand } from '../../src/game/commands';
import { drainEvents } from '../../src/game/events';
import { matchGoal, trayGoals } from '../../src/game/goals';
import { trackOf } from '../../src/game/history';
import { RULES, apOf, needOf, ownGoalOf } from '../../src/game/rules';
import { MAJOR_POWERS, evaluateEnd, goalInfo, goalProgress, progressTo, updateStreaks } from '../../src/game/victory';
import { at, meet } from './helpers';

const IDS: AmbitionId[] = ['hegemonic', 'economic', 'diplomatic', 'military', 'scientific', 'nobel_peace'];

describe('the choice', () => {
  it.each(MAJOR_POWERS)('gives %s three goals from turn 7, its own among them', faction => {
    expect(ambitionChoices(at(6, faction))).toEqual([]);
    const s = at(7, faction);
    const choices = ambitionChoices(s);
    expect(choices).toHaveLength(3);
    expect(new Set(choices.map(c => c.id)).size).toBe(3);
    const own = ownGoalOf(faction)!;
    if (goalProgress(s).find(g => g.type === own)!.reachable) expect(choices.map(c => c.id)).toContain(own);
    choices.forEach(c => {
      expect(c.steps).toHaveLength(3);
      expect(c.why).toMatch(/\d/);
      expect(c.gives).toMatch(/\d.*instead of/);
      expect(`${c.name} ${c.why} ${c.gives} ${c.steps.join(' ')}`).not.toMatch(/undefined|NaN|\.\.|\u2013|\u2014/);
      if (c.bestTurn !== null) expect(c.bestTurn).toBeGreaterThan(7);
    });
  });

  it('follows the state of the match', () => {
    IDS.filter(id => id !== 'scientific').forEach(id => {
      const s = at(9);
      meet(s, 'usa', id);
      expect(ambitionChoices(s).map(c => c.id), id).toContain(id);
    });
  });

  it('never holds a goal that nobody can reach in time (ISS-289)', () => {
    for (const faction of MAJOR_POWERS) for (let turn = AMBITIONS.fromTurn; turn <= RULES.maxTurns; turn++) {
      const s = at(turn, faction);
      const choices = ambitionChoices(s);
      expect(mayChoose(s)).toBe(choices.length > 0);
      choices.forEach(c => expect(c.bestTurn, `${faction} ${turn} ${c.id}`).toBeLessThanOrEqual(RULES.maxTurns));
      // Peace is only on the list with at least one friend to start from (ISS-292).
      if (choices.some(c => c.id === 'nobel_peace')) expect(goalProgress(s).find(g => g.type === 'nobel_peace')!.detail).toMatch(/^Cooperation with [123]/);
    }
    const late = at(RULES.maxTurns);
    expect(ambitionChoices(late)).toEqual([]);
    expect(checkAmbition(late, 'hegemonic')).toMatchObject({ ok: false, reason: expect.stringContaining('memoirs') });
  });

  it('is free, binds, and stays open until it is made', () => {
    const s = at(12);
    const [first, second] = ambitionChoices(s);
    expect(previewCommand(s, { type: 'declare_ambition', ambition: first.id })).toEqual({ ok: true, cost: { ap: 0 } });
    const left = IDS.find(id => !ambitionChoices(s).some(c => c.id === id))!;
    expect(checkAmbition(s, left).ok).toBe(false);
    const { session, events, ok } = runCommand(s, { type: 'declare_ambition', ambition: first.id });
    expect(ok).toBe(true);
    expect(apOf(session.game, 'usa')).toBe(apOf(s.game, 'usa'));
    expect(events).toMatchObject([{ kind: 'world', actor: 'usa', importance: 2, data: { eventId: 'ambition_declared' } }]);
    expect(ambitionChoices(session)).toEqual([]);
    expect(runCommand(session, { type: 'declare_ambition', ambition: second.id }).ok).toBe(false);
  });

  it('is the goal for the match until it is made, and then the next step is', () => {
    const s = at(8);
    expect(trayGoals(s)[2]).toMatchObject({ title: 'Choose what you want to win by', place: 'ambition' });
    const declared = runCommand(s, { type: 'declare_ambition', ambition: 'diplomatic' });
    // Whatever was on offer, the step stands in the tray.
    const session = declared.ok ? declared.session : (declareAmbition(s, 'usa', 'diplomatic'), s);
    const [step] = ambitionSteps(session, 'usa');
    expect(trayGoals(session)[2]).toMatchObject({ title: step.text, task: { goal: 'diplomatic' } });
    expect(trayGoals(session)[2].text).toContain(step.pays);
  });
});

describe('what a declaration is worth', () => {
  it.each(IDS)('%s gets easier, for a rival as for the player, and never without a turn of warning', id => {
    // Rivals have no laboratories, so science is measured for whoever plays.
    MAJOR_POWERS.forEach(f => {
      const s = at(8, id === 'scientific' ? f : 'usa');
      const before = needOf(s.game, f);
      declareAmbition(s, f, id);
      const after = needOf(s.game, f);
      expect(after.turns[id]).toBe(Math.max(AMBITIONS.eases.fewestTurns, before.turns[id] - 1));
      expect(after).not.toEqual(before);
      expect(after.turns[id]).toBeGreaterThanOrEqual(2);
      IDS.filter(other => other !== id).forEach(other => expect(after.turns[other]).toBe(before.turns[other]));
      expect(goalInfo(id, f, s.game).howToWin).not.toBe(goalInfo(id, f).howToWin);
      expect(progressTo(s, f, id).needed).toBe(after.turns[id]);
    });
  });

  it('does not win the match on the spot', () => {
    const s = at(10);
    trackOf(s.game).streaks.usa = { economic: 2 };
    declareAmbition(s, 'usa', 'economic');
    expect(evaluateEnd(s)).toBeNull();
    expect(trackOf(s.game).streaks.usa!.economic).toBe(1);
  });

  it('makes a power easier to campaign against once its clock runs', () => {
    const s = at(10);
    declareAmbition(s, 'russia', 'hegemonic');
    expect(exposedBonus(s.game, 'russia')).toBe(0);
    trackOf(s.game).streaks.russia = { hegemonic: 1 };
    expect(exposedBonus(s.game, 'russia')).toBe(AMBITIONS.exposed);
    expect(exposedBonus(s.game, 'china')).toBe(0);
  });
});

describe('rivals', () => {
  it('declare one after the other on turns 7 to 9, and never science', () => {
    for (const player of MAJOR_POWERS) {
      const s = at(6, player);
      const seen: number[] = [];
      for (; s.game.turn <= 10; s.game.turn++) {
        stepAmbitions(s);
        drainEvents(s.game).filter(e => e.kind === 'world' && e.data.eventId === 'ambition_declared').forEach(e => {
          expect(e).toMatchObject({ importance: 2, scope: 'rival' });
          seen.push(e.turn);
        });
      }
      expect(seen).toEqual([7, 8, 9]);
      MAJOR_POWERS.filter(f => f !== player).forEach(f => expect(ambitionOf(s.game, f)!.id).not.toBe('scientific'));
      expect(ambitionOf(s.game, player)).toBeUndefined();
    }
  });

  it('take the goal they are nearest to', () => {
    const s = at(12);
    meet(s, 'china', 'nobel_peace');
    updateStreaks(s);
    stepAmbitions(s);
    expect(ambitionOf(s.game, 'china')?.id).toBe('nobel_peace');
  });

  it('lean towards what they have said, and against whoever is about to win', () => {
    const s = at(10);
    const treaty = { key: 'propose_treaty', kind: 'court' as const, target: 'eu' as const };
    expect(ambitionLean(s.game, 'russia', treaty)).toBe(1);
    declareAmbition(s, 'russia', 'diplomatic');
    expect(ambitionLean(s.game, 'russia', treaty)).toBeGreaterThan(1);
    declareAmbition(s, 'eu', 'diplomatic');
    trackOf(s.game).streaks.eu = { diplomatic: 1 };
    expect(ambitionLean(s.game, 'china', treaty)).toBeLessThan(1);
    expect(ambitionLean(s.game, 'china', { key: 'extract', kind: 'consolidate' })).toBe(1);
  });
});

describe('the three steps', () => {
  it.each(['usa', 'russia'] as const)('pay %s once each, in order', faction => {
    const s = at(12);
    declareAmbition(s, faction, 'economic');
    const res = s.game.factions[faction].resources;
    const [first, second] = ambitionOf(s.game, faction)!.marks!;
    expect(first).toBeLessThan(second);
    const paid = (): [number, number] => {
      const before = { ...res };
      stepAmbitions(s);
      return [res.influencePoints - before.influencePoints, res.economicOutput - before.economicOutput];
    };
    expect(paid()).toEqual([0, 0]);
    trackOf(s.game).income[faction] = first;
    expect(paid()).toEqual([AMBITIONS.steps[0].influencePoints, 0]);
    expect(paid()).toEqual([0, 0]);
    // Losing it again and coming back pays nothing.
    trackOf(s.game).income[faction] = 0;
    expect(paid()).toEqual([0, 0]);
    trackOf(s.game).income[faction] = second;
    expect(paid()).toEqual([0, AMBITIONS.steps[1].economicOutput]);
    meet(s, faction, 'economic');
    res.influencePoints = 100;
    expect(paid()).toEqual([0, 0]);
    updateStreaks(s);
    expect(paid()).toEqual([AMBITIONS.steps[2].influencePoints, 0]);
    expect(paid()).toEqual([0, 0]);
    expect(ambitionSteps(s, faction).every(step => step.done)).toBe(true);
  });

  it('are never two for the same thing', () => {
    IDS.forEach(id => MAJOR_POWERS.forEach(f => {
      const s = at(8);
      meet(s, f, id);
      declareAmbition(s, f, id);
      const [a, b] = ambitionOf(s.game, f)!.marks!;
      expect(a, `${f} ${id}`).not.toBe(b);
      expect(new Set(ambitionSteps(s, f).map(step => step.text)).size).toBe(3);
    }));
  });
});

describe('the goal for the match when the points are gone', () => {
  const behind = (turn: number, gap: number) => {
    const s = at(turn);
    s.game.factions.usa.victoryPoints = 83;
    (['russia', 'china', 'eu'] as const).forEach((f, i) => { s.game.factions[f].victoryPoints = i === 0 ? 83 + gap : 60; });
    return s;
  };

  it('names overtaking only while it can be done', () => {
    expect(trayGoals(behind(5, 40))[2].title).toBe('Overtake Russia on points');
    const late = behind(17, 376);
    // Until it is made, the choice of a goal has this place, whatever the points say.
    expect(trayGoals(late)[2].title).toBe('Choose what you want to win by');
    const lost = matchGoal(late, false);
    expect(lost.title).not.toContain('Overtake');
    expect(lost.text).toMatch(/^Points are as good as lost: 376 behind Russia with 4 turns left/);
  });

  it('says so plainly when nothing else is open', () => {
    const s = behind(20, 376);
    const goal = trayGoals(s)[2];
    expect(goal.title).toBe('Decide who wins instead of you');
    expect(goal.text).toContain('No other way to win is open either');
    expect(RULES.maxTurns).toBe(20);
  });
});
