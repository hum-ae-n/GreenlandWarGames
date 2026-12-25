// Adds one finished match to a profile. Reads the match; changes no rule and no session.
import type { GameSession } from '../../game/session';
// Types only: the GameState fields these modules add.
import type {} from '../../game/events';
import type {} from '../../game/flashpoints';
import type {} from '../../game/grandProjects';
import type {} from '../../game/history';
import type {} from '../../game/support';
import { baseWithoutDate, keepCount } from '../../game/drama';
import { LADDER, MODIFIERS } from '../../game/modifiers';
import { scenarioOrders, scenarioStars } from '../../game/scenarios';
import { MAP_STYLES, mapStyleOpen } from '../map/styles';
import type { MatchRecord } from '../recap/record';
import { careerAchievements } from './achievements';
import {
  DAILIES_KEPT, FRAMES, RECENT_KEPT, SEEN_KEPT, frameOpen, isDate, unlockedModifiers,
} from './profile';
import type { CareerNews, DailyResult, Profile, ScenarioResult } from './profile';

/** Turns from which being last counts as a comeback; before it the table has hardly formed. */
const BEHIND_FROM_TURN = 8;

const wasLast = (record: MatchRecord): boolean => record.turns.some(({ turn, points }) => {
  const mine = points[record.faction];
  if (turn < BEHIND_FROM_TURN || mine === undefined) return false;
  const others = record.table.filter(row => row.faction !== record.faction).map(row => points[row.faction]);
  return others.length > 0 && others.every(theirs => theirs !== undefined && theirs > mine);
});

const neverAttacked = ({ game }: GameSession, record: MatchRecord): boolean =>
  !(game.log ?? []).some(evt => evt.kind === 'battle' && evt.data.attacker === record.faction);

export const dailyResultOf = (record: MatchRecord, date: string): DailyResult => {
  const place = record.table.findIndex(row => row.faction === record.faction);
  return {
    date,
    faction: record.faction,
    result: record.outcome.result,
    type: record.outcome.type,
    points: Math.round(record.table[place]?.points ?? 0),
    place: place + 1,
    turn: record.outcome.turn,
  };
};

/** Keeps the best result of a scenario. Null after any other match. */
const scenarioResult = (profile: Profile, session: GameSession): ScenarioResult | null => {
  const id = session.game.scenario;
  if (!id) return null;
  const stars = scenarioStars(session);
  const before = profile.scenarios[id];
  profile.scenarios[id] = Math.max(stars, before ?? 0);
  return { id, stars, done: scenarioOrders(session).map(o => o.state === 'done'), best: stars > (before ?? 0) };
};

