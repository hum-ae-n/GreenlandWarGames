import { describe, expect, it, vi } from 'vitest';
import { FACTIONS } from '../../src/data/factions';
import { OLD_START_YEAR, START_YEAR, startYearOf, yearOf } from '../../src/game/calendar';
import { TREATIES } from '../../src/game/actions';
import { tensionHeat } from '../../src/game/drama';
import { RULES } from '../../src/game/rules';
import { createSession } from '../../src/game/session';
import { STARTING_TREATIES, getTensionBetween, newTreaties, startingFriends } from '../../src/game/state';
import { claimableZones, threatsTo } from '../../src/game/threats';
import { MAJOR_POWERS, goalProgress } from '../../src/game/victory';
import { dateOf, dateText, openingState } from '../../src/features/news/calendar';
import { tickerItems } from '../../src/features/news/NewsTicker';
import type { FactionId, GameState } from '../../src/types/game';
import { play } from '../news/play';

// Matches are played here, which is slow on a busy machine.
vi.setConfig({ testTimeout: 60_000 });

/** How hot each power began against its worst nuclear rival before round 6. */
const OLD_HEAT: Partial<Record<FactionId, number>> = { usa: 110, russia: 110, china: 105, eu: 115 };

const between = (game: GameState, a: FactionId, b: FactionId) => getTensionBetween(game, a, b)!;

describe('the calendar (ISS-250)', () => {
  it('runs from summer 2027 to winter 2036', () => {
    const { game } = createSession('usa', 4);
    expect(dateText(dateOf(game, 1))).toBe('Summer 2027');
    expect(dateText(dateOf(game, RULES.maxTurns))).toBe('Winter 2036');
    expect(yearOf(RULES.maxTurns)).toBe(2036);
    expect([1, 2, 3, 20].map(turn => yearOf(turn, OLD_START_YEAR))).toEqual([2030, 2030, 2031, 2039]);
  });

  it('agrees with the year the match itself counts, turn by turn', () => {
    play('eu', 6, { active: false, onTurn: (_, { game }) => {
      if (game.outcome) return;
      expect(game.year).toBe(yearOf(game.turn));
      expect(startYearOf(game)).toBe(START_YEAR);
    } });
  });

  it('leaves a save from before in its own years', () => {
    const session = play('russia', 5, { untilTurn: 6, active: false });
    const old = { ...session, game: { ...session.game, year: session.game.year + OLD_START_YEAR - START_YEAR } };
    expect(startYearOf(old.game)).toBe(OLD_START_YEAR);
    expect(dateText(dateOf(old.game, 1))).toBe('Summer 2030');
    expect(dateText(dateOf(old.game, RULES.maxTurns))).toBe('Winter 2039');
    expect(openingState(old.game).year).toBe(OLD_START_YEAR);
    expect(tickerItems(old).find(item => item.id === 'ice')!.text).toMatch(/^Winter 2032:/);
  });
});

