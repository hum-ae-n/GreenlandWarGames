import type { DifficultyId } from '../../game/difficulty';
import type { EndType, MatchOutcome } from '../../game/events';
import type { ModifierId } from '../../game/modifiers';
import type { FactionId } from '../../types/game';

// The title may load this file for saved careers, so it imports nothing but types.

export type AwardId = string;

export interface Award {
  id: AwardId;
  faction: FactionId;
  title: string;
  /** Why, with numbers from the match. */
  text: string;
}

/** The map and the table at the end of one turn. */
export interface RecordTurn {
  turn: number;
  /** One character per zone, in the order of ZONE_ORDER. Read it with ownersAt. */
  owners: string;
  points: Partial<Record<FactionId, number>>;
  ice: number;
  /** At most two headlines. */
  notes: string[];
}

export type FrameId = 'plain' | 'ice' | 'aurora' | 'brass' | 'gold';

/** A finished match in a few kilobytes: enough to replay, share and count it. Plain JSON. */
export interface MatchRecord {
  v: 1;
  id: string;
  playedAt: number;
  faction: FactionId;
  difficulty: DifficultyId;
  seed: number;
  /** The year of turn 1. Records from before round 6 have none: they are from OLD_START_YEAR. */
  startYear?: number;
  modifiers: ModifierId[];
  ladderRank?: number;
  daily?: string;
  outcome: MatchOutcome;
  /** The major powers, best first, as the end screen shows them. */
  table: { faction: FactionId; points: number; zones: number }[];
  /** The first entry is the opening position, turn 0. */
  turns: RecordTurn[];
  awards: Award[];
  turningPoint: { turn: number; text: string } | null;
}

/** Saved matches are read with this order. Never move, rename or remove an entry; new zones go at the end. */
export const ZONE_ORDER = [
  'north_pole', 'lomonosov_ridge', 'murmansk', 'kara', 'laptev', 'east_siberian', 'chukchi_ru', 'nsr_west', 'nsr_east',
  'alaska', 'beaufort_us', 'bering_us', 'beaufort_ca', 'canadian_archipelago', 'nwp_west', 'nwp_east',
  'greenland_north', 'greenland_south', 'greenland_east', 'svalbard', 'barents_no', 'norwegian_sea',
  'giuk_gap', 'fram_strait', 'high_arctic_west', 'high_arctic_east',
] as const;

/** One letter per power in RecordTurn.owners. These are saved too, so they never change either. */
const LETTERS: Record<FactionId, string> = {
  usa: 'u', russia: 'r', china: 'c', eu: 'e', canada: 'a', denmark: 'd', norway: 'n', nato: 't', indigenous: 'i',
};
const NOBODY = '.';
const POWERS = Object.keys(LETTERS) as FactionId[];
const BY_LETTER = new Map(POWERS.map(f => [LETTERS[f], f]));

/** Every major power. Only these can win and only their points are kept. */
export const MAJORS: readonly FactionId[] = ['usa', 'russia', 'china', 'eu'];

export const LIMITS = { turns: 60, note: 90, awards: 5, title: 60, text: 180, id: 80, modifiers: 12 } as const;

export const packOwners = (owners: Readonly<Record<string, FactionId | null | undefined>>): string =>
  ZONE_ORDER.map(id => {
    const owner = owners[id];
    return owner ? LETTERS[owner] ?? NOBODY : NOBODY;
  }).join('');

export const unpackOwners = (packed: string): Record<string, FactionId | null> =>
  Object.fromEntries(ZONE_ORDER.map((id, i) => [id, BY_LETTER.get(packed[i]) ?? null]));

/** Who held each zone at the end of a recorded turn. `index` counts entries of record.turns; 0 is the opening. */
export const ownersAt = (record: MatchRecord, index: number): Record<string, FactionId | null> => {
  const last = record.turns.length - 1;
  return unpackOwners(record.turns[Math.max(0, Math.min(last, Math.round(index) || 0))].owners);
};

/** The major power with the most points at the end of a recorded turn. A tie is nobody's lead. */
export const leaderOf = (turn: RecordTurn): FactionId | null => {
  const rows = MAJORS.map(f => [f, turn.points[f] ?? 0] as const).sort((a, b) => b[1] - a[1]);
  return rows[0][1] > rows[1][1] ? rows[0][0] : null;
};

// ---------------------------------------------------------------- checking

const DIFFICULTY_IDS: readonly DifficultyId[] = ['observer', 'diplomat', 'commander'];
const END_TYPES: readonly EndType[] = [
  'hegemonic', 'economic', 'diplomatic', 'military', 'scientific', 'nobel_peace', 'points',
  'nuclear_apocalypse', 'regime_collapse', 'total_defeat', 'climate_catastrophe',
];

type Loose = Record<string, unknown>;

