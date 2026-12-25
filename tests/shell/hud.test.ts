import { describe, expect, it } from 'vitest';
import { adviceFor } from '../../src/app/advisorTips';
import { endingNext, nuclearStatus, onShowZone, pactLine, panelStatus, relationsOf, rivalsOf, showZone, victoryStatus, winsWithEndTurn } from '../../src/app/hud';
import { createSession } from '../../src/game/session';
import { claimableZones } from '../../src/game/threats';
import { finishLines } from '../../src/game/finishLine';
import { trayGoals } from '../../src/game/goals';
import { MAJOR_POWERS, goalProgress, leadingGoal, placeOf } from '../../src/game/victory';

const majors = [...MAJOR_POWERS];

describe('what the interface says about winning', () => {
  it.each(majors)('gives %s the place and goal that victory.ts gives', faction => {
    const session = createSession(faction, 7);
    const status = victoryStatus(session);
    expect(status.place).toBe(placeOf(session.game, faction));
    expect(status.goal.type).toBe(leadingGoal(goalProgress(session)).type);
    expect(status.goal.reachable).toBe(true);
    expect(trayGoals(session)[2].task).toEqual({ kind: 'match', goal: status.goal.type });
  });

  it('says the same under the Objectives button', () => {
    const session = createSession('usa', 7);
    const { goal, percent, place } = victoryStatus(session);
    const text = panelStatus(session).objectives;
    expect(text).toContain(percent === null ? place : goal.name);
  });

  it('shows no percentage for a goal that only counts places', () => {
    const { goal, percent } = victoryStatus(createSession('eu', 7));
    if (goal.type === 'points') expect(percent).toBeNull();
    else expect(percent).toBe(goal.waiting ? null : goal.progress);
  });
});

describe('the Economy button', () => {
  const deal = (name: string, turnsRemaining: number) => ({
    id: name, type: 'shipping_rights', factions: ['usa', 'canada'], name, description: '', turnsRemaining, isActive: true, signedOnTurn: 1,
    effects: { faction1Gains: {}, faction2Gains: {} },
  }) as never;

  it('names what ends with this turn or the next, and leaves out what has no end', () => {
    const session = createSession('usa', 7);
    session.economy.tradeDeals = [deal('For ever', -1), deal('Later', 5)];
    expect(endingNext(session)).toBeNull();
    session.economy.tradeDeals.push(deal('Shipping Rights with Canada', 2));
    expect(panelStatus(session).economy).toBe('Ends next turn: Shipping Rights');
    session.economy.tradeDeals[2].turnsRemaining = 1;
    expect(panelStatus(session).economy).toBe('Ends this turn: Shipping Rights');
    session.economy.tradeDeals.push(deal('Another', 2));
    expect(panelStatus(session).economy).toBe('2 papers end by next turn');
  });
});

describe('relations', () => {
  it.each(majors)('lists the three rivals of %s, always in the same order', faction => {
    const { game } = createSession(faction, 7);
    expect(rivalsOf(game).map(r => r.faction)).toEqual(MAJOR_POWERS.filter(f => f !== faction));
  });

  it('puts the worst relation first', () => {
    const { game } = createSession('usa', 7);
    const steps = relationsOf(game).map(r => r.step);
    expect(steps).toEqual([...steps].sort((a, b) => b - a));
  });
});

describe('the advisor', () => {
  it.each(majors)('points %s at a zone to claim on the first turn', faction => {
    const session = createSession(faction, 7);
    const [first] = adviceFor(session, null);
    expect(claimableZones(session.game, faction)).toContain(first.zoneId);
    expect(first.message).toContain(session.game.zones[first.zoneId!].name);
  });

  it('stops suggesting a claim that cannot be paid', () => {
    const session = createSession('usa', 7);
    session.game.factions.usa.resources.influencePoints = 0;
    expect(adviceFor(session, null).some(tip => tip.id === 'expand')).toBe(false);
  });
});

describe('the two lines of the left column that used to be cut (ISS-302)', () => {
  /** What fits beside the icon at 1440x900, in the type of the column. Measured in the browser by round8-spine.cjs. */
  const ROOM = { pact: 32, mood: 21 };

  it('names everybody in a pact, and keeps the sentence for the tooltip', () => {
    const { game } = createSession('usa', 7);
    expect(pactLine(game)).toBeNull();
    for (const against of majors) for (const members of [majors.filter(f => f !== against), majors.filter(f => f !== against).slice(0, 2)]) {
      const line = pactLine({ ...game, pact: { against, members, startedTurn: 6 } })!;
      expect(line.text.length, line.text).toBeLessThanOrEqual(ROOM.pact);
      expect(line.text).not.toMatch(/undefined/);
      expect(line.full).toMatch(/^Pact against .+: .+ and .+\. They work together against the leader\.$/);
      expect(line.onYou).toBe(against === 'usa');
    }
    expect(pactLine({ ...game, pact: { against: 'russia', members: ['eu', 'usa'], startedTurn: 6 } })!.text).toBe('You and EU vs Russia');
  });

  it('has a short mood for every alert, and the cause in full', () => {
    const { game } = createSession('usa', 7);
    for (const nuclearReadiness of ['elevated', 'defcon3', 'defcon2', 'defcon1'] as const) {
      const { short, cause } = nuclearStatus({ ...game, nuclearReadiness });
      expect(short.length, short).toBeLessThanOrEqual(ROOM.mood);
      expect(cause).toBe('Tension between the great powers');
    }
  });
});

describe('showing a zone from a dialog', () => {
  it('reaches the mounted screen and stops when it is gone', () => {
    const shown: string[] = [];
    const stop = onShowZone(id => shown.push(id));
    showZone('alaska');
    stop();
    showZone('north_pole');
    expect(shown).toEqual(['alaska']);
  });
});

describe('the line under End turn', () => {
  it('says nothing while nobody is about to win', () => {
    expect(winsWithEndTurn(createSession('usa', 7))).toBeNull();
  });

  it('names the rival that wins when the turn is ended, and nobody with more than a turn to go', () => {
    // A rival on the last turn of a claim: nearly every zone held, and the clock one short.
    const at = (held: number) => {
      const session = createSession('usa', 7);
      const zones = Object.values(session.game.zones);
      zones.filter(z => z.controller !== 'usa').forEach(z => { z.controller = 'eu'; });
      session.game.turn = 14;
      session.game.track!.streaks = { eu: { hegemonic: held } };
      return session;
    };
    const needed = finishLines(at(1)).find(line => line.faction === 'eu')!.needed;
    expect(winsWithEndTurn(at(needed - 1))).toBe('The EU wins when you do');
    expect(winsWithEndTurn(at(needed - 2))).toBeNull();
  });
});
