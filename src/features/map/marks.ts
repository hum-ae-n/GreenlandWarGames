import type { Camera } from './camera';
import { CORNERS, hexPath } from './geometry';
import type { ZoneGeo } from './geometry';
import type { FactionId } from '../../types/game';
import { factionColor } from '../../ui/factionVisuals';
import type { Scene } from './scene';
import { worldTransform } from './staticLayer';
import { drawPrizeRim, drawSupportRing } from './objectiveDraw';
import type { FlashpointMark, IntentMark, ProjectMark, SupportMark, ThreatMark } from './types';
import { lerp, mix, rgba } from './util';

export interface MarkState {
  selected: string | null;
  hovered: string | null;
  targets: string[];
  claimable: string[];
  threatened: ThreatMark[];
  intents: IntentMark[];
  projects: ProjectMark[];
  flashpoints: FlashpointMark[];
  supports: SupportMark[];
}

export const NO_MARKS: MarkState = {
  selected: null, hovered: null, targets: [], claimable: [], threatened: [], intents: [], projects: [], flashpoints: [], supports: [],
};

/** Six corner brackets, which read clearly on every ownership colour. */
const brackets = (ctx: CanvasRenderingContext2D, geo: ZoneGeo, scale: number, len: number): void => {
  ctx.beginPath();
  CORNERS.forEach((k, i) => {
    const prev = CORNERS[(i + 5) % 6];
    const next = CORNERS[(i + 1) % 6];
    const x = geo.c.x + k.x * scale;
    const y = geo.c.y + k.y * scale;
    ctx.moveTo(x + (prev.x - k.x) * len, y + (prev.y - k.y) * len);
    ctx.lineTo(x, y);
    ctx.lineTo(x + (next.x - k.x) * len, y + (next.y - k.y) * len);
  });
  ctx.stroke();
};

/**
 * This zone is free to take: a bright broken outline with a dark edge, and a tint that breathes.
 * On a small map the line keeps its width in screen pixels, so it still stands out there.
 */
