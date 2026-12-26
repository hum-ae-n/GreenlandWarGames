import { beforeAll, describe, expect, it } from 'vitest';
import { buildEdition, press } from '../../src/features/news/edition';
import { RAISED_HEADLINES, SETTLED_HEADLINES } from '../../src/features/news/counterTemplates';
import { counterRival, counterStep } from '../../src/features/news/counter';
import { EVENT_HEADLINES } from '../../src/features/news/templates';
import { AMBITION_IDS } from '../../src/game/ambitions';
import type { GameEvt } from '../../src/game/events';
import { MAJOR_POWERS } from '../../src/game/victory';
import type { FactionId } from '../../src/types/game';

beforeAll(() => press.load());

/** What a headline may take up at 390 px: three lines. */
const LONGEST = 100;
const goals = Object.keys(RAISED_HEADLINES) as (keyof typeof RAISED_HEADLINES)[];

export const counterEvent = (eventId: 'counter_raised' | 'counter_settled', actor: FactionId, target: FactionId, turn = 9): GameEvt => ({
  id: `${eventId}${turn}`, turn, kind: 'world', actor, target, scope: 'rival', importance: 2, title: 'A title', text: 'A text.', data: { eventId },
}) as unknown as GameEvt;

describe('a move against the goal of the player, in the news', () => {
  it('has two lines from every newsroom for each of the six goals, and twelve and more for the end of it', () => {
    expect([...goals].sort()).toEqual([...AMBITION_IDS].sort());
    const sets = [...Object.values(RAISED_HEADLINES), ...Object.values(SETTLED_HEADLINES)];
    sets.forEach(set => {
      expect(set).toHaveLength(3);
      set.forEach(lines => expect(lines.length).toBeGreaterThanOrEqual(2));
    });
    expect(Object.values(SETTLED_HEADLINES).flat(2).length).toBeGreaterThanOrEqual(12);
    const all = sets.flat(2);
    expect(new Set(all).size).toBe(all.length);
    all.forEach(line => {
      expect(line).toContain('{who}');
      expect(line).toContain('{target}');
      expect(line.replace(/\{(who|target)\}/g, ''), line).not.toMatch(/[{}]/);
      expect(line.replace(/\{(who|target)\}/g, 'Russia').length, line).toBeLessThanOrEqual(LONGEST);
    });
  });

  it('is known by its id, and names the rival first and the player second, whoever the event is written from', () => {
    for (const me of MAJOR_POWERS) for (const rival of MAJOR_POWERS.filter(f => f !== me)) {
      const raised = counterEvent('counter_raised', rival, me);
      const answered = counterEvent('counter_settled', me, rival);
      const ignored = counterEvent('counter_settled', rival, me);
      expect([raised, answered, ignored].map(e => counterStep(e, me))).toEqual(['raised', 'answered', 'ignored']);
      [raised, answered, ignored].forEach(e => expect(counterRival(e, me)).toBe(rival));
      for (const goal of goals) for (const evt of [raised, answered, ignored]) {
        const { lead, echoes } = buildEdition({ seed: 5, turn: 9, events: [evt], player: me, owners: {}, zoneName: () => undefined, goal });
        expect(lead!.templateId).toMatch(evt === raised ? `counter_${goal}:` : /^counter_(answered|ignored):/);
        [lead!, ...echoes].forEach(s => expect(s.headline).not.toMatch(/[{}]|undefined|null|top story|A title/));
      }
    }
  });

  it('uses no headline twice, however often a rival tries', () => {
    for (let seed = 1; seed <= 30; seed++) for (const goal of goals) for (const start of [7, 8]) for (const eventId of ['counter_raised', 'counter_settled'] as const) {
      const used: string[] = [];
      // Raised on turn 7 at the earliest and 18 at the latest, settled a turn later.
      const late = eventId === 'counter_settled' ? 1 : 0;
      for (let turn = start + late; turn <= 18 + late; turn += 2)
        used.push(buildEdition({ seed, turn, events: [counterEvent(eventId, 'russia', 'usa', turn)], player: 'usa', owners: {}, zoneName: () => undefined, goal }).lead!.headline);
      expect(new Set(used).size).toBe(used.length);
    }
  });

  it('is an ordinary piece of news in a match that knows no goal, and leaves the others their words', () => {
    const page = buildEdition({ seed: 5, turn: 9, events: [counterEvent('counter_raised', 'russia', 'usa')], player: 'usa', owners: {}, zoneName: () => undefined });
    expect(page.lead!.templateId.startsWith('world:')).toBe(true);
    expect(counterStep({ ...counterEvent('counter_raised', 'russia', 'usa'), data: { eventId: Object.keys(EVENT_HEADLINES)[0] } } as GameEvt, 'usa')).toBeNull();
  });
});
