// One short line in front, and the rest behind "More". Nothing is thrown away here: the two parts together are the whole text.

/** Words with a letter in them. Numbers are free: they are read at a glance. */
export const wordsIn = (text: string): number => text.split(/\s+/).filter(word => /\p{L}/u.test(word)).length;

export interface Punch {
  /** Whole sentences, as many as fit. The first one always, because half a joke is none. */
  front: string;
  /** What waits behind "More". Empty when everything is in front. */
  rest: string;
}

/** Splits after a full stop, never inside a number, a pair of brackets or an abbreviation of one letter. */
const sentences = (text: string): string[] => text.trim().split(/(?<=[^\s.][.!?]["”’)]?) (?=[\p{Lu}\d"“‘(])/u);

/** `most` is how many words may stand in front. */
export const punch = (text: string, most: number): Punch => {
  const all = sentences(text);
  let n = 1;
  while (n < all.length && wordsIn(all.slice(0, n + 1).join(' ')) <= most) n++;
  return { front: all.slice(0, n).join(' '), rest: all.slice(n).join(' ') };
};
