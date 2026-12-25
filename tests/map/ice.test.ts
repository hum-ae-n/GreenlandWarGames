import { describe, expect, it } from 'vitest';
import { ICE, SEA_ROUTES } from '../../src/game/ice';
import { routePays } from '../../src/features/map/ambient';
import { createFx } from '../../src/features/map/effects';
import { Board } from '../../src/features/map/geometry';
import { lanePath, zoneIce } from '../../src/features/map/iceLook';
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
    const { needed, missing } = zoneIce(winter, 'north_pole')!;
    expect(missing).toBe(needed - winter.factions.usa.resources.icebreakerCapacity);
    expect(zoneIce(rich, 'north_pole')).toMatchObject({ kind: 'pass', missing: 0, needed: zoneIce(winter, 'north_pole')!.needed });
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

  it('has more ships where it pays the player', () => {
    const open: GameState = structuredClone({ ...summer, routesOpened: { nsr: 6, nwp: 6 } });
    open.relations.forEach(r => { r.treaties = []; });
    open.projects = [];
    expect(routePays(open, 'nsr')).toBe(false);
    open.zones.nsr_east.controller = 'usa';
    expect(routePays(open, 'nsr')).toBe(true);
    // Ice that stops the ships stops the money.
    expect(routePays({ ...open, season: 'winter', globalIceExtent: 75 }, 'nsr')).toBe(false);
    expect(routePays(open, 'nowhere')).toBe(false);
  });

  it('shows on the board only once the light has run along it', () => {
    const scene = new Scene({ ...winter, routesOpened: { nsr: 8 } }, new Board(game.zones));
    scene.unopened.add('nsr');
    createFx({ kind: 'route', routeId: 'nsr' }, scene)!.flip!();
    expect(scene.unopened.size).toBe(0);
  });
});
