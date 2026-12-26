import { describe, expect, it } from 'vitest';
import { ZONES } from '../../src/data/zones';
import { endingCue } from '../../src/features/ending/cue';
import { captionsOf, proofOf, tell } from '../../src/features/ending/epilogue';
import type { Claim } from '../../src/features/ending/epilogue';
import { factsOf } from '../../src/features/ending/facts';
import { READINGS, artOf, readingOf } from '../../src/features/ending/reading';
import { sampleOf } from '../../src/features/ending/samples';
import { howClose, whyNotPoints } from '../../src/features/ending/table';
import { lengthOf, shotsOf } from '../../src/features/ending/timeline';
import { nameOf } from '../../src/features/ending/words';
import type { GameEvt } from '../../src/game/events';
import type { GameSession } from '../../src/game/session';
import { slateOf } from '../../src/game/odds';
import { newTreaties } from '../../src/game/state';
import { MAJOR_POWERS, finalTable } from '../../src/game/victory';
import type { FactionId } from '../../src/types/game';
import { playMatch } from '../engine/bots';
import type { BotName } from '../engine/bots';

const NOT_FILLED = /[{}]|undefined|null|NaN|\bInfinity\b|\[object| {2}| ,|\.\.|\s\./;

/** Every word the ending shows for this match. */
const wordsOf = (session: GameSession): string[] => {
  const { headline, stamp, lines } = tell(session);
  return [
    headline, stamp, ...lines.map(l => l.text), ...captionsOf(session).filter(Boolean), howClose(session),
    whyNotPoints(session.game, session.game.outcome!) ?? 'none', ...factsOf(session).flatMap(f => [f.value, f.label]),
  ];
};

const checkResult = (session: GameSession): void => {
  const { game } = session;
  const o = game.outcome!;
  for (const text of wordsOf(session)) expect(text).not.toMatch(NOT_FILLED);
  const { lines } = tell(session);
  expect(lines.length).toBeGreaterThanOrEqual(3);
  expect(lines.length).toBeLessThanOrEqual(5);
  expect(new Set(lines.map(l => l.text)).size).toBe(lines.length);
  const name = !o.winner ? 'Nobody won' : nameOf(o.winner);
  expect(lines[0].text.toLowerCase()).toContain(name.toLowerCase());
  expect(lines[0].text).toContain(String(o.turn <= 4 && /collapse|total/.test(o.type) ? '' : o.turn));

  const rows = finalTable(game);
  expect(rows.map(r => r.faction).sort()).toEqual([...MAJOR_POWERS].sort());
  expect(rows.filter(r => r.winner).map(r => r.faction)).toEqual(o.winner ? [o.winner] : []);
  if (o.winner) expect(rows[0].faction).toBe(o.winner);
  const rest = rows.filter(r => !r.winner).map(r => r.points);
  expect(rest).toEqual([...rest].sort((a, b) => b - a));
};

describe('the 18 readings', () => {
  it('are seven goals from both sides and four falls', () => {
    expect(READINGS).toHaveLength(18);
    expect(new Set(READINGS.map(r => `${r.type}/${r.side}`)).size).toBe(18);
  });

  for (const reading of READINGS)
    it(`${reading.type}, ${reading.side}: words, table and picture agree on who won`, { timeout: 60_000 }, () => {
      for (const power of ['usa', 'russia', 'china', 'eu'] as FactionId[]) {
        const session = sampleOf(reading, { power });
        expect(readingOf(session.game.outcome!)).toEqual(reading);
        checkResult(session);
        const art = artOf(session, { flashes: true, still: false });
        expect(art.lead).toBe(reading.side === 'fall' ? power : session.game.outcome!.winner);
        expect(captionsOf(session)).toHaveLength(shotsOf(reading.type).length);
        expect(tell(session).stamp).toBe(reading.side === 'mine' ? 'Victory' : 'Defeat');
      }
    });

  it('have words over the picture that fit two lines of a narrow phone, and never the same for both sides', { timeout: 60_000 }, () => {
    const last = READINGS.map(reading => {
      const captions = captionsOf(sampleOf(reading));
      captions.forEach(text => expect(text.length, text).toBeLessThanOrEqual(72));
      return captions[captions.length - 1];
    }).filter(Boolean);
    expect(new Set(last).size).toBe(last.length);
  });

  it('explain the table whenever the points did not decide it', { timeout: 60_000 }, () => {
    for (const reading of READINGS) {
      const { game } = sampleOf(reading);
      expect(whyNotPoints(game, game.outcome!) === null).toBe(reading.type === 'points');
    }
  });

  it('tell a defeat after 2 turns and one after 19 differently', { timeout: 60_000 }, () => {
    for (const type of ['regime_collapse', 'total_defeat'] as const) {
      const [soon, late] = [2, 19].map(turns => tell(sampleOf({ type, side: 'fall' }, { turns })).lines.map(l => l.text));
      expect(soon[0]).not.toBe(late[0]);
      expect(soon[0].replace(/\d+|two|nineteen/g, '')).not.toBe(late[0].replace(/\d+|two|nineteen/g, ''));
      // The same seed opens the same way, so one early fact may be worth telling in both.
      expect(soon.slice(1, -1).filter(text => late.includes(text)).length).toBeLessThanOrEqual(1);
    }
  });

  it('open from saves of older rounds, which lack the newer fields', { timeout: 60_000 }, () => {
    for (const reading of READINGS) {
      const session = structuredClone(sampleOf(reading));
      const old = session.game as Partial<GameSession['game']>;
      delete old.turnHistory;
      delete old.track;
      delete old.grandProjects;
      delete old.modifiers;
      delete old.ladderRank;
      delete old.difficulty;
      expect(() => artOf(session, { flashes: false, still: true })).not.toThrow();
      const all = wordsOf(session);
      for (const text of all) expect(text).not.toMatch(NOT_FILLED);
      // Without the engine's memory nothing may be said that it alone knew.
      expect(all.join(' ')).not.toMatch(/\bfor zero turns|held for 0/);
    }
  });
});

describe('the race, as the epilogue tells it', () => {
  const POWERS: FactionId[] = ['usa', 'russia', 'china', 'eu'];
  /** Everything told about this match over many seeds, because each telling has room for three facts. */
  const tales = (session: GameSession, kind: Claim['kind']): Set<string> => {
    const found = new Set<string>();
    for (let seed = 1; seed <= 60; seed++) {
      session.game.rng!.seed = seed * 97;
      tell(session).lines.filter(l => l.claim.kind === kind).forEach(l => found.add(l.text));
    }
    return found;
  };
  const match = (reading: Parameters<typeof sampleOf>[0], power: FactionId): GameSession => {
    const session = structuredClone(sampleOf(reading, { power }));
    delete session.game.ambitions;
    delete session.game.sessions;
    delete session.game.oddsHistory;
    return session;
  };

  it('remembers the ambition, whatever became of it', { timeout: 60_000 }, () => {
    for (const power of POWERS) {
      const lost = match({ type: 'points', side: 'theirs' }, power);
      const seen = [0, 1, 3].map(stepsDone => {
        lost.game.ambitions = { [power]: { id: 'diplomatic', declaredTurn: 8, stepsDone } };
        const told = tales(lost, 'ambition');
        expect(told.size).toBeGreaterThanOrEqual(2);
        told.forEach(text => expect(text).toMatch(/^On turn 8 you declared Grand Alliance/));
        return [...told];
      });
      expect(new Set(seen.flat()).size).toBe(seen.flat().length);
      const won = match({ type: 'economic', side: 'mine' }, power);
      won.game.ambitions = { [power]: { id: 'economic', declaredTurn: 7, stepsDone: 3 } };
      expect(tales(won, 'ambition').size).toBeGreaterThanOrEqual(2);
      const rival = match({ type: 'economic', side: 'theirs' }, power);
      rival.game.ambitions = { [rival.game.outcome!.winner!]: { id: 'economic', declaredTurn: 7, stepsDone: 3 } };
      tales(rival, 'ambition').forEach(text => expect(text).toContain('had declared Economic Leadership on turn 7'));
    }
  });

  it('and the landmarks, whoever walks through them now', { timeout: 60_000 }, () => {
    for (const power of POWERS) {
      const session = match({ type: 'points', side: 'theirs' }, power);
      const { game } = session;
      const mine = Object.values(game.zones).find(z => z.controller === power)!;
      const theirs = Object.values(game.zones).find(z => z.controller && z.controller !== power)!;
      game.landmarks = [{ id: 'opera', zoneId: mine.id, by: power, turn: 5 }];
      tales(session, 'landmarks').forEach(text => expect(text).toContain('Northernmost Opera House'));
      game.landmarks = [...game.landmarks, { id: 'clock', zoneId: theirs.id, by: power, turn: 9 }];
      const lost = tales(session, 'landmarks');
      expect(lost.size).toBeGreaterThanOrEqual(2);
      lost.forEach(text => expect(text).toContain('Grand Clock of Destiny'));
      lost.forEach(text => expect(text).not.toMatch(NOT_FILLED));
    }
  });

  it('and the emergency sessions, about you or about whoever won in spite of them', { timeout: 60_000 }, () => {
    const session = match({ type: 'diplomatic', side: 'theirs' }, 'usa');
    session.game.sessions = { russia: 2 };
    const told = tales(session, 'sessions');
    expect(told.size).toBeGreaterThanOrEqual(2);
    told.forEach(text => expect(text).toMatch(/two emergency sessions.*Russia/i));
    session.game.sessions = { russia: 1, usa: 3 };
    tales(session, 'sessions').forEach(text => expect(text).toMatch(/three emergency sessions.*you|You were.*three emergency sessions/));
  });

  it('and the rivals that stood in the way of it, whether that helped or not', { timeout: 60_000 }, () => {
    const move = (turn: number, by: FactionId): GameEvt => ({ id: `m${turn}`, turn, kind: 'world', actor: by, target: 'usa', scope: 'rival', importance: 2, title: '', text: '',
      data: { eventId: 'counter_raised' } }) as unknown as GameEvt;
    const seen = ([['points', 'theirs'], ['economic', 'mine']] as const).map(([type, side]) => {
      const session = match({ type, side }, 'usa');
      const { game } = session;
      delete game.crisisMarks;
      delete game.stories;
      game.log = game.log!.filter(e => !['battle', 'capture', 'crisis_resolved'].includes(e.kind)).slice(-100);
      Object.values(game.zones)[0].controller = 'usa';
      expect(tales(session, 'counter').size).toBe(0);
      game.ambitions = { usa: { id: 'economic', declaredTurn: 7, stepsDone: 3 } };
      game.log.push(move(9, 'china'));
      const one = tales(session, 'counter');
      expect(one.size).toBeGreaterThanOrEqual(2);
      one.forEach(text => expect(text).toMatch(/^On turn 9 China set out to keep you from Economic Leadership/));
      game.log.push(move(12, 'russia'));
      const two = [...tales(session, 'counter')];
      expect(two.some(text => /two times, the last of them on turn 12/.test(text))).toBe(true);
      return [...one, ...two];
    });
    expect(seen[0].filter(text => seen[1].includes(text))).toEqual([]);
  });

  it('and what was signed for ever or let go', { timeout: 60_000 }, () => {
    const session = match({ type: 'points', side: 'theirs' }, 'usa');
    const { game } = session;
    // Without the louder things of this match, so that the paper gets its turn whatever the rivals did.
    delete game.crisisMarks;
    delete game.stories;
    game.log = game.log!.filter(e => e.kind !== 'battle' && e.kind !== 'capture' && e.kind !== 'crisis_resolved');
    Object.values(game.zones)[0].controller = 'usa';
    const relation = game.relations.find(r => r.factions.includes('usa') && r.factions.includes('norway'))!;
    relation.tensionLevel = 'cooperation';
    relation.treaties.push('Fisheries Accord of the Test');
    game.treatyTerms = [{ between: ['usa', 'norway'], name: 'Fisheries Accord of the Test', signedTurn: 5, endsTurn: null }];
    const forever = tales(session, 'forever');
    expect(forever.size).toBeGreaterThanOrEqual(2);
    forever.forEach(text => expect(text).toMatch(/one treaty/i));
    const over = { id: 'o', turn: 9, kind: 'deal', actor: 'usa', target: 'norway', scope: 'you', importance: 2, text: '',
      title: 'The Arctic Security Pact with Norway has ended', data: { dealName: 'Arctic Security Pact', status: 'expired' } } as unknown as GameEvt;
    game.treatyTerms = [];
    game.log = [...game.log!.slice(0, 100).filter(e => !/ has ended$/.test(e.title)), over, { ...over, id: 'p' }];
    const lapsed = tales(session, 'lapsed');
    expect(lapsed.size).toBeGreaterThanOrEqual(2);
    lapsed.forEach(text => expect(text).toMatch(/two treaties/i));
  });
});

describe('the music', () => {
  it('has a piece for every reading that keeps to its scene, 7 to 8 seconds', () => {
    for (const reading of READINGS) {
      const length = lengthOf(reading.type);
      expect(length).toBeGreaterThanOrEqual(7);
      expect(length).toBeLessThanOrEqual(8.0001);
      const voices = endingCue(reading);
      expect(voices.length).toBeGreaterThan(4);
      for (const v of voices) {
        expect([v.at, v.dur, v.vol, v.freq, v.to ?? 1].every(Number.isFinite)).toBe(true);
        expect(v.at).toBeGreaterThanOrEqual(0);
        expect(v.at).toBeLessThan(length);
        expect(v.at + v.dur).toBeLessThanOrEqual(length + 0.8);
        expect(v.freq).toBeGreaterThan(20);
        expect(v.freq).toBeLessThan(5000);
        expect(v.vol).toBeLessThanOrEqual(0.4);
      }
    }
  });

  it('is a different piece each time, and a rival\'s win sounds lower and thinner than one\'s own', () => {
    const seen = new Set(READINGS.map(r => JSON.stringify(endingCue(r))));
    expect(seen.size).toBe(18);
    for (const { type } of READINGS.filter(r => r.side === 'mine')) {
      const [mine, theirs] = (['mine', 'theirs'] as const).map(side => endingCue({ type, side }));
      const notes = (voices: typeof mine): typeof mine => voices.filter(v => v.wave !== 'noise' && v.to === undefined);
      const loud = (voices: typeof mine): number => voices.reduce((sum, v) => sum + v.vol * v.dur, 0);
      expect(notes(theirs).length).toBeLessThan(notes(mine).length);
      expect(loud(theirs)).toBeLessThan(loud(mine));
    }
  });

  it('leaves nuclear war two seconds of nothing at all', () => {
    const voices = endingCue({ type: 'nuclear_apocalypse', side: 'fall' });
    expect(voices.filter(v => v.at < 5 && v.at + v.dur > 2.8)).toEqual([]);
  });
});

// ---------------------------------------------------------------- the epilogue against 200 matches

const owners = (session: GameSession, turn: number): Record<string, FactionId | null> =>
  session.game.turnHistory!.find(h => h.turn === turn)!.owners;

/** Holds one sentence against everything that happened, not against the log the sentence was written from. */
const isTrue = (session: GameSession, events: GameEvt[], claim: Claim): boolean => {
  const { game } = session;
  const history = game.turnHistory!;
  const count = (f: FactionId): number => Object.values(game.zones).filter(z => z.controller === f).length;
  const best = (points: Record<string, number>): FactionId =>
    [...MAJOR_POWERS].sort((a, b) => points[b] - points[a])[0];
  const done = (f: FactionId): number => events.filter(e => e.kind === 'project' && e.actor === f && (e.data as { finished?: boolean }).finished).length;
  switch (claim.kind) {
    case 'mood': return true;
    case 'end': return claim.winner === game.outcome!.winner && claim.turn === game.outcome!.turn
      && JSON.stringify(proofOf(session, game.outcome!)) === JSON.stringify({ value: claim.value, held: claim.held });
    case 'ground': return owners(session, claim.turn)[claim.zoneId] === claim.by && ZONES[claim.zoneId].controller !== claim.by
      && history.filter(h => h.turn < claim.turn).every(h => Object.keys(ZONES).every(id => h.owners[id] !== claim.by || ZONES[id].controller === claim.by))
      && Object.keys(ZONES).filter(id => owners(session, claim.turn)[id] === claim.by && ZONES[id].controller !== claim.by).length === claim.more + 1;
    case 'battle': {
      const all = events.filter((e): e is GameEvt<'battle'> => e.kind === 'battle');
      const same = all.find(e => e.turn === claim.turn && e.data.attacker === claim.attacker && e.data.defender === claim.defender
        && e.data.zoneId === claim.zoneId && e.data.success === claim.won && e.data.losses.filter(l => l.destroyed).length === claim.lost);
      return !!same && (!claim.costliest || all.every(e => e.data.losses.filter(l => l.destroyed).length <= claim.lost + 2));
    }
    case 'lead': return history.filter(h => h.turn >= claim.turn).every(h => best(h.points) === claim.by)
      && (claim.from ? best(history.find(h => h.turn === claim.turn - 1)!.points) === claim.from : claim.turn === 1);
    case 'vote': return events.some(e => e.kind === 'capture' && e.actor === claim.by && e.zoneId === claim.zoneId && e.turn === claim.turn
      && (e.data as GameEvt<'capture'>['data']).previousOwner === claim.against && !!(e.data as GameEvt<'capture'>['data']).peaceful);
    case 'project': return game.grandProjects!.some(p => p.id === claim.projectId && p.owner === claim.by && p.finishedTurn === claim.turn)
      && game.grandProjects!.filter(p => p.owner === claim.by).length === claim.total && (done(claim.by) === 0 || done(claim.by) >= 1);
    case 'landmarks': return (game.landmarks ?? []).filter(l => l.by === claim.by).length === claim.total && game.zones[claim.zoneId].controller === claim.holder
      && game.landmarks!.some(l => l.by === claim.by && l.zoneId === claim.zoneId);
    case 'treaties': return newTreaties(game, claim.by) === claim.total;
    case 'ambition': return game.ambitions?.[claim.by]?.id === claim.id && events.some(e => e.kind === 'world' && e.actor === claim.by
      && e.turn === claim.turn && e.data.eventId === 'ambition_declared') && game.ambitions[claim.by]!.stepsDone === claim.steps
      && claim.won === (game.outcome!.winner === claim.by && game.outcome!.type === claim.id);
    case 'sessions': return events.filter(e => e.kind === 'world' && e.data.eventId === 'emergency_session' && e.target === claim.about).length === claim.total;
    case 'counter': {
      const moves = events.filter(e => e.kind === 'world' && e.data.eventId === 'counter_raised' && e.target === game.playerFaction);
      return moves.at(-1)?.turn === claim.turn && moves.at(-1)?.actor === claim.by && (claim.total === null || claim.total === moves.length)
        && claim.won === (game.outcome!.winner === game.playerFaction && game.outcome!.type === game.ambitions?.[game.playerFaction]?.id);
    }
    case 'forever': return events.filter(e => e.kind === 'policy' && [e.actor, e.target].includes(game.playerFaction) && / drop the end date of /.test(e.title)).length >= claim.total;
    case 'lapsed': return events.filter(e => e.kind === 'deal' && e.actor === game.playerFaction && / has ended$/.test(e.title)).length === claim.total
      && events.filter(e => e.kind === 'policy' && e.actor === game.playerFaction && e.data.actionId === 'give_notice').length === claim.notices;
    case 'odds': {
      const [quote] = slateOf(game).filter(q => q.turn === claim.turn);
      const own = quote.odds.find(o => o.faction === claim.of)!;
      return own.text === claim.text && claim.won === (game.outcome!.winner === claim.of) && (claim.won ? own.percent <= 11 : own.percent >= 48);
    }
    case 'crisis': return events.filter((e): e is GameEvt<'crisis_resolved'> => e.kind === 'crisis_resolved').at(-1)?.turn === claim.turn
      && events.some(e => e.kind === 'crisis_resolved' && e.turn === claim.turn && (claim.choice === '' || e.title.includes(claim.choice)));
    case 'base': return game.crisisMarks?.base?.zoneId === claim.zoneId && game.crisisMarks.base.since === claim.turn && !game.crisisMarks.base.settled;
    case 'kept_base': return events.some(e => e.kind === 'crisis_resolved' && e.data.crisisId.startsWith('crisis_base') && e.data.choiceId === claim.answer)
      && !!game.crisisMarks?.base?.settled && game.crisisMarks.base.since === claim.turn;
    case 'ship': return events.some(e => e.kind === 'crisis_resolved' && e.data.crisisId.startsWith('crisis_ship')
      && e.turn === claim.turn && e.target === claim.owner && e.data.choiceId === claim.answer);
    case 'story': return events.some(e => e.kind === 'world' && e.data.eventId === `story_${claim.id}_${claim.end}`);
    case 'pipeline': return events.filter(e => e.kind === 'world' && e.data.eventId === 'pipeline_toast').length === claim.toasts;
    case 'peak': return history.every(h => h.player.legitimacy <= claim.legitimacy);
    case 'fallen': return events.some(e => e.kind === 'capture' && e.zoneId === claim.zoneId && e.turn === claim.turn && e.actor === claim.to)
      && count(game.playerFaction) === 0;
    case 'ice': return history[0].ice === claim.from && Math.round(game.globalIceExtent) === claim.to;
    case 'holdings': return count(game.playerFaction) === claim.mine && (!claim.of || count(claim.of) === claim.theirs);
  }
};

describe('the epilogue', () => {
  const POWERS: FactionId[] = ['usa', 'russia', 'china', 'eu'];
  for (let part = 0; part < 8; part++)
    it(`says nothing false about 25 matches, part ${part + 1} of 8`, { timeout: 400_000 }, () => {
      const wrong: string[] = [];
      for (let i = 0; i < 25; i++) {
        const n = part * 25 + i;
        const bot: BotName = n % 5 === 0 ? 'passive' : n % 5 === 1 ? 'claimer' : 'competent';
        const { session, events } = playMatch(POWERS[n % 4], 9000 + n, bot);
        expect(session.game.outcome).toBeTruthy();
        checkResult(session);
        for (const { text, claim } of tell(session).lines)
          if (!isTrue(session, events, claim)) wrong.push(`${n} ${text} ${JSON.stringify(claim)}`);
      }
      expect(wrong).toEqual([]);
    });
});
