// How far a player has come with the walkthrough. Kept in this browser, apart from the match, so a save never carries it.
import { useSyncExternalStore } from 'react';
import type { GameSession } from '../../game/session';

export type StepId =
  | 'goal' | 'claim' | 'purse' | 'alert' | 'policy' | 'end' | 'film' | 'briefing' | 'lose' | 'next' | 'done';

export interface GuideProgress {
  /** The match it belongs to. */
  match: string;
  /** The turn the guide began. 1, unless it was asked for again later. */
  fromTurn: number;
  /** Steps finished by looking rather than by an order, which the match log would show. */
  looked: StepId[];
  /** The turn of the last tip, so that no turn has two. */
  tipTurn: number;
  left: boolean;
  /** The turns on which each card stood on the screen, by card id. A card that was shown enough gives way. */
  shown?: Partial<Record<string, number[]>>;
}

/** The walkthrough on the real screen. Whoever finished or refused the cards before it has not seen this one, and is offered it once. */
const EDITION = 2;

interface Stored {
  /** Finished or left once. A new match then no longer suggests the guide. */
  seen: boolean;
  edition: number;
  /** Has played before, whatever the guide looked like then. */
  played: boolean;
  /** Tips already given, in any match. */
  tips: string[];
  progress: GuideProgress | null;
}

const KEY = 'arctic_dominion_guide';
const EMPTY: Stored = { seen: false, edition: EDITION, played: false, tips: [], progress: null };

const read = (): Stored => {
  try {
    const found = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Stored> | null;
    if (!found || typeof found !== 'object') return EMPTY;
    const { seen, edition, played, tips, progress } = found;
    return {
      seen: seen === true && edition === EDITION,
      edition: EDITION,
      played: played === true || seen === true,
      tips: Array.isArray(tips) ? tips : [],
      progress: progress && Array.isArray(progress.looked) ? progress : null,
    };
  } catch {
    return EMPTY;
  }
};

// Storage can be blocked. Then this copy covers the visit.
let stored: Stored | null = null;
const listeners = new Set<() => void>();
/** The match in which it was left a moment ago. It says goodbye before it goes. */
let leaving: string | null = null;
let goodbye: ReturnType<typeof setTimeout> | undefined;
/** As long as its animation in guide.css. */
const GOODBYE_MS = 5500;

export const guideStore = (): Stored => (stored ??= read());

export const subscribeGuide = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};

const save = (patch: Partial<Stored>): void => {
  stored = { ...guideStore(), ...patch, ...(patch.seen ? { played: true } : {}) };
  try {
    localStorage.setItem(KEY, JSON.stringify(stored));
  } catch {
    // Nothing to do.
  }
  listeners.forEach(listener => listener());
};

/** The same board played without the walkthrough is another match, so progress in one never wakes it in the other. */
const matchKey = ({ game }: GameSession): string => `${game.playerFaction}:${game.rng?.seed ?? 0}${game.guided ? '' : ':own'}`;

/**
 * Progress in this match. Orders are read from the match log, so nothing needs to be stored before the first look.
 * A match that did not begin with the walkthrough has it only when it was asked for.
 */
export const progressFor = (session: GameSession, { progress }: Stored): GuideProgress => {
  const match = matchKey(session);
  if (progress?.match === match && progress.fromTurn <= session.game.turn) return progress;
  return { match, fromTurn: 1, looked: [], tipTurn: 0, left: !session.game.guided };
};

/** A card nobody acts on leaves after it has been up on this many turns. */
export const TURNS_UP = 2;

/** Progress with this card noted as seen on this turn. The same object when that is already known. */
export const withShown = (progress: GuideProgress, id: string, turn: number): GuideProgress => {
  const before = progress.shown?.[id] ?? [];
  if (before.includes(turn)) return progress;
  return { ...progress, shown: { ...progress.shown, [id]: [...before.filter(t => t < turn), turn].slice(-TURNS_UP) } };
};

/** What is stored about this match by now. A card on its way out still holds the progress it was drawn with. */
const newest = (progress: GuideProgress): GuideProgress => {
  const { progress: kept } = guideStore();
  return kept?.match === progress.match ? kept : progress;
};

export const noteShown = (known: GuideProgress, id: string, turn: number): void => {
  const progress = newest(known);
  const next = withShown(progress, id, turn);
  // The farewell card seen once counts as the guide finished, so a new match stops suggesting it.
  if (next !== progress) save({ progress: next, seen: guideStore().seen || id === 'done' });
};

export const looked = (known: GuideProgress, step: StepId): void => {
  const progress = newest(known);
  if (!progress.looked.includes(step))
    save({ progress: { ...progress, looked: [...progress.looked, step] }, seen: guideStore().seen || step === 'done' });
};

export const tipRead = (progress: GuideProgress, tip: string, turn: number): void =>
  save({ progress: { ...newest(progress), tipTurn: turn }, tips: [...guideStore().tips, tip] });

/** The player went on without pressing "Got it". Long enough on the screen counts as read, and in any case this turn has had its tip. */
export const tipLeft = (known: GuideProgress, tip: string, turn: number, read: boolean): void => {
  if (read) tipRead(known, tip, turn);
  else save({ progress: { ...newest(known), tipTurn: turn } });
};

const goodbyeOver = (): void => {
  leaving = null;
  listeners.forEach(listener => listener());
};

/** Final for this match, and saved at once. Only How to play brings it back. */
export const leaveGuide = (progress: GuideProgress): void => {
  leaving = progress.match;
  clearTimeout(goodbye);
  goodbye = setTimeout(goodbyeOver, GOODBYE_MS);
  save({ progress: { ...newest(progress), left: true }, seen: true });
};

export const isLeaving = (session: GameSession): boolean => leaving !== null && leaving === matchKey(session);

/** The walkthrough has something to do in this match, so its code is worth fetching. */
export const isGuideOn = (session: GameSession): boolean =>
  !session.game.outcome && (!progressFor(session, guideStore()).left || isLeaving(session));

/** Turns in which the walkthrough has its say. What comes later are tips. */
const LESSONS = 4;

/** The walkthrough itself is running: it says when to end the turn, so nobody else asks whether the player is sure. */
export const isWalking = (session: GameSession): boolean => {
  if (!isGuideOn(session)) return false;
  const { fromTurn, looked, left } = progressFor(session, guideStore());
  return !left && !looked.includes('done') && session.game.turn < fromTurn + LESSONS;
};

export const useGuideOn = (session: GameSession): boolean => useSyncExternalStore(subscribeGuide, () => isGuideOn(session));

/** The player has finished the walkthrough or left it, in this browser. */
export const guideSeen = (): boolean => guideStore().seen;

/** The player knows the buttons, so a new match need not start on the gentlest level. */
export const hasPlayed = (): boolean => guideStore().played;

/** The player started a match without it, so new matches no longer suggest it. */
export const declineGuide = (): void => { if (!guideSeen()) save({ seen: true }); };

/** Starts the walkthrough from this turn, tips included, whatever happened before. Works in every running match. */
export const replayGuide = (session: GameSession): void => {
  leaving = null;
  save({ tips: [], progress: { match: matchKey(session), fromTurn: session.game.turn, looked: [], tipTurn: 0, left: false } });
};