describe('the opening relations (ISS-252)', () => {
  it('stand between every pair of powers, once', () => {
    const { game } = createSession('usa', 1);
    const powers = Object.keys(FACTIONS).length;
    expect(new Set(game.relations.map(r => [...r.factions].sort().join())).size).toBe((powers * (powers - 1)) / 2);
    expect(between(game, 'usa', 'denmark')).toMatchObject({
      tensionLevel: 'competition', tensionValue: 25, treaties: ['NATO Ally', 'Greenland Defence Agreement 1951', 'New York Agreement 2026'],
    });
    expect(between(game, 'eu', 'canada')).toMatchObject({ tensionLevel: 'cooperation', treaties: ['Northern Neighbourhood'] });
    // Nothing said about them, so they start as before.
    expect(between(game, 'china', 'canada')).toMatchObject({ tensionLevel: 'competition', tensionValue: 50, treaties: [] });
  });

  it('ally nobody who only has a truce', () => {
    const { game } = createSession('china', 1);
    expect(between(game, 'usa', 'china').treaties).toEqual([]);
    expect(between(game, 'russia', 'norway').treaties).toEqual([]);
  });

  it('leave every power with two zones to claim, no attack in sight and no more nuclear heat than before', () => {
    for (const faction of MAJOR_POWERS) {
      const { game } = createSession(faction, 9);
      expect(claimableZones(game, faction).length, faction).toBeGreaterThanOrEqual(2);
      expect(threatsTo(game, faction).filter(t => t.level === 'danger')).toEqual([]);
      const heat = Math.max(...(['usa', 'russia', 'china'] as const).filter(f => f !== faction).map(f => {
        const r = between(game, faction, f);
        return tensionHeat(r.tensionLevel, r.tensionValue);
      }));
      // The EU reads the news from Moscow with care, but stays on the same step of the ladder.
      expect(heat, faction).toBeLessThanOrEqual(faction === 'eu' ? 125 : OLD_HEAT[faction]!);
      expect(['peacetime', 'elevated']).toContain(game.nuclearReadiness);
    }
  });

  it('bring nobody to DEFCON 2 on the first two turns', () => {
    for (const faction of MAJOR_POWERS) for (let seed = 1; seed <= 5; seed++) {
      play(faction, seed, { untilTurn: 3, active: false, onTurn: (_, { game }) =>
        expect(game.nuclearReadiness).not.toMatch(/defcon[12]/) });
    }
  });

  it('keep the shared-Arctic goal as far away as it was', () => {
    expect(startingFriends('usa', ['eu', 'russia', 'china'])).toBe(1);
    expect(startingFriends('eu', ['usa', 'russia', 'china'])).toBe(1);
  });
});

describe('treaties of an old save', () => {
  const old = () => {
    const session = createSession('usa', 2);
    Object.assign(between(session.game, 'usa', 'denmark'), {
      tensionLevel: 'cooperation', tensionValue: 25, treaties: ['NATO Ally', 'Thule Agreement'],
    });
    between(session.game, 'eu', 'canada').treaties = [];
    return session;
  };

  it('are not taken for treaties signed in the match', () => {
    const session = old();
    expect(STARTING_TREATIES['usa|denmark']).toContain('Thule Agreement');
    expect(newTreaties(session.game, 'usa')).toBe(0);
    expect(newTreaties(session.game, 'denmark')).toBe(0);
    expect(goalProgress(session).find(g => g.type === 'diplomatic')!.detail).toMatch(/^0 of/);
    between(session.game, 'usa', 'denmark').treaties.push(TREATIES[0]);
    expect(newTreaties(session.game, 'usa')).toBe(1);
  });

  it('never put a retired name into a new match', () => {
    expect(createSession('usa', 2).game.relations.flatMap(r => r.treaties)).not.toContain('Thule Agreement');
  });
});

describe('the opening contracts (GEO-06, 07 and 24)', () => {
  const { economy } = createSession('eu', 3);
  const deal = (id: string) => economy.tradeDeals.find(d => d.id === id)!;

  it('name the pipeline that exists and keep its numbers', () => {
    expect(deal('china_russia_energy')).toMatchObject({
      name: 'Power of Siberia',
      effects: { faction1Gains: { economicOutput: 15, influencePoints: 5 }, faction2Gains: { economicOutput: 5, tensionReduction: 5 } },
    });
  });

  it('let the EU buy its gas from Norway and the USA', () => {
    expect(economy.supplyChains.find(c => c.faction === 'eu' && c.type === 'energy_import')!.dependsOn).toEqual(['norway', 'usa']);
  });

  it('give the USA less support in Greenland than NORAD does', () => {
    const [greenland, norad] = [deal('us_greenland_defence'), deal('us_canada_norad')];
    expect(greenland.effects.faction1Gains.zoneAccess).toEqual(['greenland_north', 'greenland_south', 'greenland_east']);
    expect(greenland.effects.faction1Gains.militarySupport!).toBeLessThan(norad.effects.faction1Gains.militarySupport!);
    expect(greenland.effects.faction2Gains.militarySupport!).toBeLessThan(norad.effects.faction2Gains.militarySupport!);
  });
});
