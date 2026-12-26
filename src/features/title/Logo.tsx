import { useEffect, useRef } from 'react';
import { onPicturesLost, penOf } from '../map/util';
import { useSettings } from '../settings/settingsStore';
import { LOGO_H, LOGO_SETTLED, LOGO_W, drawLogo } from './lettering';

/** The letters fall once per visit, not every time the title comes back. */
let fallen = false;

export const Logo: React.FC = () => {
  const ref = useRef<HTMLCanvasElement>(null);
  const { reducedMotion } = useSettings();

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas && penOf(canvas, 'memory');
    if (!ctx) return;
    if (reducedMotion) {
      drawLogo(ctx, LOGO_SETTLED);
      return onPicturesLost([canvas], () => drawLogo(ctx, LOGO_SETTLED));
    }
    const from = performance.now() - (fallen ? LOGO_SETTLED * 1000 : 0);
    let frame = requestAnimationFrame(function tick(now) {
      frame = requestAnimationFrame(tick);
      const t = (now - from) / 1000;
      if (t > LOGO_SETTLED) fallen = true;
      // Between two sweeps of light nothing changes.
      if (t > LOGO_SETTLED + 0.2 && (t - 1.6) % 8 > 1.1) return;
      drawLogo(ctx, t);
    });
    const unlose = onPicturesLost([canvas], () => drawLogo(ctx, (performance.now() - from) / 1000));
    return () => {
      cancelAnimationFrame(frame);
      unlose();
    };
  }, [reducedMotion]);

  return (
    <h1 className="title-logo">
      <canvas ref={ref} width={LOGO_W} height={LOGO_H} aria-hidden="true" />
      <span className="title-sr">Arctic Dominion</span>
    </h1>
  );
};
