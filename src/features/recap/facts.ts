import { ZONES } from '../../data/zones';
import type { GameEvt } from '../../game/events';
import type { FactionId, GameState } from '../../types/game';
import { ZONE_ORDER, unpackOwners } from './record';
import type { MatchRecord, RecordTurn } from './record';

/** A saved log keeps this many entries, so a full one may have lost its beginning. */
const LOG_LIMIT = 500;

export type Owners = Record<string, FactionId | null>;

/** Everything awards and the turning point may talk about. Nothing here is a guess. */
export interface Facts {
  game: GameState;
  rows: RecordTurn[];
  table: MatchRecord['table'];
  /** Owners per row. */
  maps: Owners[];
  /** Events of the turns the log still covers in full. */
  log: GameEvt[];
  /** The first turn the log covers in full. */
  since: number;
  /** Every turn from the opening to the end has a row. */
  whole: boolean;
  /** Fixed for the match. Only settles ties and mixes up which awards appear. */
  seed: number;
}

export const gatherFacts = (game: GameState, rows: RecordTurn[], table: MatchRecord['table']): Facts => {
  const all = game.log ?? [];
  const since = all.length === 0 ? 1 : all.length >= LOG_LIMIT || all[0].turn > 1 ? all[0].turn + 1 : 1;
  return {
    game, rows, table, since,
    maps: rows.map(r => unpackOwners(r.owners)),
    log: all.filter(e => e.turn >= since),
    whole: rows.every((r, i) => r.turn === i),
    seed: game.rng?.seed ?? 0,
  };
};

export interface Change { zoneId: string; from: FactionId | null; to: FactionId | null }

/** Zones that changed hands between two maps. */
export const changesBetween = (before: Owners, after: Owners): Change[] =>
  ZONE_ORDER.flatMap(zoneId => (before[zoneId] === after[zoneId] ? [] : [{ zoneId, from: before[zoneId], to: after[zoneId] }]));

export const zoneName = (id: string): string => ZONES[id]?.name ?? id;

export const heldBy = (map: Owners, faction: FactionId): string[] => ZONE_ORDER.filter(id => map[id] === faction);

/** "Kara Sea", "Kara Sea and Alaska Coast", "Kara Sea and 2 more zones". */
export const listZones = (ids: readonly string[]): string =>
  ids.length <= 2 ? ids.map(zoneName).join(' and ') : `${zoneName(ids[0])} and ${ids.length - 1} more zones`;
