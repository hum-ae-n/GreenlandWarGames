import type { Camera } from './camera';
import type { Scene } from './scene';
import { drawBoard, drawSurroundings, worldTransform } from './staticLayer';
import type { Shown } from './types';
import { makeCanvas } from './util';

/** Half the size of what the picture covers, in world units: every zone, and the sea routes as far as anybody looks. */
const HALF_X = 780;
const HALF_Y = 700;
/** Longest side in pixels. */
const MOST = 2200;

/**
 * One picture of all zones, for the way. Painting the zones is by far the dearest part of the map, so while the camera
 * moves this picture is copied at the size that is needed. On arrival the map is painted anew, and sharp.
 */
export class BoardPicture {
  private canvas = makeCanvas(1, 1);
  /** Pixels per world unit. 0 while there is no picture. */
  private scale = 0;
  private show: Shown | null = null;

  /** The zones have changed. */
  forget(): void {
    this.scale = 0;
  }

  /** Paints it ahead of time, so that no flight begins with a pause. */
  prepare(scene: Scene, cam: Camera, dpr: number, show: Shown): void {
    if (this.scale === 0 || this.show !== show) this.paint(scene, cam, Math.min(cam.z * dpr, MOST / (HALF_X * 2)), show);
  }

  draw(ctx: CanvasRenderingContext2D, scene: Scene, cam: Camera, dpr: number, show: Shown): void {
    const wanted = Math.min(cam.z * dpr, MOST / (HALF_X * 2));
    // A picture that is a little too large or too small will do for a second.
    if (this.scale === 0 || this.show !== show || wanted / this.scale > 1.5 || wanted / this.scale < 0.5) this.paint(scene, cam, wanted, show);
    drawSurroundings(ctx, cam, dpr, show, scene.look);
    worldTransform(ctx, cam, dpr);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(this.canvas, -HALF_X, -HALF_Y, HALF_X * 2, HALF_Y * 2);
  }

  private paint(scene: Scene, cam: Camera, scale: number, show: Shown): void {
    this.scale = scale;
    this.show = show;
    const w = Math.round(HALF_X * 2 * scale);
    const h = Math.round(HALF_Y * 2 * scale);
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    const ctx = this.canvas.getContext('2d')!;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.setTransform(scale, 0, 0, scale, w / 2, h / 2);
    drawBoard(ctx, scene, cam.z, show);
  }

  clear(): void {
    this.scale = 0;
    this.canvas.width = this.canvas.height = 0;
  }
}
