import { useEffect, useRef } from 'react';
import type { LandmarkId } from '../../game/landmarks';
import type { FactionId } from '../../types/game';
import { onPicturesLost, penOf } from '../map/util';
import { drawLandmark } from './art';

const SIZE = 32;

/** A landmark in 32 points, scaled up in whole steps only. The name must stand beside it. */
export const Picture: React.FC<{ id: LandmarkId; owner: FactionId; winter: boolean; scale?: 1 | 2 | 3 }> = ({ id, owner, winter, scale = 2 }) => {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const element = canvas.current;
    const ctx = element && penOf(element, 'memory');
    if (!element || !ctx) return;
    const draw = (): void => {
      ctx.clearRect(0, 0, SIZE, SIZE);
      drawLandmark(ctx, id, SIZE / 2, SIZE, SIZE, { winter, owner });
    };
    draw();
    return onPicturesLost([element], draw);
  }, [id, owner, winter]);
  return <canvas ref={canvas} className="lm-picture" width={SIZE} height={SIZE} style={{ width: SIZE * scale, height: SIZE * scale }} aria-hidden="true" />;
};
