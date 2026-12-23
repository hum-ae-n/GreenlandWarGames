import type { DifficultyId } from '../../game/difficulty';
import type { MatchOutcome } from '../../game/events';
import type { ModifierId } from '../../game/modifiers';
import type { FactionId } from '../../types/game';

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
