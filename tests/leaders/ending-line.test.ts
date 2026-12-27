// The last word of a match is not the last word of the match before (outside review after round 11).
import { describe, expect, it } from 'vitest';
import { endingLine } from '../../src/app/endingLine';
import { forgetLines } from '../../src/app/leaderLines';
import { createSession } from '../../src/game/session';
import { MAJOR_POWERS } from '../../src/game/victory';
import type { FactionId } from '../../src/types/game';

const ended = (me: FactionId, winner: FactionId, seed: number) => {
  const session = createSession(me, seed);
  const { game } = session;
  MAJOR_POWERS.forEach((f, i) => { game.factions[f].victoryPoints = 200 + i * 7; });
  game.factions[winner].victoryPoints = 300;
  game.turn = 20;
  game.outcome = {
    type: 'points', turn: 20, winner, runnerUp: MAJOR_POWERS.find(f => f !== winner)!, result: winner === me ? 'victory' : 'defeat',
  } as never;
  return session;
};

describe('the last word', () => {
  it.each(MAJOR_POWERS)('of a match won by %s on points is another one each time', winner => {
    const me = MAJOR_POWERS.find(f => f !== winner)!;
    const said = [1, 2, 3, 4, 5].map(seed => {
      forgetLines();
      const line = endingLine(ended(me, winner, seed))!.message;
      expect(line).not.toMatch(/[{}]|undefined|NaN/);
      return line;
    });
    expect(new Set(said).size).toBe(said.length);
  });

  it('is another one when the player wins twice, and the same one when the page is drawn again', () => {
    forgetLines();
    const first = ended('usa', 'usa', 11);
    const said = endingLine(first)!.message;
    expect(endingLine(first)!.message).toBe(said);
    forgetLines();
    expect(endingLine(ended('usa', 'usa', 12))!.message).not.toBe(said);
  });

  it('is another one after a rematch on the same seed', () => {
    forgetLines();
    const said = endingLine(ended('china', 'russia', 21))!.message;
    forgetLines();
    expect(endingLine(ended('china', 'russia', 21))!.message).not.toBe(said);
  });

  it('boasts of no margin when there is hardly any', () => {
    for (let seed = 30; seed < 40; seed++) {
      forgetLines();
      const session = ended('usa', 'russia', seed);
      session.game.factions.usa.victoryPoints = 299;
      expect(endingLine(session)!.message).not.toMatch(/\b1 points|by 1\b/i);
    }
  });
});
