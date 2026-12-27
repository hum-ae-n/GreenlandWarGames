import { clamp } from './util';

/**
 * Where everything on a zone stands, in screen pixels from its middle. `r` is the radius of a hex.
 * Every zone has the same fixed places, all of them inside its own hex, so nothing can lie on a neighbour's name:
 * the name on top, units in the middle, one sign in the right corner, the count of what is folded away in the left one,
 * and one plate at the foot.
 */

/** Below this radius the board is calm: a short name, and the one thing that concerns the player most. */
export const LOW = 50;
/** Below this one there is no room for more than that, even when somebody asks. */
export const TINY = 30;
/** No letter on the map is smaller than this, in pixels of the page. What does not fit is left out. */
export const LEAST_TYPE = 9;
/** From here on every zone has room for all it has. */
export const CLOSE = 105;
/** Space between two lines of a name, in font sizes. */
export const LINE = 1.12;

const HALF = Math.sqrt(3) / 2;

export const nameSize = (r: number): number => (r < LOW ? clamp(r * 0.29 + Math.max(0, r - 33) * 0.45, LEAST_TYPE, 13) : clamp(r * 0.158, 9.5, 19));
export const nameMiddle = (r: number): number => -r * (r < LOW ? 0.38 : 0.44);
/** Longer names are set smaller. */
export const nameRoom = (r: number): number => r * (r < LOW ? 1.7 : 1.46);

const nameHalf = (r: number, lines: number): number => {
  const size = nameSize(r);
  return ((r < LOW ? 1 : lines) - 1) / 2 * size * LINE + size * 0.6;
};
/** Upper and lower edge of a name, with its dark outline. */
export const nameTop = (r: number, lines: number): number => nameMiddle(r) - nameHalf(r, lines);
export const nameBottom = (r: number, lines: number): number => nameMiddle(r) + nameHalf(r, lines);

/** A box around its middle. */
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Half the width of the hex at this height. */
export const halfWidth = (r: number, y: number): number => r - Math.abs(y) / Math.sqrt(3);

export const plateHeight = (r: number): number =>
  (r < LOW ? clamp(r * 0.42, 14, 17) : clamp(r * 0.235, 15.5, 27));

/** The plate at the foot. `w` is the most it may take; its text shrinks to fit. */
export const plateBox = (r: number): Box => {
  const h = plateHeight(r);
  const y = HALF * r - h / 2 - Math.max(1, r * 0.055);
  return { x: 0, y, h, w: r < LOW ? r * 1.24 : halfWidth(r, y + h / 2) * 2 };
};

export const signRadius = (r: number): number => (r < LOW ? clamp(r * 0.235, 6.2, 10.5) : clamp(r * 0.2, 10, 24));

/** The middle of a disc inside a corner. On a small map it keeps its distance from the name that begins behind the border. */
const corner = (r: number, radius: number, y: number): number => r * (r < LOW ? 0.9 : 0.96) - radius / HALF - Math.abs(y) / Math.sqrt(3);

/** A grand project is a big public thing: its sign is this much wider than the others, where the zone has the height. */
export const BIG_SIGN = 1.3;

/** The largest radius a `big` sign can have between the name and the plate. Never less than an ordinary sign. */
const bigRadius = (r: number, lines: number): number => {
  const plate = plateBox(r);
  const room = (plate.y - plate.h / 2 - nameBottom(r, lines) - 2) / 2;
  return Math.max(signRadius(r), Math.min(signRadius(r) * BIG_SIGN, room));
};

/** The sign in the right corner. A `big` one keeps short of the next hex's name. */
export const signAt = (r: number, lines: number, big = false): { x: number; y: number; radius: number } => {
  const radius = big ? bigRadius(r, lines) : signRadius(r);
  const y = Math.max(r * 0.04, nameBottom(r, lines) + 1.2 + radius);
  const x = corner(r, radius, y);
  // The name of the zone to the lower right begins this far from the middle, and a bigger disc reaches down to it.
  return { x: big ? Math.min(x, r * 1.5 - nameRoom(r) / 2 - 1 - radius) : x, y, radius };
};

