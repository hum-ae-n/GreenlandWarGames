import { describe, expect, it } from 'vitest';
import type { DifficultyId } from '../../src/game/difficulty';
import { DIFFICULTIES } from '../../src/game/difficulty';
import type { GameEvt } from '../../src/game/events';
import { MAJOR_POWERS } from '../../src/game/victory';
import type { FactionId } from '../../src/types/game';
import { playMatch } from '../engine/bots';

/** Battles, blockades and announced attacks. */
const isMilitary = (e: GameEvt): boolean =>
  e.kind === 'battle' || e.kind === 'threat' || (e.kind === 'zone_action' && e.data.actionId === 'blockade');
const isTalk = (e: GameEvt): boolean =>
  (e.kind === 'policy' || e.kind === 'zone_action') && ['propose_treaty', 'arctic_council_motion', 'negotiate'].includes(e.data.actionId);

describe('whole matches with thinking rivals (ISS-107, ISS-108)', () => {
  it.each(DIFFICULTIES.map(d => d.id))('are the same for the same seed and orders, at %s', difficulty => {
    const play = (level: DifficultyId, seed: number): string =>
      JSON.stringify(playMatch('eu', seed, 'competent', { difficulty: level, untilTurn: 12 }).session);
    expect(play(difficulty, 21)).toBe(play(difficulty, 21));
    expect(play(difficulty, 21)).not.toBe(play(difficulty, 22));
  }, 60_000);

  it('show moves that mostly come true, and never drop one without a word', () => {
    MAJOR_POWERS.forEach(faction => {
      let shown = 0;
      let changed = 0;
      for (let seed = 1; seed <= 8; seed++) {
        const intents: { turn: number; by: FactionId; zoneId?: string; announced: boolean }[] = [];
        const { events, session } = playMatch(faction, seed, 'competent', {
          onTurn: ({ game }) => MAJOR_POWERS.forEach(by => {
            const intent = game.rivalMinds?.[by]?.intent;
            if (intent) intents.push({ turn: game.turn, by, zoneId: intent.zoneId, announced: !intent.move });
          }),
        });
        const played = new Set((session.game.turnHistory ?? []).map(h => h.turn));
        intents.filter(i => played.has(i.turn)).forEach(({ turn, by, zoneId, announced }) => {
          shown++;
          const mine = events.filter(e => e.turn === turn && e.actor === by);
          const off = mine.filter(e => e.kind === 'intent' || (e.kind === 'world' && e.data.eventId === 'attack_called_off'));
          expect(off.length).toBeLessThanOrEqual(1);
          if (off.length > 0) {
            changed++;
            expect(off[0].target).toBe(faction);
            expect(off[0].text).toMatch(/\.$/);
            expect(off[0].text).not.toMatch(/undefined|null/);
          } else if (!announced && zoneId) {
            expect(mine.some(e => e.zoneId === zoneId), `${faction} seed ${seed} turn ${turn} ${by}`).toBe(true);
          }
        });
      }
      expect(shown).toBeGreaterThan(200);
      expect(changed / shown, faction).toBeLessThan(0.3);
    });
  }, 240_000);

  it('never overrun the player without a warning, not even units in a zone nobody owns', () => {
    // In this match the USA used to invade Lomonosov Ridge on turn 3, where China had a ship but no claim.
    for (const seed of [43, 44, 45, 46]) {
      const { events } = playMatch('china', seed, 'passive', { untilTurn: 12 });
      const warned = new Set(events.filter(e => e.kind === 'threat').map(e => `${e.turn + 1}:${e.actor}:${e.zoneId}`));
      const attacks = events.filter(e => e.kind === 'battle' && e.data.operation === 'invasion' && e.data.defender === 'china');
      attacks.forEach(e => expect(warned.has(`${e.turn}:${e.actor}:${e.zoneId}`)).toBe(true));
    }
  }, 60_000);

  it('differ by character and by hidden agenda', () => {
    const count: Record<string, { turns: number; military: number; talks: number }> = {};
    const note = (key: string, turns: number, events: GameEvt[]): void => {
      const row = (count[key] ??= { turns: 0, military: 0, talks: 0 });
      row.turns += turns;
      row.military += events.filter(isMilitary).length;
      row.talks += events.filter(isTalk).length;
    };
    for (let seed = 1; seed <= 60; seed++) {
      const me = MAJOR_POWERS[seed % 4];
      const { events, session } = playMatch(me, seed, 'passive');
      MAJOR_POWERS.filter(f => f !== me).forEach(f => {
        const mine = events.filter(e => e.actor === f);
        note(f, session.game.turn, mine);
        note(session.game.rivalMinds![f]!.hiddenAgenda.id.split(':')[0], session.game.turn, mine);
      });
    }
    const rate = (key: string, deed: 'military' | 'talks'): number => count[key][deed] / count[key].turns;
    expect(rate('russia', 'military')).toBeGreaterThan(rate('eu', 'military') * 2);
    expect(rate('short_war', 'military')).toBeGreaterThan(rate('peacemaker', 'military') * 2);
    expect(rate('peacemaker', 'talks')).toBeGreaterThan(rate('short_war', 'talks') * 1.5);
  }, 240_000);
});
