import { ZONES } from '../../data/zones';
import type { FactionId, GameState } from '../../types/game';
import { FACTION_VISUALS, factionColor } from '../../ui/factionVisuals';
import { Camera } from '../map/camera';
import { Board, CORNERS, HEX, WORLD_X, WORLD_Y, hexPath } from '../map/geometry';
import { Scene } from '../map/scene';
import type { ZoneView } from '../map/scene';
import { drawStatic, worldTransform } from '../map/staticLayer';
import { CELL, iceRadius, terrainPainter } from '../map/terrain';
import { clamp, easeInOut, easeOut, makeCanvas, mix, span } from '../map/util';
import type { Vec } from '../map/util';
import { DEEP, setFont } from './draw';
import type { Rect } from './draw';
import { ZONE_ORDER, ownersAt } from './record';
import type { MatchRecord } from './record';

// ---------------------------------------------------------------- terrain

/** Ice is drawn in steps this wide. One step moves the edge by the width of a few pixels. */
const ICE_STEP = 5;
const iceStep = (ice: number): number => clamp(Math.round(ice / ICE_STEP) * ICE_STEP, 0, 100);

/** Shared by every board on the page: the ground does not depend on the match. */
const grounds = new Map<number, HTMLCanvasElement>();
const GROUNDS_KEPT = 12;

const keepGround = (step: number, image: HTMLCanvasElement): void => {
  grounds.set(step, image);
  if (grounds.size > GROUNDS_KEPT) grounds.delete(grounds.keys().next().value!);
};

/** Always the summer palette: seasons change every turn, and a film that flickers with them is hard to watch. */
const paintGround = (step: number) => terrainPainter('summer', iceRadius(step, 'summer'));

// ---------------------------------------------------------------- the board as the game draws it

const SHORT: Record<string, string> = {
  north_pole: 'Pole', lomonosov_ridge: 'Lomonosov', murmansk: 'Murmansk', kara: 'Kara', laptev: 'Laptev',
  east_siberian: 'E. Siberia', chukchi_ru: 'Chukchi', nsr_west: 'NSR West', nsr_east: 'NSR East', alaska: 'Alaska',
  beaufort_us: 'Beaufort', bering_us: 'Bering', beaufort_ca: 'Beaufort', canadian_archipelago: 'Archipelago',
  nwp_west: 'NWP West', nwp_east: 'NWP East', greenland_north: 'N. Greenland', greenland_south: 'S. Greenland',
  greenland_east: 'E. Greenland', svalbard: 'Svalbard', barents_no: 'Barents', norwegian_sea: 'Norwegian S.',
  giuk_gap: 'GIUK Gap', fram_strait: 'Fram Strait', high_arctic_west: 'Arctic West', high_arctic_east: 'Arctic East',
};

const geography = new Board(ZONES);

/** The game's own scene with nothing on it but owners. */
class RecordScene extends Scene {
  constructor(private readonly map: Record<string, FactionId | null>, player: FactionId) {
    super({ playerFaction: player, zones: ZONES, militaryUnits: [] } as unknown as GameState, geography);
  }

  ownerOf(id: string): FactionId | null {
    return this.map[id] ?? null;
  }

  views(): ZoneView[] {
    return geography.zones.map(geo => ({
      geo, zone: ZONES[geo.id], owner: this.ownerOf(geo.id), groups: [], garrison: 0, visible: false, blocked: false, landmark: null,
    }));
  }
}

const drawNames = (ctx: CanvasRenderingContext2D, scene: RecordScene, cam: Camera): void => {
  const r = HEX * cam.z;
  if (r < 17) return;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  const names = r >= 25;
  geography.zones.forEach(({ id, c }) => {
    const p = cam.toScreen(c);
    const owner = scene.ownerOf(id);
    const line = (text: string, y: number, size: number, weight: number, fill: string): void => {
      setFont(ctx, size, weight);
      const wide = ctx.measureText(text).width;
      if (wide > r * 1.62) setFont(ctx, (size * r * 1.62) / wide, weight);
      ctx.strokeStyle = 'rgba(3,9,18,0.86)';
      ctx.lineWidth = Math.max(2.5, size * 0.26);
      ctx.strokeText(text, p.x, y);
      ctx.fillStyle = fill;
      ctx.fillText(text, p.x, y);
    };
    const size = clamp(r * 0.25, 8, 30);
    if (names) line(SHORT[id] ?? ZONES[id].name, p.y - (owner ? size * 0.55 : 0), size, 700, owner ? '#ffffff' : '#cfe3ef');
    if (owner) line(FACTION_VISUALS[owner].code, p.y + (names ? size * 0.72 : 0), size * (names ? 0.94 : 1.2), 800, mix(factionColor(owner), '#ffffff', 0.35));
  });
};