/** A plain object with all of the needed keys and nothing beyond the optional ones. */
const isObject = (v: unknown, needed: readonly string[], optional: readonly string[] = []): v is Loose =>
  typeof v === 'object' && v !== null && !Array.isArray(v)
  && needed.every(k => Object.prototype.hasOwnProperty.call(v, k))
  && Object.keys(v).every(k => needed.includes(k) || optional.includes(k));

const isText = (v: unknown, max: number): v is string => typeof v === 'string' && v.length > 0 && v.length <= max;
const isWhole = (v: unknown, min: number, max: number): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;
const isNumber = (v: unknown, min: number, max: number): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;
const isPower = (v: unknown): v is FactionId => typeof v === 'string' && (POWERS as string[]).includes(v);
const isMajor = (v: unknown): v is FactionId => isPower(v) && MAJORS.includes(v);
const isListOf = (v: unknown, max: number, ok: (item: unknown) => boolean): v is unknown[] =>
  Array.isArray(v) && v.length <= max && Array.from(v).every(ok);

const POINTS = 1e6;

const isDate = (v: unknown): boolean => {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const t = Date.parse(`${v}T00:00:00Z`);
  return Number.isFinite(t) && new Date(t).toISOString().startsWith(v);
};

const isOutcome = (v: unknown): v is MatchOutcome & Loose =>
  isObject(v, ['result', 'type', 'winner', 'runnerUp', 'margin', 'turn'])
  && (v.result === 'victory' || v.result === 'defeat')
  && END_TYPES.includes(v.type as EndType)
  && (v.winner === null || isMajor(v.winner))
  && (v.runnerUp === null || isMajor(v.runnerUp))
  && isNumber(v.margin, 0, POINTS)
  && isWhole(v.turn, 1, 999);

const isTurn = (v: unknown): v is RecordTurn & Loose =>
  isObject(v, ['turn', 'owners', 'points', 'ice', 'notes'])
  && isWhole(v.turn, 0, 999)
  && typeof v.owners === 'string' && v.owners.length === ZONE_ORDER.length
  && [...v.owners].every(c => c === NOBODY || BY_LETTER.has(c))
  && isObject(v.points, [], POWERS)
  && Object.values(v.points).every(p => isNumber(p, -POINTS, POINTS))
  && isNumber(v.ice, 0, 100)
  && isListOf(v.notes, 2, n => isText(n, LIMITS.note));

const isRow = (v: unknown): boolean =>
  isObject(v, ['faction', 'points', 'zones'])
  && isMajor(v.faction) && isNumber(v.points, -POINTS, POINTS) && isWhole(v.zones, 0, ZONE_ORDER.length);

const isAward = (v: unknown): boolean =>
  isObject(v, ['id', 'faction', 'title', 'text'])
  && isText(v.id, LIMITS.id) && isPower(v.faction) && isText(v.title, LIMITS.title) && isText(v.text, LIMITS.text);

/** False for anything that is not a whole, sane record, e.g. from an imported profile. Never throws. */
export const isRecord = (value: unknown): value is MatchRecord => {
  if (!isObject(value, [
    'v', 'id', 'playedAt', 'faction', 'difficulty', 'seed', 'modifiers', 'outcome', 'table', 'turns', 'awards', 'turningPoint',
  ], ['ladderRank', 'daily', 'startYear'])) return false;
  const { outcome, table, turns, turningPoint: point } = value;
  if (value.v !== 1 || !isText(value.id, LIMITS.id) || !isWhole(value.playedAt, 0, 8.64e15)) return false;
  if (!isMajor(value.faction) || !DIFFICULTY_IDS.includes(value.difficulty as DifficultyId)) return false;
  if (!isWhole(value.seed, 0, 0xffffffff)) return false;
  if (!isListOf(value.modifiers, LIMITS.modifiers, m => isText(m, 40) && /^[\w-]+$/.test(m))) return false;
  if (value.startYear !== undefined && !isWhole(value.startYear, 1900, 3000)) return false;
  if (value.ladderRank !== undefined && !isWhole(value.ladderRank, 1, 99)) return false;
  if (value.daily !== undefined && !isDate(value.daily)) return false;
  if (!isOutcome(outcome) || (outcome.result === 'victory') !== (outcome.winner === value.faction)) return false;

  if (!isListOf(table, MAJORS.length, isRow) || table.length !== MAJORS.length) return false;
  const rows = table as MatchRecord['table'];
  if (new Set(rows.map(r => r.faction)).size !== rows.length) return false;
  if (outcome.winner !== null && rows[0].faction !== outcome.winner) return false;

  if (!isListOf(turns, LIMITS.turns, isTurn) || turns.length < 2) return false;
  const list = turns as RecordTurn[];
  if (list[0].turn !== 0 || list.some((t, i) => i > 0 && t.turn <= list[i - 1].turn)) return false;
  if (list[list.length - 1].turn !== outcome.turn) return false;

  if (!isListOf(value.awards, LIMITS.awards, isAward)) return false;
  return point === null || (isObject(point, ['turn', 'text']) && isText(point.text, LIMITS.text)
    && list.some(t => t.turn === point.turn));
};
