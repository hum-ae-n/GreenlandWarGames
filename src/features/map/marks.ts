import { drawNextStep } from './beacon';
import type { Camera } from './camera';
import { CORNERS, hexPath } from './geometry';
import type { ZoneGeo } from './geometry';
import type { FactionId } from '../../types/game';
import { factionColor } from '../../ui/factionVisuals';
import type { Scene } from './scene';
import { outerEdges, strokeEdges, worldTransform } from './staticLayer';
import { drawPrizeRim, drawSupportRing } from './objectiveDraw';
import type { FlashpointMark, IntentMark, ProjectMark, SupportMark, ThreatMark } from './types';
import { TAU, lerp, mix, rgba } from './util';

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
  /** A rival whose countdown to a win is running. */
  frontRunner: FactionId | null;
  /** Where the player's next step is, the best zone first. */
  next: string[];
}

export const NO_MARKS: MarkState = {
  selected: null, hovered: null, targets: [], claimable: [], threatened: [], intents: [], projects: [], flashpoints: [], supports: [], frontRunner: null, next: [],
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

/** Rivals in reach: one thin amber line. An announced attack: a pulsing red line with teeth pointing inwards. */
const drawThreat = (ctx: CanvasRenderingContext2D, geo: ZoneGeo, danger: boolean, now: number, still: boolean, px: number): void => {
  // About one swell every 1.3 seconds, far below any flicker limit.
  const pulse = still ? 0.8 : 0.5 + 0.5 * Math.sin(now / 210);
  if (!danger) {
    // Late in a match somebody is always in reach, so this only whispers.
    hexPath(ctx, geo.c, 0.89);
    ctx.strokeStyle = 'rgba(255,181,46,0.72)';
    ctx.lineWidth = Math.max(2.6, 1.5 * px);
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

/** The realm of a power that is about to win: its outer border swells and fades, once in about five seconds. */
const drawFrontRunner = (ctx: CanvasRenderingContext2D, scene: Scene, by: FactionId, now: number, still: boolean, px: number): void => {
  const swell = still ? 0.6 : 0.5 + 0.5 * Math.sin((now / 5200) * TAU);
  const color = mix(factionColor(by), '#ffffff', 0.35);
  ctx.lineCap = 'round';
  scene.board.zones.filter(geo => scene.ownerOf(geo.id) === by).forEach(geo => {
    const edges = outerEdges(scene, geo);
    hexPath(ctx, geo.c, 1);
    ctx.fillStyle = rgba(color, 0.03 + swell * 0.09);
    ctx.fill();
    ctx.strokeStyle = rgba(color, 0.1 + swell * 0.28);
    ctx.lineWidth = Math.max(20, 9 * px);
    strokeEdges(ctx, geo, edges, 9);
    ctx.strokeStyle = rgba('#ffffff', 0.3 + swell * 0.6);
    ctx.lineWidth = Math.max(3.4, 1.8 * px);
    strokeEdges(ctx, geo, edges, 3);
  });
  ctx.lineCap = 'butt';
};

/** The zones that get a beacon or an arrow. A plan has the map to itself, and a zone that is chosen needs no finger pointing at it. */
export const nextShown = ({ next, targets, selected }: Pick<MarkState, 'next' | 'targets' | 'selected'>): { id: string; first: boolean }[] =>
  (targets.length > 0 ? [] : next.slice(0, 3).map((id, i) => ({ id, first: i === 0 })).filter(({ id }) => id !== selected));

/** Hover, selection and legal-target markers. Drawn under the names, over the zone colours. */
export const drawMarks = (
  ctx: CanvasRenderingContext2D, scene: Scene, cam: Camera, dpr: number, now: number, still: boolean, m: MarkState,
): void => {
  worldTransform(ctx, cam, dpr);
  const px = 1 / cam.z;
  ctx.lineCap = 'butt';
  ctx.lineJoin = 'miter';

  if (m.frontRunner) drawFrontRunner(ctx, scene, m.frontRunner, now, still, px);

  m.flashpoints.forEach(f => {
    const geo = scene.board.get(f.zoneId);
    if (geo) drawPrizeRim(ctx, geo, f, now, still, px);
  });

  // One frame to a zone: the whisper that somebody is in reach gives way to anything that says more.
  const framed = new Set([...m.flashpoints, ...m.supports.filter(s => s.mine), ...m.threatened.filter(t => t.level === 'danger')].map(f => f.zoneId));
  m.threatened.forEach(t => {
    const geo = scene.board.get(t.zoneId);
    if (geo && (t.level === 'danger' || !framed.has(t.zoneId))) drawThreat(ctx, geo, t.level === 'danger', now, still, px);
  });

  // The player's own campaigns, and those in the player's zones. What others do to each other shows its ring when asked.
  const asked = new Set([m.selected, m.hovered]);
  const rings = m.supports.filter(s => s.mine || asked.has(s.zoneId));
  rings.forEach((s, i) => {
    const geo = scene.board.get(s.zoneId);
    // The ring belongs to the most advanced campaign. The plate at the foot counts the others.
    if (geo && rings.findIndex(x => x.zoneId === s.zoneId) === i) drawSupportRing(ctx, geo, s, now, still, px);
  });

  // Only an idle map invites a claim; a choice or a plan has the stage to itself.
  if (!m.selected && m.targets.length === 0) {
    m.claimable.forEach(id => {
      const geo = scene.board.get(id);
      if (geo) drawClaimable(ctx, geo, scene.state.playerFaction, now, still, px);
    });
  }

  nextShown(m).forEach(({ id, first }) => {
    const geo = scene.board.get(id);
    if (geo) drawNextStep(ctx, geo.c, first, scene.state.playerFaction, now, still, px);
  });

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
