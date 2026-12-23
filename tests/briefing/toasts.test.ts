import { describe, expect, it, vi } from 'vitest';
import type { GameEvt } from '../../src/game/events';
import { filterOf, KIND_LABEL } from '../../src/features/feedback/kinds';
import { toastsFrom } from '../../src/features/feedback/toastRules';
import { play, POWERS } from '../news/play';

// Whole matches are played here, which is slow on a busy machine.
vi.setConfig({ testTimeout: 60_000 });

const evt = (id: string, rest: Partial<GameEvt> = {}): GameEvt => ({
  id, turn: 2, actor: 'usa', scope: 'you', importance: 2, title: id, text: '', kind: 'claim', data: { previousOwner: null }, ...rest,
}) as GameEvt;

describe('toasts', () => {
  it('show only the player\'s own results, at most two, biggest first but in order', () => {
    const batch = [evt('a', { importance: 1 }), evt('b'), evt('r', { scope: 'rival', importance: 3 }), evt('c'), evt('w', { scope: 'world' })];
    expect(toastsFrom(batch).map(e => e.id)).toEqual(['b', 'c']);
  });

  it('stay silent for a whole finished turn', () => {
    expect(toastsFrom([evt('a'), evt('i', { kind: 'income', data: { delta: {} } } as Partial<GameEvt>)])).toEqual([]);
  });

  it.each(POWERS)('tell a turn from an order in a real match as %s', faction => {
    let orders = 0;
    play(faction, 6, {
      untilTurn: 12,
      onOrder: (command, { ok, events }) => {
        if (!ok) return;
        const shown = toastsFrom(events);
        if (command.type === 'end_turn') expect(shown).toEqual([]);
        else {
          expect(events.some(e => e.kind === 'income')).toBe(false);
          expect(shown.length).toBeGreaterThan(0);
          orders++;
        }
      },
    });
    expect(orders).toBeGreaterThan(3);
  });
});

describe('the log', () => {
  it('names threats and opportunities and files them where a player would look', () => {
    expect(KIND_LABEL.threat).toBe('Threat');
    expect(KIND_LABEL.opportunity).toBe('Opportunity');
    expect(filterOf(evt('t', { kind: 'threat', scope: 'rival' } as Partial<GameEvt>))).toBe('rival');
    expect(filterOf(evt('o', { kind: 'opportunity', scope: 'world' } as Partial<GameEvt>))).toBe('you');
  });
});
