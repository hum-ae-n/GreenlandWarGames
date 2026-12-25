import { describe, expect, it } from 'vitest';
import { AI_PROFILES, frozenWishes, runRivals } from '../../src/game/ai';
import { drainEvents } from '../../src/game/events';
import { breakersNeeded, icebreakersOf, isLockedFor } from '../../src/game/ice';
import { unitsAt } from '../../src/game/operations';
import { setZoneController } from '../../src/game/state';
import { checkZoneAction } from '../../src/game/zoneActions';
import type { GameState } from '../../src/types/game';
import { playMatch } from '../engine/bots';
import { MAJOR_POWERS } from '../../src/game/victory';
import { addUnit, emptyGame, nextTurn } from './helpers';

/**
 * Every zone has just voted, so nobody can campaign. A power with one zone left asks for votes before it orders ships, and that is right:
 * people bring it back sooner than ice does. What it does about the ice shows when there is nobody to ask.
 */
const noVotes = (state: GameState): void => {
  state.lastVotes = Object.fromEntries(Object.keys(state.zones).map(id => [id, state.turn]));
};

/** China wants the ridge, has no icebreakers of its own to speak of, and holds one zone to build in. */
const WANTED = 'lomonosov_ridge';
const frozen = (seed: number): GameState => {
  const state = emptyGame('usa', seed);
  state.turn = 5;
  state.season = 'winter';
  setZoneController(state, 'high_arctic_east', 'china');
  Object.assign(state.factions.china.resources, { icebreakerCapacity: 0, economicOutput: 300, influencePoints: 40, legitimacy: 80 });
  noVotes(state);
  drainEvents(state);
  return state;
};
const SEEDS = Array.from({ length: 12 }, (_, i) => i + 1);
/** The wish where China's armed icebreaker is sitting now. */
const channelOf = (state: GameState): string | undefined =>
  [WANTED, 'north_pole'].find(id => unitsAt(state, id, 'china').some(u => u.type === 'icebreaker_combat'));

describe('rivals hold a channel open (ISS-267)', () => {
  it('wants what is frozen shut for it, and only that', () => {
    const state = frozen(1);
    expect(AI_PROFILES.china.expansionTargets).toContain(WANTED);
    expect(isLockedFor(state, 'china', WANTED)).toBe(true);
    expect(frozenWishes(state, 'china')).toContain(WANTED);
    state.factions.china.resources.icebreakerCapacity = 99;
    expect(frozenWishes(state, 'china')).toEqual([]);
  });

  it('sends an armed icebreaker that is near, and then the zone can be claimed', () => {
    const sent = SEEDS.filter(seed => {
      const state = frozen(seed);
      addUnit(state, 'china', 'icebreaker_combat', 'high_arctic_east');
      expect(checkZoneAction(state, 'china', 'claim', WANTED).reason).toMatch(/^Frozen/);
      runRivals(state);
      nextTurn(state);
      const channel = channelOf(state);
      if (!channel) return false;
      expect(breakersNeeded(state, channel)).toBeGreaterThan(icebreakersOf(state, 'china'));
      expect(isLockedFor(state, 'china', channel)).toBe(false);
      return true;
    });
    expect(sent.length).toBeGreaterThan(SEEDS.length / 2);
  });

  it('builds one when it has none', () => {
    const built = SEEDS.filter(seed => {
      const state = frozen(seed);
      for (let i = 0; i < 3; i++) {
        runRivals(state);
        nextTurn(state);
        noVotes(state);
        state.factions.china.resources.economicOutput = 300;
      }
      return state.militaryUnits.some(u => u.owner === 'china' && u.type === 'icebreaker_combat');
    });
    expect(built.length).toBeGreaterThan(SEEDS.length / 3);
  });

  it('happens in whole matches', () => {
    let turns = 0;
    MAJOR_POWERS.forEach(player => [51, 52].forEach(seed => playMatch(player, seed, 'claimer', {
      onTurn: ({ game }) => { turns += game.militaryUnits.filter(u => u.owner !== player && u.type === 'icebreaker_combat' && u.status !== 'destroyed'
        && MAJOR_POWERS.includes(u.owner) && breakersNeeded(game, u.location) > icebreakersOf(game, u.owner)).length; },
    })));
    expect(turns).toBeGreaterThan(5);
  }, 120_000);
});
