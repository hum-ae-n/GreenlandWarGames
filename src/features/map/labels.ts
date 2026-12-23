import { FACTION_VISUALS, factionColor } from '../../ui/factionVisuals';
import type { Camera } from './camera';
import type { Scene, UnitGroup, ZoneView } from './scene';
import { drawSprite } from './sprites';
import type { ResourceKey } from './sprites';
import { clamp, mix } from './util';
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

const pill = (ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void => {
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
  pill(ctx, x, y - h / 2, w, h);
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

const drawZone = (ctx: CanvasRenderingContext2D, v: ZoneView, at: Vec, r: number): void => {
  const { zone } = v;
  const low = r < 50;
  const high = r > 105;
  const names = NAMES[zone.id];

  if (zone.type === 'chokepoint') drawSprite(ctx, 'choke', undefined, at.x, at.y - r * 0.76, clamp(r * 0.17, 9, 24));

  // Name: shrinks until the longest line fits the hex at that height.
  const lines = low ? [names?.short ?? splitName(zone.name)[0]] : (names?.lines ?? splitName(zone.name));
  let size = low ? clamp(r * 0.29, 8.5, 11) : clamp(r * 0.158, 9.5, 19);
  const room = r * (low ? 1.66 : 1.46);
  const face = (s: number) => `700 ${s}px ${FONT}`;
  ctx.font = face(size);
  const widest = Math.max(...lines.map(l => ctx.measureText(l).width));
  if (widest > room) size *= room / widest;
  ctx.font = face(size);
  ctx.textAlign = 'center';
  const mid = at.y - r * (low ? 0.38 : 0.44);
  lines.forEach((l, i) => {
    const y = mid + (i - (lines.length - 1) / 2) * size * 1.12;
    outlined(ctx, l, at.x, y, v.owner ? '#ffffff' : '#e3f3fb', Math.max(2.5, size * 0.28));
  });

  // Units, or an unknown contact when the zone is in the fog. Submerged rivals never show their type.
  const groups = v.groups;
  if (groups.length > 0) {
    const y = at.y + r * 0.06;
    if (!v.visible) {
      drawSprite(ctx, 'contact', '#9db4c8', at.x, y, clamp(r * 0.32, 15, 50));
    } else {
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
  }

  // Bottom row: garrison badge, then the richest resources.
  const y = at.y + r * (low ? 0.56 : 0.58);
  const bs = low ? 8 : clamp(r * 0.13, 8.5, 15);
  if (low) {
    const w = garrisonWidth(ctx, v, bs);
    drawGarrison(ctx, v, at.x - w / 2, y, bs);
    return;
  }
  const rich = RESOURCES.filter(k => zone.resources[k] >= (high ? 1 : 5))
    .sort((a, b) => zone.resources[b] - zone.resources[a])
    .slice(0, v.owner ? 2 : 3);
  const icon = clamp(r * 0.165, 10, 24);
  const step = icon + (high ? bs * 1.25 : r * 0.05);
  const gw = garrisonWidth(ctx, v, bs);
  const gap = gw > 0 && rich.length > 0 ? r * 0.08 : 0;
  let x = at.x - (gw + gap + rich.length * step - (high ? 0 : r * 0.05)) / 2;
  x += drawGarrison(ctx, v, x, y, bs) + gap;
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
export const drawLabels = (ctx: CanvasRenderingContext2D, scene: Scene, cam: Camera, dpr: number): void => {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.textBaseline = 'middle';
  const r = 100 * cam.z;
  scene.views().forEach(v => {
    const at = cam.toScreen(v.geo.c);
    if (at.x < -r || at.y < -r || at.x > cam.w + r || at.y > cam.h + r) return;
    drawZone(ctx, v, { x: Math.round(at.x), y: Math.round(at.y) }, r);
  });
};