/** Counts the match into the profile, in place, and says what it added. */
export const tally = (profile: Profile, record: MatchRecord, session: GameSession): CareerNews => {
  const { game } = session;
  const { faction, outcome, difficulty } = record;
  const won = outcome.result === 'victory';
  // Shorter, and with a start of its own: it is a match played and maybe won, but no measure for the whole ones.
  const short = !!game.scenario;
  const openBefore = new Set(unlockedModifiers(profile));
  const stylesBefore = new Set(MAP_STYLES.filter(s => mapStyleOpen(profile, s.id)).map(s => s.id));
  const framesBefore = new Set(FRAMES.filter(f => frameOpen(profile, f.id)).map(f => f.id));

  const add = (key: string, by = 1): void => {
    if (by > 0) profile.counts[key] = (profile.counts[key] ?? 0) + by;
  };

  profile.played += 1;
  if (!profile.endings.includes(outcome.type)) profile.endings.push(outcome.type);

  if (won) {
    profile.won += 1;
    const byType = (profile.wins[faction] ??= {});
    byType[outcome.type] = (byType[outcome.type] ?? 0) + 1;
    add(`win:${difficulty}`);
    if (!short && wasLast(record)) add('fromBehind');
    if (neverAttacked(session, record)) add('quiet');
    if (record.modifiers.length > 0) add('winMod');
    if (record.modifiers.length >= 3) add('winThreeMods');
  }
  record.modifiers.forEach(id => add(`mod:${id}`));

  // On a copy, because the session is only read here.
  const { votesLost, dug } = keepCount({ ...game });
  if (won && votesLost > 0) add('nowOurs');
  if (baseWithoutDate(game)) add('noTimeline');
  add('extractions', dug);

  add('battlesWon', game.track?.battlesWon ?? 0);
  add('votes', game.votesWon?.[faction] ?? 0);
  add('projects', (game.grandProjects ?? []).filter(p => p.owner === faction).length);
  add('contests', (game.flashpoints ?? []).filter(f => f.winner === faction).length);
  game.unlockedAchievements.forEach(id => add(`medal:${id}`));

  const place = record.table.find(row => row.faction === faction);
  const points = Math.round(place?.points ?? 0);
  const previous = profile.best[faction];
  const best = !short && !!previous && points > previous.points;
  if (!short && (!previous || best)) profile.best[faction] = { points, difficulty, playedAt: record.playedAt };

  // Winning on Commander opens rank 1, winning a rank opens the next. Losing takes nothing.
  let ladder: string | null = null;
  if (won && difficulty === 'commander') {
    const ranks = LADDER.length || 8;
    const rank = record.ladderRank ?? 0;
    if (rank > (profile.counts.rank ?? 0)) profile.counts.rank = rank;
    const open = Math.min(ranks, rank + 1);
    const opened = open > profile.ladder;
    if (opened) profile.ladder = open;
    const rankName = LADDER.find(r => r.rank === open)?.name;
    const next = rankName ? `rank ${open}, ${rankName},` : `rank ${open}`;
    if (rank > 0) {
      ladder = opened ? `Rank ${rank} won. ${next[0].toUpperCase()}${next.slice(1)} is open.` : `Rank ${rank} won.`;
    } else if (opened) {
      ladder = `The challenge ladder is open: ${next} is waiting.`;
    }
  }

  let daily: CareerNews['daily'] = null;
  if (isDate(record.daily)) {
    const earlier = profile.dailies[record.daily];
    if (earlier) {
      daily = { result: earlier, counted: false };
    } else {
      const result = dailyResultOf(record, record.daily);
      profile.dailies[record.daily] = result;
      add('dailies');
      if (won) add('dailyWins');
      daily = { result, counted: true };
      Object.keys(profile.dailies).sort().slice(0, -DAILIES_KEPT).forEach(date => delete profile.dailies[date]);
    }
  }

  const scenario = scenarioResult(profile, session);

  const earned = careerAchievements().filter(a => !(a.id in profile.achievements) && a.value(profile) >= a.goal);
  earned.forEach(a => { profile.achievements[a.id] = record.playedAt; });

  const unlocked = [
    ...unlockedModifiers(profile)
      .filter(id => !openBefore.has(id))
      .map(id => `Modifier: ${MODIFIERS.find(m => m.id === id)?.name ?? id}`),
    ...FRAMES.filter(f => !framesBefore.has(f.id) && frameOpen(profile, f.id)).map(f => `Share frame: ${f.name}`),
    ...MAP_STYLES.filter(s => !stylesBefore.has(s.id) && mapStyleOpen(profile, s.id)).map(s => `Map style: ${s.name}`),
  ];

  const news: CareerNews = {
    achievements: earned.map(({ id, name, text }) => ({ id, name, text })),
    unlocked,
    ladder,
    daily,
    best,
    ...(scenario ? { scenario } : {}),
  };

  profile.recent = [record, ...profile.recent.filter(r => r.id !== record.id)].slice(0, RECENT_KEPT);
  profile.seen = [record.id, ...profile.seen].slice(0, SEEN_KEPT);
  const kept = profile.seen.slice(0, RECENT_KEPT);
  profile.news = Object.fromEntries(
    kept.flatMap(id => (id === record.id ? [[id, news]] : profile.news[id] ? [[id, profile.news[id]]] : [])),
  );
  return news;
};
