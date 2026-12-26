import { useEffect, useRef } from 'react';
import { onPicturesLost, penOf } from '../map/util';
import type { PlaceMoment, PlaceScene } from './scenes';

const W = 64;
const H = 44;
/** Pixel art has time: a picture every tenth of a second is plenty, and leaves the frames to the map. */
const STEP_MS = 100;
/** The moment that stands for all of them when nothing may move. */
const STILL_AT = 2.4;

// Nobody needs the painter before the first zone is open.
const loadPainter = () => import('./paint');
/** And landmarks open on turn 4. Without the picture the place is painted as it was. */
const loadLandmarks = () => import('../landmarks/art').then(m => m.drawLandmark, () => undefined);

interface VignetteProps {
  scene: PlaceScene;
  moment: PlaceMoment;
  still: boolean;
}

/** The small picture of a place. */
export const Vignette: React.FC<VignetteProps> = ({ scene, moment, still }) => {
  const canvas = useRef<HTMLCanvasElement>(null);
  const { owner, winter, ice, navy, site, storm, landmark } = moment;
  useEffect(() => {
    const element = canvas.current;
    // Small and rarely drawn: it stays in ordinary memory, where no phone loses parts of it.
    const ctx = element && penOf(element, 'memory', false);
    if (!element || !ctx) return;
    let over = false;
    let timer = 0;
    let forget: (() => void) | null = null;
    const began = performance.now();
    Promise.all([loadPainter(), landmark && loadLandmarks()]).then(([{ paintPlace }, drawLandmark]) => {
      if (over) return;
      const draw = (): void => paintPlace(ctx, scene, { owner, winter, ice, navy, site, storm, landmark }, STILL_AT + (still ? 0 : (performance.now() - began) / 1000), drawLandmark || undefined);
      draw();
      element.dataset.drawn = '';
      forget = onPicturesLost([element], draw);
      if (!still) timer = window.setInterval(() => { if (!document.hidden) draw(); }, STEP_MS);
    }, () => undefined);
    return () => {
      over = true;
      window.clearInterval(timer);
      forget?.();
    };
  }, [scene, owner, winter, ice, navy, site, storm, landmark, still]);
  return <canvas ref={canvas} className="place__picture" width={W} height={H} aria-hidden="true" />;
};