const drawClaimable = (ctx: CanvasRenderingContext2D, geo: ZoneGeo, me: FactionId, now: number, still: boolean, px: number): void => {
  const pulse = still ? 0.6 : 0.5 + 0.5 * Math.sin(now / 520);
  const small = px > 1.7;
  // Lighter than the faction's own borders, so that it stands out on ice and dark water.
  const color = mix(factionColor(me), '#ffffff', 0.55);
  hexPath(ctx, geo.c, small ? 0.86 : 0.88);
  ctx.fillStyle = rgba(color, (small ? 0.16 : 0.1) + pulse * 0.12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(3,9,18,0.85)';
  ctx.lineWidth = Math.max(13, 6.4 * px);
  ctx.stroke();
  // Even dashes: the corners stay closed, so the shape reads as a hex.
  ctx.setLineDash([32, 11.8]);
  ctx.lineDashOffset = still ? 16 : 16 - now / 90;
  ctx.strokeStyle = rgba(color, 0.9 + pulse * 0.1);
  ctx.lineWidth = Math.max(7, 3.4 * px);
  ctx.stroke();
  ctx.setLineDash([]);
};

/** Rivals in reach: one steady amber line. An announced attack: a pulsing red line with teeth pointing inwards. */
const drawThreat = (ctx: CanvasRenderingContext2D, geo: ZoneGeo, danger: boolean, now: number, still: boolean, px: number): void => {
  // About one swell every 1.3 seconds, far below any flicker limit.
  const pulse = still ? 0.8 : 0.5 + 0.5 * Math.sin(now / 210);
  if (!danger) {
    hexPath(ctx, geo.c, 0.87);
    ctx.strokeStyle = 'rgba(3,9,18,0.8)';
    ctx.lineWidth = Math.max(8, 4.4 * px);
    ctx.stroke();
    ctx.strokeStyle = '#ffb52e';
    ctx.lineWidth = Math.max(4, 2.2 * px);
    ctx.stroke();
    return;
  }
  hexPath(ctx, geo.c, 0.9);
  ctx.fillStyle = `rgba(255,59,48,${0.08 + pulse * 0.14})`;
  ctx.fill();
  ctx.strokeStyle = 'rgba(3,9,18,0.85)';
  ctx.lineWidth = Math.max(13, 7 * px);
  ctx.stroke();
  const red = `rgba(255,86,74,${0.65 + pulse * 0.35})`;
  ctx.strokeStyle = red;
  ctx.lineWidth = Math.max(8, 4.2 * px);
  ctx.stroke();
  ctx.fillStyle = red;
  ctx.beginPath();
  CORNERS.forEach((a, i) => {
    const b = CORNERS[(i + 1) % 6];
    [0.25, 0.5, 0.75].forEach(u => {
      const x = lerp(a.x, b.x, u);
      const y = lerp(a.y, b.y, u);
      const along = { x: (b.x - a.x) * 0.075, y: (b.y - a.y) * 0.075 };
      ctx.moveTo(geo.c.x + x * 0.88 - along.x, geo.c.y + y * 0.88 - along.y);
      ctx.lineTo(geo.c.x + x * 0.88 + along.x, geo.c.y + y * 0.88 + along.y);
      ctx.lineTo(geo.c.x + x * 0.76, geo.c.y + y * 0.76);
      ctx.closePath();
    });
  });
  ctx.fill();
};

/** Hover, selection and legal-target markers. Drawn under the names, over the zone colours. */
export const drawMarks = (
  ctx: CanvasRenderingContext2D, scene: Scene, cam: Camera, dpr: number, now: number, still: boolean, m: MarkState,
): void => {
  worldTransform(ctx, cam, dpr);
  const px = 1 / cam.z;
  ctx.lineCap = 'butt';
  ctx.lineJoin = 'miter';

  m.flashpoints.forEach(f => {
    const geo = scene.board.get(f.zoneId);
    if (geo) drawPrizeRim(ctx, geo, f, now, still, px);
  });

  m.threatened.forEach(t => {
    const geo = scene.board.get(t.zoneId);
    if (geo) drawThreat(ctx, geo, t.level === 'danger', now, still, px);
  });

  m.supports.forEach((s, i) => {
    const geo = scene.board.get(s.zoneId);
    // The ring belongs to the most advanced campaign. The plate below names the others.
    if (geo && m.supports.findIndex(x => x.zoneId === s.zoneId) === i) drawSupportRing(ctx, geo, s, now, still, px);
  });

  // Only an idle map invites a claim; a choice or a plan has the stage to itself.
  if (!m.selected && m.targets.length === 0) {
    m.claimable.forEach(id => {
      const geo = scene.board.get(id);
      if (geo) drawClaimable(ctx, geo, scene.state.playerFaction, now, still, px);
    });
  }

  if (m.targets.length > 0) {
    const pulse = still ? 0.6 : 0.5 + 0.5 * Math.sin(now / 330);
    scene.board.zones.forEach(geo => {
      hexPath(ctx, geo.c, 1);
      if (!m.targets.includes(geo.id)) {
        if (geo.id === m.selected) return;
        ctx.fillStyle = 'rgba(3,9,18,0.42)';
        ctx.fill();
        return;
      }
      ctx.fillStyle = `rgba(255,214,102,${0.1 + pulse * 0.14})`;
      ctx.fill();
      ctx.strokeStyle = 'rgba(3,9,18,0.8)';
      ctx.lineWidth = Math.max(9, 5 * px);
      hexPath(ctx, geo.c, 0.86);
      ctx.stroke();
      ctx.setLineDash([22, 12]);
      ctx.lineDashOffset = still ? 0 : -now / 45;
      ctx.strokeStyle = `rgba(255,220,120,${0.75 + pulse * 0.25})`;
      ctx.lineWidth = Math.max(5, 2.6 * px);
      ctx.stroke();
      ctx.setLineDash([]);
    });
  }

  const hovered = scene.board.get(m.hovered);
  if (hovered && m.hovered !== m.selected) {
    hexPath(ctx, hovered.c, 0.97);
    ctx.fillStyle = 'rgba(214,240,255,0.16)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(240,250,255,0.9)';
    ctx.lineWidth = Math.max(3, 1.8 * px);
    ctx.stroke();
  }

  const selected = scene.board.get(m.selected);
  if (selected) {
    const breathe = still ? 0 : Math.sin(now / 420) * 0.018;
    hexPath(ctx, selected.c, 0.97);
    ctx.fillStyle = 'rgba(255,255,255,0.2)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(3,9,18,0.9)';
    ctx.lineWidth = Math.max(11, 7 * px);
    brackets(ctx, selected, 0.97 + breathe, 0.3);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(6.5, 4 * px);
    brackets(ctx, selected, 0.97 + breathe, 0.28);
  }
};
