import type { IntentKind } from '../../game/rivalMind';
import { factionColor } from '../../ui/factionVisuals';
import type { Box } from './labelLayout';
import { PRIZE_COLOR } from './objectiveDraw';
import { PLATES, plateText } from './signs';
import type { ZoneSign } from './signs';
import { drawSprite } from './sprites';
import type { SpriteName } from './sprites';
import { TAU, clamp, makeCanvas, mix } from './util';

/** The plates and the discs of a zone, in screen pixels. Each fills the box it is given and never more. */

const FONT = "system-ui, 'Segoe UI', Roboto, sans-serif";
const DARK = '#050d18';

export const INTENT_ICONS: Record<IntentKind, SpriteName> = {
  expand: 'flag', strike: 'strike', build: 'hammer', fortify: 'shield', court: 'talk',
  pressure: 'squeeze', invest: 'coin', project: 'crane', contest: 'cup', campaign: 'ballot', consolidate: 'hold',
};

/** What others do to each other is drawn quieter. */
const QUIET = 0.78;

const plateLook = (s: ZoneSign): { icon: SpriteName; color: string } => {
  switch (s.kind) {
    case 'vote':
    case 'campaign': return { icon: 'ballot', color: mix(factionColor(s.support.by), '#ffffff', 0.12) };
    case 'contest': return { icon: 'cup', color: s.prize.leader ? factionColor(s.prize.leader) : PRIZE_COLOR };
    case 'garrison': return { icon: 'shield', color: factionColor(s.owner) };
    default: return { icon: 'shield', color: '#8fb2cc' };
  }
};

/** The type size of a plate of this height. */
const typeOf = (h: number): number => h * 0.66;

export const plateWidth = (ctx: CanvasRenderingContext2D, s: ZoneSign, h: number, short: boolean): number => {
  const size = typeOf(h);
  ctx.font = `800 ${size}px ${FONT}`;
  return Math.ceil(ctx.measureText(plateText(s, short)).width + size * 1.85);
};

/** `box.w` is the most it may take. A longer text is set smaller. Returns the width it took. */
export const drawPlate = (ctx: CanvasRenderingContext2D, s: ZoneSign, box: Box, short: boolean): number => {
  const text = plateText(s, short);
  const { icon, color } = plateLook(s);
  const wanted = plateWidth(ctx, s, box.h, short);
  const squeeze = Math.min(1, box.w / wanted);
  const w = Math.min(box.w, wanted);
  const { h } = box;
  const size = typeOf(h) * squeeze;
  const x = Math.round(box.x - w / 2);
  const y = Math.round(box.y - h / 2);
  const mid = y + h / 2;
  // A vote that ends this turn is filled with the colour; everything else has it on the edge.
  const hot = s.kind === 'vote';
  const pill = s.kind === 'garrison';
  ctx.save();
  if (!s.mine && !hot) ctx.globalAlpha *= QUIET;
  if (!pill) {
    ctx.fillStyle = 'rgba(3,9,18,0.95)';
    ctx.fillRect(x, y, w, h);
  }
  const rim = pill ? 0 : 1;
  ctx.fillStyle = hot ? mix(color, '#ffffff', 0.18) : mix(color, DARK, pill ? 0.72 : 0.78);
  ctx.fillRect(x + rim, y + rim, w - rim * 2, h - rim * 2);
  if (s.kind === 'contest') {
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x + 1.75, y + 1.75, w - 3.5, h - 3.5);
  } else {
    // How far the campaign has come, or simply whose garrison it is.
    const share = s.kind === 'vote' || s.kind === 'campaign' ? clamp(s.support.support / 100, 0, 1) : 1;
    const line = Math.max(2, Math.round(h * 0.14));
    ctx.fillStyle = hot ? DARK : color;
    ctx.fillRect(x + rim, y + h - rim - line, (w - rim * 2) * share, line);
    // Whoever else campaigns here has a thin line of their own on top of it.
    if ('rival' in s && s.rival) {
      ctx.fillStyle = DARK;
      ctx.fillRect(x + rim, y + rim, w - rim * 2, line - 0.5);
      ctx.fillStyle = mix(factionColor(s.rival.by), '#ffffff', 0.12);
      ctx.fillRect(x + rim, y + rim, (w - rim * 2) * clamp(s.rival.support / 100, 0, 1), line - 0.5);
    }
  }
  drawSprite(ctx, icon, hot ? '#ffffff' : icon === 'cup' ? undefined : color, x + size * 0.86, mid - (pill ? 0.5 : 1), size * 1.12);
  ctx.font = `800 ${size}px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = hot ? '#04101c' : '#ffffff';
  ctx.fillText(text, x + size * 1.54, mid - (s.kind === 'contest' ? 0 : h * 0.03));
  ctx.restore();
  return w;
};

const disc = (ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, ring: string, fill = 'rgba(4,10,20,0.95)', dash?: number[]): void => {
  const w = Math.max(1.6, radius * 0.17);
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, TAU);
  ctx.fillStyle = 'rgba(3,9,18,0.9)';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x, y, radius - 0.6, 0, TAU);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x, y, radius - w / 2 - 0.6, 0, TAU);
  ctx.strokeStyle = ring;
  ctx.lineWidth = w;
  if (dash) ctx.setLineDash(dash);
  ctx.stroke();
  ctx.setLineDash([]);
};

const digit = (ctx: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, fill: string): void => {
  ctx.font = `900 ${size}px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y);
};

