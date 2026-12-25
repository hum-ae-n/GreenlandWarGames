// The daily operation: the same match for everyone on one UTC date and one game version, worked out from the date.
// The title screen loads this file, so it may import only types, modifiers.ts and difficulty.ts.
import type { DifficultyId } from '../../game/difficulty';
import { MODIFIERS, canCombine } from '../../game/modifiers';
import type { ModifierId } from '../../game/modifiers';
import type { FactionId } from '../../types/game';
import type { NewMatch } from '../title/types';
import { POWERS } from './names';

/** Raise this when a change to the rules or the catalogue should give every date a new match. */
export const DAILY_VERSION = 2;

export interface DailySpec {
  date: string;
  faction: FactionId;
  difficulty: DifficultyId;
  seed: number;
  modifiers: ModifierId[];
}

/** "2026-05-31", in UTC. */
export const utcDate = (now: Date = new Date()): string => now.toISOString().slice(0, 10);

/** FNV-1a, then a final stir so that neighbouring dates share nothing. */
const hash = (text: string): number => {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
};

export const dailySpec = (date: string): DailySpec => {
  const key = `${DAILY_VERSION}:${date}`;
  const pick = (part: string, below: number): number => hash(`${key}:${part}`) % below;
  const day = Math.floor(Date.parse(`${date}T00:00:00Z`) / 86_400_000);
  // The power goes round in turn, so any four days in a row bring all four.
  const faction = POWERS[(((day + DAILY_VERSION) % POWERS.length) + POWERS.length) % POWERS.length];
  const roll = pick('level', 10);
  const difficulty: DifficultyId = roll < 2 ? 'observer' : roll < 7 ? 'diplomat' : 'commander';

  const modifiers: ModifierId[] = [];
  const wanted = 1 + pick('count', 2);
  const pool = MODIFIERS.map(m => m.id);
  for (let n = 0; pool.length > 0 && modifiers.length < wanted; n++) {
    const [id] = pool.splice(pick(`modifier${n}`, pool.length), 1);
    if (canCombine([...modifiers, id])) modifiers.push(id);
  }
  return { date, faction, difficulty, seed: hash(`${key}:seed`), modifiers };
};

export const dailyMatch = ({ date, faction, difficulty, seed, modifiers }: DailySpec): NewMatch => ({
  faction, difficulty, seed, guided: false, daily: date, ...(modifiers.length > 0 ? { modifiers } : {}),
});
