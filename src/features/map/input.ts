import type { Camera } from './camera';

export interface InputHost {
  camera: Camera;
  /** True while a cinematic owns the camera. */
  locked(): boolean;
  /** A finger or the button is down: whatever moves by itself stops here. */
  touched(): void;
  /** The last finger is up again, after a tap has been answered. */
  released(): void;
  /** Called whenever the user moves the camera, so the next frame redraws. */
  moved(): void;
  tap(x: number, y: number): void;
  doubleTap(x: number, y: number): void;
  hover(x: number, y: number): void;
  leave(): void;
}

interface Finger {
  x: number;
  y: number;
}

const TAP_SLOP = 7;
/** A thumb is not a pointer: it rolls. */
const THUMB_SLOP = 11;
const DOUBLE_MS = 320;

const PAN: Record<string, [number, number]> = {
  ArrowLeft: [0.7, 0], ArrowRight: [-0.7, 0], ArrowUp: [0, 0.7], ArrowDown: [0, -0.7],
};
const ZOOM: Record<string, number> = { '+': 1.35, '=': 1.35, '-': 1 / 1.35, _: 1 / 1.35 };

/** Arrow keys move the camera, plus and minus zoom. False for any other key. */
export const moveByKey = (cam: Camera, key: string): boolean => {
  if (PAN[key]) cam.fling(...PAN[key]);
  else if (ZOOM[key]) cam.smoothZoom(ZOOM[key], cam.w / 2, cam.h / 2);
  else return false;
  return true;
};

/** Pointer, wheel and keyboard control. Returns a function that removes every listener. */
export const attachInput = (el: HTMLElement, host: InputHost): (() => void) => {
  const cam = host.camera;
  const fingers = new Map<number, Finger>();
  let moved = false;
  let slop = TAP_SLOP;
  let start: Finger = { x: 0, y: 0 };
  let pinch = 0;
  let vx = 0;
  let vy = 0;
  let lastMove = 0;
  let lastTap = { at: -1e9, x: 0, y: 0 };

  const at = (e: PointerEvent | WheelEvent): Finger => {
    const r = el.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const spread = (): { d: number; x: number; y: number } => {
    const [a, b] = [...fingers.values()];
    return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  };

  const down = (e: PointerEvent): void => {
    if (e.button !== 0 || (e.target as HTMLElement).closest('[data-map-ui]')) return;
    const p = at(e);
    fingers.set(e.pointerId, p);
    el.setPointerCapture(e.pointerId);
    if (fingers.size === 1) {
      moved = false;
      start = p;
      vx = vy = 0;
      slop = e.pointerType === 'touch' ? THUMB_SLOP : TAP_SLOP;
      if (!host.locked()) host.touched();
    } else if (fingers.size === 2) {
      moved = true;
      pinch = spread().d;
    }
  };

  const move = (e: PointerEvent): void => {
    const p = at(e);
    const prev = fingers.get(e.pointerId);
    if (!prev) {
      if (e.pointerType !== 'touch' && !(e.target as HTMLElement).closest('[data-map-ui]')) host.hover(p.x, p.y);
      else host.leave();
      return;
    }
    if (host.locked()) {
      if (Math.hypot(p.x - start.x, p.y - start.y) > slop) moved = true;
      return;
    }
    if (fingers.size >= 2) {
      const before = spread();
      fingers.set(e.pointerId, p);
      const after = spread();
      cam.panBy(after.x - before.x, after.y - before.y);
      cam.zoomAt(after.d / pinch, after.x, after.y);
      pinch = after.d;
      host.moved();
      return;
    }
    if (!moved && Math.hypot(p.x - start.x, p.y - start.y) < slop) return;
    if (!moved) {
      moved = true;
      host.leave();
      el.classList.add('is-dragging');
    }
    const dt = Math.max(1, e.timeStamp - lastMove);
    vx = vx * 0.6 + ((p.x - prev.x) / dt) * 0.4;
    vy = vy * 0.6 + ((p.y - prev.y) / dt) * 0.4;
    lastMove = e.timeStamp;
    cam.panBy(p.x - prev.x, p.y - prev.y);
    fingers.set(e.pointerId, p);
    host.moved();
  };

  const up = (e: PointerEvent): void => {
    if (!fingers.delete(e.pointerId)) return;
    if (fingers.size > 0) return;
    el.classList.remove('is-dragging');
    if (moved) {
      if (!host.locked() && e.timeStamp - lastMove < 60) cam.fling(vx, vy);
      host.moved();
      return;
    }
    if (e.type === 'pointercancel' || host.locked()) {
      host.released();
      return;
    }
    const p = at(e);
    if (e.timeStamp - lastTap.at < DOUBLE_MS && Math.hypot(p.x - lastTap.x, p.y - lastTap.y) < 24) {
      lastTap.at = -1e9;
      host.doubleTap(p.x, p.y);
    } else {
      lastTap = { at: e.timeStamp, x: p.x, y: p.y };
      host.tap(p.x, p.y);
    }
    host.released();
  };

  const wheel = (e: WheelEvent): void => {
    if ((e.target as HTMLElement).closest('[data-map-scroll]')) return;
    e.preventDefault();
    if (host.locked()) return;
    const unit = e.deltaMode === 1 ? 18 : e.deltaMode === 2 ? 300 : 1;
    const delta = Math.max(-240, Math.min(240, e.deltaY * unit));
    const p = at(e);
    cam.smoothZoom(Math.exp(-delta * (e.ctrlKey ? 0.01 : 0.0022)), p.x, p.y);
    host.moved();
  };

  const keys = (e: KeyboardEvent): void => {
    if (e.target !== el || e.ctrlKey || e.metaKey || e.altKey || host.locked()) return;
    if (!moveByKey(cam, e.key)) return;
    e.preventDefault();
    host.moved();
  };

  const leave = (): void => host.leave();
  // Safari sends its own pinch events, which would zoom the page.
  const block = (e: Event): void => e.preventDefault();

  /**
   * After a tap the browser sends a click to whatever is under the finger by then. The card of the zone opens at once, so that
   * would be an order or a button of the map that nobody meant to press.
   */
  const lifted = (e: TouchEvent): void => {
    if (e.cancelable && !(e.target as HTMLElement).closest('[data-map-ui]')) e.preventDefault();
  };

  el.addEventListener('touchend', lifted, { passive: false });
  el.addEventListener('pointerdown', down);
  el.addEventListener('pointermove', move);
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', up);
  el.addEventListener('pointerleave', leave);
  el.addEventListener('wheel', wheel, { passive: false });
  el.addEventListener('keydown', keys);
  el.addEventListener('gesturestart', block);
  el.addEventListener('gesturechange', block);
  return () => {
    el.removeEventListener('touchend', lifted);
    el.removeEventListener('pointerdown', down);
    el.removeEventListener('pointermove', move);
    el.removeEventListener('pointerup', up);
    el.removeEventListener('pointercancel', up);
    el.removeEventListener('pointerleave', leave);
    el.removeEventListener('wheel', wheel);
    el.removeEventListener('keydown', keys);
    el.removeEventListener('gesturestart', block);
    el.removeEventListener('gesturechange', block);
  };
};
