import { describe, expect, it } from 'vitest';
import { heldZones, turnWords } from '../../src/features/shortcuts/turnWords';
import { stepZone, zonesOfInterest } from '../../src/features/shortcuts/zones';
import { createSession } from '../../src/game/session';
import { claimableZones, threatsTo } from '../../src/game/threats';
import type { FactionId, GameState } from '../../src/types/game';

const board = (): GameState => structuredClone(createSession('usa', 1).game);
const give = (game: GameState, id: string, to: FactionId | null): string => {
  game.zones[id].controller = to;
  return game.zones[id].name;
};
const sentences = (text: string): number => text.split(/[.!?](?:\s|$)/).filter(Boolean).length;

describe('the spoken turn', () => {
  it('names the turn, the zones won and lost, the place and the danger', () => {
    const game = board();
    const before = heldZones(game);
    const [own] = [...before.keys()];
    const free = Object.values(game.zones).find(z => !z.controller)!.id;
    const lost = give(game, own, 'russia');
    const won = give(game, free, 'usa');
    game.turn = 6;
    const text = turnWords(before, game);
    expect(text).toMatch(new RegExp(`^Turn 6: you gained ${won.replace(/[()]/g, '\\$&')} and lost ${lost.replace(/[()]/g, '\\$&')}\\. You are (1st|2nd|3rd|4th) on points\\. `));
    expect(sentences(text)).toBeLessThanOrEqual(4);
    expect(text).not.toMatch(/undefined|NaN|—/);
  });

  it('says so when nothing changed', () => {
    const game = board();
    expect(turnWords(heldZones(game), game)).toContain('you neither gained nor lost a zone.');
  });

  it('keeps a long list short', () => {
    const game = board();
    const before = heldZones(game);
    Object.keys(game.zones).slice(0, 8).forEach(id => give(game, id, 'usa'));
    expect(turnWords(before, game)).toMatch(/gained [^,]+, [^,]+ and \d+ more\./);
  });

  it('puts an announced attack before everything else', () => {
    const game = board();
    const zoneId = [...heldZones(game).keys()][1];
    game.attackPlans = [{ by: 'china', zoneId, turn: game.turn, calmBelow: 0 }];
    game.nuclearReadiness = 'defcon1';
    expect(turnWords(heldZones(game), game)).toContain(`China is massing next to ${game.zones[zoneId].name}.`);
  });

  it('names a danger to the whole match', () => {
    const game = board();
    game.nuclearReadiness = 'defcon1';
    expect(turnWords(heldZones(game), game)).toMatch(/The greatest danger is .*nuclear.*\.$/i);
  });
});

describe('zones of interest', () => {
  it('come threatened first, then contested, claimable and own, each once', () => {
    const game = board();
    const own = [...heldZones(game).keys()];
    game.attackPlans = [{ by: 'china', zoneId: own[2], turn: game.turn, calmBelow: 0 }];
    const claimable = claimableZones(game, 'usa');
    const zones = zonesOfInterest(game, threatsTo(game, 'usa'), claimable);
    expect(zones[0]).toBe(own[2]);
    expect(new Set(zones).size).toBe(zones.length);
    own.forEach(id => expect(zones).toContain(id));
    const calm = own.filter(id => !threatsTo(game, 'usa').some(t => t.zoneId === id) && !claimable.includes(id));
    claimable.forEach(c => calm.forEach(o => expect(zones.indexOf(c)).toBeLessThan(zones.indexOf(o))));
  });

  it('go round in both directions', () => {
    expect(stepZone(['a', 'b', 'c'], null, 1)).toBe('a');
    expect(stepZone(['a', 'b', 'c'], null, -1)).toBe('c');
    expect(stepZone(['a', 'b', 'c'], 'c', 1)).toBe('a');
    expect(stepZone(['a', 'b', 'c'], 'a', -1)).toBe('c');
    expect(stepZone(['a', 'b', 'c'], 'x', 1)).toBe('a');
    expect(stepZone([], 'x', 1)).toBeNull();
  });
});
