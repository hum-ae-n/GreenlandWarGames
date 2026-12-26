import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { GameState } from '../../src/types/game';
import { createFx } from '../../src/features/map/effects';
import { Board } from '../../src/features/map/geometry';
import { fetchArt } from '../../src/features/map/landmarkArt';
import { Scene } from '../../src/features/map/scene';
import { game } from './helpers';

vi.stubGlobal('window', {});

const built: GameState = { ...game, landmarks: [{ id: 'opera', zoneId: 'alaska', by: 'usa', turn: 4 }] };
const sceneOf = (state: GameState): Scene => new Scene(state, new Board(state.zones));
const seen = (scene: Scene): unknown => scene.view(scene.board.get('alaska')!).landmark;

beforeAll(fetchArt);

describe('a landmark on the board', () => {
  it('stands in its zone, and an old match has none', () => {
    expect([seen(sceneOf(built)), seen(sceneOf(game))]).toEqual(['opera', null]);
  });

  it('waits for its moment in the film, and is there from then on', () => {
    const scene = sceneOf(game);
    scene.setState(built);
    scene.held.add('alaska');
    expect(seen(scene)).toBeNull();
    const fx = createFx({ kind: 'landmark', zoneId: 'alaska', faction: 'usa' }, scene)!;
    fx.begin!();
    expect(seen(scene)).toBeNull();
    // The rest of the zone is still held, but the building is up.
    fx.flip!();
    expect(seen(scene)).toBe('opera');
    scene.release();
    expect(seen(scene)).toBe('opera');
  });

  it('is hidden under its scaffolding when the player builds it, and forgets that with the next state', () => {
    const scene = sceneOf(built);
    const fx = createFx({ kind: 'landmark', zoneId: 'alaska', faction: 'usa' }, scene)!;
    fx.begin!();
    expect(seen(scene)).toBeNull();
    fx.flip!();
    scene.setState(game);
    expect(seen(scene)).toBeNull();
  });

  it('flies the flag of whoever holds the zone', () => {
    const scene = sceneOf({ ...built, zones: { ...built.zones, alaska: { ...built.zones.alaska, controller: 'russia' } } });
    expect(scene.view(scene.board.get('alaska')!)).toMatchObject({ owner: 'russia', landmark: 'opera' });
  });
});
