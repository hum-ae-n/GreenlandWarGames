import { keepCount } from '../../src/game/drama';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createSession } from '../../src/game/session';
import type { MatchRecord } from '../../src/features/recap/record';
import { Storage, match } from './helpers';

let storage: Storage;

const load = async () => {
  vi.resetModules();
  const [career, profile, achievements, transfer] = await Promise.all([
    import('../../src/features/career'),
    import('../../src/features/career/profile'),
    import('../../src/features/career/achievements'),
    import('../../src/features/career/transfer'),
  ]);
  return { ...career, ...profile, ...achievements, ...transfer };
};

const sound = (value: unknown): value is MatchRecord => typeof (value as MatchRecord | null)?.id === 'string';

beforeEach(() => {
  storage = new Storage();
  vi.stubGlobal('localStorage', storage);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('recording a match', () => {
  it('counts it once and gives the same news again', async () => {
    const career = await load();
    const { record, session } = match();
    const first = career.recordMatch(record, session);
    const stored = storage.getItem(career.CAREER_KEY);
    expect(first?.achievements.map(a => a.id)).toContain('first_win');
    expect(career.recordMatch(record, session)).toEqual(first);
    expect(storage.getItem(career.CAREER_KEY)).toBe(stored);
    const fresh = await load();
    expect(fresh.recordMatch(record, session)).toEqual(first);
    expect(fresh.readProfile()).toMatchObject({ played: 1, won: 1, wins: { usa: { points: 1 } }, endings: ['points'] });
  });

  it('keeps the last five, newest first, and notices a better score', async () => {
    const career = await load();
    for (let i = 1; i <= 7; i++) {
      const { record, session } = match({ id: `m${i}`, points: 100 + i });
      expect(career.recordMatch(record, session)?.best).toBe(i > 1);
    }
    expect(career.readProfile().recent.map(r => r.id)).toEqual(['m7', 'm6', 'm5', 'm4', 'm3']);
    expect(career.readProfile().best.usa?.points).toBe(107);
    // A match that has dropped out of the list is still not counted twice.
    const { record, session } = match({ id: 'm1' });
    career.recordMatch(record, session);
    expect(career.readProfile().played).toBe(7);
  });

  it('counts what the match held', async () => {
    const career = await load();
    const { record, session } = match();
    session.game.votesWon = { usa: 2, russia: 9 };
    session.game.unlockedAchievements = ['first_blood', 'peacemaker'];
    career.recordMatch(record, session);
    const profile = career.readProfile();
    expect(profile.counts).toMatchObject({ votes: 2, 'medal:peacemaker': 1, quiet: 1, 'win:diplomat': 1 });
    expect(profile.achievements).toHaveProperty('quiet_win');
  });
});

describe('a scenario', () => {
  const play = (id: string, orders: { result?: 'victory' | 'defeat'; points?: number; treaty?: boolean }) => {
    const { record } = match({ id, ...orders });
    const session = createSession('usa', 7, { scenario: 'january_2026' });
    session.game.outcome = { ...record.outcome } as never;
    if (orders.treaty) session.game.relations.find(r => r.factions.join() === 'usa,canada')!.treaties.push('Arctic Security Pact');
    return { record, session };
  };

  it('counts as a match and keeps its best stars, but is no measure for whole matches', async () => {
    const career = await load();
    const one = play('a', { points: 900 });
    const first = career.recordMatch(one.record, one.session);
    expect(first).toMatchObject({ best: false, ladder: null, scenario: { id: 'january_2026', stars: 1, done: [false, false, true], best: true } });
    expect(career.readProfile()).toMatchObject({ played: 1, won: 1, best: {}, scenarios: { january_2026: 1 } });
    expect(career.recordMatch(one.record, one.session)).toEqual(first);

    const two = play('b', { treaty: true });
    expect(career.recordMatch(two.record, two.session)?.scenario).toMatchObject({ stars: 2, best: true });
    const none = play('c', { result: 'defeat' });
    expect(career.recordMatch(none.record, none.session)?.scenario).toMatchObject({ stars: 0, best: false });
    expect(career.readProfile().scenarios).toEqual({ january_2026: 2 });
    expect(career.readProfile().played).toBe(3);
  });

  it('reads careers from before there were any, and leaves out nonsense', async () => {
    const career = await load();
    const { scenarios, ...old } = career.emptyProfile();
    expect(scenarios).toEqual({});
    storage.data.set(career.CAREER_KEY, JSON.stringify({ ...old, played: 4 }));
    expect(career.readProfile()).toMatchObject({ played: 4, scenarios: {} });
    const file = JSON.parse(career.exportCareer(career.emptyProfile()));
    delete file.profile.scenarios;
    expect(career.importCareer(JSON.stringify(file), sound)).toMatchObject({ ok: true, profile: { scenarios: {} } });
    file.profile.scenarios = { january_2026: 3 };
    expect(career.importCareer(JSON.stringify(file), sound)).toMatchObject({ ok: true, profile: { scenarios: { january_2026: 3 } } });
    file.profile.scenarios = { january_2026: 7 };
    expect(career.importCareer(JSON.stringify(file), sound).ok).toBe(false);
  });

  it('has two achievements', async () => {
    const career = await load();
    const value = (id: string, scenarios: Record<string, number>) =>
      career.careerAchievements().find(a => a.id === id)!.value({ ...career.emptyProfile(), scenarios });
    expect(value('scenario_three', { a: 1, b: 3 })).toBe(3);
    expect(value('scenario_all', { a: 1, b: 3, c: 0 })).toBe(2);
  });
});

describe('damaged or blocked storage', () => {
  it.each(['', 'nonsense', 'null', '[]', '{"v":9}', '"x"'])('reads %j as empty', async raw => {
    const career = await load();
    storage.data.set(career.CAREER_KEY, raw);
    expect(career.readProfile()).toEqual(career.emptyProfile());
  });

  it('keeps the sound parts of a partly damaged profile', async () => {
    const career = await load();
    storage.data.set(career.CAREER_KEY, '{"v":1,"played":3,"won":"lots","endings":["points","moon"],"counts":{"__proto__":4}}');
    expect(career.readProfile()).toMatchObject({ played: 3, won: 0, endings: ['points'], counts: {} });
  });

  it('never stops the game when nothing can be stored', async () => {
    const career = await load();
    storage.full = true;
    const { record, session } = match();
    expect(career.recordMatch(record, session)).not.toBeNull();
    expect(career.readProfile().played).toBe(1);
    vi.stubGlobal('localStorage', undefined);
    expect(() => career.readProfile()).not.toThrow();
  });
});

describe('export and import', () => {
  it('round trips', async () => {
    const career = await load();
    const { record, session } = match({ daily: '2026-05-31' });
    career.recordMatch(record, session);
    const before = career.readProfile();
    const result = career.importCareer(career.exportCareer(before), sound);
    expect(result).toEqual({ ok: true, profile: { ...before, news: {} }, dropped: 0 });
  });

  it('refuses what is not a sound career file', async () => {
    const career = await load();
    const good = JSON.parse(career.exportCareer(career.emptyProfile()));
    const refused = [
      'nonsense', '{}', JSON.stringify({ ...good, app: 'other' }),
      JSON.stringify({ ...good, profile: { ...good.profile, played: -1 } }),
      JSON.stringify({ ...good, profile: { ...good.profile, achievements: { a: 'now' } } }),
      JSON.stringify({ ...good, profile: { ...good.profile, recent: 3 } }),
      'x'.repeat(career.MAX_FILE_BYTES + 1),
    ];
    for (const text of refused) {
      const result = career.importCareer(text, sound);
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.message.length).toBeGreaterThan(10);
    }
  });

  it('leaves out a damaged replay and says how many', async () => {
    const career = await load();
    const profile = { ...career.emptyProfile(), recent: [match().record, { bad: true } as unknown as MatchRecord] };
    const result = career.importCareer(career.exportCareer(profile), sound);
    expect(result).toMatchObject({ ok: true, dropped: 1 });
  });
});

describe('unlocks and the ladder', () => {
  it('opens modifiers over the first matches, all of them by the fifth', async () => {
    const career = await load();
    const { MODIFIERS } = await import('../../src/game/modifiers');
    const at = (played: number) => career.unlockedModifiers({ ...career.emptyProfile(), played });
    expect(at(0).length).toBe(Math.min(4, MODIFIERS.length));
    for (let n = 1; n <= 5; n++) expect(at(n)).toEqual(expect.arrayContaining(at(n - 1)));
    expect(at(5).length).toBe(MODIFIERS.length);
  });

  it('opens frames by what was done', async () => {
    const career = await load();
    const profile = career.emptyProfile();
    expect(career.FRAMES.filter(f => career.frameOpen(profile, f.id)).map(f => f.id)).toEqual(['plain']);
    profile.frame = 'gold';
    career.writeProfile(profile);
    expect(career.chosenFrame()).toBe('plain');
    const { record, session } = match({ difficulty: 'commander' });
    expect(career.recordMatch(record, session)?.unlocked).toContain('Share frame: Gold leaf');
    expect(career.chosenFrame()).toBe('gold');
  });

  it('opens rank by rank and never takes one away', async () => {
    const career = await load();
    const play = (id: string, options: Parameters<typeof match>[0]) => {
      const { record, session } = match({ id, ...options });
      return career.recordMatch(record, session);
    };
    expect(play('a', {})?.ladder).toBeNull();
    expect(career.readProfile().ladder).toBe(0);
    expect(play('b', { difficulty: 'commander' })?.ladder).toContain('open');
    expect(career.readProfile().ladder).toBe(1);
    play('c', { difficulty: 'commander', ladderRank: 1 });
    expect(career.readProfile().ladder).toBe(2);
    play('d', { difficulty: 'commander', ladderRank: 2, result: 'defeat' });
    play('e', { difficulty: 'commander' });
    expect(career.readProfile().ladder).toBe(2);
    for (let rank = 2; rank <= 8; rank++) play(`r${rank}`, { difficulty: 'commander', ladderRank: rank });
    expect(career.readProfile().ladder).toBe(8);
    expect(career.readProfile().achievements).toHaveProperty('ladder_top');
  });

  it('says what to do first and jokes afterwards', async () => {
    const career = await load();
    for (const { name, text } of career.careerAchievements()) {
      const [what, ...joke] = text.split(/(?<=\.) /);
      expect(what, name).toMatch(/^(Finish|Win|Earn|See|Lose|Reach|Give) /);
      expect(joke.join(' ').length, name).toBeGreaterThan(8);
    }
  });

  it('counts lost votes, bases without a date and extraction orders, also when the log has forgotten them', async () => {
    const career = await load();
    const { record, session } = match({ id: 'v' });
    const { game } = session;
    const vote = { id: 'x', turn: 3, kind: 'capture', actor: 'china', target: 'usa', scope: 'you', importance: 3, title: '', text: '', zoneId: 'alaska',
      data: { previousOwner: 'usa', peaceful: true } };
    const dig = { id: 'y', turn: 3, kind: 'zone_action', actor: 'usa', scope: 'you', importance: 1, title: '', text: '', zoneId: 'alaska', data: { actionId: 'extract' } };
    game.log = [vote, dig, { ...dig, id: 'z', actor: 'russia' }] as never;
    game.turn = 4;
    keepCount(game);
    // The log lets go of turn 3, and turn 19 brings two more orders.
    game.log = [{ ...dig, turn: 19 }, { ...dig, id: 'w', turn: 20 }] as never;
    game.turn = 20;
    game.outcome = { ...record.outcome } as never;
    game.crisisMarks = { ...game.crisisMarks, base: { zoneId: 'alaska', since: 6, settled: false } };
    expect(career.recordMatch(record, session)?.achievements.map(a => a.id)).toEqual(expect.arrayContaining(['now_ours', 'no_timeline']));
    expect(career.readProfile().counts).toMatchObject({ nowOurs: 1, noTimeline: 1, extractions: 3 });
  });

  it('has at least 25 achievements, each with a counting hint, all within reach', async () => {
    const career = await load();
    const all = career.careerAchievements();
    expect(all.length).toBeGreaterThanOrEqual(25);
    expect(new Set(all.map(a => a.id)).size).toBe(all.length);
    for (const a of all) expect(career.progressHint(a, career.emptyProfile())).toBe(`0 of ${a.goal} ${a.unit}`);
    const full = career.emptyProfile();
    full.played = full.won = 100;
    full.endings = ['points', 'economic', 'military', 'diplomatic', 'hegemonic', 'scientific'];
    const byType = Object.fromEntries(full.endings.concat('nobel_peace').map(t => [t, 1]));
    full.wins = { usa: byType, russia: byType, china: byType, eu: byType };
    for (const key of [
      'fromBehind', 'quiet', 'votes', 'projects', 'contests', 'win:diplomat', 'win:commander', 'rank', 'winMod',
      'winThreeMods', 'dailies', 'dailyWins', 'nowOurs', 'noTimeline', 'extractions',
    ]) full.counts[key] = 50;
    full.scenarios = { a: 3, b: 1, c: 1, d: 2 };
    for (let i = 0; i < 12; i++) full.counts[`medal:${i}`] = full.counts[`mod:${i}`] = 1;
    expect(all.filter(a => a.value(full) < a.goal).map(a => a.id)).toEqual([]);
  });
});
