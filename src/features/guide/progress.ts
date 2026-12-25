// How far a player has come with the guide. Kept in this browser, apart from the match, so a save never carries it.
import type { GameSession } from '../../game/session';

export type StepId = 'claim' | 'end' | 'move' | 'spend' | 'crisis' | 'goal' | 'done';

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

interface Stored {
  /** Finished or left once. A new match then no longer suggests the guide. */
  seen: boolean;
  /** Tips already given, in any match. */
  tips: string[];
  progress: GuideProgress | null;
}

const KEY = 'arctic_dominion_guide';
const EMPTY: Stored = { seen: false, tips: [], progress: null };

const read = (): Stored => {
  try {
    const found = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Stored> | null;
    if (!found || typeof found !== 'object') return EMPTY;
    const { seen, tips, progress } = found;
    return {
      seen: seen === true,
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

export const guideStore = (): Stored => (stored ??= read());

export const subscribeGuide = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};

const save = (patch: Partial<Stored>): void => {
  stored = { ...guideStore(), ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(stored));
  } catch {
    // Nothing to do.
  }
  listeners.forEach(listener => listener());
};

const matchKey = ({ game }: GameSession): string => `${game.playerFaction}:${game.rng?.seed ?? 0}`;

/** Progress in this match. Orders are read from the match log, so nothing needs to be stored before the first look. */
export const progressFor = (session: GameSession, { progress }: Stored): GuideProgress => {
  const match = matchKey(session);
  if (progress?.match === match && progress.fromTurn <= session.game.turn) return progress;
  return { match, fromTurn: 1, looked: [], tipTurn: 0, left: false };
};

/** A card nobody acts on leaves after it has been up on this many turns. */
export const TURNS_UP = 2;

/** Progress with this card noted as seen on this turn. The same object when that is already known. */
export const withShown = (progress: GuideProgress, id: string, turn: number): GuideProgress => {
  const before = progress.shown?.[id] ?? [];
  if (before.includes(turn)) return progress;
  return { ...progress, shown: { ...progress.shown, [id]: [...before.filter(t => t < turn), turn].slice(-TURNS_UP) } };
};

export const noteShown = (progress: GuideProgress, id: string, turn: number): void => {
  const next = withShown(progress, id, turn);
  // The farewell card seen once counts as the guide finished, so a new match stops suggesting it.
  if (next !== progress) save({ progress: next, seen: guideStore().seen || id === 'done' });
};

export const looked = (progress: GuideProgress, step: StepId): void =>
  save({ progress: { ...progress, looked: [...progress.looked, step] }, seen: guideStore().seen || step === 'done' });

export const tipRead = (progress: GuideProgress, tip: string, turn: number): void =>
  save({ progress: { ...progress, tipTurn: turn }, tips: [...guideStore().tips, tip] });

export const leaveGuide = (progress: GuideProgress): void => save({ progress: { ...progress, left: true }, seen: true });

/** The player has finished the guided start or left it, in this browser. */
export const guideSeen = (): boolean => guideStore().seen;

/** The player started a match without it, so new matches no longer suggest it. */
export const declineGuide = (): void => { if (!guideSeen()) save({ seen: true }); };

/** Starts the guide from this turn, tips included, whatever happened before. Only a guided match shows it. */
export const replayGuide = (session: GameSession): void =>
  save({ tips: [], progress: { match: matchKey(session), fromTurn: session.game.turn, looked: [], tipTurn: 0, left: false } });
