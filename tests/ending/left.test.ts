import { describe, expect, it, vi } from 'vitest';
import { tell } from '../../src/features/ending/epilogue';
import type { Claim } from '../../src/features/ending/epilogue';
import { sampleOf } from '../../src/features/ending/samples';
import { applyCrisisChoice } from '../../src/game/commands/crisis';
import { CRISES } from '../../src/game/drama';
import type { GameEvt } from '../../src/game/events';
import type { GameSession } from '../../src/game/session';
import { STORIES } from '../../src/game/stories';
import type { FactionId } from '../../src/types/game';

vi.setConfig({ testTimeout: 120_000 });

/** A whole match is played for each sample, so each power's is played once. */
const played = new Map<FactionId, GameSession>();

const sample = (power: FactionId = 'usa'): GameSession => {
  if (!played.has(power)) played.set(power, sampleOf({ type: 'points', side: 'theirs' }, { power }));
  const session = structuredClone(played.get(power)!);
  delete session.game.crisisMarks;
  delete session.game.stories;
  delete session.game.oddsHistory;
  session.game.log = (session.game.log ?? []).filter(e => !(e.kind === 'world' && e.data.eventId === 'pipeline_toast'));
  return session;
};

/** What this match says about things left behind, over many seeds, because each telling has room for one. */
const tales = (session: GameSession, kind: Claim['kind']): string[] => {
  const found = new Set<string>();
  for (let seed = 1; seed <= 60; seed++) {
    session.game.rng!.seed = seed * 101;
    const lines = tell(session).lines.filter(l => ['base', 'kept_base', 'ship', 'story', 'pipeline'].includes(l.claim.kind));
    expect(lines.length).toBeLessThanOrEqual(1);
    lines.filter(l => l.claim.kind === kind).forEach(l => found.add(l.text));
  }
  return [...found];
};

/** The player answers this crisis in the middle of a match that is over by now. */
const answered = (id: 'arrest' | 'base', choice: string): GameSession => {
  const session = sample();
  const { game } = session;
  const { outcome, turn } = game;
  delete game.outcome;
  game.turn = 9;
  game.relations.filter(r => r.factions.includes('usa')).forEach(r => { r.tensionLevel = r.factions.includes('russia') ? 'crisis' : 'competition'; });
  game.activeCrisis = CRISES.find(c => c.id === id)!.make(game) as unknown as NonNullable<typeof game.activeCrisis>;
  applyCrisisChoice(game, choice);
  Object.assign(game, { outcome, turn });
  return session;
};

describe('what the player left behind (GEO-34)', () => {
  it.each(['respect_court', 'lose_key', 'pay_bill', 'open_cafe'])('the arrested ship, by the answer: %s', choice => {
    const [line, ...more] = tales(answered('arrest', choice), 'ship');
    expect(more).toEqual([]);
    expect(line).toContain('Russia');
    expect(line).toContain('turn 9');
  });

  it('each answer about the ship and the base has a line of its own', () => {
    const ship = ['respect_court', 'lose_key', 'pay_bill', 'open_cafe'].map(c => tales(answered('arrest', c), 'ship')[0]);
    const base = ['give_date', 'hire_local', 'cancel_base'].map(c => tales(answered('base', c), 'kept_base')[0]);
    const open = tales(answered('base', 'no_date'), 'base')[0];
    expect(open).toMatch(/will be ready soon\.$/);
    const all = [...ship, ...base, open];
    all.forEach(line => expect(line).toBeTruthy());
    expect(new Set(all).size).toBe(all.length);
  });

  it('a match from before the answers were written down still knows its café and its base', () => {
    const cafe = sample();
    cafe.game.crisisMarks = { cafe: { turn: 5, owner: 'china' } };
    expect(tales(cafe, 'ship')[0]).toContain('café on China');
    const base = sample();
    base.game.crisisMarks = { base: { zoneId: 'alaska', since: 4, settled: true } };
    expect(tales(base, 'kept_base')).toEqual([]);
  });

  it.each(['field', 'block'])('the story of the %s has a last word for each of its ends', id => {
    const words = Object.keys(STORIES.find(s => s.id === id)!.ends).map(end => {
      const session = sample();
      session.game.stories = { plan: [], told: {}, partner: {}, ended: { [id]: end } };
      return tales(session, 'story')[0];
    });
    words.forEach(w => expect(w).toBeTruthy());
    expect(new Set(words).size).toBe(words.length);
  });

  it('counts the toasts to the pipeline, and is ruder to those who gave them', () => {
    const toast = { id: 't', turn: 6, kind: 'world', actor: 'world', scope: 'you', importance: 2, title: '', text: '', data: { eventId: 'pipeline_toast' } } as unknown as GameEvt;
    const line = (power: FactionId): string => {
      const session = sample(power);
      // Nothing weightier may have happened: no votes, no battles, and a flag still standing.
      session.game.log = [toast, { ...toast, id: 'u', turn: 15 }];
      Object.values(session.game.zones)[0].controller = power;
      return tales(session, 'pipeline')[0];
    };
    expect(line('eu')).toContain('Russia and China toasted their pipeline two times');
    expect(line('china')).toContain('Your pipeline with Russia was toasted two times');
  });
});
