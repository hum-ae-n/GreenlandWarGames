import { isBlocked } from '../../game/rules';
import { FACTION_VISUALS, factionColor } from '../../ui/factionVisuals';
import type { Camera } from './camera';
import { drawIceBadge } from './iceLook';
import { LINE, LOW, clockY, nameMiddle, nameSize, plateY, sharedEdge } from './labelLayout';
import type { MarkState } from './marks';
import { drawIntentMark, drawPrizeClock, drawProjectMark, drawSupportPlate } from './objectiveDraw';
import type { Scene, UnitGroup, ZoneView } from './scene';
import { drawSprite } from './sprites';
import type { ResourceKey } from './sprites';
import { SHOW_ALL } from './types';
import type { Shown } from './types';
import { TAU, clamp, mix } from './util';
import type { Vec } from './util';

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

const plate = (ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void => {
  ctx.beginPath();
  ctx.rect(x + 1, y, w - 2, h);
  ctx.rect(x, y + 1, w, h - 2);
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

/** Owner code and garrison size, or a question mark in the fog. Returns its width. */
const drawGarrison = (ctx: CanvasRenderingContext2D, v: ZoneView, x: number, y: number, size: number): number => {
  if (!v.owner) return 0;
  const color = factionColor(v.owner);
  const text = `${FACTION_VISUALS[v.owner].code} ${v.visible ? v.garrison : '?'}`;
  ctx.font = `800 ${size}px ${FONT}`;
  const w = ctx.measureText(text).width + size * 1.75;
  const h = Math.round(size * 1.5);
  plate(ctx, x, y - h / 2, w, h);
  ctx.fillStyle = mix(color, '#050d18', 0.72);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.fillRect(x, y + h / 2 - 2, w, 2);
  drawSprite(ctx, 'shield', color, x + size * 0.75, y - 0.5, size * 1.05);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(text, x + size * 1.45, y + 0.5);
  return w;
};

const garrisonWidth = (ctx: CanvasRenderingContext2D, v: ZoneView, size: number): number => {
  if (!v.owner) return 0;
  ctx.font = `800 ${size}px ${FONT}`;
  return ctx.measureText(`${FACTION_VISUALS[v.owner].code} ${v.visible ? v.garrison : '?'}`).width + size * 1.75;
};

/** A round marker on the rim of a zone. */
const drawBadge = (ctx: CanvasRenderingContext2D, name: 'storm' | 'strike', color: string, x: number, y: number, radius: number): void => {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, TAU);
  ctx.fillStyle = 'rgba(4,10,20,0.94)';
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1.5, radius * 0.14);
  ctx.stroke();
  drawSprite(ctx, name, undefined, x, y, radius * 1.4);
};

/** Zones on a small map have no room for more than a name, a unit and the garrison. */
const ICON_FROM = 58;

/** Shrinks until the longest line fits the hex at that height. */
const drawName = (ctx: CanvasRenderingContext2D, { zone, owner }: ZoneView, at: Vec, r: number): void => {
  const low = r < LOW;
  const names = NAMES[zone.id];
  const lines = low ? [names?.short ?? splitName(zone.name)[0]] : (names?.lines ?? splitName(zone.name));
  let size = nameSize(r);
  const room = r * (low ? 1.66 : 1.46);
  const face = (s: number) => `700 ${s}px ${FONT}`;
  ctx.font = face(size);
  const widest = Math.max(...lines.map(l => ctx.measureText(l).width));
  if (widest > room) size *= room / widest;
  ctx.font = face(size);
  ctx.textAlign = 'center';
  const mid = at.y + nameMiddle(r);
  lines.forEach((l, i) => {
    const y = mid + (i - (lines.length - 1) / 2) * size * LINE;
    outlined(ctx, l, at.x, y, owner ? '#ffffff' : '#e3f3fb', Math.max(2.5, size * 0.28));
  });
};

/** Lines of a zone's name on a map of this size. */
const nameLines = (zoneId: string, name: string, r: number): number =>
  (r < LOW ? 1 : (NAMES[zoneId]?.lines ?? splitName(name)).length);

