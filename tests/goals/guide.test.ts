import { describe, expect, it, vi } from 'vitest';
import { overlap, placeCard } from '../../src/features/guide/place';
import { progressFor, withShown } from '../../src/features/guide/progress';
import type { GuideProgress } from '../../src/features/guide/progress';
import { nextCard } from '../../src/features/guide/steps';
import { runCommand } from '../../src/game/commands';
import type { GameCommand, GameSession } from '../../src/game/session';
import { createSession } from '../../src/game/session';
import { claimableZones } from '../../src/game/threats';
import { MAJOR_POWERS } from '../../src/game/victory';
import { playMatch } from '../engine/bots';

vi.setConfig({ testTimeout: 120_000 });

const fresh = (session: GameSession): GuideProgress => ({ match: 'm', fromTurn: session.game.turn, looked: [], tipTurn: 0, left: false });
const run = (session: GameSession, command: GameCommand): GameSession => {
  const result = runCommand(session, command);
  expect(result.ok, `${command.type}: ${result.reason}`).toBe(true);
  return result.session;
};

describe('the guided start', () => {
  it.each(MAJOR_POWERS)('is finished by doing as %s, one step at a time', faction => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      let session = createSession(faction, seed, { guided: true });
      let progress = fresh(session);
      const next = (claimOpen = false) => nextCard(session, progress, [], claimOpen);
      const first = next()!;
      expect(first.id).toBe('claim');
      expect(claimableZones(session.game, faction)).toContain(first.zoneId);
      expect(next(true)!.targets).toEqual(['claim']);
      session = run(session, { type: 'zone_action', actionId: 'claim', zoneId: first.zoneId! });
      expect(next()!.id).toBe('end');
      session = run(session, { type: 'end_turn' });
      if (session.game.activeCrisis) session = run(session, { type: 'resolve_crisis', choiceId: session.game.activeCrisis.choices[0].id });
      const move = next()!;
      expect(move.id).toBe('move');
      if (move.zoneId) expect(move.text).toContain(session.game.zones[move.zoneId].name);
      progress = { ...progress, looked: ['move'] };
      expect(next()!.id).toBe('spend');
      session = run(session, { type: 'end_turn' });
      expect(session.game.activeCrisis?.type).toBe('boats_in_ice');
      expect(next()!.id).toBe('crisis');
      session = run(session, { type: 'resolve_crisis', choiceId: session.game.activeCrisis!.choices[0].id });
      expect(next()!.id).toBe('goal');
      progress = { ...progress, looked: ['move', 'goal'] };
      expect(next()!.id).toBe('done');
      progress = { ...progress, looked: ['move', 'goal', 'done'] };
      const tip = next();
      if (tip) expect(tip.id).toMatch(/^tip:/);
      expect(nextCard(session, { ...progress, left: true }, [], false)).toBeNull();
      // The same from a save.
      expect(nextCard(JSON.parse(JSON.stringify(session)), progress, [], false)).toEqual(tip);
    }
  });

  it('says everything in at most 30 words, and each tip once', () => {
    const texts = new Map<string, string>();
    for (const faction of MAJOR_POWERS) for (const seed of [11, 12, 13]) {
      const told: string[] = [];
      playMatch(faction, seed, 'claimer', {
        onTurn: session => {
          for (const looked of [[], ['move'], ['move', 'goal'], ['move', 'goal', 'done']] as GuideProgress['looked'][]) {
            const card = nextCard(session, { match: 'm', fromTurn: 1, looked, tipTurn: 0, left: false }, told, false);
            if (!card) continue;
            texts.set(card.text, card.id);
            if (card.id.startsWith('tip:')) told.push(card.id.slice(4));
          }
        },
      });
      expect(new Set(told).size).toBe(told.length);
    }
    expect(new Set(texts.values()).size).toBeGreaterThan(8);
    texts.forEach((id, text) => {
      expect(text.split(/\s+/).length, `${id}: ${text}`).toBeLessThanOrEqual(30);
      expect(text).not.toMatch(/undefined|null|\.\./);
    });
  });
});

/** Ends the turn, answering a crisis the cheap way first so that the match goes on. */
const nextTurn = (session: GameSession): GameSession => {
  let next = run(session, { type: 'end_turn' });
  if (!next.game.outcome && next.game.nuclearPrompt) next = run(next, { type: 'resolve_nuclear', choice: 'deescalate' });
  if (!next.game.outcome && next.game.activeCrisis) next = run(next, { type: 'resolve_crisis', choiceId: next.game.activeCrisis.choices[0].id });
  return next;
};

/** A player who reads every card and does nothing about it. Returns the cards of each turn. */
const ignore = (start: GameSession, turns: number, initial: GuideProgress, act?: (session: GameSession) => GameSession) => {
  let session = start;
  let progress = initial;
  const seen: { turn: number; id: string; farewell?: string }[] = [];
  for (let n = 0; n < turns && !session.game.outcome; n++) {
    const card = nextCard(session, progress, [], false);
    if (card) {
      seen.push({ turn: session.game.turn, id: card.id, farewell: card.farewell });
      progress = withShown(progress, card.id, session.game.turn);
      // The same card again on the same turn: showing it must not take it away.
      expect(nextCard(session, progress, [], false)?.id).toBe(card.id);
    }
    if (act) session = act(session);
    session = nextTurn(session);
  }
  return { seen, progress, session };
};

