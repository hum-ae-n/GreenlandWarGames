import type { ReactNode } from 'react';
import type { EndType } from '../../game/events';
import type { GameSession } from '../../game/session';
import type { FactionId } from '../../types/game';

export interface EndingProps {
  session: GameSession;
  /** Leaves for the title. */
  onNewGame(): void;
  /** The same match again, or another with the same power when the seed is new. */
  onRematch(seed: number): void;
  /** What the career gained. Shown under the result. */
  news?: ReactNode;
  /** Opens the film of the match. No button without it. */
  onRecap?(): void;
  /** Replay and share picture, shown under the table. */
  extras?: ReactNode;
}

/** Whose ending it is: the player's own win, a rival's, or a disaster that has no winner's side to show. */
export type Side = 'mine' | 'theirs' | 'fall';

/** One of the 18 ways an ending can feel. */
export interface Reading {
  type: EndType;
  side: Side;
}

/** What the scene draws from the match. Plain values, so a scene can be painted without a session. */
export interface Art {
  type: EndType;
  side: Side;
  me: FactionId;
  /** Whose flag flies in the scene: the winner, or the player when nobody won. */
  lead: FactionId;
  /** Zones the lead holds at the end. */
  zones: number;
  /** Ids of the grand projects the lead finished. */
  projects: string[];
  /** Ice left, 0-100. */
  ice: number;
  /** Ice at the end of each turn, first to last. */
  iceLine: number[];
  /** The final table, winner first. */
  table: { faction: FactionId; points: number }[];
  /** Points of each major power, turn by turn. */
  race: Partial<Record<FactionId, number[]>>;
  /** Powers the lead holds treaties with. */
  partners: FactionId[];
  /** False when the player has turned flashes off. */
  flashes: boolean;
  /** One composed picture instead of a film. */
  still: boolean;
}
