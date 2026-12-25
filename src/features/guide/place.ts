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
const GAP = 14;

const clamp = (value: number, max: number): number => Math.max(EDGE, Math.min(value, max));

const centre = ({ left, top, width, height }: Box): [number, number] => [left + width / 2, top + height / 2];

/** True when the box lies on any of the others. */
export const covers = (box: Box, others: readonly (Box | null)[]): boolean =>
  others.some(other => other !== null && overlap(box, other) > 0);

/** The free spot with the least in its way. `avoid` lists controls that should stay in reach as well, and `never` what must not be covered. */
export const placeCard = (
  card: { width: number; height: number }, view: { width: number; height: number }, target: Box | null, avoid: Box[], never: Box[] = [],
): Box => {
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
  never.forEach(({ top, height }) => [0, right / 2, right].forEach(left => spots.push([left, top - card.height - EDGE / 2], [left, top + height + EDGE / 2])));
  // A coarse grid finds a place even on a screen that is nearly full.
  for (let i = 0; i <= 4; i++) for (let j = 0; j <= 8; j++) spots.push([(right * i) / 4, (bottom * j) / 8]);

  const [aimX, aimY] = target ? centre(target) : [view.width / 2, view.height];
  let best: { box: Box; cost: number } | null = null;
  for (const [x, y] of spots) {
    const box = { left: clamp(x, right), top: clamp(y, bottom), width: card.width, height: card.height };
    const [cx, cy] = centre(box);
    const cost = (target ? overlap(box, target) * 1000 : 0)
      + never.reduce((sum, other) => sum + overlap(box, other), 0) * 3000
      + avoid.reduce((sum, other) => sum + overlap(box, other), 0) * 20
      + Math.hypot(cx - aimX, cy - aimY);
    if (!best || cost < best.cost) best = { box, cost };
  }
  return best!.box;
};
