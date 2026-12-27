import type { FactionId } from '../../types/game';
import { drawSign } from '../../ui/factionSigns';
import { factionColor } from '../../ui/factionVisuals';
import type { Camera } from './camera';
import { CORNERS, hexPath } from './geometry';
import type { ZoneGeo } from './geometry';
import { drawPackIce, drawRoutes } from './iceLook';
import { PLACE_NAMES } from './land';
import { USUAL } from './looks';
import type { Lettering, Look } from './looks';
import type { Scene, ZoneView } from './scene';
import type { Shown } from './types';
import { clamp, hash, mix, rgba, TAU } from './util';

/** Half the width of an owner's emblem on the map, in world units. */
const SIGN_SIZE = 43;

/** Sets the transform so that drawing happens in world units. */
export const worldTransform = (ctx: CanvasRenderingContext2D, cam: Camera, dpr: number, corner = { x: 0, y: 0 }): void => {
  const s = cam.z * dpr;
  ctx.setTransform(s, 0, 0, s, (cam.w / 2 - cam.x * cam.z - corner.x) * dpr, (cam.h / 2 - cam.y * cam.z - corner.y) * dpr);
};

/** Strokes the chosen sides of a hex, pulled inwards by `inset` units. */
export const strokeEdges = (ctx: CanvasRenderingContext2D, geo: ZoneGeo, edges: number[], inset: number): void => {
  const k = 1 - inset / 86.6;
  ctx.beginPath();
  edges.forEach(i => {
    const a = CORNERS[i];
    const b = CORNERS[(i + 1) % 6];
    ctx.moveTo(geo.c.x + a.x * k, geo.c.y + a.y * k);
    ctx.lineTo(geo.c.x + b.x * k, geo.c.y + b.y * k);
  });
  ctx.stroke();
};

/** Sides of a zone where the owner on the far side differs. */
export const outerEdges = (scene: Scene, geo: ZoneGeo, owner = scene.ownerOf(geo.id)): number[] =>
  geo.across.flatMap((n, i) => (n !== null && scene.ownerOf(n) === owner ? [] : [i]));

export const drawGraticule = (ctx: CanvasRenderingContext2D, px: number, grid: string): void => {
  ctx.strokeStyle = grid;
  ctx.lineWidth = px;
  [260, 520, 780, 1040].forEach((r, i) => {
    ctx.setLineDash(i === 1 ? [6 * px, 6 * px] : []);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.stroke();
  });
  ctx.setLineDash([]);
  ctx.beginPath();
  for (let i = 0; i < 12; i++) {
    const a = (i * TAU) / 12;
    ctx.moveTo(Math.cos(a) * 520, Math.sin(a) * 520);
    ctx.lineTo(Math.cos(a) * 1500, Math.sin(a) * 1500);
  }
  ctx.stroke();
};

/** The names of countries that are large enough to read on a map of this size. */
export const placesOn = ({ places }: Look, z: number): Lettering[] => [...PLACE_NAMES, ...places.extra].filter(({ size }) => size * z >= 9);

/** One of them, around 0, 0, in world units. */
export const drawPlace = (ctx: CanvasRenderingContext2D, p: Lettering, z: number, { places }: Look): void => {
  const { size } = p;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.save();
  ctx.rotate(p.angle ?? 0);
  ctx.font = `${places.style} ${size}px ${places.font}`;
  if ('letterSpacing' in ctx) ctx.letterSpacing = `${size * 0.32}px`;
  // A dark edge all round keeps them readable on snow and on dark water alike.
  ctx.lineJoin = 'round';
  ctx.strokeStyle = places.edge;
  ctx.lineWidth = Math.max(size * 0.2, 2.6 / z);
  ctx.strokeText(p.text, 0, 0);
  ctx.fillStyle = places.fill;
  ctx.fillText(p.text, 0, 0);
  ctx.restore();
};

const drawPlaces = (ctx: CanvasRenderingContext2D, z: number, look: Look): void => {
  look.places.draw?.(ctx, 1 / z);
  placesOn(look, z).forEach(p => {
    ctx.save();
    ctx.translate(p.x, p.y);
    drawPlace(ctx, p, z, look);
    ctx.restore();
  });
};

