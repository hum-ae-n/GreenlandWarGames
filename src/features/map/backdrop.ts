import { getSettings } from '../settings/settingsStore';
import type { Ambient } from './ambient';
import type { Camera } from './camera';
import { WORLD_X, WORLD_Y } from './geometry';
import type { Scene } from './scene';
import { CELL, iceRadius, terrainPainter } from './terrain';
import type { Vec } from './util';

const FADE_MS = 900;

/** Terrain and sky: small pictures that the browser scales and moves, which costs next to nothing. */
export class Backdrop {
  private terrain: HTMLCanvasElement | null = null;
  private painter: ReturnType<typeof terrainPainter> | null = null;
  private fading = new Map<HTMLCanvasElement, ReturnType<typeof setTimeout>>();
  private key = '';
  /** The ground is scaled up softly. */
  private smooth = false;

  constructor(private stage: HTMLElement, private ambient: Ambient) {
    ambient.sky.className = 'living-map__world living-map__world--sky';
  }

  get painting(): boolean {
    return this.painter !== null;
  }

  /** Starts a new terrain picture when the season or the ice changed. */
  refresh(scene: Scene, gradual: boolean): void {
    const { season, globalIceExtent } = scene.state;
    const { look } = scene;
    const key = `${look.id}|${season}|${Math.round(globalIceExtent)}|${Object.keys(scene.state.routesOpened ?? {})}`;
    if (key === this.key) return;
    this.key = key;
    this.smooth = look.smooth;
    this.ambient.configure(scene);
    this.painter = terrainPainter(season, iceRadius(globalIceExtent, season), look);
    // The first picture is needed at once; later ones are painted a little per frame.
    if (!gradual || document.hidden) this.paint(Infinity);
  }

  /** Continues painting. Returns true when a new picture went up. */
  paint(budgetMs: number): boolean {
    const image = this.painter?.(budgetMs);
    if (!image) return false;
    this.painter = null;
    const old = this.terrain;
    image.className = `living-map__world${this.smooth ? ' living-map__world--soft' : ''}`;
    this.stage.prepend(image);
    this.terrain = image;
    if (!old) return true;
    const s = getSettings();
    if (s.reducedMotion || s.speed === 'instant' || document.hidden) old.remove();
    else {
      // The old picture lies on top and fades away.
      old.style.opacity = '0';
      this.fading.set(old, setTimeout(() => {
        old.remove();
        this.fading.delete(old);
      }, FADE_MS));
    }
    return true;
  }

  /** True while the season changes over: two pictures are up then. */
  get changing(): boolean {
    return this.painter !== null || this.fading.size > 0;
  }

  /** Copies a picture of the world as the camera sees it into another one, whose corner lies at x, y on screen. */
  private copy(ctx: CanvasRenderingContext2D, cam: Camera, c: HTMLCanvasElement, at: Vec, width: number, corner: Vec): void {
    const p = cam.toScreen(at);
    ctx.drawImage(c, p.x - corner.x, p.y - corner.y, width * cam.z, ((width * c.height) / c.width) * cam.z);
  }

  drawGround(ctx: CanvasRenderingContext2D, cam: Camera, corner: Vec = { x: 0, y: 0 }): void {
    if (!this.terrain) return;
    ctx.imageSmoothingEnabled = this.smooth;
    this.copy(ctx, cam, this.terrain, { x: -WORLD_X, y: -WORLD_Y }, this.terrain.width * CELL, corner);
  }

  /** The ground of a part of the world, however far it reaches: beyond the edge of the picture lies its mirror image. */
  drawEndless(ctx: CanvasRenderingContext2D, area: Camera): void {
    const { terrain } = this;
    if (!terrain) return;
    ctx.imageSmoothingEnabled = this.smooth;
    const [w, h] = [WORLD_X * 2 * area.z, WORLD_Y * 2 * area.z];
    const mid = area.toScreen({ x: 0, y: 0 });
    for (let i = Math.floor(-mid.x / w + 0.5); i <= Math.floor((area.w - mid.x) / w + 0.5); i++) {
      for (let j = Math.floor(-mid.y / h + 0.5); j <= Math.floor((area.h - mid.y) / h + 0.5); j++) {
        ctx.save();
        ctx.translate(mid.x + i * w, mid.y + j * h);
        ctx.scale(i % 2 ? -1 : 1, j % 2 ? -1 : 1);
        ctx.drawImage(terrain, -w / 2, -h / 2, w, h);
        ctx.restore();
      }
    }
  }

  drawSky(ctx: CanvasRenderingContext2D, cam: Camera, corner: Vec = { x: 0, y: 0 }): void {
    ctx.imageSmoothingEnabled = true;
    const { w, ...at } = this.ambient.skyBox;
    this.copy(ctx, cam, this.ambient.sky, at, w, corner);
  }

  place(cam: Camera): void {
    const put = (c: HTMLCanvasElement, x: number, y: number, width: number): void => {
      const p = cam.toScreen({ x, y });
      c.style.transform = `translate(${p.x}px, ${p.y}px) scale(${(width * cam.z) / c.width})`;
    };
    const ground = [...this.fading.keys()];
    if (this.terrain) ground.push(this.terrain);
    ground.forEach(c => put(c, -WORLD_X, -WORLD_Y, c.width * CELL));
    const { x, y, w } = this.ambient.skyBox;
    put(this.ambient.sky, x, y, w);
  }

  destroy(): void {
    this.painter = null;
    this.fading.forEach((timer, c) => {
      clearTimeout(timer);
      c.remove();
    });
    this.fading.clear();
    this.terrain?.remove();
    this.ambient.sky.remove();
  }
}
