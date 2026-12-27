import { describe, expect, it } from 'vitest';
import { sceneAfter, sceneKey } from '../../src/features/scenes/choose';
import { SCENE_KINDS } from '../../src/features/scenes/types';
import type { SceneKind } from '../../src/features/scenes/types';
import type { GameEvt } from '../../src/game/events';
import { createSession } from '../../src/game/session';
import type { GameSession } from '../../src/game/session';

const base = createSession('usa', 5);
const evt = (kind: string, data: object, more: object = {}): GameEvt =>
  ({ id: `${kind}1`, turn: 1, actor: 'usa', scope: 'you', importance: 2, title: '', text: '', kind, data, ...more }) as unknown as GameEvt;

const copy = (change: (session: GameSession) => void = () => undefined): GameSession => {
  const session = structuredClone(base);
  change(session);
  return session;
};
const relation = ({ game }: GameSession, other: string) => game.relations.find(r => r.factions.includes('usa') && r.factions.includes(other as never))!;

/** For each kind: the event, and what the match looks like after it. */
const CASES: Record<SceneKind, { events: GameEvt[]; after?: (session: GameSession) => void; before?: (session: GameSession) => void }> = {
  battle: { events: [evt('battle', { attacker: 'usa', defender: 'russia', zoneId: 'kara' }, { zoneId: 'kara' })] },
  tension: { events: [evt('nuclear', { from: 'elevated', to: 'defcon3', cause: '' })] },
  act: { events: [evt('world', { eventId: 'act_2' }, { actor: 'world' })] },
  ambition: {
    events: [evt('world', { eventId: 'ambition_declared' }, { actor: 'russia' })],
    after: ({ game }) => { game.ambitions = { russia: { id: 'hegemonic', declaredTurn: 7, stepsDone: 0 } } as never; },
  },
  route: { events: [evt('world', { eventId: 'route_nsr' }, { actor: 'world', zoneId: 'nsr_west' })] },
  broken: {
    before: s => { relation(s, 'russia').treaties = ['Test Treaty']; },
    after: s => { relation(s, 'russia').treaties = ['Test Treaty']; },
    events: [evt('deal', { dealName: 'Test Treaty', status: 'cancelled' }, { actor: 'russia', target: 'usa' })],
  },
  signed: { events: [], after: s => { relation(s, 'china').treaties = [...relation(s, 'china').treaties, 'Fresh Treaty']; } },
  zone: { events: [evt('claim', { previousOwner: null }, { zoneId: 'fram_strait' })] },
  launch: { events: [evt('space', { act: 'launch', tier: 1, by: 'usa' })] },
  landmark: {
    events: [evt('zone_action', { actionId: 'landmark' }, { zoneId: 'alaska' })],
    after: ({ game }) => { game.landmarks = [{ id: 'sauna', zoneId: 'alaska', by: 'usa', turn: 5 }]; },
  },
};

const play = (...kinds: SceneKind[]) => {
  const before = copy(s => kinds.forEach(k => CASES[k].before?.(s)));
  const after = structuredClone(before);
  kinds.forEach(k => CASES[k].after?.(after));
  return { before, after, events: kinds.flatMap(k => CASES[k].events) };
};

describe('which scene a moment gets', () => {
  it.each(SCENE_KINDS)('notices %s, once a match', kind => {
    const { before, after, events } = play(kind);
    const scene = sceneAfter(before, after, events);
    expect(scene?.kind).toBe(kind);
    after.game.cardsSeen = [sceneKey(scene!)];
    expect(sceneAfter(before, after, events)).toBeNull();
  });

  it('shows the rarest when several are due, in the order that is written down', () => {
    expect(SCENE_KINDS).toEqual(['battle', 'tension', 'act', 'ambition', 'route', 'broken', 'signed', 'zone', 'launch', 'landmark']);
    SCENE_KINDS.forEach((kind, i) => {
      const { before, after, events } = play(...SCENE_KINDS.slice(i));
      expect(sceneAfter(before, after, events)?.kind).toBe(kind);
    });
  });

  it('has nothing for an ordinary turn, for others, and once the match is over', () => {
    expect(sceneAfter(base, base, [])).toBeNull();
    const theirs = [
      evt('claim', { previousOwner: null }, { actor: 'russia', zoneId: 'kara' }), evt('battle', { attacker: 'russia', defender: 'norway', zoneId: 'kara' }),
      evt('world', { eventId: 'ambition_declared' }), evt('nuclear', { from: 'defcon2', to: 'defcon3', cause: '' }), evt('nuclear', { from: 'peacetime', to: 'elevated', cause: '' }),
      evt('space', { act: 'launch', tier: 1, by: 'russia' }, { actor: 'russia' }), evt('space', { act: 'jam', tier: 1, by: 'usa' }),
    ];
    expect(sceneAfter(base, base, theirs)).toBeNull();
    const { before, after, events } = play('battle');
    after.game.outcome = { result: 'defeat' } as never;
    expect(sceneAfter(before, after, events)).toBeNull();
  });

  it.each(['battle', 'tension', 'ambition', 'route', 'zone', 'launch', 'landmark'] as const)('is only for the first %s, also in a save that never heard of scenes', kind => {
    const { before, after, events } = play(kind);
    before.game.log = [...(before.game.log ?? []), ...events];
    expect(sceneAfter(before, after, events)).toBeNull();
  });

  it('has a scene for each act', () => {
    const { before, after, events } = play('act');
    after.game.cardsSeen = [sceneKey({ kind: 'act', act: 2 })];
    expect(sceneAfter(before, after, events)).toBeNull();
    expect(sceneAfter(before, after, [evt('world', { eventId: 'act_3' }, { actor: 'world' })])).toEqual({ kind: 'act', act: 3 });
  });

  it('knows a torn treaty from one that has run out', () => {
    const before = copy(s => { relation(s, 'russia').treaties = ['Test Treaty']; });
    const after = copy(s => { relation(s, 'russia').treaties = []; });
    expect(sceneAfter(before, after, [evt('deal', { dealName: 'Test Treaty', status: 'expired' }, { target: 'russia' })])).toBeNull();
    expect(sceneAfter(before, after, [])).toMatchObject({ kind: 'broken', other: 'russia', treaty: 'Test Treaty', mine: false });
    // A trade deal that is cancelled is not a treaty.
    expect(sceneAfter(before, before, [evt('deal', { dealName: 'Fish for Gas', status: 'cancelled' }, { actor: 'russia', target: 'usa' })])).toBeNull();
    const letter = evt('policy', { actionId: 'give_notice', accepted: true }, { target: 'russia', title: 'USA gives notice on the Test Treaty with Russia' });
    expect(sceneAfter(before, before, [letter])).toMatchObject({ kind: 'broken', treaty: 'Test Treaty', mine: true });
  });

  it('shows the building that was opened, and none for a rival or for another order', () => {
    const { before, after, events } = play('landmark');
    expect(sceneAfter(before, after, events)).toEqual({ kind: 'landmark', me: 'usa', id: 'sauna', name: 'Strategic Sauna', ground: 'coast' });
    expect(sceneAfter(before, after, [{ ...events[0], actor: 'russia' }])).toBeNull();
    expect(sceneAfter(before, after, [evt('zone_action', { actionId: 'fortify' }, { zoneId: 'alaska' })])).toBeNull();
  });

  it('leaves out what the player does not want', () => {
    const { before, after, events } = play('battle', 'zone');
    expect(sceneAfter(before, after, events, kind => kind !== 'battle')?.kind).toBe('zone');
    expect(sceneAfter(before, after, events, () => false)).toBeNull();
  });
});
