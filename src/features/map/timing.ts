import type { RichEffect } from './effects';

/** Length of each effect in milliseconds of film time. The planner and the effects share these. */
const MS: Record<Exclude<RichEffect['kind'], 'move' | 'project' | 'realm'>, number> = {
  claim: 1300, landmark: 1900, capture: 1400, build: 1400, battle: 2500, alert: 1500, float: 1400,
  threat: 1700, link: 1400, work: 900, income: 1000, chance: 1400, wide: 1700, muster: 2300, flashpoint: 1600, support: 1500, vote: 2600, frost: 1420, route: 2600,
};

export const effectMs = (e: RichEffect): number => {
  if (e.kind === 'move') return Math.min(2100, 700 + Math.max(1, e.path.length - 1) * 420);
  if (e.kind === 'project') return e.status === 'finished' ? 2400 : 1500;
  if (e.kind === 'realm') return e.mood === 'countdown' ? 1700 : 1400;
  return MS[e.kind];
};

/** Black between the End turn question and the first picture, so that the two never mix. Real time, never pressed. */
export const LEAD_MS = 260;
export const GLIDE_MS = 420;
/** Pause between two effects that belong to the same step. */
export const STAGGER_MS = 220;
/** The picture stays for a moment after its effect. */
export const HOLD_MS = 180;
/** Nobody can read a line faster than this. */
export const READ_MS = 1250;
export const CARD_MS = 1000;
export const NEWS_MS = 1700;
/** The shutters close on the map before a battle opens as a scene. */
export const CUT_MS = 240;

export const stepMs = (step: RichEffect[]): number => Math.max(0, ...step.map((e, i) => effectMs(e) + i * STAGGER_MS));

/** Shorter than this and the turn is over before it was noticed. */
const LEAST_MS = 2950;
/** Above this, film time is pressed: only a little, because every line still has to be read. */
const RELAXED_MS = 2950;
const PRESSED = 0.68;
/** A turn with nothing that concerns the player takes no longer than this. */
export const QUIET_MS = 3700;
/** Raw length that still fits ten seconds, lead-in included. */
export const MAX_RAW_MS = 11600;

/** How long a turn of this raw length really takes. Quiet turns play as they are, full ones are pressed below ten seconds. */
export const pacedMs = (raw: number): number =>
  (raw <= RELAXED_MS ? Math.max(LEAST_MS, raw) : RELAXED_MS + (raw - RELAXED_MS) * PRESSED);
