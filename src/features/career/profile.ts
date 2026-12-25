// The career on this device: what is stored, how it is read, and what it has opened.
// The title screen loads this file, so it may import only types, modifiers.ts and difficulty.ts.
import { DIFFICULTIES } from '../../game/difficulty';
import type { DifficultyId } from '../../game/difficulty';
import type { EndType } from '../../game/events';
import { MODIFIERS } from '../../game/modifiers';
import type { ModifierId, ModifierInfo } from '../../game/modifiers';
import type { FactionId } from '../../types/game';
import type { FrameId, MatchRecord } from '../recap/record';

/** How a scenario went: which of its three orders were carried out. */
export interface ScenarioResult {
  id: string;
  stars: number;
  /** In the order of the scenario's own list. */
  done: boolean[];
  /** More stars than ever before. The first star counts, the first attempt without one does not. */
  best: boolean;
}

export interface DailyResult {
  date: string;
  faction: FactionId;
  result: 'victory' | 'defeat';
  type: EndType;
  points: number;
  /** 1-4 among the major powers. */
  place: number;
  turn: number;
}

/** What one match added to the career. */
export interface CareerNews {
  /** The profile's new achievements, with their names. */
  achievements: { id: string; name: string; text: string }[];
  /** What can be chosen from now on, as the player reads it. */
  unlocked: string[];
  /** Set when a ladder rank was won or the ladder opened. */
  ladder: string | null;
  /** The daily result, and whether this attempt was the one that counted. */
  daily: { result: DailyResult; counted: boolean } | null;
  /** True when this match beat the best score with this power. */
  best: boolean;
  /** Only after a scenario. */
  scenario?: ScenarioResult;
}

export interface Profile {
  v: 1;
  played: number;
  won: number;
  wins: Partial<Record<FactionId, Partial<Record<EndType, number>>>>;
  /** Every ending seen, won or lost. */
  endings: EndType[];
  best: Partial<Record<FactionId, { points: number; difficulty: DifficultyId; playedAt: number }>>;
  /** Achievement id to the time it was earned. */
  achievements: Record<string, number>;
  /** Totals the hints count with, e.g. battles won. */
  counts: Record<string, number>;
  dailies: Record<string, DailyResult>;
  /** The most stars in each scenario that has been finished, 0 to 3. Careers from before round 8 have none. */
  scenarios: Record<string, number>;
  /** The highest rank that may be played. 0 until the ladder is open. */
  ladder: number;
  frame: FrameId;
  /** The last five matches, newest first. */
  recent: MatchRecord[];
  /** Ids of matches already counted, newest first. */
  seen: string[];
  /** What the latest matches added, so that counting one again gives the same answer. */
  news: Record<string, CareerNews>;
}

export const CAREER_KEY = 'arctic_dominion_career';
export const RECENT_KEPT = 5;
export const SEEN_KEPT = 200;
export const DAILIES_KEPT = 400;
/** The most stars a scenario can bring. */
export const STARS = 3;

export const emptyProfile = (): Profile => ({
  v: 1, played: 0, won: 0, wins: {}, endings: [], best: {}, achievements: {}, counts: {}, dailies: {}, scenarios: {}, ladder: 0,
  frame: 'plain', recent: [], seen: [], news: {},
});

// --- Checking what was stored or imported ---

const FACTION_IDS: readonly string[] = ['usa', 'russia', 'china', 'eu'];
const END_TYPES: readonly string[] = [
  'hegemonic', 'economic', 'diplomatic', 'military', 'scientific', 'nobel_peace', 'points',
  'nuclear_apocalypse', 'regime_collapse', 'total_defeat', 'climate_catastrophe',
];
export const FRAME_IDS: readonly FrameId[] = ['plain', 'ice', 'aurora', 'brass', 'gold'];

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isCount = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0;
const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
const isFaction = (value: unknown): value is FactionId => typeof value === 'string' && FACTION_IDS.includes(value);
const isEndType = (value: unknown): value is EndType => typeof value === 'string' && END_TYPES.includes(value);
const isLevel = (value: unknown): value is DifficultyId => DIFFICULTIES.some(d => d.id === value);
export const isDate = (value: unknown): value is string => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
const isResult = (value: unknown): value is 'victory' | 'defeat' => value === 'victory' || value === 'defeat';
/** A key that cannot reach the prototype of the object it is put in. */
const isKey = (key: string): boolean => key.length <= 80 && !['__proto__', 'constructor', 'prototype'].includes(key);