/** The number of things folded away, in the left corner. */
export const countAt = (r: number, lines: number): { x: number; y: number; radius: number } => {
  const radius = r < LOW ? clamp(r * 0.19, 6.3, 7) : clamp(r * 0.1, 6.3, 11);
  const y = Math.max(r * 0.04, nameBottom(r, lines) + 1.2 + radius);
  return { x: -corner(r, radius, y), y, radius };
};

/** Dots stand in a column in the right corner, where the sign would be. */
export const pipAt = (r: number, lines: number, nth: number): { x: number; y: number; radius: number } => {
  const radius = r < LOW ? clamp(r * 0.11, 3, 4.4) : clamp(r * 0.08, 4.6, 7);
  const y = Math.max(r * 0.04, nameBottom(r, lines) + 1.2 + radius) + nth * (radius * 2 + 1.5);
  return { x: corner(r, radius, y) - radius * 0.9, y, radius };
};

/**
 * The rows between units and plate that hold what a zone in full has besides its plate and its sign. The lowest is number 0.
 * Each keeps clear of the sign, and of the count where there may still be one.
 */
export const rowBox = (r: number, lines: number, nth: number, beside: { sign: boolean; count: boolean; big?: boolean }): Box => {
  const plate = plateBox(r);
  const sign = signAt(r, lines, beside.big);
  const count = countAt(r, lines);
  const between = (y: number, h: number, edge: number): Box => {
    const meets = (d: { y: number; radius: number }): boolean => Math.abs(d.y - y) < d.radius + h / 2 + 1;
    const right = beside.sign && meets(sign) ? Math.min(edge, sign.x - sign.radius - 1.5) : edge;
    const left = beside.count && meets(count) ? Math.max(-edge, count.x + count.radius + 1.5) : -edge;
    return { x: (left + right) / 2, y, w: right - left, h };
  };
  if (r < LOW) {
    // No room for a row of its own: it stands where the units were.
    const h = Math.min(14, plate.y - plate.h / 2 - 1.5 - nameBottom(r, lines) - 1);
    return between(nameBottom(r, lines) + 1 + h / 2, h, r * 0.69);
  }
  const h = clamp(r * 0.24, 13.8, 25);
  const y = plate.y - plate.h / 2 - 2 - h / 2 - nth * (h + 2);
  // An upper row stands beside the names of the zones below it to the left and right, and keeps off them.
  return between(y, h, Math.min(halfWidth(r, y + h / 2) - r * 0.05, r * 1.5 - nameRoom(r) / 2 - 1));
};

/** Units side by side in their box: the width of one, and the middle of each. Null when they would be too small to tell apart. */
export const unitRow = (r: number, box: Box, shown: number, beside: 'nothing' | 'count' | 'more'): { w: number; y: number; at: number[] } | null => {
  const wanted = r < LOW ? clamp(r * 0.9, 23, 34) : clamp(r * (shown === 3 ? 0.46 : 0.52), 24, 84);
  // The numbers beside the last one need a little room as well.
  const w = Math.min(wanted, box.w / (shown * 1.1 + { nothing: 0.04, count: 0.24, more: 0.5 }[beside]), box.h / 0.92);
  if (w < 13) return null;
  const mid = box.x - w * { nothing: 0, count: 0.13, more: 0.22 }[beside];
  return { w, y: Math.round(box.y - w * 0.05), at: Array.from({ length: shown }, (_, i) => mid + (i - (shown - 1) / 2) * w * 1.1) };
};