/** What stands on the upper rim of a zone. */
const drawBadges = (ctx: CanvasRenderingContext2D, v: ZoneView, at: Vec, r: number, attacked: boolean, prize: boolean, breakers: number): void => {
  // On a small map the icebreakers a frozen zone asks for stand on top. Nobody can take a toll there anyway.
  const iceOnTop = breakers > 0 && r < LOW && !prize;
  if (breakers > 0) {
    const flake = (x: number, y: number, size: number): void => drawSprite(ctx, 'flake', undefined, x, y, size);
    if (iceOnTop) drawIceBadge(ctx, breakers, at.x, at.y - r * 0.8, r, flake);
    else drawIceBadge(ctx, breakers, at.x - r * 0.58, at.y + r * 0.36, r, flake);
  }
  // The clock of a contested objective takes the place of the chokepoint sign.
  if (v.zone.type === 'chokepoint' && !prize && !iceOnTop) drawSprite(ctx, 'choke', undefined, at.x, at.y - r * 0.76, clamp(r * 0.17, 9, 24));
  // Upper corners: weather on the right, an announced attack on the left.
  if (v.blocked) drawBadge(ctx, 'storm', '#cfe6f2', at.x + r * 0.44, at.y - r * 0.7, clamp(r * 0.21, 10, 28));
  if (attacked) drawBadge(ctx, 'strike', '#ff564a', at.x - r * 0.44, at.y - r * 0.7, clamp(r * 0.21, 10, 28));
};

const drawZone = (ctx: CanvasRenderingContext2D, v: ZoneView, at: Vec, r: number, asked: boolean, attacked: boolean, prize: boolean, courted: boolean, breakers: number, show: Shown): void => {
  const { zone } = v;
  const low = r < 50;
  const high = r > 105;

  if (show.marks) drawBadges(ctx, v, at, r, attacked, prize, breakers);
  if (show.names) drawName(ctx, v, at, r);
  if (!show.marks) return;

  // Units. In the fog there is nothing to see, and nothing to say so on every zone.
  const groups = v.groups;
  if (groups.length > 0 && v.visible) {
    const y = at.y + r * 0.06;
    const max = low ? 1 : groups.length > 3 ? 3 : groups.length;
    const w = low ? 23 : clamp(r * (max === 3 ? 0.46 : 0.54), 24, 84);
    groups.slice(0, max).forEach((g, i) => {
      drawUnit(ctx, g, at.x + (i - (max - 1) / 2) * w * 1.13, y, w);
    });
    if (groups.length > max) {
      ctx.font = `800 ${clamp(r * 0.13, 8, 14)}px ${FONT}`;
      ctx.textAlign = 'left';
      outlined(ctx, `+${groups.length - max}`, at.x + (max / 2) * w * 1.13 - 1, y + 1, '#ffffff');
    }
  }

  // Bottom row: garrison badge, then the richest resources.
  const y = at.y + r * (low ? 0.56 : 0.58);
  const bs = low ? 8 : clamp(r * 0.13, 8.5, 15);
  // The garrison of a zone in the fog is only a question mark, so it waits until someone asks.
  const pill = v.visible || asked;
  if (low) {
    // The plate of a campaign takes this place on a small map.
    if (pill && !courted) drawGarrison(ctx, v, at.x - garrisonWidth(ctx, v, bs) / 2, y, bs);
    return;
  }
  const icon = clamp(r * 0.25, 15, 36);
  const step = icon + (high ? bs * 1.25 : r * 0.06);
  const gw = pill ? garrisonWidth(ctx, v, bs) : 0;
  // As many as fit into the narrow foot of the hex, richest first.
  const fit = Math.floor((r * 1.3 - gw) / step);
  const rich = r < ICON_FROM ? [] : RESOURCES.filter(k => zone.resources[k] >= (high ? 1 : 5))
    .sort((a, b) => zone.resources[b] - zone.resources[a])
    .slice(0, clamp(fit, 0, pill && v.owner ? 2 : 3));
  const gap = gw > 0 && rich.length > 0 ? r * 0.06 : 0;
  let x = at.x - (gw + gap + rich.length * step - (high ? 0 : r * 0.06)) / 2;
  if (pill) x += drawGarrison(ctx, v, x, y, bs) + gap;
  rich.forEach(k => {
    drawSprite(ctx, k, undefined, x + icon / 2, y, icon);
    if (high) {
      ctx.font = `700 ${bs}px ${FONT}`;
      ctx.textAlign = 'left';
      outlined(ctx, String(zone.resources[k]), x + icon, y + 0.5, '#ffffff');
    }
    x += step;
  });
};

