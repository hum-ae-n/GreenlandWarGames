import { beforeAll, describe, expect, it } from 'vitest';
import { createFx } from '../../src/features/map/effects';
import { Board } from '../../src/features/map/geometry';
import { beatMs, planBeats } from '../../src/features/map/playback';
import { fetchLateEffects } from '../../src/features/map/lateEffects';
import { realmBorders } from '../../src/features/map/realmEffects';
import { Scene } from '../../src/features/map/scene';
import type { FactionId } from '../../src/types/game';
import { everywhere, game, income, news, words } from './helpers';

const board = new Board(game.zones);
const realmOf = (by: FactionId): string[] => Object.values(game.zones).filter(z => z.controller === by).map(z => z.id);
const speech = news('Russia declares its ambition: Arctic hegemony', { actor: 'russia', scope: 'rival', data: { eventId: 'ambition_declared' } } as never);
const clock = news('Russia is two turns from winning', { actor: 'russia', scope: 'rival', importance: 3, data: { eventId: 'final_countdown' } } as never);

beforeAll(fetchLateEffects);

describe('the border of a realm', () => {
  it('is closed, and one line for each part of it', () => {
    const lines = (ids: string[]): number[] => realmBorders(ids.map(id => board.get(id)!)).map(l => {
      const [first, last] = [l[0], l[l.length - 1]];
      expect(Math.hypot(first.x - last.x, first.y - last.y)).toBeLessThan(0.001);
      return l.length - 1;
    });
    expect(lines(['kara'])).toEqual([6]);
    // Two neighbours lose the side they share, two islands keep all of theirs.
    expect(lines(['alaska', 'bering_us'])).toEqual([10]);
    expect(lines(['kara', 'greenland_south'])).toEqual([6, 6]);
    expect(lines([])).toEqual([]);
  });

  it('goes round every power without losing a side', () => {
    (['usa', 'russia', 'canada', 'norway', 'denmark'] as const).forEach(by => {
      const zones = realmOf(by).map(id => board.get(id)!);
      const sides = zones.flatMap(z => z.across.filter(n => n === null || game.zones[n].controller !== by)).length;
      expect(realmBorders(zones).reduce((sum, l) => sum + l.length - 1, 0), by).toBe(sides);
    });
  });
});

describe('the film of the finish line', () => {
  it('takes in the whole realm of a power that says what it wants', () => {
    const [, beat] = planBeats([speech], game, { visible: everywhere, old: game });
    expect([...beat.focus].sort()).toEqual(realmOf('russia').sort());
    expect(beat.steps).toEqual([[{ kind: 'realm', faction: 'russia', zoneIds: realmOf('russia'), mood: 'ambition' }]]);
    expect(words(beat)).toBe('RUSSIA declares its ambition: Arctic hegemony');
    expect(beatMs(beat)).toBeLessThan(2200);
    // It holds no zone back, so nothing on the map waits for it.
    expect(beat.zoneIds).toEqual([]);
  });

  it('turns the lights out last of all, just before the card', () => {
    const beats = planBeats([clock, income()], game, { visible: everywhere, old: game });
    const last = beats[beats.length - 1];
    expect(last.steps[0][0]).toMatchObject({ kind: 'realm', mood: 'countdown', faction: 'russia' });
    expect(last.focus).toEqual([]);
    expect(createFx(last.steps[0][0], new Scene(game, board))).toMatchObject({ wide: true });
  });

  it('does not say "close to winning" in the film that ends on the countdown', () => {
    const near = news('Russia is close to winning', { kind: 'goal', actor: 'russia', scope: 'rival', data: {} } as never);
    const told = (events: (typeof near)[]): string[] => planBeats(events, game, { visible: everywhere, old: game }).map(words);
    expect(told([near]).join(' ')).toContain('close to winning');
    expect(told([near, clock]).join(' ')).not.toContain('close to winning');
  });

  it('tells a power without a zone in words, and nothing twice', () => {
    const homeless = { ...speech, actor: 'eu' as const };
    const [, beat] = planBeats([homeless], game, { visible: everywhere, old: game });
    expect(realmOf('eu')).toEqual([]);
    expect(beat.news?.title).toBe(speech.title);
    expect(planBeats([{ ...clock, actor: 'eu' as const }], game, { visible: everywhere, old: game })).toHaveLength(1);
  });
});