/** One finished picture of the whole board. */
interface Picture { canvas: HTMLCanvasElement; exact: boolean }

export interface Shot {
  /** Entry of record.turns the picture arrives at. */
  index: number;
  /** 0 shows the turn before, 1 this turn, in between zones change hands. Left out: this turn. */
  t?: number;
}

/** Bytes for finished pictures of one board. */
const PICTURE_BUDGET = 72e6;

/**
 * Draws the map of a recorded match for any turn. A turn is painted once and kept, so that dragging through the
 * match copies finished pictures. `safe` is the part of the canvas that the zones must fit into; land and sea fill the rest.
 */
export class BoardPainter {
  private readonly cam = new Camera();
  /** By look, not by turn: turns on which nothing changed share one. */
  private readonly pictures = new Map<string, Picture>();
  private readonly layer = makeCanvas(1, 1);
  private readonly wanted: number[];
  private work: { step: number; paint: ReturnType<typeof paintGround> } | null = null;
  private w = 0;
  private h = 0;
  private scale = 1;
  private shown = 0;

  constructor(readonly record: MatchRecord) {
    this.wanted = [...new Set(record.turns.map(t => iceStep(t.ice)))];
  }

  /** Size in CSS pixels; `scale` is device pixels per CSS pixel. */
  resize(w: number, h: number, scale: number, safe: Rect = { x: 0, y: 0, w, h }): void {
    const cam = this.cam;
    const old = `${this.w},${this.h},${this.scale},${cam.x},${cam.y},${cam.z}`;
    cam.w = safe.w;
    cam.h = safe.h;
    const z = cam.fitZoom;
    cam.w = w;
    cam.h = h;
    cam.z = z;
    cam.x = (w / 2 - (safe.x + safe.w / 2)) / z;
    cam.y = (h / 2 - (safe.y + safe.h / 2)) / z;
    this.w = w;
    this.h = h;
    this.scale = scale;
    if (old !== `${w},${h},${scale},${cam.x},${cam.y},${cam.z}`) this.pictures.clear();
  }

  /** Where a zone lies, in CSS pixels. */
  at(zoneId: string): Vec {
    return this.cam.toScreen(geography.get(zoneId)?.c ?? { x: 0, y: 0 });
  }

  /** The six corners of a zone, in CSS pixels. The name of a zone is always written inside them. */
  corners(zoneId: string): Vec[] {
    const c = geography.get(zoneId)?.c ?? { x: 0, y: 0 };
    return CORNERS.map(k => this.cam.toScreen({ x: c.x + k.x, y: c.y + k.y }));
  }

  /**
   * Points at some zones without moving the picture: the rest of the board goes dim, their rims light up and one ring
   * runs out from their middle. `power` fades all of it, `run` is the way of the ring from 0 to 1, `beat` makes the rims breathe.
   */
  light(ctx: CanvasRenderingContext2D, ids: string[], power: number, run: number, beat: number): void {
    if (power <= 0 || ids.length === 0) return;
    const { cam, w, h } = this;
    const zones = ids.map(id => geography.get(id)!.c);
    const outline = (c: Vec, scale: number): void => {
      CORNERS.forEach((k, i) => {
        const p = cam.toScreen({ x: c.x + k.x * scale, y: c.y + k.y * scale });
        if (i === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      });
      ctx.closePath();
    };
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, w, h);
    zones.forEach(c => outline(c, 1));
    ctx.fillStyle = `rgba(3,8,18,${0.46 * power})`;
    ctx.fill('evenodd');
    ctx.lineJoin = 'round';
    ctx.globalAlpha = power;
    ctx.beginPath();
    zones.forEach(c => outline(c, 0.97));
    for (const [width, color] of [[9 + 5 * beat, 'rgba(255,207,84,0.3)'], [3, '#ffd766']] as const) {
      ctx.lineWidth = Math.max(1.5, width * cam.z);
      ctx.strokeStyle = color;
      ctx.stroke();
    }
    if (run > 0 && run < 1) {
      const points = zones.map(c => cam.toScreen(c));
      const x = points.reduce((s, p) => s + p.x, 0) / points.length;
      const y = points.reduce((s, p) => s + p.y, 0) / points.length;
      ctx.globalAlpha = power * (1 - run);
      ctx.beginPath();
      ctx.arc(x, y, (0.6 + easeOut(run) * 4.2) * HEX * cam.z, 0, Math.PI * 2);
      ctx.lineWidth = Math.max(2, 10 * cam.z * (1 - run));
      ctx.strokeStyle = '#fff1c2';
      ctx.stroke();
    }
    ctx.restore();
  }

