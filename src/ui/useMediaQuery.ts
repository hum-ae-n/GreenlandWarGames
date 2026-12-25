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

/** Phones held either way: bottom tabs and sheets instead of side columns. Keep in step with the media queries in src/app/*.css. */
export const useCompact = (): boolean => useMediaQuery('(max-width: 767px), (max-height: 500px)');

/** Not enough width for the left column next to the map and the dock. */
export const useNarrow = (): boolean => useMediaQuery('(max-width: 1099px)');

/** Wide screens: zone orders stand beside the map. Below it they would cost the map a third of its height. */
export const useSideOrders = (): boolean =>
  useMediaQuery('(min-width: 1000px) and (min-aspect-ratio: 5/4) and (min-height: 501px)');

/** Tall and wide enough to give the news ticker a strip of its own above the map. */
export const useTickerRoom = (): boolean => useMediaQuery('(min-width: 1100px) and (min-height: 800px)');
