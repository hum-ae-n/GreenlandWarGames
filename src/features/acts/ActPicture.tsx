import { useEffect, useRef } from 'react';
import type { ActNumber } from '../../game/acts';
import { getSettings, useSettings } from '../settings/settingsStore';
import { runStage } from '../title/stage';
import { makeActPicture } from './picture';

/** The moment that is shown when nothing may move: the picture at its fullest. */
const STILL_AT = 3.1;

/** Fills its parent with the picture of an act. */
export const ActPicture: React.FC<{ act: ActNumber; still?: boolean }> = ({ act, still = false }) => {
  const canvas = useRef<HTMLCanvasElement>(null);
  const calm = useSettings().reducedMotion || still;
  useEffect(
    () => (canvas.current ? runStage(canvas.current, { make: makeActPicture(act, getSettings().flashes), still: calm ? STILL_AT : null }) : undefined),
    [act, calm],
  );
  return <div className="act-picture" aria-hidden="true"><canvas ref={canvas} /></div>;
};
