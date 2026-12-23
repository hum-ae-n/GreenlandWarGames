import type { GameSession } from '../../game/session';
// Types only: brings the GameState fields these modules add (log, outcome, rng) into scope.
import type {} from '../../game/events';
import type { FactionId, Season } from '../../types/game';

export const SAVE_VERSION = 1;

export type SlotId = 1 | 2 | 3;
export const SLOT_IDS: readonly SlotId[] = [1, 2, 3];

export interface SaveSummary {
  faction: FactionId;
  turn: number;
  year: number;
  season: Season;
  points: number;
}

export interface SaveFile {
  version: number;
  /** Milliseconds since 1970. */
  savedAt: number;
  summary: SaveSummary;
  session: GameSession;
}

type Failure = { status: 'damaged' | 'incompatible' | 'unavailable'; message: string };

export type LoadResult = { status: 'ok'; session: GameSession } | { status: 'none' } | Failure;

export interface SaveResult {
  ok: boolean;
  /** Set only the first time saving fails, so the player is told once. */
  message?: string;
}

export interface SlotInfo {
  slot: SlotId | 'auto';
  status: 'ok' | 'empty' | 'damaged' | 'incompatible' | 'unavailable';
  summary?: SaveSummary;
  savedAt?: number;
  message?: string;
}

const AUTO_KEY = 'arctic_dominion_autosave';
const slotKey = (slot: SlotId): string => `arctic_dominion_slot_${slot}`;
const PROBE_KEY = 'arctic_dominion_probe';

const OFF_MESSAGE = 'Saving is off: this browser is blocking storage or it is full. You can keep playing.';
const DAMAGED: Failure = { status: 'damaged', message: 'This save is damaged and cannot be opened.' };
const INCOMPATIBLE: Failure = {
  status: 'incompatible',
  message: 'This save is from a different version of the game and cannot be opened.',
};

/** null until first checked. */
let available: boolean | null = null;
let reported = false;

const failed = (error: unknown): SaveResult => {
  available = false;
  if (reported) return { ok: false };
  reported = true;
  console.warn('Saving failed:', error);
  return { ok: false, message: OFF_MESSAGE };
};

export const isSavingAvailable = (): boolean => {
  if (available === null) {
    try {
      localStorage.setItem(PROBE_KEY, '1');
      localStorage.removeItem(PROBE_KEY);
      available = true;
    } catch {
      available = false;
    }
  }
  return available;
};

const summarise = ({ game }: GameSession): SaveSummary => ({
  faction: game.playerFaction,
  turn: game.turn,
  year: game.year,
  season: game.season,
  points: game.factions[game.playerFaction].victoryPoints,
});

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

/** Enough of a look to be sure the game can be drawn and played from this. */
const isSession = (value: unknown): value is GameSession => {
  if (!isObject(value)) return false;
  const { game, economy, tech } = value;
  if (!isObject(game) || !isObject(economy) || !isObject(tech)) return false;
  if (!isNumber(game.turn) || !isNumber(game.year) || typeof game.season !== 'string') return false;
  if (typeof game.playerFaction !== 'string' || !isObject(game.factions) || !isObject(game.zones)) return false;
  const player = game.factions[game.playerFaction];
  if (!isObject(player) || !isObject(player.resources)) return false;
  return Array.isArray(game.relations)
    && Array.isArray(game.militaryUnits)
    && Array.isArray(economy.tradeDeals)
    && Array.isArray(economy.activeSanctions)
    && isObject(economy.marketPrices)
    && Array.isArray(tech.researched);
};

type Read = { status: 'ok'; file: SaveFile } | { status: 'none' } | Failure;

const read = (key: string): Read => {
  let raw: string | null;
  try {
    raw = localStorage.getItem(key);
  } catch {
    return { status: 'unavailable', message: OFF_MESSAGE };
  }
  if (raw === null) return { status: 'none' };
  try {
    const data: unknown = JSON.parse(raw);
    if (!isObject(data) || !isNumber(data.version)) return DAMAGED;
    if (data.version !== SAVE_VERSION) return INCOMPATIBLE;
    if (!isNumber(data.savedAt) || !isSession(data.session)) return DAMAGED;
    // The summary is rebuilt, so a damaged one can never break the list.
    const session = data.session;
    return { status: 'ok', file: { version: SAVE_VERSION, savedAt: data.savedAt, summary: summarise(session), session } };
  } catch {
    return DAMAGED;
  }
};

const write = (key: string, session: GameSession): SaveResult => {
  try {
    const file: SaveFile = { version: SAVE_VERSION, savedAt: Date.now(), summary: summarise(session), session };
    localStorage.setItem(key, JSON.stringify(file));
    available = true;
    return { ok: true };
  } catch (error) {
    return failed(error);
  }
};

const remove = (key: string): boolean => {
  try {
    localStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
};

const toLoadResult = (result: Read): LoadResult =>
  result.status === 'ok' ? { status: 'ok', session: result.file.session } : result;

const toInfo = (slot: SlotInfo['slot'], result: Read): SlotInfo => {
  switch (result.status) {
    case 'ok':
      return { slot, status: 'ok', summary: result.file.summary, savedAt: result.file.savedAt };
    case 'none':
      return { slot, status: 'empty' };
    default:
      return { slot, status: result.status, message: result.message };
  }
};

export const clearAutosave = (): void => {
  remove(AUTO_KEY);
};

/** Call after every command. A finished match clears the autosave instead. */
export const autosave = (session: GameSession): SaveResult => {
  try {
    if (session.game.outcome || session.game.gameOver) {
      clearAutosave();
      return { ok: true };
    }
  } catch (error) {
    return failed(error);
  }
  return write(AUTO_KEY, session);
};

export const loadAutosave = (): LoadResult => toLoadResult(read(AUTO_KEY));

/** True when something is stored, even if it turns out to be damaged: load it to find out. */
export const hasAutosave = (): boolean => {
  const { status } = read(AUTO_KEY);
  return status !== 'none' && status !== 'unavailable';
};

export const autosaveInfo = (): SlotInfo => toInfo('auto', read(AUTO_KEY));

export const saveSlot = (slot: SlotId, session: GameSession): SaveResult => write(slotKey(slot), session);

export const loadSlot = (slot: SlotId): LoadResult => toLoadResult(read(slotKey(slot)));

export const listSlots = (): SlotInfo[] => SLOT_IDS.map(slot => toInfo(slot, read(slotKey(slot))));

export const deleteSlot = (slot: SlotId): boolean => remove(slotKey(slot));