  changed(index: number): string[] {
    const { turns } = this.record;
    if (index < 1 || index >= turns.length) return [];
    return ZONE_ORDER.filter((_, i) => turns[index].owners[i] !== turns[index - 1].owners[i]);
  }

  /** Paints the right ground for one turn at once, for a picture that is drawn only once. */
  settle(index: number): void {
    const step = iceStep(this.record.turns[index].ice);
    if (!grounds.has(step)) keepGround(step, paintGround(step)(Infinity)!);
  }

  /** Paints ahead: first the ground, a few milliseconds at a time, then whole turns. False when there is nothing left to do. */
  prepare(ms: number): boolean {
    if (this.prepareGround(ms)) return true;
    const { turns } = this.record;
    const missing = (i: number): boolean => i < turns.length && !this.pictures.has(this.lookOf(i));
    // The next turn may push out an old one; the others only fill what room there is.
    const next = missing(this.shown + 1) ? this.shown + 1
      : this.pictures.size < this.room() ? turns.findIndex((_, i) => missing(i)) : -1;
    if (next < 0) return false;
    this.picture(next);
    return true;
  }

  private prepareGround(ms: number): boolean {
    if (!this.work) {
      const step = this.wanted.find(s => !grounds.has(s));
      if (step === undefined) return false;
      this.work = { step, paint: paintGround(step) };
    }
    const image = this.work.paint(ms);
    if (image) {
      keepGround(this.work.step, image);
      this.work = null;
    }
    return true;
  }

  /** The right ground, or the closest there is while the right one is still being painted. */
  private ground(ice: number): { image: HTMLCanvasElement; exact: boolean } {
    const step = iceStep(ice);
    const hit = grounds.get(step);
    if (hit) return { image: hit, exact: true };
    if (grounds.size === 0) {
      const image = paintGround(step)(Infinity)!;
      keepGround(step, image);
      return { image, exact: true };
    }
    const near = [...grounds.keys()].reduce((a, b) => (Math.abs(b - step) < Math.abs(a - step) ? b : a));
    return { image: grounds.get(near)!, exact: false };
  }

  private lookOf(index: number): string {
    const { turn, owners, ice } = this.record.turns[index];
    return `${owners}|${iceStep(ice)}|${turn > 0 && turn % 2 === 0 ? 'winter' : 'summer'}`;
  }

  private picture(index: number): HTMLCanvasElement {
    const { record, cam, scale } = this;
    const row = record.turns[index];
    const look = this.lookOf(index);
    const kept = this.pictures.get(look);
    if (kept && (kept.exact || !grounds.has(iceStep(row.ice)))) {
      // Most recently used goes last.
      this.pictures.delete(look);
      this.pictures.set(look, kept);
      return kept.canvas;
    }
    const pw = Math.round(this.w * scale);
    const ph = Math.round(this.h * scale);
    const canvas = kept?.canvas ?? this.spare(pw, ph);
    const ctx = canvas.getContext('2d')!;
    const { image, exact } = this.ground(row.ice);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = DEEP;
    ctx.fillRect(0, 0, pw, ph);
    worldTransform(ctx, cam, scale);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(image, -WORLD_X, -WORLD_Y, image.width * CELL, image.height * CELL);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (row.turn > 0 && row.turn % 2 === 0) {
      // Winter: a touch of blue night, no more.
      ctx.fillStyle = 'rgba(8,18,52,0.2)';
      ctx.fillRect(0, 0, pw, ph);
    }

    if (this.layer.width !== pw || this.layer.height !== ph) {
      this.layer.width = pw;
      this.layer.height = ph;
    }
    const scene = new RecordScene(ownersAt(record, index), record.faction);
    drawStatic(this.layer.getContext('2d')!, scene, cam, scale);
    ctx.drawImage(this.layer, 0, 0);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    drawNames(ctx, scene, cam);
    this.pictures.delete(look);
    this.pictures.set(look, { canvas, exact });
    return canvas;
  }

