import { describe, expect, it } from 'vitest';
import { Camera, NO_PADS } from '../../src/features/map/camera';
import { Board } from '../../src/features/map/geometry';
import {
  CLOUD_IN_MS, SETTLE_MS, SWEEP_FROM, SWEEP_MS, Shot, TILT_FLY, TILT_REST, eyeFor, project, reachOf, shotAllowed, sweepAt, unproject,
} from '../../src/features/map/orbit';
import type { Pose } from '../../src/features/map/orbit';
import { game } from './helpers';

const SIZES = [[360, 440], [412, 720], [844, 390], [860, 740]] as const;
const ANGLES = Array.from({ length: 21 }, (_, i) => sweepAt(i / 20));

/** The camera close to a zone, and the pose around it. */
const over = (id: string, [w, h]: readonly [number, number], turn: { yaw: number; tilt: number }): { cam: Camera; pose: Pose; board: Board } => {
  const board = new Board(game.zones);
  const cam = new Camera();
  cam.resize(w, h);
  cam.set(cam.near(board.get(id)!.c, { ...NO_PADS, bottom: h * 0.4 }));
  return { cam, board, pose: { ...turn, ...cam.toScreen(board.get(id)!.c), eye: eyeFor(w, h) } };
};

describe('the pose of the drone shot', () => {
  it('leaves the chosen hexagon where it is at every angle', () => {
    for (const size of SIZES) for (const turn of ANGLES) {
      const { pose } = over('svalbard', size, turn);
      const p = project(pose, pose);
      expect([p.x, p.y, p.k]).toEqual([pose.x, pose.y, 1]);
    }
  });

  it('changes nothing when it is flat', () => {
    const p = project({ x: 31, y: 400 }, { yaw: 0, tilt: 0, x: 200, y: 200, eye: 900 });
    expect(p).toEqual({ x: 31, y: 400, k: 1 });
  });

  it('makes what is behind the hexagon smaller and what is in front of it larger', () => {
    const pose = { yaw: 0, tilt: TILT_FLY, x: 200, y: 200, eye: 900 };
    expect(project({ x: 200, y: 50 }, pose).k).toBeLessThan(1);
    expect(project({ x: 200, y: 350 }, pose).k).toBeGreaterThan(1);
  });

  it('finds the hexagon under every point where one is drawn, at every angle and size', () => {
    for (const size of SIZES) for (const turn of ANGLES) for (const id of ['north_pole', 'alaska', 'giuk_gap']) {
      const { cam, pose, board } = over(id, size, turn);
      board.zones.forEach(z => {
        // The middle, and a point close to each border.
        [[0, 0], [80, 0], [-80, 0], [0, 78], [0, -78]].forEach(([dx, dy]) => {
          const flat = cam.toScreen({ x: z.c.x + dx, y: z.c.y + dy });
          const seen = project(flat, pose);
          if (seen.x < 0 || seen.y < 0 || seen.x > size[0] || seen.y > size[1]) return;
          expect(board.zoneAt(cam.toWorld(unproject(seen, pose)))).toBe(z.id);
        });
      });
    }
  });

  it('never looks further than the sheet reaches, and never up to the horizon', () => {
    for (const [w, h] of SIZES) {
      const at = { x: w / 2, y: h * 0.35 };
      const eye = eyeFor(w, h);
      const reach = reachOf(w, h, at, eye);
      expect(Math.max(reach.right - reach.left, reach.bottom - reach.top)).toBeLessThan(Math.max(w, h) * 4.5);
      for (let i = 0; i <= 60; i++) {
        const pose = { ...sweepAt(i / 60), ...at, eye };
        expect(eye * Math.cos(pose.tilt) - at.y * Math.sin(pose.tilt)).toBeGreaterThan(eye * 0.2);
        [[0, 0], [w, 0], [0, h], [w, h]].forEach(([x, y]) => {
          const p = unproject({ x, y }, pose);
          expect(p.x).toBeGreaterThan(reach.left - 24);
          expect(p.x).toBeLessThan(reach.right + 24);
          expect(p.y).toBeGreaterThan(reach.top - 24);
          expect(p.y).toBeLessThan(reach.bottom + 24);
        });
      }
    }
  });
});