/** Names, units and icons, in screen pixels so that they stay crisp and readable at every zoom. */
export const drawLabels = (ctx: CanvasRenderingContext2D, scene: Scene, cam: Camera, dpr: number, marks: MarkState, show: Shown = SHOW_ALL): void => {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.textBaseline = 'middle';
  const r = 100 * cam.z;
  scene.views().forEach(v => {
    const at = cam.toScreen(v.geo.c);
    if (at.x < -r || at.y < -r || at.x > cam.w + r || at.y > cam.h + r) return;
    const ice = scene.iceIn(v.geo.id);
    drawZone(ctx, v, { x: Math.round(at.x), y: Math.round(at.y) }, r,
      v.geo.id === marks.hovered || v.geo.id === marks.selected,
      marks.threatened.some(m => m.zoneId === v.geo.id && m.level === 'danger'),
      marks.flashpoints.some(m => m.zoneId === v.geo.id),
      marks.supports.some(m => m.zoneId === v.geo.id), ice?.kind === 'shut' ? ice.needed : 0, show);
  });
  drawObjectives(ctx, scene, cam, r, marks);
};

/** Where up to three intents stand on the left side of a zone, in hex radii. A small map keeps them clear of the name. */
const INTENT_SPOTS: [number, number][] = [[-0.79, -0.08], [-0.62, 0.42], [-0.86, -0.42]];
const INTENT_SPOTS_LOW: [number, number][] = [[-0.8, 0.22], [-0.5, 0.78], [-0.7, -0.62]];

/** Above every zone, because these stand on the borders. */
const drawObjectives = (ctx: CanvasRenderingContext2D, scene: Scene, cam: Camera, r: number, marks: MarkState): void => {
  const at = (zoneId: string): Vec | null => {
    const geo = scene.board.get(zoneId);
    return geo ? cam.toScreen(geo.c) : null;
  };
  marks.projects.forEach((m, i) => {
    const p = at(m.zoneId);
    if (!p) return;
    const nth = marks.projects.slice(0, i).filter(x => x.zoneId === m.zoneId).length;
    drawProjectMark(ctx, m, p.x + r * ((r < 50 ? 0.56 : 0.7) - nth * 0.52), p.y + r * (r < 50 ? 0.16 : 0.06), r);
  });
  const spots = r < 50 ? INTENT_SPOTS_LOW : INTENT_SPOTS;
  // An attack that is announced already has crossed swords of its own.
  const intents = marks.intents.filter(m =>
    m.kind !== 'strike' || !m.exact || !marks.threatened.some(t => t.zoneId === m.zoneId && t.by === m.by && t.level === 'danger'));
  intents.forEach((m, i) => {
    const p = at(m.zoneId);
    const spot = spots[intents.slice(0, i).filter(x => x.zoneId === m.zoneId).length];
    if (p && spot) drawIntentMark(ctx, m, p.x + spot[0] * r, p.y + spot[1] * r, r);
  });
  /** The zone below on the map, whose upper edge is this zone's lower one. */
  const below = (zoneId: string): string | null => scene.board.get(zoneId)?.across[1] ?? null;
  const stormy = (zoneId: string): boolean => isBlocked(scene.state, zoneId);
  const contested = (zoneId: string | null): boolean => marks.flashpoints.some(f => f.zoneId === zoneId);
  marks.supports.forEach((m, i) => {
    if (marks.supports.findIndex(x => x.zoneId === m.zoneId) !== i) return;
    const p = at(m.zoneId);
    const under = below(m.zoneId);
    const aside = under && contested(under) ? sharedEdge(r, stormy(under)).plate : 0;
    if (p) drawSupportPlate(ctx, marks.supports.filter(x => x.zoneId === m.zoneId), Math.round(p.x + aside), Math.round(p.y + plateY(r)), r);
  });
  marks.flashpoints.forEach(m => {
    const p = at(m.zoneId);
    const shared = marks.supports.some(s => below(s.zoneId) === m.zoneId);
    const aside = shared ? sharedEdge(r, stormy(m.zoneId)).clock : stormy(m.zoneId) ? -r * 0.34 : 0;
    const lines = nameLines(m.zoneId, scene.state.zones[m.zoneId].name, r);
    if (p) drawPrizeClock(ctx, m, Math.round(p.x + aside), Math.round(p.y + clockY(r, lines)), r);
  });
};
