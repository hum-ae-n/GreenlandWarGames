import { describe, expect, it, vi } from 'vitest';
import type { GameEvt } from '../../src/game/events';
import { filterOf, KIND_LABEL } from '../../src/features/feedback/kinds';
import { knownLog } from '../../src/features/feedback/knownLog';
import { messageFrom } from '../../src/features/feedback/toastRules';
import { play, POWERS } from '../news/play';

// Whole matches are played here, which is slow on a busy machine.
vi.setConfig({ testTimeout: 60_000 });

const evt = (id: string, rest: Partial<GameEvt> = {}): GameEvt => ({
  id, turn: 2, actor: 'usa', scope: 'you', importance: 2, title: id, text: '', kind: 'claim', data: { previousOwner: null }, ...rest,
}) as GameEvt;

describe('toasts', () => {
  it('make one message of one order, led by what matters most', () => {
    const batch = [evt('Small', { importance: 1, text: 'Little.' }), evt('Big', { text: 'It worked' }), evt('r', { scope: 'rival', importance: 3 }), evt('w', { scope: 'world' })];
    const message = messageFrom(batch)!;
    expect(message.main.id).toBe('Big');
    expect(message.text).toBe('It worked. Small.');
  });

  it('do not say the same title twice, and keep a lone text as it is', () => {
    expect(messageFrom([evt('a', { text: '+16 economy' }), evt('b', { title: 'a' })])!.text).toBe('+16 economy');
  });

  it('stay silent for a whole finished turn', () => {
    expect(messageFrom([evt('a'), evt('i', { kind: 'income', data: { delta: {} } } as Partial<GameEvt>)])).toBeNull();
  });

  it('do not repeat a crisis result the dialog has just shown (ISS-177)', () => {
    const answered = { kind: 'crisis_resolved', data: { crisisId: 'c', choiceId: 'x', success: true, rolled: false, instigator: null } };
    expect(messageFrom([evt('c', answered as Partial<GameEvt>), evt('claim')])).toBeNull();
    expect(messageFrom([evt('wait', { kind: 'crisis', data: { crisisId: 'c' } } as Partial<GameEvt>)])).toBeNull();
  });

  it.each(POWERS)('tell a turn from an order in a real match as %s', faction => {
    let orders = 0;
    play(faction, 6, {
      untilTurn: 12,
      onOrder: (command, { ok, events }) => {
        if (!ok) return;
        const shown = messageFrom(events);
        if (command.type === 'end_turn') expect(shown).toBeNull();
        // The dialog shows what an answered crisis brought, so a toast would say it twice.
        else if (command.type === 'resolve_crisis' || command.type === 'defer_crisis') expect(shown).toBeNull();
        else {
          expect(events.some(e => e.kind === 'income')).toBe(false);
          expect(shown).not.toBeNull();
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