describe('the course of the shot', () => {
  it('goes half way round in one direction and ends with the map the usual way up', () => {
    expect(sweepAt(0).yaw).toBeCloseTo(SWEEP_FROM);
    expect(Math.abs(SWEEP_FROM)).toBeCloseTo(Math.PI);
    ANGLES.slice(1).forEach((a, i) => expect(a.yaw).toBeGreaterThan(ANGLES[i].yaw));
    expect(sweepAt(1).yaw).toBeCloseTo(0);
    expect(sweepAt(1).tilt).toBeCloseTo(TILT_REST);
    expect(Math.max(...ANGLES.map(a => a.tilt))).toBeCloseTo(TILT_FLY);
  });

  const flying = (): Shot => {
    const shot = new Shot();
    shot.begin(0);
    shot.update(CLOUD_IN_MS);
    expect(shot.cloud).toBe(1);
    expect(shot.posed).toBe(false);
    shot.uncover(1000);
    shot.update(1000 + SWEEP_MS * 0.4);
    return shot;
  };

  it('waits behind the cloud for its pictures, sweeps and rests', () => {
    const shot = flying();
    expect(shot.phase).toBe('sweep');
    shot.update(1000 + SWEEP_MS);
    expect([shot.phase, shot.yaw, shot.cloud]).toEqual(['rest', -0, 0]);
    expect(shot.tilt).toBeCloseTo(TILT_REST);
    expect(shot.moving).toBe(false);
  });

  it('stands still under a finger and settles when it is lifted', () => {
    const shot = flying();
    const { yaw, tilt } = shot;
    shot.hold(2000);
    shot.update(2500);
    expect([shot.yaw, shot.tilt]).toEqual([yaw, tilt]);
    shot.release(2500);
    shot.update(2500 + SETTLE_MS);
    expect(shot.phase).toBe('rest');
    expect(shot.yaw).toBeCloseTo(0);
  });

  it('ends in a blink on a press, and goes flat in a blink for the next zone', () => {
    const shot = flying();
    shot.settle(2000);
    expect(shot.playing).toBe(false);
    shot.update(2000 + SETTLE_MS);
    expect(shot.phase).toBe('rest');
    shot.level(3000);
    shot.level(3100);
    shot.update(3000 + SETTLE_MS);
    expect([shot.flat, shot.yaw, shot.tilt]).toEqual([true, -0, 0]);
    shot.drop();
    expect([shot.phase, shot.posed]).toEqual(['off', false]);
  });

  it('never tilts when it is stopped in the cloud, and leaves no cloud behind', () => {
    for (const stop of ['hold', 'settle', 'level'] as const) {
      const shot = new Shot();
      shot.begin(0);
      shot.update(CLOUD_IN_MS / 2);
      shot[stop](100);
      shot.uncover(110);
      shot.update(100 + SETTLE_MS);
      expect([shot.phase, shot.cloud, shot.posed]).toEqual(['off', 0, false]);
    }
    const shot = flying();
    shot.drop();
    shot.update(9999);
    expect([shot.phase, shot.cloud]).toEqual(['off', 0]);
  });
});

describe('who gets the shot', () => {
  const usual = { droneShot: true, reducedMotion: false, speed: 'normal' };
  it('everybody, unless something speaks against it', () => {
    expect(shotAllowed(usual, false, false)).toBe(true);
    expect(shotAllowed({ ...usual, speed: 'fast' }, false, false)).toBe(true);
    expect(shotAllowed({ ...usual, droneShot: false }, false, false)).toBe(false);
    expect(shotAllowed({ ...usual, reducedMotion: true }, false, false)).toBe(false);
    expect(shotAllowed({ ...usual, speed: 'instant' }, false, false)).toBe(false);
    // The device asks for less motion, or pictures are on Safe.
    expect(shotAllowed(usual, true, false)).toBe(false);
    expect(shotAllowed(usual, false, true)).toBe(false);
  });
});
