import { beforeAll, describe, expect, it, vi } from 'vitest';
import { FakeStorage } from '../feedback/fakes';
import type { LeaderLine } from '../../src/app/moments';
import type { GameEvt } from '../../src/game/events';
import type { GameSession } from '../../src/game/session';
import { MAJOR_POWERS } from '../../src/game/victory';
import { campaignsAgainst } from '../../src/game/support';
import { play, POWERS } from '../news/play';

vi.setConfig({ testTimeout: 400_000 });
vi.stubGlobal('localStorage', new FakeStorage());

const { automaticLine, loadLateLines } = await import('../../src/app/leaderLines');
const { cardsFor, notesFor } = await import('../../src/features/briefing/cards');
const { forwardHook } = await import('../../src/features/briefing/hook');
const { tellTurn } = await import('../../src/features/briefing/told');

// The words of later turns are fetched when they are first needed. Here they are needed at once.
beforeAll(loadLateLines);

interface Turn { session: GameSession; events: GameEvt[]; line?: LeaderLine }
let played: Turn[] | null = null;

/** Whole matches, played once, with the line a leader would have said after each turn. */
const matches = (): Turn[] => {
  if (played) return played;
  const turns: Turn[] = [];
  POWERS.forEach((faction, i) => {
    let last = 0;
    [i + 1].forEach(seed => play(faction, seed, {
      onTurn: (_, after, events) => {
        const spoken = automaticLine(after, events, last, true);
        if (spoken) last = after.game.turn;
        turns.push({ session: after, events, line: spoken?.kind === 'leader' ? { leaderId: spoken.leaderId, message: spoken.message, tone: spoken.tone } : undefined });
      },
    }));
  });
  return (played = turns);
};

const eachTurn = (look: (session: GameSession, events: GameEvt[], line: LeaderLine | undefined) => void): void =>
  matches().forEach(({ session, events, line }) => look(session, events, line));

describe('one cause is told once (ISS-272)', () => {
  it('over whole matches, by a card, a note, a row, a leader or the outlook', () => {
    let spoken = 0;
    let reactions = 0;
    eachTurn((session, events, line) => {
      const hook = forwardHook(session);
      const { items, moves, leader } = tellTurn(session, events, hook, line);
      const shown = items.map(item => item.id);
      expect(new Set(shown).size).toBe(shown.length);
      moves.forEach(move => {
        if (!move.main) return;
        expect(shown).not.toContain(move.main.id);
        if (move.main.kind === 'support') expect(shown).not.toContain(`campaign:${move.main.data.by}:${move.main.zoneId}`);
      });
      for (const evt of events) {
        if (evt.kind !== 'reaction') continue;
        reactions++;
        const places = Number(shown.includes(evt.id)) + Number(moves.some(m => m.main?.id === evt.id));
        expect(places).toBeLessThanOrEqual(1);
        // Either it stands on the page, or the leader has said it and its effect stands under the words.
        if (places === 0) {
          spoken++;
          expect(leader?.effect).toBe(evt.text);
        }
      }
      if (hook.kind === 'vote') expect(shown.filter(id => id.startsWith('campaign:') && id.endsWith(`:${hook.zoneId}`))).toEqual([]);
      // Every rival still has a row with a whole sentence.
      expect(moves.map(m => m.faction)).toEqual(MAJOR_POWERS.filter(f => f !== session.game.playerFaction));
      moves.forEach(m => expect(m.text.length).toBeGreaterThan(8));
    });
    expect(reactions).toBeGreaterThan(10);
    expect(spoken).toBeGreaterThan(1);
  });

  it('and nothing is lost on the way: what is left out is said by somebody else', () => {
    eachTurn((session, events, line) => {
      const hook = forwardHook(session);
      const { items, leader } = tellTurn(session, events, hook, line);
      const ids = new Set(items.map(item => item.id));
      const missing = [...cardsFor(session, events), ...notesFor(session, events)].filter(x => !ids.has(x.id));
      missing.forEach(({ id, title }) => {
        const byHook = (hook.kind === 'vote' && id.endsWith(`:${hook.zoneId}`)) || (hook.kind === 'opportunity' && title.startsWith('New offer'))
          || (hook.kind === 'finish' && /winning/.test(title));
        const byLeader = !!leader?.effect && events.some(e => e.id === id && e.kind === 'reaction');
        expect(byHook || byLeader, title).toBe(true);
      });
    });
  });

  it('drops the heading when the leader names the deed himself', () => {
    let bare = 0;
    eachTurn((session, events, line) => {
      const { leader } = tellTurn(session, events, forwardHook(session), line);
      if (!leader) return;
      if (!leader.about) bare++;
      else expect(leader.message.toLowerCase()).not.toContain(leader.about.toLowerCase());
    });
    expect(bare).toBeGreaterThan(1);
  });
});

describe('the outlook beside the banner of a countdown', () => {
  it('is always there and never about the finish line itself', () => {
    eachTurn(session => {
      const hook = forwardHook(session, true);
      expect(hook.kind).not.toBe('finish');
      expect(hook.title.length).toBeGreaterThan(5);
      if (campaignsAgainst(session.game, session.game.playerFaction).length === 0) expect(hook.title).not.toMatch(/could vote for/);
    });
  });
});
