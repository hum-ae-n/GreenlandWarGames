// The words the career and daily screens share. Types only, so the title can load it.
import type { DifficultyId } from '../../game/difficulty';
import type { EndType } from '../../game/events';
import type { FactionId } from '../../types/game';

export const POWERS: readonly FactionId[] = ['usa', 'russia', 'china', 'eu'];

export const POWER_NAMES: Partial<Record<FactionId, string>> = { usa: 'USA', russia: 'Russia', china: 'China', eu: 'EU' };

export const powerName = (id: FactionId): string => POWER_NAMES[id] ?? id;

export const LEVEL_NAMES: Record<DifficultyId, string> = {
  observer: 'Observer', diplomat: 'Diplomat', commander: 'Commander',
};

/** The ways of winning, in the order the pages show them. */
export const WAYS_TO_WIN = [
  'hegemonic', 'economic', 'diplomatic', 'military', 'scientific', 'nobel_peace', 'points',
] as const satisfies readonly EndType[];

export const ENDING_NAMES: Record<EndType, string> = {
  hegemonic: 'Arctic Hegemony',
  economic: 'Economic Leadership',
  diplomatic: 'Grand Alliance',
  military: 'Military Supremacy',
  scientific: 'Climate Science Leadership',
  nobel_peace: 'Arctic Peace',
  points: 'Arctic Leadership',
  nuclear_apocalypse: 'Nuclear War',
  regime_collapse: 'Regime Collapse',
  total_defeat: 'Total Defeat',
  climate_catastrophe: 'Climate Catastrophe',
};

export const ENDINGS = Object.keys(ENDING_NAMES) as EndType[];

export const ordinal = (n: number): string =>
  `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;

/** "31 May 2026" from a UTC date such as "2026-05-31". */
export const dayName = (date: string): string => {
  const at = new Date(`${date}T00:00:00Z`);
  return Number.isNaN(at.getTime())
    ? date
    : at.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
};