const drawUnclaimed = (ctx: CanvasRenderingContext2D, geo: ZoneGeo, px: number, { free }: Look): void => {
  ctx.fillStyle = free.wash;
  hexPath(ctx, geo.c, 0.985);
  ctx.fill();
  // Pressure cracks: this ice belongs to nobody yet.
  ctx.save();
  ctx.clip();
  ctx.strokeStyle = free.crack;
  ctx.lineWidth = 1.6;
  const seed = Math.round(geo.c.x * 7 + geo.c.y);
  for (let k = 0; k < 4; k++) {
    let a = hash(seed, k) * TAU;
    let x = geo.c.x + Math.cos(a) * 92;
    let y = geo.c.y + Math.sin(a) * 86;
    a += Math.PI;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let s = 0; s < 4; s++) {
      a += (hash(seed + s, k + 9) - 0.5) * 1.5;
      x += Math.cos(a) * 14;
      y += Math.sin(a) * 14;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  ctx.restore();
  ctx.setLineDash([9, 7]);
  ctx.strokeStyle = free.line;
  ctx.lineWidth = Math.max(1.5, 1.2 * px);
  hexPath(ctx, geo.c, 0.965);
  ctx.stroke();
  ctx.setLineDash([]);
};

/** Fill, inner glow and outer border of an owned zone. Used by the capture and claim effects. */
export const drawOwned = (
  ctx: CanvasRenderingContext2D, geo: ZoneGeo, color: string, edges: number[], isPlayer: boolean, px: number, look: Look = USUAL,
): void => {
  drawFill(ctx, geo, color, edges, isPlayer, px, look);
  drawBorder(ctx, geo, color, edges, isPlayer, px, look);
};

const drawFill = (
  ctx: CanvasRenderingContext2D, geo: ZoneGeo, color: string, edges: number[], isPlayer: boolean, px: number, look: Look = USUAL,
): void => {
  hexPath(ctx, geo.c, 1.002);
  ctx.fillStyle = look.owned.wash;
  ctx.fill();
  ctx.fillStyle = rgba(color, look.owned.tint[isPlayer ? 1 : 0]);
  ctx.fill();
  // Bands along the outer sides, one inside the other. Plain shapes: clipped strokes took most of the time of the whole map.
  [[23, 0.1], [14, 0.14], [7, 0.2]].forEach(([depth, a]) => {
    ctx.fillStyle = rgba(color, a * (isPlayer ? 1.5 : 1));
    ctx.beginPath();
    edges.forEach(i => {
      const [p, q] = [CORNERS[i], CORNERS[(i + 1) % 6]];
      const k = 1 - depth / 86.6;
      ctx.moveTo(geo.c.x + p.x, geo.c.y + p.y);
      ctx.lineTo(geo.c.x + q.x, geo.c.y + q.y);
      ctx.lineTo(geo.c.x + q.x * k, geo.c.y + q.y * k);
      ctx.lineTo(geo.c.x + p.x * k, geo.c.y + p.y * k);
      ctx.closePath();
    });
    ctx.fill();
  });
  // Thin seam between two zones of the same owner
  ctx.strokeStyle = rgba(color, 0.3);
  ctx.lineWidth = Math.max(1, 0.8 * px);
  strokeEdges(ctx, geo, [0, 1, 2, 3, 4, 5].filter(i => !edges.includes(i)), 0);
};

export const drawBorder = (
  ctx: CanvasRenderingContext2D, geo: ZoneGeo, color: string, edges: number[], isPlayer: boolean, px: number, look: Look = USUAL,
): void => {
  const w = Math.max(isPlayer ? 6 : 4.4, (isPlayer ? 3 : 2.2) * px);
  ctx.lineCap = 'round';
  ctx.strokeStyle = look.owned.edge;
  ctx.lineWidth = w + Math.max(2, 1.4 * px);
  strokeEdges(ctx, geo, edges, w * 0.62);
  ctx.strokeStyle = color;
  ctx.lineWidth = w;
  strokeEdges(ctx, geo, edges, w * 0.62);
  if (!isPlayer) return;
  ctx.strokeStyle = look.owned.shine;
  ctx.lineWidth = Math.max(1.4, px);
  strokeEdges(ctx, geo, edges, w * 0.62);
};

/** The emblem of the owner, large and faint like a watermark, so that a zone can be told apart without its colour. */
const drawOwnerSign = (ctx: CanvasRenderingContext2D, geo: ZoneGeo, owner: FactionId, z: number, manned: boolean, look: Look): void => {
  ctx.save();
  ctx.translate(geo.c.x, geo.c.y + 13);
  ctx.scale(SIGN_SIZE, SIGN_SIZE);
  ctx.lineJoin = 'round';
  ctx.fillStyle = mix(factionColor(owner), look.owned.emblem, 0.6);
  // On a small map it is small, so it stands out more.
  // Behind units it is only a watermark, or neither can be read.
  ctx.globalAlpha = clamp(0.95 - z * 0.6, 0.45, 0.78) * (manned ? 0.42 : 1);
  drawSign(ctx, owner);
  ctx.restore();
};

/** Diagonal stripes in the colours of the factions disputing a zone. */
const drawContest = (ctx: CanvasRenderingContext2D, v: ZoneView): void => {
  const rivals = v.zone.contestedBy.filter(f => f !== v.owner);
  if (rivals.length === 0) return;
  const { x, y } = v.geo.c;
  ctx.save();
  hexPath(ctx, v.geo.c, 0.93);
  ctx.clip();
  ctx.lineWidth = 5;
  for (let k = -6; k <= 6; k++) {
    ctx.strokeStyle = rgba(factionColor(rivals[Math.abs(k) % rivals.length]), 0.32);
    ctx.beginPath();
    ctx.moveTo(x + k * 30 - 100, y + 100);
    ctx.lineTo(x + k * 30 + 100, y - 100);
    ctx.stroke();
  }
  ctx.restore();
};

/** Closed by weather: a pale hatch over the whole zone. */
const drawBlocked = (ctx: CanvasRenderingContext2D, v: ZoneView, { storm }: Look): void => {
  if (!v.blocked) return;
  const { x, y } = v.geo.c;
  ctx.save();
  hexPath(ctx, v.geo.c, 0.95);
  ctx.fillStyle = storm.wash;
  ctx.fill();
  ctx.clip();
  ctx.lineWidth = 6;
  ctx.strokeStyle = storm.line;
  ctx.beginPath();
  // Leans the other way from the stripes of a contested zone.
  for (let k = -8; k <= 8; k++) {
    ctx.moveTo(x + k * 22 - 60, y - 100);
    ctx.lineTo(x + k * 22 + 60, y + 100);
  }
  ctx.stroke();
  ctx.restore();
};

/** The replay writes the owner's code in every zone, so it does without the emblems. */
const NO_SIGNS: Shown = { names: true, marks: false };

/** Zones, borders, place names and, with `marks`, the emblem of every owner. The terrain lies on its own canvas underneath. */
export const drawStatic = (ctx: CanvasRenderingContext2D, scene: Scene, cam: Camera, dpr: number, show: Shown = NO_SIGNS): void => {
  drawSurroundings(ctx, cam, dpr, show, scene.look);
  drawBoard(ctx, scene, cam.z, show);
};

/** Clears the layer and draws what lies around the zones. */
export const drawSurroundings = (ctx: CanvasRenderingContext2D, cam: Camera, dpr: number, show: Shown, look: Look): void => {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  worldTransform(ctx, cam, dpr);
  drawGraticule(ctx, 1 / cam.z, look.grid);
  if (show.names) drawPlaces(ctx, cam.z, look);
};

/** The zones and the open sea routes, in world units. `z` is how large they are on screen. */
export const drawBoard = (ctx: CanvasRenderingContext2D, scene: Scene, z: number, show: Shown): void => {
  const px = 1 / z;
  const { look } = scene;
  // A replay knows who owned what, but not what was frozen.
  const iced = show !== NO_SIGNS;
  const freeze = (v: ZoneView): void => {
    const ice = iced ? scene.iceIn(v.geo.id) : null;
    if (ice) drawPackIce(ctx, v.geo, ice.kind, look);
  };
  const me = scene.state.playerFaction;
  const views = scene.views();
  views.filter(v => !v.owner).forEach(v => {
    drawUnclaimed(ctx, v.geo, px, look);
    freeze(v);
    drawContest(ctx, v);
    drawBlocked(ctx, v, look);
  });
  // Player zones last, so their brighter border is never covered.
  const owned = views.filter(v => v.owner).sort((a, b) => Number(a.owner === me) - Number(b.owner === me));
  owned.forEach(v => {
    drawFill(ctx, v.geo, factionColor(v.owner), outerEdges(scene, v.geo), v.owner === me, px, look);
    freeze(v);
  });
  if (iced) drawRoutes(ctx, scene, px);
  owned.forEach(v => {
    drawBorder(ctx, v.geo, factionColor(v.owner), outerEdges(scene, v.geo), v.owner === me, px, look);
    if (show.marks && v.owner) drawOwnerSign(ctx, v.geo, v.owner, z, (v.visible && v.groups.length > 0) || v.landmark !== null, look);
    drawContest(ctx, v);
    drawBlocked(ctx, v, look);
  });
};
