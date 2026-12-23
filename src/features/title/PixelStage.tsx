import { useEffect, useRef } from 'react';
import { useSettings } from '../settings/settingsStore';
import { runStage } from './stage';
import type { Painter } from './stage';

interface PixelStageProps {
  className: string;
  /** Must keep its identity between renders. */
  make: (w: number, h: number) => Painter;
  /** The moment shown when motion is off. */
  stillAt: number;
  grain?: (w: number, h: number) => number;
  looks?: boolean;
  fps?: number;
}

/** A living pixel picture that fills its box. Decoration only, so it is hidden from screen readers. */
export const PixelStage: React.FC<PixelStageProps> = ({ className, make, stillAt, grain, looks, fps }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  const { reducedMotion } = useSettings();

  useEffect(() => {
    if (!ref.current) return;
    return runStage(ref.current, { make, grain, looks, fps, still: reducedMotion ? stillAt : null });
  }, [make, grain, looks, fps, stillAt, reducedMotion]);

  return <div className={className} aria-hidden="true"><canvas ref={ref} /></div>;
};
