import type { Camera } from './camera';
import { CORNERS, hexPath } from './geometry';
import type { ZoneGeo } from './geometry';
import type { Scene } from './scene';
import { worldTransform } from './staticLayer';

export interface MarkState {
  selected: string | null;
  hovered: string | null;
  targets: string[];
}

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

/** Hover, selection and legal-target markers. Drawn under the names, over the zone colours. */
export const drawMarks = (
  ctx: CanvasRenderingContext2D, scene: Scene, cam: Camera, dpr: number, now: number, still: boolean, m: MarkState,
): void => {
  worldTransform(ctx, cam, dpr);
  const px = 1 / cam.z;
  ctx.lineCap = 'butt';
  ctx.lineJoin = 'miter';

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
