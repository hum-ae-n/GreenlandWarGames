import { late } from '../news/late';

/** The bookmaker's remarks, the warning of a defeat and the line that shows them. They come with the end of the first turn, like all words that need one. */
export const slate = late(() => Promise.all([import('./bookmaker'), import('./OddsWords')]).then(([words, line]) => ({ ...words, ...line })));
