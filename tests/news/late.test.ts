// The words that come with the first End turn: what is said without them, and that it makes no difference when they arrive.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { late } from '../../src/features/news/late';
import { createSession } from '../../src/game/session';
import type { GameSession } from '../../src/game/session';
import { runCommand } from '../../src/game/commands';
import { playMatch } from '../engine/bots';

const NOT_FILLED = /[{}]|undefined|\bnull\b|NaN/;

/** The same modules as in a browser that has just opened the match: nothing fetched yet. */
const fresh = async () => {
  vi.resetModules();
  return {
    ...await import('../../src/features/news/edition'),
    ...await import('../../src/features/gags'),
    ...await import('../../src/app/leaderLines'),
    ...await import('../../src/app/advisorTips'),
    ...await import('../../src/features/news/NewsTicker'),
  };
};

const matches: GameSession[] = [];
for (const [faction, seed] of [['usa', 5], ['russia', 6], ['china', 7], ['eu', 8]] as const)
  playMatch(faction, seed, 'competent', { onTurn: session => { if ([2, 3, 8, 12, 17].includes(session.game.turn)) matches.push(session); } });

describe('a file that is fetched late', () => {
  it('is fetched once, tells everybody, and is tried again after a failure', async () => {
    const answers = [Promise.reject(new Error('offline')), Promise.resolve({ words: 1 })];
    answers[0].catch(() => undefined);
    const fetchFile = vi.fn(() => answers.shift()!);
    const file = late(fetchFile);
    const reader = vi.fn();
    const stop = file.subscribe(reader);
    await Promise.all([file.load(), file.load()]);
    expect(fetchFile).toHaveBeenCalledTimes(1);
    expect(file.get()).toBeNull();
    expect(reader).not.toHaveBeenCalled();
    await file.load();
    await file.load();
    expect(fetchFile).toHaveBeenCalledTimes(2);
    expect(file.get()).toEqual({ words: 1 });
    expect(reader).toHaveBeenCalledTimes(1);
    stop();
  });
});

describe('a turn that ends before the words are there', () => {
  let app: Awaited<ReturnType<typeof fresh>>;
  beforeEach(async () => { app = await fresh(); });

  it('has a page with the same stories in plain words, and then the page it would have had', async () => {
    const proofs = matches.map(session => app.editionFor(session, session.game.turn - 1));
    proofs.forEach((proof, i) => {
      expect(proof.reprint).toBeDefined();
      for (const story of [...(proof.lead ? [proof.lead] : []), ...proof.rest]) {
        expect(story.headline).not.toMatch(NOT_FILLED);
        expect(story.headline.length).toBeGreaterThan(8);
        if (story.kind === 'venture') expect(matches[i].game.log!.some(e => e.kind === 'opportunity' && story.headline.includes(e.title))).toBe(false);
      }
      app.tickerItems(matches[i]).forEach(item => expect(item.text).not.toMatch(NOT_FILLED));
    });
    expect(proofs.some(p => p.lead)).toBe(true);
    await app.press.load();
    const printed = matches.map(session => app.editionFor(session, session.game.turn - 1));
    printed.forEach((page, i) => {
      expect(page.reprint).toBeUndefined();
      expect(proofs[i].reprint!()).toEqual(page);
      expect(page.lead?.id).toBe(proofs[i].lead?.id);
      expect(page.rest.map(s => s.id)).toEqual(proofs[i].rest.map(s => s.id));
    });
    // The same as in a browser that had them from the start.
    const other = await fresh();
    await other.press.load();
    matches.forEach((session, i) => expect(other.editionFor(session, session.game.turn - 1)).toEqual(printed[i]));
  });

  it('has no joke and no leader who stammers, and advice that still says the facts', async () => {
    for (const session of matches) {
      const events = (session.game.log ?? []).filter(e => e.turn === session.game.turn - 1);
      expect(app.gagFor(session, events)).toBeNull();
      expect(app.automaticLine(session, events, 0, true)).toBeNull();
      app.adviceFor(session, 'svalbard').forEach(tip => {
        expect(tip.message).not.toMatch(NOT_FILLED);
        expect(tip.message.length).toBeGreaterThan(8);
      });
      const others = (['usa', 'russia', 'norway', 'denmark'] as const).filter(f => f !== session.game.playerFaction);
      others.forEach(f => expect((app.talkTo(session.game, f) as { message: string }).message).not.toMatch(NOT_FILLED));
    }
    await app.loadLateLines();
    expect(matches.some(s => app.gagFor(s, (s.game.log ?? []).filter(e => e.turn === s.game.turn - 1)))).toBe(true);
  });

  it('sends for them itself', async () => {
    const { session, events } = runCommand(createSession('usa', 3), { type: 'end_turn' });
    app.automaticLine(session, events, 1, true);
    await vi.waitFor(() => {
      expect(app.press.get()).not.toBeNull();
      expect(app.jokes.get()).not.toBeNull();
      expect(app.lateWords.get()).not.toBeNull();
    });
  });
});

it('nothing is sent for while the first turn is still being played', async () => {
  const app = await fresh();
  let session = createSession('usa', 3);
  app.greetingFor('usa');
  app.talkTo(session.game, 'russia');
  app.adviceFor(session, 'alaska');
  app.tickerItems(session);
  const claim = runCommand(session, { type: 'zone_action', actionId: 'intel', zoneId: 'svalbard' });
  session = claim.session;
  app.automaticLine(session, claim.events, 1, false);
  await new Promise(resolve => { setTimeout(resolve, 50); });
  expect([app.press.get(), app.jokes.get(), app.lateWords.get()]).toEqual([null, null, null]);
});
