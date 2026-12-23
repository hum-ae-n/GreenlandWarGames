import { describe, expect, it, vi } from 'vitest';
import { overlap, placeCard } from '../../src/features/guide/place';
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