const flake = (ctx: CanvasRenderingContext2D, x: number, y: number, radius: number): void => {
  const arms = (): void => {
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + TAU / 12;
      const at = (k: number, turn: number): [number, number] => [x + Math.cos(a + turn) * radius * k, y + Math.sin(a + turn) * radius * k];
      ctx.moveTo(x, y);
      ctx.lineTo(...at(0.94, 0));
      ctx.moveTo(...at(0.94, 0.3));
      ctx.lineTo(...at(0.7, 0));
      ctx.lineTo(...at(0.94, -0.3));
    }
    ctx.stroke();
  };
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, TAU);
  ctx.fillStyle = 'rgba(8,38,62,0.94)';
  ctx.fill();
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#f4fcff';
  ctx.lineWidth = Math.max(1.2, radius * 0.13);
  arms();
  ctx.lineCap = 'butt';
  ctx.beginPath();
  ctx.arc(x, y, radius * 0.66, 0, TAU);
  ctx.fillStyle = '#f4fcff';
  ctx.fill();
};

/**
 * A grand project: the only sign with a ring in slices, one for each instalment. Paid slices are gold, the rest wait
 * in the dark. In the middle a tower in the builder's colour, with a star on it once it stands.
 */
const monument = (
  ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, color: string, paid: number, stages: number, finished: boolean,
): void => {
  const n = Math.max(1, stages);
  const dot = (r: number, fill: string): void => {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fillStyle = fill;
    ctx.fill();
  };
  // A light rim, then a dark one: it stands out on ice and on open water alike.
  dot(radius, finished ? PRIZE_COLOR : '#f4fcff');
  dot(radius - Math.max(1, radius * 0.08), '#030912');
  const width = Math.max(2.4, radius * 0.27);
  const mid = radius - Math.max(1.6, radius * 0.13) - width / 2;
  const gap = n > 1 ? Math.min(0.34, 1.8 / mid) : 0;
  ctx.lineWidth = width;
  for (let i = 0; i < n; i++) {
    const from = -TAU / 4 + (i / n) * TAU + gap / 2;
    ctx.beginPath();
    ctx.arc(x, y, mid, from, from + TAU / n - gap);
    ctx.strokeStyle = finished || i < paid ? PRIZE_COLOR : '#3f5a75';
    ctx.stroke();
  }
  const core = mid - width / 2 - Math.max(0.6, radius * 0.05);
  dot(core, mix(color, DARK, 0.3));
  // The tower: three floors, each narrower than the one under it.
  const u = core / 8;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x - 5 * u, y + 2 * u, 10 * u, 3 * u);
  ctx.fillRect(x - 3.5 * u, y - 1.5 * u, 7 * u, 2.7 * u);
  ctx.fillRect(x - 2 * u, y - 4.5 * u, 4 * u, 2.2 * u);
  ctx.fillStyle = finished ? PRIZE_COLOR : '#ffffff';
  ctx.fillRect(x - 0.6 * u, y - 7 * u, 1.2 * u, 2.6 * u);
  ctx.fillRect(x, y - 7 * u, 3 * u, 1.6 * u);
};