  private room(): number {
    return clamp(Math.floor(PICTURE_BUDGET / (this.w * this.h * this.scale * this.scale * 4)), 4, 24);
  }

  /** A new canvas, or the one that was not looked at for the longest time. */
  private spare(pw: number, ph: number): HTMLCanvasElement {
    if (this.pictures.size < this.room()) return makeCanvas(pw, ph, 'memory', false);
    const [oldest, { canvas }] = this.pictures.entries().next().value!;
    this.pictures.delete(oldest);
    return canvas;
  }

  /** Draws the board over the whole canvas. The context has to be in CSS pixels, with 0,0 in the corner of the board. */
  draw(ctx: CanvasRenderingContext2D, shot: Shot): void {
    const index = clamp(Math.round(shot.index), 0, this.record.turns.length - 1);
    const t = index === 0 ? 1 : clamp(shot.t ?? 1, 0, 1);
    this.shown = index;
    const { w, h } = this;
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    const now = this.picture(index);
    if (t >= 1) ctx.drawImage(now, 0, 0, w, h);
    else {
      const before = this.picture(index - 1);
      ctx.drawImage(before, 0, 0, w, h);
      const zones = this.changed(index);
      // First every zone flips in its own time, then borders, ice and season follow.
      const melt = easeInOut(span(t, zones.length ? 0.5 : 0, 0.95));
      if (melt > 0) {
        ctx.globalAlpha = melt;
        ctx.drawImage(now, 0, 0, w, h);
        ctx.globalAlpha = 1;
      }
      zones.forEach((id, k) => {
        const local = span(t, (k / zones.length) * 0.3, (k / zones.length) * 0.3 + 0.7);
        if (local > 0) this.flip(ctx, now, id, index, local);
      });
    }
    ctx.restore();
  }

  /** The new owner's colours spread from the middle of the zone, and a ring runs out from it. */
  private flip(ctx: CanvasRenderingContext2D, now: HTMLCanvasElement, id: string, index: number, t: number): void {
    const { cam, w, h } = this;
    const color = factionColor(ownersAt(this.record, index)[id]);
    const c = geography.get(id)!.c;
    const grow = easeOut(span(t, 0, 0.42));
    const s = cam.z;
    ctx.save();
    ctx.translate(w / 2 - cam.x * s, h / 2 - cam.y * s);
    ctx.scale(s, s);
    ctx.save();
    hexPath(ctx, c, Math.max(0.02, grow * 1.02));
    ctx.clip();
    ctx.scale(1 / s, 1 / s);
    ctx.translate(-(w / 2 - cam.x * s), -(h / 2 - cam.y * s));
    ctx.drawImage(now, 0, 0, w, h);
    ctx.restore();
    ctx.lineJoin = 'round';
    const flash = 1 - span(t, 0, 0.5);
    if (flash > 0) {
      ctx.globalAlpha = flash * 0.55;
      ctx.fillStyle = mix(color, '#ffffff', 0.6);
      hexPath(ctx, c, grow);
      ctx.fill();
    }
    for (const [from, reach, width] of [[0.05, 1.5, 13], [0.22, 2.1, 6]]) {
      const k = span(t, from, from + 0.72);
      if (k <= 0 || k >= 1) continue;
      ctx.globalAlpha = 1 - k;
      ctx.strokeStyle = k < 0.25 ? '#ffffff' : color;
      ctx.lineWidth = width * (1 - k * 0.7);
      hexPath(ctx, c, 0.5 + easeOut(k) * reach);
      ctx.stroke();
    }
    ctx.restore();
  }

  /** Lets go of the pictures. The ground stays for the next board. */
  destroy(): void {
    this.pictures.clear();
    this.work = null;
    this.layer.width = this.layer.height = 1;
  }
}
