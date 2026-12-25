import { describe, expect, it } from 'vitest';
import { ICE, SEA_ROUTES } from '../../src/game/ice';
import { createFx } from '../../src/features/map/effects';
import { Board } from '../../src/features/map/geometry';
import { lanePath, zoneIce } from '../../src/features/map/iceLook';
import { clockHeight, clockY, nameTop, plateHeight, plateY, sharedEdge } from '../../src/features/map/labelLayout';
import { filmMs, frostChanges, planBeats } from '../../src/features/map/playback';
import { Scene } from '../../src/features/map/scene';
import { effectMs } from '../../src/features/map/timing';
import type { GameState } from '../../src/types/game';
import { everywhere, game, news, words } from './helpers';

const summer: GameState = { ...game, turn: 7, season: 'summer', globalIceExtent: 62 };
const winter: GameState = { ...game, turn: 8, season: 'winter', globalIceExtent: 62 };

describe('ice on the map', () => {
  it('tells what stops the player from what does not', () => {
    const rich = structuredClone(winter);
    rich.factions.usa.resources.icebreakerCapacity = 40;
    expect(zoneIce(winter, 'giuk_gap')).toBeNull();
    expect(zoneIce(winter, 'north_pole')).toMatchObject({ kind: 'shut' });
    expect(zoneIce(rich, 'north_pole')).toMatchObject({ kind: 'pass', needed: zoneIce(winter, 'north_pole')!.needed });
  });

  it('closes and breaks up with the season card, which takes no longer for it', () => {
    const { freezes, thaws } = frostChanges(summer, winter);
    expect(freezes).toContain('north_pole');
    expect(thaws).toEqual([]);
    expect(frostChanges(winter, summer)).toEqual({ freezes: [], thaws: freezes });
    expect(frostChanges(null, winter)).toEqual({ freezes: [], thaws: [] });

    const [iced] = planBeats([], winter, { visible: everywhere, old: summer });
    const [plain] = planBeats([], winter, { visible: everywhere, old: winter });
    expect(iced.steps.flat().map(e => e.kind)).toEqual(['frost']);
    expect(filmMs([iced])).toBe(filmMs([plain]));
    // With the edge of the ice in the news both play at once.
    const [both] = planBeats([], winter, { visible: everywhere, old: { ...summer, globalIceExtent: 66 } });
    expect(both.steps).toHaveLength(1);
    expect(both.steps[0].map(e => e.kind)).toEqual(['wide', 'frost']);
  });

  it('keeps the ice of the old season until the picture has turned it', () => {
    const scene = new Scene(summer, new Board(game.zones));
    scene.setState(winter);
    scene.iceFrom = summer;
    expect(scene.iceIn('laptev')).toBeNull();
    const fx = createFx({ kind: 'frost', freezes: ['laptev'], thaws: [] }, scene)!;
    expect(fx.flipAt).toBeGreaterThan(0);
    expect(fx.stillAt).toBeGreaterThanOrEqual(fx.flipAt!);
    fx.flip!();
    expect(scene.iceIn('laptev')).not.toBeNull();
    scene.iceFrom = summer;
    scene.release();
    expect(scene.iceFrom).toBeNull();
  });
});

describe('a sea route that opens', () => {
  it.each(SEA_ROUTES.map(r => [r.id, r.name, r.zones] as const))('has its own picture and line: %s', (id, name, zones) => {
    const opened = news(`The ${name} opens for good`, { importance: 3, zoneId: zones[0], data: { eventId: `route_${id}` } } as never);
    const beat = planBeats([opened], winter, { visible: everywhere, old: winter })[1];
    expect(words(beat)).toBe(`The ${name} opens for good. Shipping there pays ${Math.round((ICE.routes.shipping - 1) * 100)}% more`);
    expect(beat.steps).toEqual([[{ kind: 'route', routeId: id }]]);
    expect(beat.focus).toEqual(zones);
    expect(lanePath(id).length).toBeGreaterThan(20);
    expect(effectMs({ kind: 'route', routeId: id })).toBeLessThanOrEqual(2600);
    // The lane passes through every zone it opens.
    const board = new Board(game.zones);
    zones.forEach(z => expect(lanePath(id).some(p => board.zoneAt(p) === z), z).toBe(true));
  });

  it('shows on the board only once the light has run along it', () => {
    const scene = new Scene({ ...winter, routesOpened: { nsr: 8 } }, new Board(game.zones));
    scene.unopened.add('nsr');
    createFx({ kind: 'route', routeId: 'nsr' }, scene)!.flip!();
    expect(scene.unopened.size).toBe(0);
  });
});

describe('marks on the rim (ISS-245)', () => {
  it('never stand on a name', () => {
    for (let r = 28; r <= 220; r += 2) {
      for (const lines of [1, 2]) expect(clockY(r, lines) + clockHeight(r) / 2, `clock at ${r}`).toBeLessThanOrEqual(nameTop(r, lines) - 1);
      // The plate of the zone above, measured from the middle of the zone below it.
      expect(plateY(r) + plateHeight(r) / 2 - Math.sqrt(3) * r, `plate at ${r}`).toBeLessThanOrEqual(nameTop(r, 2) - 1);
    }
  });

  it('make room for each other on a shared edge', () => {
    [false, true].forEach(stormy => {
      const { clock, plate } = sharedEdge(60, stormy);
      expect(Math.sign(clock)).toBe(-Math.sign(plate));
      // The storm sign stands on the right.
      expect(Math.sign(clock)).toBe(stormy ? -1 : 1);
    });
  });
});
