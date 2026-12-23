import { useSyncExternalStore } from 'react';

const queries = new Map<string, MediaQueryList>();

const queryFor = (query: string): MediaQueryList => {
  let list = queries.get(query);
  if (!list) queries.set(query, (list = window.matchMedia(query)));
  return list;
};

export const useMediaQuery = (query: string): boolean =>
  useSyncExternalStore(
    fn => {
      const list = queryFor(query);
      list.addEventListener('change', fn);
      return () => list.removeEventListener('change', fn);
    },
    () => queryFor(query).matches,
  );

/** Phones held either way: bottom tabs and sheets instead of side columns. Keep in step with layout.css. */
export const useCompact = (): boolean => useMediaQuery('(max-width: 767px), (max-height: 500px)');

/** Not enough width for the left column next to the map and the dock. */
export const useNarrow = (): boolean => useMediaQuery('(max-width: 1099px)');
