import type { Camera } from './camera';
import { factionColor } from '../../ui/factionVisuals';
import { CLOSE, LINE, LOW, nameMiddle, nameRoom, nameSize } from './labelLayout';
import type { MarkState } from './marks';
import type { Scene, UnitGroup, ZoneView } from './scene';
import { drawCount, drawDisc, drawPlate, plateWidth } from './signDraw';
import { PLATES, signsOf } from './signs';
import type { ZoneSign } from './signs';
import { drawSprite } from './sprites';
import type { ResourceKey } from './sprites';
import { SHOW_ALL } from './types';
import type { Shown } from './types';
import { clamp } from './util';
import { isShort, planZone } from './zonePlan';
import type { PlanInput, ZonePlan } from './zonePlan';

/** Two-line names, and a short form for small screens. */
const NAMES: Record<string, { lines: string[]; short: string }> = {
  north_pole: { lines: ['North Pole'], short: 'Pole' },
  lomonosov_ridge: { lines: ['Lomonosov', 'Ridge'], short: 'Lomonosov' },
  murmansk: { lines: ['Murmansk', 'Coast'], short: 'Murmansk' },
  kara: { lines: ['Kara Sea'], short: 'Kara' },
  laptev: { lines: ['Laptev Sea'], short: 'Laptev' },
  east_siberian: { lines: ['East Siberian', 'Sea'], short: 'E. Siberia' },
  chukchi_ru: { lines: ['Chukchi Sea', '(RU)'], short: 'Chukchi' },
  nsr_west: { lines: ['Northern Sea', 'Route West'], short: 'NSR West' },
  nsr_east: { lines: ['Northern Sea', 'Route East'], short: 'NSR East' },
  alaska: { lines: ['Alaska', 'Coast'], short: 'Alaska' },
  beaufort_us: { lines: ['Beaufort Sea', '(US)'], short: 'Beaufort' },
  bering_us: { lines: ['Bering Strait', '(US)'], short: 'Bering' },
  beaufort_ca: { lines: ['Beaufort Sea', '(CA)'], short: 'Beaufort' },
  canadian_archipelago: { lines: ['Canadian Arctic', 'Archipelago'], short: 'Archipel.' },
  nwp_west: { lines: ['Northwest', 'Passage West'], short: 'NWP West' },
  nwp_east: { lines: ['Northwest', 'Passage East'], short: 'NWP East' },
  greenland_north: { lines: ['North', 'Greenland'], short: 'N. Green.' },
  greenland_south: { lines: ['South', 'Greenland'], short: 'S. Green.' },
  greenland_east: { lines: ['East Greenland', 'Sea'], short: 'E. Green.' },
  svalbard: { lines: ['Svalbard'], short: 'Svalbard' },
  barents_no: { lines: ['Barents Sea', '(NO)'], short: 'Barents' },
  norwegian_sea: { lines: ['Norwegian', 'Sea'], short: 'Norw. Sea' },
  giuk_gap: { lines: ['GIUK Gap'], short: 'GIUK' },
  fram_strait: { lines: ['Fram Strait'], short: 'Fram' },
  high_arctic_west: { lines: ['High Arctic', 'West'], short: 'Arctic W.' },
  high_arctic_east: { lines: ['High Arctic', 'East'], short: 'Arctic E.' },
};

/** Splits an unknown name into two even lines at a space. */
const splitName = (name: string): string[] => {
  const words = name.split(' ');
  let best = [name];
  let width = name.length;
  for (let i = 1; i < words.length; i++) {
    const pair = [words.slice(0, i).join(' '), words.slice(i).join(' ')];
    const w = Math.max(pair[0].length, pair[1].length);
    if (w < width) {
      width = w;
      best = pair;
    }
  }
  return best;
};

const FONT = "system-ui, 'Segoe UI', Roboto, sans-serif";
const RESOURCES: ResourceKey[] = ['oil', 'gas', 'minerals', 'fish', 'shipping'];

export const outlined = (
  ctx: CanvasRenderingContext2D, text: string, x: number, y: number, fill: string, halo = 3,
): void => {
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(3,9,18,0.86)';
  ctx.lineWidth = halo;
  ctx.strokeText(text, x, y);
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y);
};