/** Middle and size of the units, between the name and whatever stands under them. */
export const unitsBox = (r: number, lines: number, beside: boolean, row: Box | undefined, big = false, counted = false): Box => {
  const top = nameBottom(r, lines) + 1;
  const under = row ?? plateBox(r);
  const foot = under.y - under.h / 2 - 1;
  const sign = signAt(r, lines, big);
  const right = beside ? sign.x - sign.radius - 1.5 : r * 0.75;
  const count = countAt(r, lines);
  const left = counted ? count.x + count.radius + 1.5 : beside ? -r * (r < LOW ? 0.66 : 0.72) : -r * 0.75;
  const y = Math.min((top + foot) / 2, top + r * 0.32);
  return { x: (left + right) / 2, y, w: right - left, h: foot - top };
};

/** A campaign that is none of the player's business, as a line without letters where its plate would be. */
export const barBox = (r: number): Box => {
  const { y, h, w } = plateBox(r);
  const thin = Math.max(5, Math.round(h * 0.34));
  return { x: 0, y: y + (h - thin) / 2, h: thin, w: Math.min(w, h * 3) };
};

/** How wide a landmark is that shares the foot of a calm zone with a sign. */
const footWidth = (r: number): number => clamp(r * 0.47, 16, 24);
const footY = (r: number): number => HALF * r - Math.max(1, r * 0.055);

/** The one sign of a calm zone, at its foot. Beside a landmark it steps to the right. */
export const calmSignAt = (r: number, landmark = false): { x: number; y: number; radius: number } => {
  const room = (footY(r) - nameBottom(r, 1)) / 2 - 0.5;
  const radius = Math.min(room, landmark ? clamp(r * 0.25, 7, 12) : clamp(r * 0.27, 8.6, 12));
  const y = footY(r) - radius;
  return { x: landmark ? footWidth(r) / 2 + 1 : 0, y, radius };
};

/** The names of the zones below, to the left and right, begin this far from the middle. */
export const calmEdge = (r: number): number => r * 1.5 - nameRoom(r) / 2 - 1;

/** The same for a plate. */
export const calmPlateBox = (r: number, landmark: boolean): Box => {
  const box = plateBox(r);
  if (!landmark) return box;
  const right = calmEdge(r);
  const left = footWidth(r) + 1 - right;
  return { ...box, x: (left + right) / 2, w: right - left };
};

/** The landmark beside the sign: the lower left corner. */
export const calmFootBox = (r: number, sign: { x: number; radius: number } | Box): Box => {
  const w = footWidth(r);
  const left = 'radius' in sign ? sign.x - sign.radius : sign.x - sign.w / 2;
  return { x: left - 1 - w / 2, y: footY(r) - w / 2, w, h: w };
};

/** What a calm zone has between its name and its foot, or its sign. Null when that is next to nothing. */
export const calmBox = (r: number, foot: 'free' | 'sign' | 'plate', dot: boolean, landmark: boolean): Box | null => {
  const top = nameBottom(r, 1) + 1;
  const sign = calmSignAt(r);
  const plate = plateBox(r);
  const low = foot === 'sign' ? sign.y - sign.radius - 1 : plate.y - plate.h / 2 - 1;
  const under = foot === 'free' ? HALF * r * 0.9 : landmark ? Math.min(low, footY(r) - footWidth(r) - 1) : low;
  if (under - top < 11) return null;
  const pip = pipAt(r, 1, 0);
  const edge = calmEdge(r);
  const right = dot ? Math.min(edge, pip.x - pip.radius - 1.5) : edge;
  // The same room on both sides, so that whatever stands here stands in the middle.
  return { x: 0, y: (top + under) / 2, w: right * 2, h: under - top };
};

/** Splits a box between the landmark, on the left, and the units. */
export const shareBox = (box: Box, manned: boolean, most: number): { landmark: Box; units: Box } => {
  // Sixteen pixels are the smallest picture there is.
  const size = Math.min(box.h, most, manned ? Math.max(16.2, box.w * 0.42) : box.w);
  const left = box.x - box.w / 2;
  const landmark = { x: manned ? left + size / 2 : box.x, y: box.y, w: size, h: size };
  return { landmark, units: { ...box, x: box.x + (size + 4) / 2, w: box.w - size - 4 } };
};
