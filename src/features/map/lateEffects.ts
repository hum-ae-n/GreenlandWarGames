/** The effects that no order of a first turn can bring: battles, votes, projects, contests and what covers the whole map. */

type Late = typeof import('./battleEffect') & typeof import('./objectiveEffects') & typeof import('./realmEffects')
  & typeof import('./supportEffects') & typeof import('./wideEffects');

let late: Late | null = null;
let coming: Promise<void> | null = null;

/** Fetched as soon as somebody plans an attack, or once the first order has been given. */
export const fetchLateEffects = (): Promise<void> => (coming ??= Promise.all([
  import('./battleEffect'), import('./objectiveEffects'), import('./realmEffects'), import('./supportEffects'), import('./wideEffects'),
]).then(([battle, objective, realm, support, wide]) => { late = { ...battle, ...objective, ...realm, ...support, ...wide }; }, () => { coming = null; }));

/** Null while they are on their way. The film then does without them: the captions and the board say the same. */
export const lateEffects = (): Late | null => late;
