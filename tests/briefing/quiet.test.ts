import { describe, expect, it } from 'vitest';
import { cardsFor } from '../../src/features/briefing/cards';
import { TROUBLE, hasWarning, isColdNews, isNoteNews, isQuietButForQuestions, isQuietTurn, loudReasons } from '../../src/features/briefing/quiet';
import type { LoudReason } from '../../src/features/briefing/quiet';
import type { EventData, EventKind, GameEvt } from '../../src/game/events';
import { createSession } from '../../src/game/session';
import type { GameSession } from '../../src/game/session';

const evt = <K extends EventKind>(kind: K, data: EventData[K], rest: Partial<GameEvt> = {}): GameEvt => ({
  id: 'e', turn: 1, actor: 'russia', scope: 'rival', importance: 2, title: 'T', text: '', kind, data, ...rest,
}) as GameEvt;

/** The USA after a turn on which nothing happened. */
const calm = (change: (session: GameSession) => void = () => undefined): GameSession => {
  const session = createSession('usa', 4);
  session.game.turn = 2;
  delete session.game.minds;
  change(session);
  return session;
};

const fight = { attacker: 'russia', defender: 'usa', zoneId: 'alaska' } as EventData['battle'];

describe('what makes a turn worth a window', () => {
  it('is nothing on a calm turn, whatever the others do to each other', () => {
    expect(loudReasons(calm(), [])).toEqual([]);
    expect(isQuietTurn(calm(), [
      evt('claim', { previousOwner: null }), evt('battle', { ...fight, defender: 'eu' }), evt('capture', { previousOwner: 'eu' }),
      evt('support', { status: 'started', by: 'russia', against: 'eu', support: 35 }), evt('support', { status: 'grew', by: 'russia', against: 'usa', support: 70 }),
      evt('project', { projectId: 'x', status: 'stage', paid: 1, stages: 4 }), evt('flashpoint', { flashpointId: 'f', status: 'opened' }),
      evt('research', { techId: 't', status: 'completed' }), evt('world', { eventId: 'night_map' }), evt('discovery', { name: 'd' }, { scope: 'you' }),
      evt('tension', { with: 'russia', from: 'conflict', to: 'crisis' }, { target: 'usa' }),
    ])).toBe(true);
  });

  const events: [LoudReason, GameEvt][] = [
    ['battle', evt('battle', fight)],
    ['zone', evt('capture', { previousOwner: 'usa' })],
    ['zone', evt('capture', { previousOwner: 'eu', peaceful: true }, { actor: 'usa', scope: 'you' })],
    ['sanction', evt('sanction', { sanctionName: 's', status: 'imposed' }, { target: 'usa' })],
    ['project', evt('project', { projectId: 'x', status: 'finished', paid: 4, stages: 4 }, { actor: 'usa', scope: 'you' })],
    ['goal', evt('goal', { endType: 'economic', held: 1, needed: 3 })],
    ['relations', evt('tension', { with: 'russia', from: 'confrontation', to: 'crisis' }, { target: 'usa' })],
    ['standoff', evt('nuclear', { from: 'defcon2', to: 'defcon3', cause: 'c' }, { importance: 3 })],
    ['timeout', evt('crisis_resolved', { crisisId: 'c', choiceId: 'timeout', success: false })],
  ];
  it.each(events)('%s', (reason, event) => {
    expect(loudReasons(calm(), [event])).toEqual([reason]);
  });

  const small: GameEvt[] = [
    evt('project', { projectId: 'x', status: 'finished', paid: 4, stages: 4 }),
    evt('flashpoint', { flashpointId: 'f', status: 'settled', winner: 'eu' }),
    evt('research', { techId: 't', status: 'completed' }, { actor: 'usa', scope: 'you' }),
    evt('achievement', { achievementId: 'a' }, { actor: 'usa', scope: 'you' }),
    evt('world', { eventId: 'route_nsr' }, { actor: 'world', scope: 'world' }),
  ];
  it.each(small.map(event => [event.kind, event] as const))('is not %s: the note has a line for it, and the briefing a card', (_, event) => {
    expect(loudReasons(calm(), [event])).toEqual([]);
    expect(isNoteNews(event, 'usa')).toBe(true);
  });

  it('is not a campaign that begins: the note says how to answer it', () => {
    expect(loudReasons(calm(), [evt('support', { status: 'started', by: 'russia', against: 'usa', support: 35 })])).toEqual([]);
  });

  it('is a resource in trouble and the last turn', () => {
    for (const [key, limit] of Object.entries(TROUBLE))
      expect(loudReasons(calm(({ game }) => { game.factions.usa.resources[key as keyof typeof TROUBLE] = limit - 1; }), []), key).toEqual(['trouble']);
    expect(loudReasons(calm(({ game }) => { game.turn = 20; }), [])).toEqual(['last']);
  });

  it('is a question, which has a window of its own', () => {
    const asked = calm(({ game }) => { game.activeCrisis = { id: 'c' } as never; });
    expect(isQuietTurn(asked, [])).toBe(false);
    expect(isQuietButForQuestions(asked, [])).toBe(true);
    expect(isQuietButForQuestions(asked, [evt('battle', fight)])).toBe(false);
    // A warning has no page of its own: the note says it with the way out, and stays until it is put away.
    const sanctions = evt('sanction', { sanctionName: 's', status: 'imposed' }, { target: 'usa' });
    expect(isQuietButForQuestions(calm(), [sanctions])).toBe(true);
    expect(isQuietTurn(calm(), [sanctions])).toBe(false);
    expect(hasWarning(calm(), [sanctions])).toBe(true);
    expect(hasWarning(calm(), [])).toBe(false);
    // Shots cannot be undone, so they keep it.
    expect(isQuietButForQuestions(calm(), [evt('battle', fight)])).toBe(false);
    expect(isQuietButForQuestions(asked, [sanctions])).toBe(true);
    expect(isColdNews(sanctions, 'usa')).toBe(true);
    const standoff = calm(({ game }) => { game.nuclearPrompt = { level: 'defcon2', cause: 'c' }; });
    expect(isQuietTurn(standoff, [])).toBe(false);
  });
});

describe('cards of their own', () => {
  it('for a sea route that opens and for a crisis nobody answered', () => {
    const cards = cardsFor(calm(), [
      evt('crisis_resolved', { crisisId: 'c', choiceId: 'timeout', success: false }, { title: 'Time ran out' }),
      evt('world', { eventId: 'route_nsr' }, { title: 'The route is open' }), evt('world', { eventId: 'night_map' }),
    ]);
    expect(cards.map(card => card.title)).toEqual(['The route is open', 'Time ran out']);
  });
});
