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

describe('the music', () => {
  it('has a piece for every reading that keeps to its scene, 8 to 14 seconds', () => {
    for (const reading of READINGS) {
      const length = lengthOf(reading.type);
      expect(length).toBeGreaterThanOrEqual(8);
      expect(length).toBeLessThanOrEqual(14);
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

  it('leaves nuclear war three seconds of nothing at all', () => {
    const voices = endingCue({ type: 'nuclear_apocalypse', side: 'fall' });
    expect(voices.filter(v => v.at < 7 && v.at + v.dur > 3.5)).toEqual([]);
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
    case 'treaties': return newTreaties(game, claim.by) === claim.total;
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
