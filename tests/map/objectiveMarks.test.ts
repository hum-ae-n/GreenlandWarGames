import { describe, expect, it } from 'vitest';
import { flashpointMarks, intentMarks, projectMarks } from '../../src/features/map/objectiveMarks';
import { GRAND_PROJECTS } from '../../src/game/grandProjects';
import { rivalView } from '../../src/game/rivalMind';
import type { FactionId, GameState } from '../../src/types/game';
import { playMatch } from '../engine/bots';
import { game } from './helpers';

const RIVALS: FactionId[] = ['usa', 'russia', 'china', 'eu', 'canada', 'norway', 'denmark'];

describe('marks of the long game', () => {
  it('are none for a save from before they existed', () => {
    const state = structuredClone(game);
    for (const key of ['grandProjects', 'flashpoints', 'rivalMinds', 'projectGrants']) delete (state as unknown as Record<string, unknown>)[key];
    expect([...intentMarks(state), ...projectMarks(state), ...flashpointMarks(state)]).toEqual([]);
  });

  it('put a rough intent in the rival\'s own zone, and name a zone only when the player knows it', () => {
    let rough = 0;
    let exact = 0;
    for (let seed = 0; seed < 4; seed++) {
      playMatch('usa', 60 + seed, seed % 2 ? 'competent' : 'claimer', { onTurn: ({ game: state }) => {
        intentMarks(state).forEach(m => {
          const { intent } = rivalView(state, m.by);
          expect(RIVALS).toContain(m.by);
          if (m.exact) {
            exact++;
            expect(intent).toMatchObject({ detail: 'exact', zoneId: m.zoneId });
          } else {
            rough++;
            expect(state.zones[m.zoneId].controller).toBe(m.by);
          }
        });
      } });
    }
    expect(rough).toBeGreaterThan(0);
    expect(exact).toBeGreaterThan(0);
  }, 120_000);

  it('show who builds, how far, and who leads a contest for how long', () => {
    const [site] = GRAND_PROJECTS;
    const state = {
      ...game, turn: 5,
      grandProjects: [{ id: site.id, zoneId: 'kara', paid: { russia: 2, usa: 1 }, lastPaid: {} }],
    } as GameState;
    expect(projectMarks(state)).toEqual([{ projectId: site.id, zoneId: 'kara', faction: 'russia', paid: 2, stages: site.stages, finished: false }]);
    const done = { ...state, grandProjects: [{ ...state.grandProjects![0], owner: 'usa' as const }] };
    expect(projectMarks(done)[0]).toMatchObject({ faction: 'usa', paid: site.stages, finished: true });
  });
});
