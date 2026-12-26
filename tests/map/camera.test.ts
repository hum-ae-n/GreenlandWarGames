import { describe, expect, it } from 'vitest';
import { Camera, NO_PADS, Visit, affordable } from '../../src/features/map/camera';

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

describe('a look at one zone', () => {
  const card = { ...NO_PADS, bottom: 280 };
  const start = (): Camera => {
    const cam = new Camera();
    cam.resize(412, 720, { ...NO_PADS, top: 62, bottom: 60 });
    return cam;
  };
  const taken = { ...NO_PADS, top: 62, bottom: 340 };
  /** Lets a glide run to its end. */
  const arrive = (cam: Camera, at = 0, ms = 400): void => { for (let t = at; t <= at + ms + 20; t += 20) cam.update(t, 20); };

  it('stands in the middle of what is free and large enough to read, also at the rim', () => {
    for (const spot of [{ x: 0, y: 0 }, { x: 450, y: 433 }, { x: 150, y: -433 }, { x: -450, y: 0 }]) {
      const cam = start();
      cam.room = card;
      const to = cam.near(spot, taken);
      expect(to.z).toBeGreaterThan(cam.fitZoom * 1.5);
      cam.set(to);
      expect(cam.toScreen(spot).x).toBeCloseTo(412 / 2, 0);
      expect(cam.toScreen(spot).y).toBeCloseTo(62 + (720 - 62 - 340) / 2, 0);
    }
  });

  it('never zooms out to get there', () => {
    const cam = start();
    cam.set({ x: 0, y: 0, z: 2 });
    expect(cam.near({ x: 150, y: 80 }, taken).z).toBe(2);
  });

  it('remembers the first view from zone to zone and goes back to it', () => {
    const cam = start();
    cam.set({ x: 40, y: -30, z: 0.5 });
    const visit = new Visit(cam);
    visit.open('alaska');
    cam.set({ x: 300, y: 200, z: 0.8 });
    visit.open('kara');
    cam.set({ x: -100, y: 200, z: 0.8 });
    const back = visit.close();
    expect(back).not.toBeNull();
    const to = cam.kept(back!);
    expect([to.x, to.y]).toEqual([40, -30]);
    expect(to.z).toBeCloseTo(0.5);
    expect(visit.zoneId).toBeNull();
  });

  it('goes back to the whole board in the size it has by then', () => {
    const cam = start();
    const visit = new Visit(cam);
    visit.open('alaska');
    cam.set({ x: 300, y: 200, z: 0.8 });
    cam.resize(800, 720);
    expect(cam.kept(visit.close()!)).toEqual(cam.home);
  });

  it('stays where the player has moved the map, and takes that as the view for the next zone', () => {
    const cam = start();
    const visit = new Visit(cam);
    visit.open('alaska');
    cam.set({ x: 300, y: 200, z: 0.8 });
    visit.took();
    expect(visit.close()).toBeNull();
    visit.open('alaska');
    visit.took();
    cam.set({ x: 100, y: 50, z: 0.7 });
    visit.open('kara');
    expect(cam.kept(visit.close()!).x).toBe(100);
  });

  it('leads home after a film', () => {
    const cam = start();
    const visit = new Visit(cam);
    visit.open('alaska');
    visit.took();
    visit.returnTo({ x: 0, y: 0, share: 1, fitted: true });
    expect(cam.kept(visit.close()!)).toEqual(cam.home);
    // Nothing is open: there is nothing to come back from.
    visit.returnTo({ x: 0, y: 0, share: 1, fitted: true });
    expect(visit.close()).toBeNull();
  });

  it('cuts instead of gliding when motion is reduced', () => {
    const cam = start();
    const to = cam.near({ x: 150, y: 80 }, taken);
    void cam.glide(to, 0, 0);
    expect(cam.gliding).toBe(false);
    expect(cam.z).toBe(to.z);
  });

  it('stops where a finger stops it', () => {
    const cam = start();
    void cam.glide(cam.near({ x: 300, y: 200 }, taken), 400, 0);
    cam.update(200, 20);
    const { x } = cam;
    cam.stop();
    arrive(cam, 220);
    expect(cam.x).toBe(x);
    expect(cam.busy).toBe(false);
  });

  it('bends a flight to another end without a jump and without taking longer', () => {
    const cam = start();
    void cam.glide(cam.near({ x: 300, y: 200 }, taken), 400, 0);
    cam.update(160, 20);
    const here = { x: cam.x, y: cam.y, z: cam.z };
    cam.room = card;
    const to = cam.near({ x: 300, y: 200 }, { ...taken, bottom: 420 });
    expect(cam.steer(to, 160)).toBe(true);
    cam.update(160, 0);
    expect(cam.x).toBeCloseTo(here.x, 3);
    expect(cam.y).toBeCloseTo(here.y, 3);
    expect(cam.z).toBeCloseTo(here.z, 5);
    cam.update(400, 20);
    expect(cam.gliding).toBe(false);
    expect(cam.y).toBeCloseTo(to.y, 3);
  });

  it('is not pulled in by the first touch after the card has gone', () => {
    const cam = start();
    cam.room = card;
    cam.set(cam.near({ x: 450, y: 616 }, taken));
    cam.room = NO_PADS;
    const { y } = cam;
    cam.panBy(0, 1);
    expect(Math.abs(cam.y - y)).toBeLessThan(3);
  });

  it('shows the whole board above a card, and never smaller than the room asks for', () => {
    const cam = start();
    const { z } = cam.home;
    cam.room = card;
    expect(cam.home.z).toBeLessThan(z);
    expect(cam.home.z).toBeGreaterThan(z * 0.7);
  });
});
