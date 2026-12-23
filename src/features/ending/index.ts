import type { FC, ReactNode } from 'react';
import type { GameSession } from '../../game/session';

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

/** The end of a match: a scene of its own for every way it can end, then the result, the table and what to do next. */
export const Ending: FC<EndingProps> = () => null;
