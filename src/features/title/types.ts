import type { DifficultyId } from '../../game/difficulty';
import type { FactionId } from '../../types/game';

export interface NewMatch {
  faction: FactionId;
  difficulty: DifficultyId;
  seed?: number;
  /** The guided start. */
  guided: boolean;
}

export interface SavedMatch {
  faction: FactionId;
  turn: number;
  /** As the player reads it, such as "Winter 2033". */
  date: string;
}

export type TitlePanel = 'settings' | 'save' | 'help';

export interface TitleScreenProps {
  /** The match Continue goes back to. Null when there is none. */
  saved: SavedMatch | null;
  /** Resolves with a reason when it did not work. */
  onContinue(): Promise<string | null>;
  onStart(match: NewMatch): void;
  onOpenPanel(panel: TitlePanel): void;
  /** True on the first visit: the guided start is then ticked. */
  firstVisit: boolean;
}
