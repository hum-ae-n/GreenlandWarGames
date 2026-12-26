import { describe, expect, it } from 'vitest';
import { Camera, NO_PADS, affordable } from '../../src/features/map/camera';

const phone = (): Camera => {
  const cam = new Camera();
  cam.resize(360, 441);
  return cam;
};

describe('a camera that keeps clear of the controls', () => {
  it('frames the board in what the controls leave free', () => {
    const cam = new Camera();
    cam.resize(844, 284, { ...NO_PADS, right: 56 });
    // The middle of the board is in the middle of the free part, not of the screen.
    expect(cam.toScreen({ x: 0, y: 0 }).x).toBeCloseTo((844 - 56) / 2);
    expect(cam.isFitted).toBe(true);
  });

  it('stays fitted when the margins change', () => {
    const cam = phone();
    cam.resize(360, 441, { ...NO_PADS, top: 62, bottom: 60 });
    expect(cam.isFitted).toBe(true);
    expect(cam.z).toBeCloseTo(cam.fitZoom);
    expect(cam.toScreen({ x: 0, y: 0 }).y).toBeCloseTo(62 + (441 - 122) / 2);
  });

  it('gives way where the margins would take the board away', () => {
    const want = { ...NO_PADS, top: 60, bottom: 60 };
    expect(affordable(360, 640, want)).toEqual(want);
    const low = affordable(360, 180, want);
    expect(low.top + low.bottom).toBeLessThan(60);
    expect(low.top).toBeCloseTo(low.bottom);
    const cam = new Camera();
    cam.resize(360, 180);
    const whole = cam.fitZoom;
    cam.resize(360, 180, low);
    expect(cam.fitZoom).toBeGreaterThanOrEqual(whole * 0.8 - 1e-9);
  });

  it('keeps the picture where it is when a sheet takes room and gives it back', () => {
    const cam = phone();
    const spot = { x: 120, y: -200 };
    const before = cam.toScreen(spot);
    cam.resize(360, 132, NO_PADS, true);
    expect(cam.toScreen(spot).x).toBeCloseTo(before.x);
    expect(cam.toScreen(spot).y).toBeCloseTo(before.y);
    cam.resize(360, 441, NO_PADS, true);
    expect(cam.toScreen(spot).y).toBeCloseTo(before.y);
  });
});
