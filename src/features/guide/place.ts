// Where a card goes so that it is near what it talks about and never on top of it.

export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

export const overlap = (a: Box, b: Box): number =>
  Math.max(0, Math.min(a.left + a.width, b.left + b.width) - Math.max(a.left, b.left))
  * Math.max(0, Math.min(a.top + a.height, b.top + b.height) - Math.max(a.top, b.top));

const EDGE = 8;
const GAP = 11;

const clamp = (value: number, min: number, max: number): number => Math.max(min, Math.min(value, max));

const centre = ({ left, top, width, height }: Box): [number, number] => [left + width / 2, top + height / 2];

type Size = { width: number; height: number };

/**
 * The free spot with the least in its way. `avoid` lists controls that should stay in reach as well, and `never` what must not be covered.
 * With `edges` the card keeps to the top or the bottom of the screen.
 */
export const placeCard = (card: Size, view: Size, target: Box | null, avoid: Box[], never: Box[] = [], edges = false): Box => {
  const right = view.width - card.width - EDGE;
  const bottom = view.height - card.height - EDGE;
  const spots: [number, number][] = [];
  if (target) {
    const [x, y] = centre(target);
    const alongX = [x - card.width / 2, target.left, target.left + target.width - card.width];
    const alongY = [y - card.height / 2, target.top, target.top + target.height - card.height];
    alongX.forEach(left => spots.push([left, target.top - card.height - GAP], [left, target.top + target.height + GAP]));
    alongY.forEach(top => spots.push([target.left - card.width - GAP, top], [target.left + target.width + GAP, top]));
  }
  // Right against the edge of what must stay free: on a small phone that gap is all there is, and the grid below would step over it.
  never.forEach(({ left, top, width, height }) => {
    [0, right / 2, right].forEach(x => spots.push([x, top - card.height - EDGE / 2], [x, top + height + EDGE / 2]));
    [0, bottom / 2, bottom].forEach(y => spots.push([left - card.width - EDGE / 2, y], [left + width + EDGE / 2, y]));
  });
  // A coarse grid finds a place even on a screen that is nearly full.
  for (let i = 0; i <= 4; i++) for (let j = 0; j <= 12; j++) spots.push([(right * i) / 4, (bottom * j) / 12]);

  const [aimX, aimY] = target ? centre(target) : [view.width / 2, view.height];
  let best: { box: Box; cost: number } | null = null;
  for (const [x, y] of spots) {
    const top = clamp(y, EDGE, bottom);
    if (edges && top > EDGE && top < bottom) continue;
    const box = { left: clamp(x, EDGE, right), top, width: card.width, height: card.height };
    const [cx, cy] = centre(box);
    const cost = (target ? overlap(box, target) * 1000 : 0)
      + never.reduce((sum, other) => sum + overlap(box, other), 0) * 3000
      + avoid.reduce((sum, other) => sum + overlap(box, other), 0) * 20
      + Math.hypot(cx - aimX, cy - aimY);
    if (!best || cost < best.cost) best = { box, cost };
  }
  return best!.box;
};

/** True when a card lies on its target or on something that it must not cover. A shared pixel at a rounded corner does not count. */
export const covers = (card: Box, target: Box | null, never: readonly Box[]): boolean =>
  [...(target ? [target] : []), ...never].some(other => overlap(card, other) > 4);

/**
 * The first of the card's shapes, the roomiest first, that finds a place where it covers nothing it must not. When none does,
 * the last one, the slimmest, goes to the top or the bottom edge of the screen, or wherever it covers least when its target is there.
 */
export const placeInTurn = (shapes: readonly Size[], view: Size, target: Box | null, avoid: Box[], never: Box[]): { box: Box; shape: number } => {
  for (const [shape, size] of shapes.entries()) {
    const box = placeCard(size, view, target, avoid, never);
    if (!covers(box, target, never)) return { box, shape };
  }
  const slim = shapes[shapes.length - 1];
  const edge = placeCard(slim, view, target, avoid, never, true);
  // An edge is the calmest place for it, unless what it points at lies there.
  return { box: covers(edge, target, []) ? placeCard(slim, view, target, avoid, never) : edge, shape: shapes.length - 1 };
};

export type Side = 'top' | 'bottom' | 'left' | 'right';

/** The edge of the card that faces the target, and how far along it the arrow sits. Null when they touch. */
export const arrowOf = (card: Box, target: Box): { side: Side; at: number } | null => {
  const gaps: [Side, number][] = [
    ['top', card.top - target.top - target.height], ['bottom', target.top - card.top - card.height],
    ['left', card.left - target.left - target.width], ['right', target.left - card.left - card.width],
  ];
  const [side, gap] = gaps.reduce((best, next) => (next[1] > best[1] ? next : best));
  if (gap < 4) return null;
  const [x, y] = centre(target);
  const upright = side === 'top' || side === 'bottom';
  return { side, at: upright ? clamp(x - card.left, 18, card.width - 18) : clamp(y - card.top, 18, card.height - 18) };
};

const n = (value: number): string => value.toFixed(1);

/** The whole screen with a round-cornered window for each box, as one path with the even-odd rule. */
export const dimPath = (view: { width: number; height: number }, holes: readonly Box[], round = 10): string =>
  `M0 0H${n(view.width)}V${n(view.height)}H0Z${holes.map(({ left, top, width, height }) => {
    const r = Math.min(round, width / 2, height / 2);
    return `M${n(left + r)} ${n(top)}h${n(width - 2 * r)}a${n(r)} ${n(r)} 0 0 1 ${n(r)} ${n(r)}v${n(height - 2 * r)}a${n(r)} ${n(r)} 0 0 1 ${n(-r)} ${n(r)}`
      + `h${n(2 * r - width)}a${n(r)} ${n(r)} 0 0 1 ${n(-r)} ${n(-r)}v${n(2 * r - height)}a${n(r)} ${n(r)} 0 0 1 ${n(r)} ${n(-r)}Z`;
  }).join('')}`;
