import { beforeAll, describe, expect, it } from 'vitest';
import { greetingFor, loadLateLines } from '../../src/app/leaderLines';
import { remarkFor, warningFor } from '../../src/features/odds/bookmaker';
import { IDLE_STORY, REMARKS } from '../../src/features/odds/remarks';
import { MAJOR_POWERS } from '../../src/game/victory';
import { playMatch } from '../engine/bots';

beforeAll(loadLateLines);

describe('the bookmaker and a player who does nothing', () => {
  it('has a story of at least eight chapters that never counts orders again', () => {
    expect(IDLE_STORY.length).toBeGreaterThanOrEqual(8);
    expect(new Set([...IDLE_STORY, ...Object.values(REMARKS).flat()]).size).toBe(IDLE_STORY.length + Object.values(REMARKS).flat().length);
    IDLE_STORY.forEach(line => {
      expect(line.length, line).toBeLessThanOrEqual(150);
      expect(line).not.toMatch(/\border|[{}]/);
    });
  });

  it('counts the orders once in a match, and then tells the story in order', { timeout: 120_000 }, () => {
    let chapters = 0;
    for (let n = 0; n < 12; n++) {
      const me = MAJOR_POWERS[n % 4];
      greetingFor(me);
      const said: string[] = [];
      playMatch(me, 700 + n, 'passive', { onTurn: s => {
        const warning = warningFor(s);
        said.push(warning ? `${warning.title} ${warning.text}` : remarkFor(s) ?? '');
      } });
      expect(said.filter(line => /in (the last )?three turns/.test(line)).length).toBeLessThanOrEqual(1);
      const told = said.map(line => IDLE_STORY.indexOf(line)).filter(i => i >= 0);
      expect(told).toEqual(told.map((_, i) => i));
      chapters = Math.max(chapters, told.length);
      const spoken = said.filter(Boolean);
      expect(new Set(spoken).size).toBe(spoken.length);
    }
    expect(chapters).toBeGreaterThanOrEqual(3);
  });
});