/** Enough to list a match. Whoever replays one checks it in full first. */
const looksLikeRecord = (value: unknown): value is MatchRecord =>
  isObject(value) && value.v === 1 && typeof value.id === 'string' && isNumber(value.playedAt) && isFaction(value.faction)
  && isObject(value.outcome) && isResult(value.outcome.result) && isEndType(value.outcome.type)
  && Array.isArray(value.table) && Array.isArray(value.turns);

const dailyOf = (value: unknown): DailyResult | null => {
  if (!isObject(value)) return null;
  const { date, faction, result, type, points, place, turn } = value;
  return isDate(date) && isFaction(faction) && isResult(result) && isEndType(type)
    && isNumber(points) && isCount(place) && isCount(turn)
    ? { date, faction, result, type, points, place, turn }
    : null;
};

const isStars = (value: unknown): value is number => isCount(value) && Number.isInteger(value) && value <= STARS;

const scenarioOf = (value: unknown): ScenarioResult | null =>
  isObject(value) && typeof value.id === 'string' && isStars(value.stars) && Array.isArray(value.done) && value.done.length === STARS
    ? { id: value.id, stars: value.stars, done: value.done.map(d => d === true), best: value.best === true } : null;

const newsOf = (value: unknown): CareerNews | null => {
  if (!isObject(value) || !Array.isArray(value.achievements) || !Array.isArray(value.unlocked)) return null;
  const daily = isObject(value.daily) ? dailyOf(value.daily.result) : null;
  const scenario = scenarioOf(value.scenario);
  return {
    achievements: value.achievements.flatMap(a =>
      isObject(a) && typeof a.id === 'string' && typeof a.name === 'string' && typeof a.text === 'string'
        ? [{ id: a.id, name: a.name, text: a.text }] : []),
    unlocked: value.unlocked.filter((line): line is string => typeof line === 'string'),
    ladder: typeof value.ladder === 'string' ? value.ladder : null,
    daily: daily && isObject(value.daily) ? { result: daily, counted: value.daily.counted === true } : null,
    best: value.best === true,
    ...(scenario ? { scenario } : {}),
  };
};

/**
 * A profile made of whatever in `value` is sound; everything else reads as empty. `bad` hears about every part that
 * had to be left out, so that an import can refuse the file instead.
 */
export const cleanProfile = (value: unknown, bad: (field: string) => void = () => undefined): Profile => {
  const out = emptyProfile();
  if (!isObject(value) || value.v !== 1) {
    bad('v');
    return out;
  }

  const entries = <T>(field: string, source: unknown, read: (entry: unknown, key: string) => T | null): Record<string, T> => {
    const kept: Record<string, T> = {};
    if (!isObject(source)) {
      bad(field);
      return kept;
    }
    for (const [key, entry] of Object.entries(source)) {
      const good = isKey(key) ? read(entry, key) : null;
      if (good === null) bad(field);
      else kept[key] = good;
    }
    return kept;
  };
  const list = <T>(field: string, source: unknown, fits: (entry: unknown) => entry is T): T[] => {
    if (!Array.isArray(source)) {
      bad(field);
      return [];
    }
    const kept = source.filter(fits);
    if (kept.length !== source.length) bad(field);
    return kept;
  };
  const count = (field: string, source: unknown): number => {
    if (isCount(source)) return Math.floor(source);
    bad(field);
    return 0;
  };

  out.played = count('played', value.played);
  out.won = count('won', value.won);
  out.ladder = count('ladder', value.ladder);
  out.wins = entries('wins', value.wins, (byType, faction) => {
    if (!isFaction(faction)) return null;
    return entries('wins', byType, (n, type) => (isEndType(type) && isCount(n) ? n : null));
  });
  out.endings = [...new Set(list('endings', value.endings, isEndType))];
  out.best = entries('best', value.best, (entry, faction) =>
    isFaction(faction) && isObject(entry) && isNumber(entry.points) && isLevel(entry.difficulty) && isNumber(entry.playedAt)
      ? { points: entry.points, difficulty: entry.difficulty, playedAt: entry.playedAt }
      : null);
  out.achievements = entries('achievements', value.achievements, at => (isCount(at) ? at : null));
  out.counts = entries('counts', value.counts, n => (isCount(n) ? n : null));
  out.dailies = entries('dailies', value.dailies, (entry, date) => {
    const daily = dailyOf(entry);
    return daily && daily.date === date ? daily : null;
  });
  if (value.scenarios !== undefined) out.scenarios = entries('scenarios', value.scenarios, n => (isStars(n) ? n : null));
  if (FRAME_IDS.includes(value.frame as FrameId)) out.frame = value.frame as FrameId;
  else bad('frame');
  out.recent = list('recent', value.recent, looksLikeRecord).slice(0, RECENT_KEPT);
  if (value.seen !== undefined) {
    out.seen = list('seen', value.seen, (id): id is string => typeof id === 'string').slice(0, SEEN_KEPT);
  }
  if (value.news !== undefined) out.news = entries('news', value.news, newsOf);
  return out;
};

