import type { Box } from './labelLayout';
import {
  CLOSE, LOW, TINY, barBox, calmBox, calmEdge, calmFootBox, calmPlateBox, calmSignAt, countAt, nameBottom, nameRoom, nameTop, plateBox, pipAt, rowBox, shareBox, signAt, unitsBox,
} from './labelLayout';
import type { Pick, ZoneSign } from './signs';
import { PLATES, isMinor, pickCalm, pickSigns } from './signs';
import type { ResourceKey } from './sprites';

/** Puts what a zone has to say into its fixed places. Pure, so that a test can lay out whole boards. */

export type RowItem = Box & ({ sign: ZoneSign } | { resource: ResourceKey; amount: number | null });

export interface ZonePlan {
  /** The most a name may cover. */
  name: Box;
  /** `bar`: only a line in the colour of whoever campaigns, without letters. */
  plate: { sign: ZoneSign; box: Box; bar: boolean } | null;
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
  /** The large, useless building, standing on the lower edge of its box. */
  landmark: Box | null;
  /** One sign at most, and no numbers beside the units. */
  calm: boolean;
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
  /** An attack on it is being planned. */
  target?: boolean;
  /** Something large and useless stands here. */
  landmark?: boolean;
  /** Units are in sight. */
  manned?: boolean;
  /** Richest first. */
  resources: { key: ResourceKey; amount: number }[];
  /** The width of a plate of this height. */
  measure: (sign: ZoneSign, height: number, short: boolean) => number;
}

export const isShort = (r: number): boolean => r < LOW;

const GAP = 2;

const nameBox = (r: number, lines: number): Box =>
  ({ x: 0, y: (nameTop(r, lines) + nameBottom(r, lines)) / 2, w: nameRoom(r), h: nameBottom(r, lines) - nameTop(r, lines) });

/** The most a landmark covers, in hex radiuses. */
const LANDMARK_MOST = 0.86;

/** The board as a whole on a small screen: the name, one sign at the foot, a dot, and one marker for each power. */
const planCalm = ({ signs, r, landmark = false, manned = false, target = false }: PlanInput): ZonePlan => {
  const { sign, dot } = pickCalm(signs, target);
  const plate = sign && PLATES.includes(sign.kind) ? sign : null;
  const box = calmBox(r, !sign ? 'free' : plate ? 'plate' : 'sign', dot !== null, landmark);
  const plateAt = calmPlateBox(r, landmark);
  const signAt = calmSignAt(r, landmark);
  // It is worth points, so it is always there: beside the units, or beside the sign.
  const shared = box && landmark && !sign ? shareBox(box, manned, r * LANDMARK_MOST) : null;
  return {
    name: nameBox(r, 1), calm: true, count: null, row: [], foot: [],
    plate: plate && { sign: plate, box: plateAt, bar: false },
    sign: sign && !plate ? { sign, ...signAt } : null,
    pips: dot && box ? [{ sign: dot, ...pipAt(r, 1, 0) }] : [],
    landmark: shared?.landmark ?? (landmark && sign ? calmFootBox(r, plate ? plateAt : signAt) : null),
    units: box && { box: shared?.units ?? box, most: 2 },
  };
};

export const planZone = (input: PlanInput): ZonePlan => {
  const { signs, r, lines, full: asked, busy = false, open, worth, landmark = false, manned = false, resources, measure } = input;
  const short = isShort(r);
  if (short && (!asked || r < TINY)) return planCalm(input);
  const close = r >= CLOSE;
  const full = asked || close;
  const picked: Pick = pickSigns(signs, { full, open, quiet: busy });
  const { plate, sign, rest } = picked;
  let { folded } = picked;
  const at = plateBox(r);
  const big = sign?.kind === 'project';
  const row: RowItem[] = [];

  const news = (s: ZoneSign): boolean => s.kind !== 'garrison' && s.kind !== 'choke';
  // Units give their place to the row only where there is something to tell that is not told already.
  if (full && (!short || (folded > 0 && !landmark))) {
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

  // Dots that would run into the plate join the count.
  const pips = picked.pips.map((s, i) => ({ sign: s, ...pipAt(r, lines, i) }))
    .filter(p => p.y + p.radius < (plate ? at.y - at.h / 2 - 1 : r * 0.7));
  folded += picked.pips.length - pips.length;
  const count = folded > 0 ? { n: folded, ...countAt(r, lines) } : null;
  const beside = sign !== null || count !== null || pips.length > 0;
  const hidden = short && row.length > 0;
  const bar = plate !== null && !full && isMinor(plate);
  const middle = unitsBox(r, short ? 1 : lines, beside, row[0], big, count !== null);
  if (short) {
    // On a small map the names of the zones below reach further in.
    const left = Math.max(middle.x - middle.w / 2, -calmEdge(r));
    const right = Math.min(middle.x + middle.w / 2, calmEdge(r));
    Object.assign(middle, { x: (left + right) / 2, w: right - left });
  }
  const shared = landmark && !hidden ? shareBox(middle, manned, r * LANDMARK_MOST) : null;
  // Units stand high in their room, and a building must keep off the name.
  if (shared) shared.landmark.y = Math.max(shared.landmark.y, nameBottom(r, short ? 1 : lines) + 1 + shared.landmark.h / 2);
  return {
    name: nameBox(r, lines), calm: false,
    plate: plate && { sign: plate, box: bar ? barBox(r) : plateAt, bar },
    sign: sign && { sign, ...signAt(r, lines, big) },
    count, pips, row, foot,
    landmark: shared && shared.landmark,
    units: hidden ? null : { box: shared?.units ?? middle, most: short || (landmark && !close) ? 1 : beside && !close ? 2 : 3 },
  };
};