const turnsOf = (seen: { turn: number; id: string }[], id: string): number[] => seen.filter(c => c.id === id).map(c => c.turn);

describe('a guide nobody listens to', () => {
  it.each(MAJOR_POWERS)('lets every card go after two turns as %s', faction => {
    for (const seed of [1, 2, 3, 4]) {
      const start = createSession(faction, seed, { guided: true });
      const { seen } = ignore(start, 16, fresh(start));
      for (const id of new Set(seen.map(c => c.id))) {
        const turns = turnsOf(seen, id);
        expect(turns.length, `${faction} ${seed} ${id}: ${turns.join()}`).toBeLessThanOrEqual(2);
      }
      // Claim belongs to the first two turns, and the later steps still come.
      expect(turnsOf(seen, 'claim')[0]).toBe(1);
      expect(Math.max(...turnsOf(seen, 'claim'))).toBeLessThanOrEqual(2);
      expect(seen.map(c => c.id)).toEqual(expect.arrayContaining(['move', 'goal', 'done']));
      // Giving up is said once, in the card that follows.
      expect(seen.some(c => c.farewell)).toBe(true);
      const goodbyes = seen.flatMap(c => (c.farewell ? [c.farewell] : []));
      expect(new Set(goodbyes).size).toBe(goodbyes.length);
    }
  });

  it('does not bring a card back when the thing is done after all', () => {
    const start = createSession('usa', 2, { guided: true });
    const { progress, session } = ignore(start, 4, fresh(start));
    const [zoneId] = claimableZones(session.game, 'usa');
    const claimed = zoneId ? run(session, { type: 'zone_action', actionId: 'claim', zoneId }) : session;
    expect(nextCard(claimed, progress, [], false)?.id).not.toBe('claim');
    expect(nextCard(claimed, progress, [], true)?.id).not.toBe('claim');
  });

  it('copes with a player who claims only on turn 5', () => {
    let claims = 0;
    const claimLate = (session: GameSession): GameSession => {
      const [zoneId] = claimableZones(session.game, session.game.playerFaction);
      if (session.game.turn !== 5 || !zoneId) return session;
      claims++;
      return run(session, { type: 'zone_action', actionId: 'claim', zoneId });
    };
    // The first match in which a zone is still free on turn 5.
    let seen: ReturnType<typeof ignore>['seen'] = [];
    for (const faction of MAJOR_POWERS) {
      const start = createSession(faction, 3, { guided: true });
      ({ seen } = ignore(start, 14, fresh(start), claimLate));
      if (claims) break;
    }
    expect(claims).toBeGreaterThan(0);
    expect(turnsOf(seen, 'claim').filter(turn => turn > 2)).toEqual([]);
    expect(turnsOf(seen, 'end')).toEqual([]);
  });

  it('never shows the goal to a player who never looks at it for more than two turns, and then ends', () => {
    const start = createSession('china', 4, { guided: true });
    const { seen } = ignore(start, 12, fresh(start));
    expect(turnsOf(seen, 'goal')).toHaveLength(2);
    expect(turnsOf(seen, 'done')).toHaveLength(2);
  });

  it('starts afresh when replayed in the middle of a match', () => {
    const start = createSession('eu', 5, { guided: true });
    const first = ignore(start, 9, fresh(start));
    const replayed = fresh(first.session);
    const again = ignore(first.session, 6, replayed);
    for (const id of new Set(again.seen.map(c => c.id))) expect(turnsOf(again.seen, id).length).toBeLessThanOrEqual(2);
    expect(again.seen.length).toBeGreaterThan(0);
  });

  it('reads progress stored before cards had a last turn', () => {
    const start = createSession('usa', 6, { guided: true });
    let session = start;
    for (let n = 0; n < 11; n++) session = nextTurn(session);
    const old: GuideProgress = { match: `usa:${session.game.rng?.seed ?? 0}`, fromTurn: 1, looked: [], tipTurn: 0, left: false };
    const kept = progressFor(session, { seen: false, tips: [], progress: old });
    expect(kept).toBe(old);
    // Turn 12 is no time to learn how to claim.
    expect(nextCard(session, kept, [], false)?.id).not.toBe('claim');
    const { seen } = ignore(session, 8, kept);
    for (const id of new Set(seen.map(c => c.id))) expect(turnsOf(seen, id).length).toBeLessThanOrEqual(2);
  });
});

describe('the place of a card', () => {
  it('is on the screen and never over what it points at', () => {
    for (const view of [{ width: 390, height: 844 }, { width: 1366, height: 768 }, { width: 844, height: 390 }]) {
      const card = { width: 300, height: 180 };
      for (let x = 0; x < view.width - 130; x += 40) for (let y = 0; y < view.height - 48; y += 40) {
        const target = { left: x, top: y, width: 130, height: 48 };
        const box = placeCard(card, view, target, []);
        expect(overlap(box, target)).toBe(0);
        expect(box.left).toBeGreaterThanOrEqual(8);
        expect(box.top).toBeGreaterThanOrEqual(8);
        expect(box.left + box.width).toBeLessThanOrEqual(view.width - 8);
        expect(box.top + box.height).toBeLessThanOrEqual(view.height - 8);
      }
    }
  });
});
