import { useSyncExternalStore } from 'react';
import type { FactionId } from '../../types/game';
import type { CaptionPart } from './captions';
import type { FilmKind } from './types';

/** What the film shows in words. The map draws the pictures; the film frame around it reads this. */

export interface NewsCard {
  title: string;
  text: string;
  tone: 'neutral' | 'crisis' | 'good';
}

export interface FilmDot {
  /** Whose beat it is, for its colour. */
  faction: FactionId | 'world';
}

export interface FilmView {
  what: FilmKind;
  dots: FilmDot[];
  /** The beat being played. */
  index: number;
  /** Changes with every new line, so that it can be animated in. */
  key: number;
  faction: FactionId | 'world';
  caption: CaptionPart[];
  /** The season and date card is up. */
  card: boolean;
  /** News that has no place on the map. */
  news: NewsCard | null;
  fast: boolean;
  /** The picture closes: a battle opens as a scene of its own next. */
  cut?: boolean;
}

let view: FilmView | null = null;
const listeners = new Set<() => void>();

export const setFilm = (next: FilmView | null): void => {
  if (next === view) return;
  view = next;
  listeners.forEach(fn => fn());
};

const subscribe = (fn: () => void): (() => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

/** The film being shown, or null between films. */
export const useFilm = (): FilmView | null => useSyncExternalStore(subscribe, () => view);
