import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { FactionId } from '../../src/types/game';
import type { GameSession } from '../../src/game/session';
import { LANDMARKS } from '../../src/game/landmarks';
import { playMatch } from '../engine/bots';

// Whole matches are played here, which is slow on a busy machine.
vi.setConfig({ testTimeout: 120_000 });
vi.mock('../../src/features/map/emblems', () => ({ emblemUrl: () => 'data:,' }));
vi.mock('../../src/features/settings/settingsStore', async () => {
  const real = await vi.importActual<typeof import('../../src/features/settings/settingsStore')>('../../src/features/settings/settingsStore');
  return { ...real, useSettings: real.getSettings };
});
// The page waits for the file with the next step. Here it is there from the start.
vi.mock('../../src/features/goals/step', async () => {
  const { nextStepOf } = await vi.importActual<typeof import('../../src/game/nextStep')>('../../src/game/nextStep');
  return { useStep: (session: GameSession) => ({ kit: null, step: nextStepOf(session) }) };
});

const POWERS: FactionId[] = ['usa', 'russia', 'china', 'eu'];
let render: (session: GameSession, zoneId: string, full?: boolean) => string;

beforeAll(async () => {
  const query = { matches: false, addEventListener: () => undefined, removeEventListener: () => undefined };
  vi.stubGlobal('window', { matchMedia: () => query, addEventListener: () => undefined });
  const { ZoneActionBar } = await import('../../src/features/zone/ZoneActionBar');
  render = (session, zoneId, full) => renderToStaticMarkup(
    <ZoneActionBar session={session} dispatch={() => ({ ok: true, session, events: [] })} zoneId={zoneId} onPlanOperation={() => undefined} onClose={() => undefined} full={full} />);
});

/** Words with a letter in them, as qa/round10-words.cjs counts them. */
const words = (html: string): number => html.replace(/<[^>]+>/g, ' ').split(/\s+/).filter(w => /\p{L}/u.test(w)).length;

describe('the card of a zone', () => {
  it('says it in 35 words, for every zone and power through a match', () => {
    let most = 0;
    for (const power of POWERS) for (const turn of [1, 7, 14]) {
      const { session } = playMatch(power, 23, 'competent', { untilTurn: turn });
      if (session.game.outcome) continue;
      for (const id of Object.keys(session.game.zones)) {
        const html = render(session, id);
        // A report the player has just paid for is as long as it is.
        if (html.includes('zone-report')) continue;
        expect(words(html), `${power} turn ${turn} ${id}`).toBeLessThanOrEqual(35);
        most = Math.max(most, words(html));
      }
    }
    expect(most).toBeGreaterThan(15);
  });

  it('names the landmark that stands there, still in 35 words', () => {
    const { session } = playMatch('usa', 23, 'competent', { untilTurn: 7 });
    for (const [i, id] of Object.keys(session.game.zones).entries()) {
      const { id: kind, name } = LANDMARKS[i % LANDMARKS.length];
      const game = { ...session.game, landmarks: [{ id: kind, zoneId: id, by: 'russia' as const, turn: 5 }] };
      const html = render({ ...session, game }, id);
      expect(html).toContain(name);
      expect(html).toContain('+14');
      if (!html.includes('zone-report')) expect(words(html), id).toBeLessThanOrEqual(35);
    }
  });

  it('says what each yield is, in a word', () => {
    const { session } = playMatch('usa', 23, 'competent', { untilTurn: 1 });
    expect(render(session, 'alaska')).toMatch(/(oil|gas|ore|fish|sea) <b>\d+<\/b>/);
  });

  it('carries the marks and the fixed names', () => {
    const { session } = playMatch('usa', 23, 'competent', { untilTurn: 1 });
    const free = Object.keys(session.game.zones).map(id => render(session, id)).filter(html => html.includes('data-guide="claim"'));
    expect(free.length).toBeGreaterThan(0);
    expect(free[0]).toContain('data-guide="zone-card"');
    for (const name of ['Claim territory', 'More orders']) expect(free[0]).toContain(name);
    expect(free[0]).toContain('aria-label="Close zone"');
    // The name of an order is its name. What changes describes it.
    expect(free[0]).toMatch(/aria-labelledby="([^"]+)" aria-describedby="([^"]+)"[^>]*><span id="\1" class="zone-order-name">/);
  });

  it('keeps every order, and the longer line, behind More orders', () => {
    const { session } = playMatch('usa', 23, 'competent', { untilTurn: 1 });
    const full = render(session, 'svalbard', true);
    for (const name of ['Intelligence', 'Negotiate', 'Joint venture', 'Plan operation', 'Pressure']) expect(full).toContain(name);
    expect(full).toContain('Two cables, one arrested ship');
    expect(full).toContain('aria-label="Fewer orders"');
  });
});
