import { useEffect, useRef, useState } from 'react';
import { penOf, sizeCanvas } from '../map/util';
import { getSettings } from '../settings/settingsStore';
import { BURSTS, easeOut, makeParticles } from './logic';
import type { BurstSize } from './logic';

type Tone = 'good' | 'bad' | 'gold';

// The token colours (--good, --bad, --warn) with a lighter and a deeper shade of each.
const SHADES: Record<Tone, [string, string, string]> = {
  good: ['#5bd68a', '#b6f5cc', '#2f9e63'],
  bad: ['#ff6b61', '#ffc0ba', '#c23b33'],
  gold: ['#ffc93c', '#fff0b8', '#e08e1b'],
};

const Sparks: React.FC<{ tone: Tone; size: BurstSize; onDone: () => void }> = ({ tone, size, onDone }) => {
  const canvas = useRef<HTMLCanvasElement>(null);
  const side = BURSTS[size].radius * 2;

  useEffect(() => {
    const context = canvas.current && penOf(canvas.current);
    if (!context) {
      onDone();
      return;
    }
    const scale = Math.min(2, window.devicePixelRatio || 1);
    sizeCanvas(context.canvas, side * scale, side * scale);
    const particles = makeParticles(size);
    const start = performance.now();
    let frame = requestAnimationFrame(function draw(now) {
      const elapsed = Math.max(0, now - start);
      context.setTransform(scale, 0, 0, scale, 0, 0);
      context.clearRect(0, 0, side, side);
      let alive = false;
      for (const p of particles) {
        const t = elapsed / p.life;
        if (t >= 1) continue;
        alive = true;
        const out = easeOut(t);
        context.globalAlpha = t < 0.6 ? 1 : (1 - t) / 0.4;
        context.fillStyle = SHADES[tone][p.shade];
        context.fillRect(
          Math.round(side / 2 + p.dx * out - p.side / 2),
          Math.round(side / 2 + p.dy * out + side * 0.1 * t * t - p.side / 2),
          p.side, p.side,
        );
      }
      if (alive) frame = requestAnimationFrame(draw);
      else onDone();
    });
    return () => cancelAnimationFrame(frame);
  }, [tone, size, side, onDone]);

  return <canvas ref={canvas} className="juice-burst" style={{ width: side, height: side }} aria-hidden="true" />;
};

interface BurstProps {
  /** Each increase plays one burst. The value at first mount does not. */
  run: number;
  tone?: Tone;
  size?: BurstSize;
}

/** Pixel sparks from the middle of the parent, which needs `position: relative`. */
export const Burst: React.FC<BurstProps> = ({ run, tone = 'gold', size = 'medium' }) => {
  const last = useRef(run);
  const [playing, setPlaying] = useState<number | null>(null);
  const [done] = useState(() => () => setPlaying(null));

  useEffect(() => {
    if (run > last.current && !getSettings().reducedMotion) setPlaying(run);
    last.current = run;
  }, [run]);

  return playing === null ? null : <Sparks key={playing} tone={tone} size={size} onDone={done} />;
};
