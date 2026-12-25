import type { Box } from './labelLayout';
import { CLOSE, LOW, TINY, countAt, nameBottom, nameRoom, nameTop, plateBox, pipAt, rowBox, signAt, unitsBox } from './labelLayout';
import type { Pick, ZoneSign } from './signs';
import { PLATES, pickSigns } from './signs';
import type { ResourceKey } from './sprites';

/** Puts what a zone has to say into its fixed places. Pure, so that a test can lay out whole boards. */

export type RowItem = Box & ({ sign: ZoneSign } | { resource: ResourceKey; amount: number | null });

export interface ZonePlan {
  /** The most a name may cover. */
  name: Box;
  plate: { sign: ZoneSign; box: Box } | null;
  sign: { sign: ZoneSign; x: number; y: number; radius: number } | null;
  count: { n: number; x: number; y: number; radius: number } | null;
  /** What does not concern the player, as dots, while the board is full. */
  pips: { sign: ZoneSign; x: number; y: number; radius: number }[];
  /** What is folded away at rest, one beside the other. */
  row: RowItem[];
  /** Resources at the foot, beside the garrison. */
  foot: { resource: ResourceKey; x: number; y: number; size: number }[];
  /** Null where there is no room for them. */
  units: { box: Box; most: number } | null;
}

export interface PlanInput {
  signs: ZoneSign[];
  /** Radius of a hex and lines of the name. */
  r: number;
  lines: number;
  /** Selected, next to the selection or pointed at. */
  full: boolean;
  /** The board is full: what does not concern the player steps back. */
  busy?: boolean;
  /** The player could take it: what it is worth matters. */
  open: boolean;
  /** The player's own or open, so its riches are on show. */
  worth: boolean;
  /** Richest first. */
  resources: { key: ResourceKey; amount: number }[];
  /** The width of a plate of this height. */
  measure: (sign: ZoneSign, height: number, short: boolean) => number;
}

export const isShort = (r: number): boolean => r < LOW;

const GAP = 2;

export const planZone = ({ signs, r, lines, full: asked, busy = false, open, worth, resources, measure }: PlanInput): ZonePlan => {
  const short = isShort(r);
  const tiny = r < TINY;
  const close = r >= CLOSE;
  const full = (asked || close) && !tiny;
  const picked: Pick = pickSigns(signs, { tiny, full, open, quiet: busy });
  let { plate } = picked;
  const { sign, rest } = picked;
  let { folded } = picked;
  const at = plateBox(r);
  const big = sign?.kind === 'project';
  const row: RowItem[] = [];

  const news = (s: ZoneSign): boolean => s.kind !== 'garrison' && s.kind !== 'choke';
  // Units give their place to the row only where there is something to tell that is not told already.
  if (full && (!short || folded > 0)) {
    const { h } = rowBox(r, lines, 0, { sign: false, count: false });
    type Item = { w: number; item: { sign: ZoneSign } | { resource: ResourceKey; amount: number | null } };
    const items: Item[] = rest.filter(s => !short || news(s))
      .map(s => ({ w: PLATES.includes(s.kind) ? measure(s, h, short) : h, item: { sign: s } }));
    if (!short && plate && plate.kind !== 'garrison')
      items.push(...resources.map(({ key, amount }) => ({ w: h * (close ? 1.75 : 1), item: { resource: key, amount: close ? amount : null } })));
    /** Fills the rows from the top. What fits in none of them stays a number. */
    const pack = (rows: number, count: boolean): { row: RowItem[]; left: Item[] } => {
      const left = [...items];
      const out: RowItem[] = [];
      for (let nth = rows - 1; nth >= 0; nth--) {
        const box = rowBox(r, lines, nth, { sign: sign !== null, count, big });
        const here: Item[] = [];
        let used = -GAP;
        while (left.length > 0 && used + GAP + left[0].w <= box.w) {
          used += GAP + left[0].w;
          here.push(left.shift()!);
        }
        let x = box.x - used / 2;
        here.forEach(({ w, item }) => {
          out.push({ x: x + w / 2, y: box.y, w, h: box.h, ...item });
          x += w + GAP;
        });
      }
      return { row: out, left };
    };
    const tries = [pack(1, false), ...(short ? [] : [pack(2, false)])];
    const all = tries.find(t => !t.left.some(i => 'sign' in i.item && news(i.item.sign))) ?? pack(short ? 1 : 2, true);
    row.push(...all.row);
    folded = all.left.filter(i => 'sign' in i.item && news(i.item.sign)).length;
  }

  // The garrison shares the foot with what the ground is worth.
  const foot: ZonePlan['foot'] = [];
  let plateAt: Box = at;
  const calm = !plate || plate.kind === 'garrison';
  if (calm && !short && (worth || full)) {
    const size = at.h * 1.02;
    const step = size + (close ? size * 0.75 : 3);
    const gap = Math.max(3, size * 0.2);
    const wide = plate ? Math.min(at.w, measure(plate, at.h, short)) : 0;
    const n = Math.max(0, Math.min(resources.length, full ? 5 : plate ? 2 : 3, Math.floor((at.w - r * 0.07 - wide - (wide ? gap : 0) + 3) / step)));
    let x = -(wide + (wide && n ? gap : 0) + (n ? n * step - 3 : 0)) / 2;
    if (wide) {
      plateAt = { ...at, x: x + wide / 2, w: wide };
      x += wide + gap;
    }
    resources.slice(0, n).forEach(({ key }) => {
      foot.push({ resource: key, x: x + size / 2, y: at.y, size });
      x += step;
    });
  }

  if (tiny && plate?.kind === 'garrison' && !worth) plate = null;
  // Dots that would run into the plate join the count.
  const pips = picked.pips.map((s, i) => ({ sign: s, ...pipAt(r, lines, i) }))
    .filter(p => p.y + p.radius < (plate ? at.y - at.h / 2 - 1 : r * 0.7));
  folded += picked.pips.length - pips.length;
  const count = folded > 0 && !tiny ? { n: folded, ...countAt(r, lines) } : null;
  const beside = sign !== null || count !== null || pips.length > 0;
  const hidden = tiny || (short && row.length > 0);
  return {
    name: { x: 0, y: (nameTop(r, lines) + nameBottom(r, lines)) / 2, w: nameRoom(r), h: nameBottom(r, lines) - nameTop(r, lines) },
    plate: plate && { sign: plate, box: plateAt },
    sign: sign && { sign, ...signAt(r, lines, big) },
    count, pips, row, foot,
    units: hidden ? null : { box: unitsBox(r, short ? 1 : lines, beside, row[0], big, count !== null), most: short ? 1 : beside && !close ? 2 : 3 },
  };
};