/** The one sign of a zone: a disc of this radius round x, y. */
export const drawDisc = (ctx: CanvasRenderingContext2D, s: ZoneSign, x: number, y: number, radius: number): void => {
  ctx.save();
  if (!s.mine) ctx.globalAlpha *= QUIET;
  switch (s.kind) {
    case 'attack':
      disc(ctx, x, y, radius, '#ff564a', '#3a0d10');
      drawSprite(ctx, 'strike', undefined, x, y, radius * 1.36);
      break;
    case 'storm':
      disc(ctx, x, y, radius, '#cfe6f2');
      drawSprite(ctx, 'storm', undefined, x, y, radius * 1.4);
      break;
    case 'ice':
      // A snowflake with the icebreakers that are missing in its middle. Nothing else on the map has spikes.
      flake(ctx, x, y, radius);
      digit(ctx, String(s.missing), x, y + 0.5, radius * (s.missing > 9 ? 0.86 : 1.08), '#07243a');
      break;
    case 'project':
      monument(ctx, x, y, radius, factionColor(s.project.faction), s.project.paid, s.project.stages, s.project.finished);
      break;
    case 'intent': {
      const color = factionColor(s.intent.by);
      const rough = !s.intent.exact;
      disc(ctx, x, y, radius, color, mix(color, DARK, 0.8), rough ? [radius * 0.5, radius * 0.34] : undefined);
      drawSprite(ctx, INTENT_ICONS[s.intent.kind], color, x - (rough ? radius * 0.14 : 0), y, radius * (rough ? 1 : 1.16));
      if (!rough) break;
      const size = Math.max(8, radius * 0.86);
      ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(3,9,18,0.95)';
      ctx.lineWidth = size * 0.34;
      ctx.font = `900 ${size}px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.strokeText('?', x + radius * 0.5, y - radius * 0.3);
      digit(ctx, '?', x + radius * 0.5, y - radius * 0.3, size, '#ffffff');
      break;
    }
    case 'choke':
      disc(ctx, x, y, radius, '#7d7440');
      drawSprite(ctx, 'choke', undefined, x, y, radius * 0.92);
      break;
    default:
  }
  ctx.restore();
};

/** Something that is none of the player's business: a dot for a plan, a square for a campaign, a gold rim for a building site. */
export const drawPip = (ctx: CanvasRenderingContext2D, s: ZoneSign, x: number, y: number, radius: number): void => {
  const color = factionColor('support' in s ? s.support.by : 'project' in s ? s.project.faction : 'intent' in s ? s.intent.by : null);
  const shape = (k: number, fill: string): void => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    if (s.kind === 'campaign') ctx.rect(x - k * 0.88, y - k * 0.88, k * 1.76, k * 1.76);
    else ctx.arc(x, y, k, 0, TAU);
    ctx.fill();
  };
  shape(radius, DARK);
  shape(radius * 0.76, s.kind === 'project' ? PRIZE_COLOR : mix(color, '#ffffff', 0.18));
  if (s.kind === 'project') shape(radius * 0.46, color);
};

/** How many more things there are to know here. */
export const drawCount = (ctx: CanvasRenderingContext2D, n: number, x: number, y: number, radius: number): void => {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, TAU);
  ctx.fillStyle = 'rgba(3,9,18,0.92)';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x, y, radius - 1.2, 0, TAU);
  ctx.fillStyle = '#d6ebff';
  ctx.fill();
  digit(ctx, String(n), x, y + 0.5, radius * 1.45, '#07111f');
};

const pictures = new Map<string, string>();

/** A sign as it stands on the map, as a data address for the legend. */
export const signUrl = (s: ZoneSign): string => {
  const plate = PLATES.includes(s.kind);
  const key = `${s.kind}|${plate ? `${plateText(s, false)}${plateLook(s).color}${'rival' in s ? JSON.stringify(s.rival) : ''}` : s.kind === 'ice' ? s.missing : s.kind === 'intent' ? JSON.stringify(s.intent) : s.kind === 'project' ? JSON.stringify(s.project) : ''}`;
  return picture(key, plate ? 58 : 22, plate ? 17 : 22, ctx => {
    if (plate) drawPlate(ctx, { ...s, mine: true }, { x: 0, y: 0, w: 57, h: 17 }, false);
    else drawDisc(ctx, { ...s, mine: true }, 0, 0, 11);
  });
};

export const pipUrl = (s: ZoneSign): string => picture(`pip${s.kind}${JSON.stringify(s)}`, 14, 14, ctx => drawPip(ctx, s, 0, 0, 5));

export const countUrl = (n: number): string => picture(`count${n}`, 18, 18, ctx => drawCount(ctx, n, 0, 0, 8));

/** Drawn at twice the size, so that it stays sharp on a dense screen. */
const picture = (key: string, w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void): string => {
  const hit = pictures.get(key);
  if (hit) return hit;
  const canvas = makeCanvas(w * 2, h * 2);
  const ctx = canvas.getContext('2d')!;
  ctx.setTransform(2, 0, 0, 2, w, h);
  draw(ctx);
  const url = canvas.toDataURL();
  pictures.set(key, url);
  return url;
};
