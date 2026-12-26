import { startYearOf } from '../../game/calendar';
import { DIFFICULTIES, difficultyOf } from '../../game/difficulty';
import type { GameEvt } from '../../game/events';
import type { TurnSummary } from '../../game/history';
import { createSession } from '../../game/session';
import type { GameSession } from '../../game/session';
import { finalTable } from '../../game/victory';
import type { FactionId, GameState } from '../../types/game';
import { pickAwards } from './awards';
import { gatherFacts } from './facts';
import { LIMITS, MAJORS, packOwners } from './record';
import type { MatchRecord, RecordTurn } from './record';
import { findTurningPoint } from './turningPoint';

/** How much a kind of event says about a turn. Kinds that are left out never make a headline. */
const NEWS: Partial<Record<GameEvt['kind'], number>> = {
  capture: 90, nuclear: 70, claim: 55, project: 50, flashpoint: 48, battle: 45, goal: 42, tension: 36,
  crisis: 32, environment: 30, sanction: 30, policy: 28, world: 26, discovery: 20, zone_action: 12, support: 40,
};

const headlineWorth = (e: GameEvt): number => {
  const base = NEWS[e.kind];
  if (!base) return 0;
  if (e.kind === 'project' && e.data.status !== 'finished') return e.data.status === 'started' ? 27 : 8;
  if (e.kind === 'flashpoint' && e.data.status !== 'settled') return e.data.status === 'opened' ? 25 : 6;
  if (e.kind === 'nuclear' && e.data.from === e.data.to) return 24;
  // A vote that is won is also a capture, and the capture tells it.
  if (e.kind === 'support' && e.data.status === 'won') return 0;
  // The capture itself is the headline of a battle for a zone.
  if (e.kind === 'battle' && e.data.captured) return 0;
  return base + (e.importance - 1) * 6;
};

const cut = (text: string): string => (text.length > LIMITS.note ? `${text.slice(0, LIMITS.note - 1).trimEnd()}…` : text);

/** Where the log no longer reaches, a won vote is still in the summary under both of its names. */
const onceTold = (lines: readonly string[]): string[] => {
  const voted = lines.flatMap(s => / wins the vote in (.+)$/.exec(s)?.[1] ?? []);
  return lines.filter(s => !voted.some(zone => s.startsWith(`${zone} votes for `)));
};

/** The two best headlines of a turn. The summary of the turn fills in where the log no longer reaches. */
const notesOf = (log: GameEvt[], turn: number, summary: readonly string[] = []): string[] => {
  const ranked = log.filter(e => e.turn === turn).map(e => ({ title: e.title, worth: headlineWorth(e) }))
    .filter(e => e.worth > 0 && e.title).sort((a, b) => b.worth - a.worth).map(e => e.title);
  const pool = ranked.length > 0 ? ranked : onceTold(summary.filter(s => typeof s === 'string' && s && !s.startsWith('Goal reached')));
  return [...new Set(pool.map(cut))].slice(0, 2);
};

const majorPoints = (read: (f: FactionId) => unknown): RecordTurn['points'] =>
  Object.fromEntries(MAJORS.flatMap(f => {
    const n = read(f);
    return typeof n === 'number' && Number.isFinite(n) ? [[f, Math.round(n)]] : [];
  }));

const percent = (n: unknown, fallback: number): number =>
  Math.round(Math.max(0, Math.min(100, typeof n === 'number' && Number.isFinite(n) ? n : fallback)));

const usable = (row: TurnSummary | null | undefined, last: number): row is TurnSummary =>
  !!row && Number.isInteger(row.turn) && row.turn >= 1 && row.turn <= last && !!row.owners && !!row.points;

const ownersIn = (zones: GameState['zones']): Record<string, FactionId | null> =>
  Object.fromEntries(Object.values(zones).map(z => [z.id, z.controller]));

/** Turn 0. Points and ice come from dealing the same match again; the match itself keeps no copy of its start. */
const opening = (game: GameState, seed: number): RecordTurn => {
  const start = createSession(game.playerFaction, seed, {
    difficulty: difficultyOf(game), modifiers: game.modifiers, ladderRank: game.ladderRank, scenario: game.scenario, ally: game.ally,
  }).game;
  return {
    turn: 0, owners: packOwners(ownersIn(start.zones)),
    points: majorPoints(f => start.factions[f].victoryPoints),
    ice: percent(start.globalIceExtent, 100), notes: [],
  };
};

const turnsOf = (game: GameState, lastTurn: number, seed: number): RecordTurn[] => {
  const log = game.log ?? [];
  const seen = new Map<number, TurnSummary>();
  (Array.isArray(game.turnHistory) ? game.turnHistory : []).forEach(row => {
    if (usable(row, lastTurn)) seen.set(row.turn, row);
  });
  const rows = [...seen.values()].sort((a, b) => a.turn - b.turn).map((row): RecordTurn => ({
    turn: row.turn,
    owners: packOwners(row.owners),
    points: majorPoints(f => row.points[f]),
    ice: percent(row.ice, game.globalIceExtent),
    notes: notesOf(log, row.turn, row.notable ?? []),
  }));
  // A match can end in the middle of a turn, before the turn is written down.
  if (!seen.has(lastTurn)) rows.push({
    turn: lastTurn,
    owners: packOwners(ownersIn(game.zones)),
    points: majorPoints(f => game.factions[f].victoryPoints),
    ice: percent(game.globalIceExtent, 0),
    notes: notesOf(log, lastTurn),
  });
  return [opening(game, seed), ...rows.slice(1 - LIMITS.turns)];
};

/** The major powers best first, but whoever won stands on top even when somebody else has more points. */
const tableOf = (game: GameState): MatchRecord['table'] =>
  finalTable(game).map(({ faction, points, zones }) => ({ faction, points: Math.round(points), zones }));

/** Null until the match has an outcome. `playedAt` comes from the caller; the same session and time give the same record. */
export const buildRecord = (session: GameSession, playedAt: number): MatchRecord | null => {
  const { game } = session;
  const { outcome } = game;
  if (!outcome) return null;
  const seed = game.rng?.seed ?? 0;
  const at = Number.isFinite(playedAt) ? Math.max(0, Math.round(playedAt)) : 0;
  const turns = turnsOf(game, outcome.turn, seed);
  const table = tableOf(game);
  const facts = gatherFacts(game, turns, table);
  const difficulty = difficultyOf(game);
  return {
    v: 1,
    id: `${at.toString(36)}-${seed.toString(36)}-${game.playerFaction}-${outcome.type}-${outcome.turn}`,
    playedAt: at,
    faction: game.playerFaction,
    difficulty: DIFFICULTIES.some(d => d.id === difficulty) ? difficulty : 'diplomat',
    seed,
    startYear: startYearOf(game),
    modifiers: [...(game.modifiers ?? [])].slice(0, LIMITS.modifiers),
    ...(game.ladderRank ? { ladderRank: game.ladderRank } : {}),
    ...(game.daily ? { daily: game.daily } : {}),
    outcome: {
      result: outcome.result, type: outcome.type, winner: outcome.winner, runnerUp: outcome.runnerUp,
      margin: Math.max(0, Math.round(outcome.margin)), turn: outcome.turn,
    },
    table,
    turns,
    awards: pickAwards(facts, game.playerFaction),
    turningPoint: findTurningPoint(facts, game.playerFaction),
  };
};