// --- Storage ---

/** Holds the career for this visit when the browser will not store it. */
let unsaved: Profile | null = null;

/** Never throws: a damaged or missing profile reads as an empty one. */
export const readProfile = (): Profile => {
  try {
    if (unsaved) return structuredClone(unsaved);
    const raw = localStorage.getItem(CAREER_KEY);
    return raw === null ? emptyProfile() : cleanProfile(JSON.parse(raw));
  } catch {
    return emptyProfile();
  }
};

/** False when it could not be stored; the game goes on and keeps it for this visit. */
export const writeProfile = (profile: Profile): boolean => {
  // A full storage may still have room without the replays.
  for (const version of [profile, { ...profile, recent: profile.recent.slice(0, 1) }, { ...profile, recent: [] }]) {
    try {
      localStorage.setItem(CAREER_KEY, JSON.stringify(version));
      unsaved = null;
      return true;
    } catch {
      // Try the next, smaller one.
    }
  }
  unsaved = structuredClone(profile);
  return false;
};

export const resetProfile = (): void => {
  unsaved = null;
  try {
    localStorage.removeItem(CAREER_KEY);
  } catch {
    unsaved = emptyProfile();
  }
};

// --- Unlocks: they widen the choice and never give an advantage ---

/** How many modifiers are open before the first match, and how many more each finished match opens. */
const OPEN_AT_START = 4;
const OPEN_PER_MATCH = 2;
/** By this many matches everything is open, however long the catalogue is. */
const ALL_OPEN_AFTER = 5;

export interface ModifierUnlock {
  info: ModifierInfo;
  /** Finished matches needed. 0 is open from the start. */
  needs: number;
}

/** The catalogue in the order it opens: one of each kind in turn, so the first handful is mixed. */
export const modifierUnlocks = (): ModifierUnlock[] => {
  const queues = (['different', 'easier', 'harder'] as const).map(feel => MODIFIERS.filter(m => m.feel === feel));
  const order: ModifierInfo[] = [];
  for (let i = 0; queues.some(q => i < q.length); i++) {
    queues.forEach(q => { if (i < q.length) order.push(q[i]); });
  }
  return order.map((info, index) => ({
    info,
    needs: index < OPEN_AT_START
      ? 0
      : Math.min(ALL_OPEN_AFTER, 1 + Math.floor((index - OPEN_AT_START) / OPEN_PER_MATCH)),
  }));
};

/** Modifiers the player may choose. Every power and level is always open. */
export const unlockedModifiers = (profile: Profile): ModifierId[] =>
  modifierUnlocks().filter(u => profile.played >= u.needs).map(u => u.info.id);

export const howToOpen = (needs: number): string =>
  needs === 1 ? 'Finish 1 match to open' : `Finish ${needs} matches to open`;

export interface FrameInfo {
  id: FrameId;
  name: string;
  how: string;
  goal: number;
  value(profile: Profile): number;
}

export const FRAMES: readonly FrameInfo[] = [
  { id: 'plain', name: 'Plain', how: 'Open from the start', goal: 0, value: () => 0 },
  { id: 'ice', name: 'Pack ice', how: 'Finish 3 matches', goal: 3, value: p => p.played },
  { id: 'aurora', name: 'Aurora', how: 'See 4 different endings', goal: 4, value: p => p.endings.length },
  { id: 'brass', name: 'Brass', how: 'Win with 2 different powers', goal: 2, value: p => Object.keys(p.wins).length },
  { id: 'gold', name: 'Gold leaf', how: 'Win a match on Commander', goal: 1, value: p => p.counts['win:commander'] ?? 0 },
];

export const frameOpen = (profile: Profile, id: FrameId): boolean => {
  const frame = FRAMES.find(f => f.id === id);
  return !!frame && frame.value(profile) >= frame.goal;
};
