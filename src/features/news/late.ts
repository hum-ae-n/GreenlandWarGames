import { useSyncExternalStore } from 'react';

/** A file of words that nothing in the first turn needs. It is fetched with the first End turn, and until it is there everybody makes do without. */
export interface Late<T> {
  /** The file, or null while it is on its way. */
  get(): T | null;
  /** Fetches it once. After a failure the next call tries again, and every turn calls. Never rejects. */
  load(): Promise<void>;
  /** Called when the file has arrived. */
  subscribe(reader: () => void): () => void;
}

export const late = <T>(fetchFile: () => Promise<T>): Late<T> => {
  let file: T | null = null;
  let underway: Promise<void> | null = null;
  const readers = new Set<() => void>();
  return {
    get: () => file,
    load: () => underway ??= fetchFile().then(
      found => {
        file = found;
        readers.forEach(reader => reader());
      },
      () => { underway = null; },
    ),
    subscribe: reader => {
      readers.add(reader);
      return () => { readers.delete(reader); };
    },
  };
};

/** The file, or null. The component is drawn again when it arrives. */
export const useLate = <T>({ get, subscribe }: Late<T>): T | null => useSyncExternalStore(subscribe, get);