/** Unit marker: sprite, count and a strength bar. */
const drawUnit = (ctx: CanvasRenderingContext2D, g: UnitGroup, x: number, y: number, w: number): void => {
  const color = factionColor(g.owner);
  drawSprite(ctx, g.type, color, x, y, w);
  const bw = w * 0.72;
  const by = y + w * 0.4;
  const bh = Math.max(3, w * 0.1);
  ctx.fillStyle = 'rgba(3,9,18,0.9)';
  ctx.fillRect(x - bw / 2 - 1, by - 1, bw + 2, bh + 2);
  ctx.fillStyle = g.strength > 60 ? '#5bd68a' : g.strength > 30 ? '#ffc93c' : '#ff6b61';
  ctx.fillRect(x - bw / 2, by, bw * clamp(g.strength / 100, 0.04, 1), bh);
  if (g.count > 1) {
    ctx.font = `800 ${clamp(w * 0.36, 9, 16)}px ${FONT}`;
    ctx.textAlign = 'left';
    outlined(ctx, `×${g.count}`, x + w * 0.24, y - w * 0.27, '#ffffff');
  }
};

/** Shrinks until the longest line fits the hex at that height. */
const drawName = (ctx: CanvasRenderingContext2D, { zone, owner }: ZoneView, r: number): void => {
  const low = r < LOW;
  const names = NAMES[zone.id];
  const lines = low ? [names?.short ?? splitName(zone.name)[0]] : (names?.lines ?? splitName(zone.name));
  let size = nameSize(r);
  const room = nameRoom(r) - 3;
  const face = (s: number) => `700 ${s}px ${FONT}`;
  ctx.font = face(size);
  const widest = Math.max(...lines.map(l => ctx.measureText(l).width));
  if (widest > room) size *= room / widest;
  ctx.font = face(size);
  ctx.textAlign = 'center';
  lines.forEach((l, i) => {
    const y = nameMiddle(r) + (i - (lines.length - 1) / 2) * size * LINE;
    outlined(ctx, l, 0, y, owner ? '#ffffff' : '#e3f3fb', Math.max(2.5, size * 0.28));
  });
};

/** Lines of a zone's name on a map of this size. */
export const nameLines = (zoneId: string, name: string, r: number): number =>
  (r < LOW ? 1 : (NAMES[zoneId]?.lines ?? splitName(name)).length);

/** What a zone has under the ground and on the water, richest first. Traces count only from close by. */
export const richesOf = (view: ZoneView, r: number): { key: ResourceKey; amount: number }[] =>
  RESOURCES.map(key => ({ key, amount: view.zone.resources[key] }))
    .filter(({ amount }) => amount >= (r >= CLOSE ? 1 : 5))
    .sort((a, b) => b.amount - a.amount);

export interface Around {
  marks: MarkState;
  /** Zones that show all they have: the selected one, its neighbours and the one under the pointer. */
  full: ReadonlySet<string>;
}

export const aroundOf = (scene: Scene, marks: MarkState): Around => ({
  marks,
  full: new Set([marks.selected, marks.hovered, ...(scene.board.get(marks.selected)?.across ?? [])].filter((id): id is string => !!id)),
});

/** The signs of a zone as the scene shows it, and how they are placed. */
export const planView = (scene: Scene, v: ZoneView, { marks, full }: Around, r: number, measure: PlanInput['measure']): ZonePlan => {
  const { id } = v.geo;
  const me = scene.state.playerFaction;
  const signs = signsOf({
    id, owner: v.owner, garrison: v.garrison, visible: v.visible, blocked: v.blocked, choke: v.zone.type === 'chokepoint', ice: scene.iceIn(id),
  }, marks, me, scene.state.turn);
  const open = !v.owner || marks.claimable.includes(id) || marks.targets.includes(id);
  return planZone({
    signs, r, lines: nameLines(id, v.zone.name, r), full: full.has(id), open, worth: open || v.owner === me, resources: richesOf(v, r), measure,
  });
};

