/** The buildings on the map. Their pictures and their effect are fetched shortly before the first one can stand, and until then nothing is drawn. */

type Art = typeof import('./landmarkDraw') & typeof import('./landmarkEffect');

/** They open on turn 4. */
const FETCH_FROM = 3;

let art: Art | null = null;
let coming: Promise<void> | null = null;

export const fetchArt = (): Promise<void> => (coming ??= Promise.all([import('./landmarkDraw'), import('./landmarkEffect')])
  .then(([pictures, effect]) => { art = { ...pictures, ...effect }; }, () => { coming = null; }));

/** Everything about them, or null while it is on its way. */
export const landmarkArt = (): Art | null => art;

/** Calls back once the pictures are there, if they were not before and this turn needs them. */
export const prepareArt = (turn: number, standing: boolean, ready: () => void): void => {
  if (!art && (turn >= FETCH_FROM || standing)) void fetchArt().then(() => { if (art) ready(); });
};
