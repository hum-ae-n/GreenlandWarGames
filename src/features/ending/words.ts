import { FACTIONS } from '../../data/factions';
import type { FactionId } from '../../types/game';

const SPOKEN: Partial<Record<FactionId, string>> = {
  usa: 'the USA', eu: 'the EU', indigenous: 'the Indigenous council',
};

/** A power inside a sentence, or at its start. */
export const nameOf = (faction: FactionId, start = false): string => {
  const name = SPOKEN[faction] ?? FACTIONS[faction].shortName;
  return start ? name.charAt(0).toUpperCase() + name.slice(1) : name;
};

const NUMBERS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];

/** Small numbers as words, for running text. */
export const count = (n: number): string => NUMBERS[n] ?? String(n);

export const upper = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

export const plural = (n: number, one: string): string => `${n} ${one}${n === 1 ? '' : 's'}`;
/** "three zones" */
export const several = (n: number, one: string, many = `${one}s`): string => `${count(n)} ${n === 1 ? one : many}`;
