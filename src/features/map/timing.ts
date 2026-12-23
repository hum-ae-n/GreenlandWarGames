import type { RichEffect } from './effects';

/** Length of each effect in milliseconds of film time. The planner and the effects share these. */
const MS: Record<Exclude<RichEffect['kind'], 'move'>, number> = {
  claim: 1400, capture: 1500, build: 1500, battle: 2600, alert: 1600, float: 1400,
  threat: 1900, link: 1500, work: 1100, income: 1400, chance: 1500, wide: 1900,
};

export const effectMs = (e: RichEffect): number =>
  e.kind === 'move' ? Math.min(2300, 800 + Math.max(1, e.path.length - 1) * 450) : MS[e.kind];

export const GLIDE_MS = 520;
/** Pause between two effects that belong to the same step. */
export const STAGGER_MS = 300;
/** The picture stays for a moment after its effect. */
export const HOLD_MS = 260;
/** Nobody can read a line faster than this. */
export const READ_MS = 1300;
export const CARD_MS = 1300;
export const NEWS_MS = 2100;

export const stepMs = (step: RichEffect[]): number => Math.max(0, ...step.map((e, i) => effectMs(e) + i * STAGGER_MS));

const RELAXED_MS = 6000;

/** How long a film of this raw length really takes. Quiet turns play as they are, full ones are pressed below ten seconds. */
export const pacedMs = (raw: number): number => (raw <= RELAXED_MS ? raw : RELAXED_MS + (raw - RELAXED_MS) * 0.36);
