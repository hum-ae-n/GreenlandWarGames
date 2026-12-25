import { describe, expect, it } from 'vitest';
import { RULES } from '../../src/game/rules';
import { createSession } from '../../src/game/session';
import { setZoneController } from '../../src/game/state';
import { MAJOR_POWERS } from '../../src/game/victory';
import { CLAIM, checkZoneAction, describeZoneAction, zoneActionCost } from '../../src/game/zoneActions';
import type { FactionId } from '../../src/types/game';
import { playMatch } from './bots';

const PLAIN = RULES.zoneActionCosts.claim.ip;

describe('the opening does not decide the match (ISS-279)', () => {
  it.each(MAJOR_POWERS)('asks more of %s for each claim beyond the plain ones, whoever plays it', faction => {
    const { game } = createSession(faction === 'usa' ? 'eu' : 'usa', 3);
    const ids = Object.keys(game.zones);
    const price = (held: number): number => {
      ids.forEach((id, i) => setZoneController(game, id, i < held ? faction : null));
      return zoneActionCost(game, faction, 'claim').ip!;
    };
    expect([0, 1, CLAIM.plainZones].map(price)).toEqual([PLAIN, PLAIN, PLAIN]);
    expect([1, 2, 5].map(more => price(CLAIM.plainZones + more) - PLAIN)).toEqual([1, 2, 5].map(more => more * CLAIM.step));
  });

  it('shows Russia the price it pays, and says why', () => {
    const { game } = createSession('russia', 3);
    const held = Object.values(game.zones).filter(z => z.controller === 'russia').length;
    const target = Object.keys(game.zones).find(id => checkZoneAction(game, 'russia', 'claim', id).ok)!;
    expect(checkZoneAction(game, 'russia', 'claim', target).cost.ip).toBe(PLAIN + (held - CLAIM.plainZones) * CLAIM.step);
    expect(describeZoneAction(game, 'russia', 'claim', target)).toContain(`you hold ${held}`);
    const usa = createSession('usa', 3).game;
    const free = Object.keys(usa.zones).find(id => usa.zones[id].controller === null)!;
    expect(describeZoneAction(usa, 'usa', 'claim', free)).not.toMatch(/dearer/);
  });

  it('leaves Russia neither far ahead on turn 3 nor in ruins on turn 5', () => {
    const leads: number[] = [];
    let ruined = 0;
    const seeds = Array.from({ length: 24 }, (_, i) => i + 1);
    const points = (game: ReturnType<typeof createSession>['game'], f: FactionId): number => game.factions[f].victoryPoints;
    seeds.forEach(seed => {
      let least = Infinity;
      playMatch('russia', seed, 'competent', { untilTurn: 6, onTurn: ({ game }) => {
        if (game.turn === 3) leads.push(points(game, 'russia') - Math.max(...MAJOR_POWERS.filter(f => f !== 'russia').map(f => points(game, f))));
        if (game.turn >= 3) least = Math.min(least, Object.values(game.zones).filter(z => z.controller === 'russia').length);
      } });
      if (least < 5) ruined++;
    });
    expect(leads.sort((a, b) => a - b)[seeds.length / 2]).toBeLessThan(200);
    expect(ruined).toBeLessThanOrEqual(2);
  }, 240_000);
});
