// Whole matches with rivals in the way, and everything that is said about it.
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { adviceFor } from '../../src/app/advisorTips';
import { automaticLine, greetingFor, loadLateLines } from '../../src/app/leaderLines';
import type { Moment } from '../../src/app/moments';
import { gagFor } from '../../src/features/gags';
import { EARNED } from '../../src/features/gags/threads';
import { editionFor } from '../../src/features/news/edition';
import { counterStep } from '../../src/features/news/counter';
import { isOfferTitle } from '../../src/features/news/offers';
import { reasonsFor, remarkFor } from '../../src/features/odds/bookmaker';
import { AMBITION_IDS } from '../../src/game/ambitions';
import { counterOf } from '../../src/game/countermoves';
import { ambitionOf } from '../../src/game/rules';
import { MAJOR_POWERS, endName } from '../../src/game/victory';
import { playCounters } from '../news/counterPlay';
import type { CounterMatch } from '../news/counterPlay';

vi.setConfig({ testTimeout: 60_000 });

const BAD = /[{}]|undefined|\bnull\b|NaN/;

interface Said { headlines: string[]; tips: string[]; leaders: string[]; gags: string[]; remarks: string[] }
const matches: { match: CounterMatch; said: Said }[] = [];

beforeAll(async () => {
  await loadLateLines();
  for (let n = 0; n < 12; n++) {
    const me = MAJOR_POWERS[n % 4];
    const said: Said = { headlines: [], tips: [], leaders: [], gags: [], remarks: [] };
    greetingFor(me);
    let last = 1;
    const match = playCounters(me, 400 + n, AMBITION_IDS[n % 6], session => {
      const { game } = session;
      const turn = game.turn - 1;
      const events = (game.log ?? []).filter(e => e.turn === turn);
      const { lead, rest } = editionFor(session, turn);
      const pages = [...(lead ? [lead] : []), ...rest];
      said.headlines.push(...pages.filter(s => s.templateId.startsWith('counter_')).map(s => s.headline));
      // Every one of them is told once, under words of its own, and the answer is not told again as a decision at the desk.
      const news = events.filter(e => counterStep(e, me));
      expect(pages.filter(s => s.templateId.startsWith('counter_')).length).toBe(news.length > 0 ? 1 : 0);
      if (news.some(e => counterStep(e, me) === 'answered')) expect(pages.map(s => s.headline).join()).not.toContain('the quarrel with');
      const line = automaticLine(session, events, last, true) as Extract<Moment, { kind: 'leader' }> | null;
      if (line) { last = game.turn; said.leaders.push(line.message); }
      const gag = gagFor(session, events);
      if (gag?.id.startsWith('obstacle')) said.gags.push(gag.text);
      const [reason] = reasonsFor(session);
      const remark = remarkFor(session);
      if (reason?.cause === 'setback') said.remarks.push(remark!);
      const tips = adviceFor(session, null).filter(t => t.id === 'counter');
      expect(tips).toHaveLength(counterOf(game) ? 1 : 0);
      tips.forEach(t => {
        expect(t.next).not.toMatch(BAD);
        expect(t.message.length, t.message).toBeLessThanOrEqual(220);
        // Every answer, and no advice on which.
        game.opportunities!.find(o => o.id === counterOf(game)!.offerId)!.options.forEach(o => expect(t.next).toContain(`“${o.label}”`));
        said.tips.push(t.message);
      });
    });
    matches.push({ match, said });
  }
}, 300_000);

const all = <K extends keyof Said>(key: K): string[] => matches.flatMap(m => m.said[key]);

describe('a rival that works against the declared goal', () => {
  it('comes up in these matches, is answered and is ignored', () => {
    const moves = matches.flatMap(m => m.match.counters);
    expect(moves.length).toBeGreaterThan(20);
    expect(moves.some(m => m.answered) && moves.some(m => !m.answered)).toBe(true);
  });

  it('is told in filled words by everybody, and by nobody twice in a match', () => {
    for (const { said } of matches) for (const lines of Object.values(said) as string[][]) {
      lines.forEach(line => expect(line).not.toMatch(BAD));
      expect(new Set(lines).size, lines.join('\n')).toBe(lines.length);
    }
    expect(all('headlines').length).toBeGreaterThan(30);
    expect(all('gags').length).toBeGreaterThan(8);
    expect(all('remarks').length).toBeGreaterThan(0);
  });

  it('is answered by its own leader on the spot, with the goal in the line', () => {
    let heard = 0;
    for (const { match } of matches) for (const move of match.counters.filter(m => m.answered)) {
      greetingFor(match.session.game.playerFaction);
      const line = automaticLine(move.after, move.news, 1, false) as Extract<Moment, { kind: 'leader' }> | null;
      const goal = ambitionOf(move.session.game, match.session.game.playerFaction)!;
      expect(line?.message).toContain(endName(goal.id));
      heard++;
    }
    expect(heard).toBeGreaterThan(8);
  });

  it('gets its joke two turns later, naming the turn on which it began', () => {
    const thread = EARNED.find(t => t.id === 'obstacle')!;
    expect(thread.after).toBe(2);
    all('gags').forEach(text => expect(text).toMatch(/turn \d+/));
  });

  it('has a title that the record keeps as news, and an answer that it does not', () => {
    for (const { match } of matches) for (const { move, session, news } of match.counters) {
      const { title } = session.game.opportunities!.find(o => o.id === move.offerId)!;
      expect(isOfferTitle(title), title).toBe(false);
      news.filter(e => e.kind === 'opportunity').forEach(e => expect(isOfferTitle(e.title), e.title).toBe(true));
    }
  });
});
