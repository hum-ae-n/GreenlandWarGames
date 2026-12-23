import { describe, expect, it, vi } from 'vitest';
import type { GameEvt } from '../../src/game/events';
import { filterOf, KIND_LABEL } from '../../src/features/feedback/kinds';
import { knownLog } from '../../src/features/feedback/knownLog';
import { dodge, toastsFrom } from '../../src/features/feedback/toastRules';
import type { Box } from '../../src/features/feedback/toastRules';
import { overlap } from '../../src/features/guide/place';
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

  it('do not repeat a crisis result the dialog has just shown (ISS-177)', () => {
    const answered = { kind: 'crisis_resolved', data: { crisisId: 'c', choiceId: 'x', success: true, rolled: false, instigator: null } };
    expect(toastsFrom([evt('c', answered as Partial<GameEvt>), evt('claim')])).toEqual([]);
    expect(toastsFrom([evt('wait', { kind: 'crisis', data: { crisisId: 'c' } } as Partial<GameEvt>)])).toEqual([]);
  });

  it.each(POWERS)('tell a turn from an order in a real match as %s', faction => {
    let orders = 0;
    play(faction, 6, {
      untilTurn: 12,
      onOrder: (command, { ok, events }) => {
        if (!ok) return;
        const shown = toastsFrom(events);
        if (command.type === 'end_turn') expect(shown).toEqual([]);
        // The dialog shows what an answered crisis brought, so a toast would say it twice.
        else if (command.type === 'resolve_crisis' || command.type === 'defer_crisis') expect(shown).toEqual([]);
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

  it('has a name for every new kind and files it by who did it', () => {
    (['project', 'flashpoint', 'intent', 'reaction', 'milestone'] as const).forEach(kind => {
      expect(KIND_LABEL[kind]).toMatch(/^[A-Z][a-z ]+$/);
      expect(filterOf(evt(kind, { kind, scope: 'rival', actor: 'russia' } as Partial<GameEvt>))).toBe('rival');
      expect(filterOf(evt(kind, { kind, scope: 'you' } as Partial<GameEvt>))).toBe('you');
    });
  });

  it('tells the player about every rival stage and contest', () => {
    const rival = { actor: 'russia', scope: 'rival', zoneId: 'nsr_east' } as const;
    const project = evt('p', { ...rival, kind: 'project', data: { projectId: 'polar_cable', status: 'stage', paid: 2, stages: 4 } } as Partial<GameEvt>);
    const contest = evt('f', { ...rival, kind: 'flashpoint', data: { flashpointId: 'f', status: 'lead', winner: 'russia' } } as Partial<GameEvt>);
    expect(knownLog([project, contest], 'usa', () => null)).toEqual([project, contest]);
  });
});

describe('where messages go', () => {
  const inside = (a: Box, room: Box): boolean =>
    a.left >= room.left && a.top >= room.top && a.left + a.width <= room.left + room.width && a.top + a.height <= room.top + room.height;

  it('stay at home while the guide leaves room', () => {
    const home = { left: 8, top: 150, width: 374, height: 54 };
    expect(dodge(home, { left: 8, top: 98, width: 374, height: 640 }, [{ left: 45, top: 515, width: 300, height: 191 }])).toEqual({ left: 8, top: 150, free: true });
  });

  it.each([
    ['390x844', { left: 8, top: 98, width: 374, height: 640 }, { left: 8, top: 150, width: 374, height: 54 }, 28],
    ['1440x900', { left: 276, top: 66, width: 792, height: 758 }, { left: 728, top: 765, width: 340, height: 59 }, 28],
    ['844x390', { left: 8, top: 66, width: 780, height: 250 }, { left: 8, top: 111, width: 338, height: 54 }, 0],
  ])('never cover the card of the guide at %s, wherever it is', (_, room, home, step) => {
    for (let left = room.left; left <= room.left + room.width - 300; left += 24) {
      for (let top = room.top; top <= room.top + room.height - 180; top += step || 20) {
        const card = { left, top, width: 300, height: 180 };
        const spot = dodge(home, room, [card]);
        const box = { ...home, ...spot };
        // Only a card in the very middle of a phone on its side leaves no room, and then the message waits.
        expect(spot.free).toBe(overlap(box, card) === 0);
        if (step) expect(spot.free).toBe(true);
        expect(inside(box, room)).toBe(true);
      }
    }
  });
});