const drawUnits = (ctx: CanvasRenderingContext2D, groups: UnitGroup[], { box, most }: NonNullable<ZonePlan['units']>, r: number): void => {
  const shown = groups.slice(0, most);
  const wanted = r < LOW ? 23 : clamp(r * (shown.length === 3 ? 0.46 : 0.52), 24, 84);
  // The numbers beside the last one need a little room as well.
  const beside = groups.length > most ? 0.5 : shown.some(g => g.count > 1) ? 0.24 : 0.04;
  const w = Math.min(wanted, box.w / (shown.length * 1.1 + beside), box.h / 0.92);
  if (w < 13) return;
  const y = Math.round(box.y - w * 0.05);
  const mid = box.x - (groups.length > most ? w * 0.22 : 0);
  shown.forEach((g, i) => drawUnit(ctx, g, mid + (i - (shown.length - 1) / 2) * w * 1.1, y, w));
  if (groups.length <= most) return;
  const more = groups.slice(most).reduce((sum, g) => sum + g.count, 0);
  ctx.font = `800 ${clamp(r * 0.13, 8, 14)}px ${FONT}`;
  ctx.textAlign = 'left';
  outlined(ctx, `+${more}`, mid + (shown.length / 2) * w * 1.1 - w * 0.12, y + w * 0.12, '#ffffff');
};

/** One zone, with its middle at 0, 0. */
const drawZone = (ctx: CanvasRenderingContext2D, v: ZoneView, r: number, plan: ZonePlan, show: Shown): void => {
  if (show.names) drawName(ctx, v, r);
  if (!show.marks) return;
  const short = isShort(r);
  // In the fog there is nothing to see, and nothing to say so on every zone.
  if (plan.units && v.visible && v.groups.length > 0) drawUnits(ctx, v.groups, plan.units, r);
  const icon = (key: ResourceKey, x: number, y: number, size: number, amount: number | null): void => {
    drawSprite(ctx, key, undefined, x, y, size);
    if (amount === null) return;
    ctx.font = `700 ${size * 0.62}px ${FONT}`;
    ctx.textAlign = 'left';
    outlined(ctx, String(amount), x + size * 0.52, y + 0.5, '#ffffff');
  };
  plan.foot.forEach(f => icon(f.resource, f.x, f.y, f.size, r >= CLOSE ? v.zone.resources[f.resource] : null));
  if (plan.plate) drawPlate(ctx, plan.plate.sign, plan.plate.box, short);
  plan.row.forEach(item => {
    const { y, h } = item;
    if ('resource' in item) icon(item.resource, item.x - (item.amount === null ? 0 : item.w * 0.2), y, h * 0.94, item.amount);
    else if (isPlate(item.sign)) drawPlate(ctx, item.sign, item, short);
    else drawDisc(ctx, item.sign, item.x, y, h / 2);
  });
  if (plan.sign) drawDisc(ctx, plan.sign.sign, plan.sign.x, plan.sign.y, plan.sign.radius);
  if (plan.count) drawCount(ctx, plan.count.n, plan.count.x, plan.count.y, plan.count.radius);
};

const isPlate = (s: ZoneSign): boolean => PLATES.includes(s.kind);

/**
 * Names, units and signs, in screen pixels so that they stay crisp and readable at every zoom. `moving`: the camera is on
 * its way, so they follow it to the fraction of a pixel. At rest whole pixels keep the letters sharp.
 */
export const drawLabels = (
  ctx: CanvasRenderingContext2D, scene: Scene, cam: Camera, dpr: number, marks: MarkState, show: Shown = SHOW_ALL, moving = false,
): void => {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.textBaseline = 'middle';
  const r = 100 * cam.z;
  const around = aroundOf(scene, marks);
  const measure: PlanInput['measure'] = (s, h, short) => plateWidth(ctx, s, h, short);
  scene.views().forEach(v => {
    const at = cam.toScreen(v.geo.c);
    if (at.x < -r || at.y < -r || at.x > cam.w + r || at.y > cam.h + r) return;
    const { x, y } = moving ? at : { x: Math.round(at.x), y: Math.round(at.y) };
    ctx.setTransform(dpr, 0, 0, dpr, x * dpr, y * dpr);
    drawZone(ctx, v, r, planView(scene, v, around, r, measure), show);
  });
};
