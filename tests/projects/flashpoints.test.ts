import { describe, expect, it } from 'vitest';
import { drainEvents } from '../../src/game/events';
import {
  flashpointLeader, flashpointParts, flashpointPoints, flashpointStandings, flashpointTurnsLeft, objectiveValue, openFlashpoints, stepFlashpoints,
} from '../../src/game/flashpoints';
import type { Flashpoint } from '../../src/game/flashpoints';
import { RULES, apAllowance } from '../../src/game/rules';
import type { GameSession } from '../../src/game/session';
import { calculateVictoryPoints } from '../../src/game/state';
import { must, rich } from '../commands/helpers';

/** A contest in Alaska with nobody's forces near, so only the given score and the holder count. */
const contest = (rest: Partial<Flashpoint> = {}, turn = 8): GameSession => {
  const s = rich('usa');
  s.game.turn = turn;
  s.game.militaryUnits = s.game.militaryUnits.filter(u => u.location !== 'alaska');
  s.game.zones.alaska.controller = null;
  s.game.flashpoints = [{
    id: 'f1', zoneId: 'alaska', title: 'Pilot rights', text: '', prize: '25 victory points and 45 influence',
    startedTurn: 6, endsTurn: 8, score: {}, prizeId: 'pilots', points: RULES.flashpoints.points, ...rest,
  }];
  return s;
};

describe('a contested zone', () => {
  it('opens on the promised turn with a prize, a date and two powers in reach', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const s = rich('eu', seed);
      s.game.turn = RULES.flashpoints.fromTurn - 2;
      stepFlashpoints(s.game);
      expect(openFlashpoints(s.game)).toEqual([]);
      s.game.turn = RULES.flashpoints.fromTurn - 1;
      stepFlashpoints(s.game);
      const [f] = openFlashpoints(s.game);
      expect(f.startedTurn).toBe(RULES.flashpoints.fromTurn);
      s.game.turn = f.startedTurn;
      expect(RULES.flashpoints.turns).toContain(flashpointTurnsLeft(s.game, f));
      expect(f.prize).toMatch(/^25 victory points and /);
    }
  });

  it('counts holding, units and a fortified position, and shows it before the turn ends', () => {
    const s = contest({ endsTurn: 9 });
    s.game.zones.alaska.controller = 'usa';
    const { session } = must(s, { type: 'zone_action', actionId: 'fortify', zoneId: 'alaska' });
    const parts = flashpointParts(session.game, 'usa', 'alaska');
    expect(parts.map(p => p.points)).toEqual([RULES.flashpoints.score.control, RULES.flashpoints.score.presence]);
    const adding = flashpointStandings(session.game, session.game.flashpoints![0])[0].adding;
    stepFlashpoints(session.game);
    expect(session.game.flashpoints![0].score.usa).toBe(adding);
  });

  it('gives the winner the points and the prize on the card, once', () => {
    const s = contest({ score: { usa: 6, russia: 5 } });
    s.game.factions.usa.resources.influencePoints = 50;
    const before = calculateVictoryPoints(s.game, 'usa');
    stepFlashpoints(s.game);
    expect(s.game.flashpoints![0].winner).toBe('usa');
    expect(s.game.factions.usa.resources.influencePoints).toBe(95);
    expect(flashpointPoints(s.game, 'usa')).toBe(25);
    expect(calculateVictoryPoints(s.game, 'usa')).toBeGreaterThanOrEqual(before + 25);
    const settled = drainEvents(s.game).find(e => e.kind === 'flashpoint' && e.data.status === 'settled')!;
    expect(settled).toMatchObject({ scope: 'you', importance: 3 });
    expect(settled.text).toMatch(/6 points against 5 for Russia.*25 victory points and .*45 influence/);
    s.game.turn = 9;
    stepFlashpoints(s.game);
    expect(s.game.factions.usa.resources.influencePoints).toBe(95);
  });

  it('gives a tie to nobody and withdraws the prize', () => {
    const s = contest({ score: { usa: 4, china: 4 } });
    const { influencePoints } = s.game.factions.usa.resources;
    expect(flashpointLeader(s.game.flashpoints![0])).toBeNull();
    stepFlashpoints(s.game);
    expect(s.game.flashpoints![0].winner).toBeNull();
    expect(s.game.factions.usa.resources.influencePoints).toBe(influencePoints);
    expect(flashpointPoints(s.game, 'usa') + flashpointPoints(s.game, 'china')).toBe(0);
    expect(drainEvents(s.game).some(e => e.title.startsWith('Nobody wins'))).toBe(true);
  });

  it('runs out when nobody comes', () => {
    const s = contest();
    stepFlashpoints(s.game);
    expect(s.game.flashpoints![0].winner).toBeNull();
    expect(drainEvents(s.game).some(e => e.title.startsWith('Nobody came'))).toBe(true);
  });

  it('pays the other prizes as described', () => {
    const wreck = contest({ prizeId: 'wreck', score: { usa: 3 } });
    stepFlashpoints(wreck.game);
    [9, 10, 11, 12].forEach(turn => {
      wreck.game.turn = turn;
      expect(apAllowance(wreck.game, 'usa')).toBe(RULES.actionPoints + (turn <= 11 ? 1 : 0));
    });
    const builders = contest({ prizeId: 'builders', score: { usa: 3 } });
    stepFlashpoints(builders.game);
    expect(builders.game.projectGrants?.usa).toBe(2);
  });

  it('draws the rivals in while it can still be won, and not after', () => {
    expect(objectiveValue(contest({ score: { usa: 2 } }).game, 'russia', 'alaska')).toBeGreaterThan(40);
    expect(objectiveValue(contest({ score: { usa: 40 } }).game, 'russia', 'alaska')).toBe(0);
    expect(objectiveValue(contest().game, 'russia', 'svalbard')).toBe(0);
  });
});
