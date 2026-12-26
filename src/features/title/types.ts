import type { DifficultyId } from '../../game/difficulty';
import type { ModifierId } from '../../game/modifiers';
import type { ScenarioId } from '../../data/scenarios';
import type { FactionId } from '../../types/game';

export interface NewMatch {
  faction: FactionId;
  difficulty: DifficultyId;
  seed?: number;
  /** The guided start. */
  guided: boolean;
  modifiers?: ModifierId[];
  ladderRank?: number;
  /** The UTC date of a daily operation. */
  daily?: string;
  /** A short match with a start and orders of its own. */
  scenario?: ScenarioId;
  /** The power to start with a treaty with. */
  ally?: FactionId;
}

export interface SavedMatch {
  faction: FactionId;
  turn: number;
  /** As the player reads it, such as "Winter 2033". */
  date: string;
}

export type TitlePanel = 'settings' | 'save' | 'help' | 'career';

export interface TitleScreenProps {
  /** The match Continue goes back to. Null when there is none. */
  saved: SavedMatch | null;
  /** Resolves with a reason when it did not work. */
  onContinue(): Promise<string | null>;
  onStart(match: NewMatch): void;
  onOpenPanel(panel: TitlePanel): void;
  /** Nobody has played in this browser yet: the gentlest level is then chosen. */
  firstVisit: boolean;
  /** The walkthrough has not been seen or refused here: it is then ticked. */
  offerGuide: boolean;
}
