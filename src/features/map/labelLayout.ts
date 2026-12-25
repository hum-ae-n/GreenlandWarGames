import { clamp } from './util';

/** Where names and the marks on the rim of a zone stand, in screen pixels from its middle. `r` is the radius of a hex. */

/** Below this radius a zone shows a short name, one unit and the garrison. */
export const LOW = 50;
/** Space between two lines of a name, in font sizes. */
export const LINE = 1.12;

export const nameSize = (r: number): number => (r < LOW ? clamp(r * 0.29, 8.5, 11) : clamp(r * 0.158, 9.5, 19));
export const nameMiddle = (r: number): number => -r * (r < LOW ? 0.38 : 0.44);

/** Upper edge of a name, with its dark outline. */
export const nameTop = (r: number, lines: number): number => {
  const size = nameSize(r);
  return nameMiddle(r) - ((r < LOW ? 1 : lines) - 1) / 2 * size * LINE - size * 0.6;
};

export const clockHeight = (r: number): number => clamp(r * 0.17, 12, 20) * 1.55;
export const plateHeight = (r: number): number => clamp(r * 0.15, 10, 17) * 1.55;

/** Middle of the clock of a contest: on the upper edge, and never on the name below it. */
export const clockY = (r: number, lines: number): number =>
  Math.min(-r * (r < LOW ? 0.98 : 0.84), nameTop(r, lines) - 2 - clockHeight(r) / 2);

/** Middle of the plate of a campaign: on the lower edge, and never on the name in the zone below. */
export const plateY = (r: number): number =>
  Math.min(r * (r < LOW ? 0.62 : 0.84), Math.sqrt(3) * r + nameTop(r, 2) - 2 - plateHeight(r) / 2);

/**
 * How far the two stand from the middle line when a plate and the clock of the zone below share one edge.
 * The storm sign keeps the right corner of a closed zone.
 */
export const sharedEdge = (r: number, stormy: boolean): { clock: number; plate: number } => {
  const side = stormy ? -1 : 1;
  return { clock: side * r * 0.44, plate: -side * r * 0.52 };
};
