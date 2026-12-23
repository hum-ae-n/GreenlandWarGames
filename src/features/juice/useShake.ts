import { useMemo, useRef } from 'react';
import type { RefObject } from 'react';
import { getSettings } from '../settings/settingsStore';
import { SHAKES, shakeOffsets } from './logic';
import type { ShakeStrength } from './logic';

/**
 * Put `ref` on the box to shake and call `shake` when something with real stakes happens:
 * 'light' for a claim taken from you or a warning, 'heavy' for a battle or a nuclear step.
 * Never for routine clicks: shake that happens all the time stops meaning anything.
 * Does nothing with reduced motion or with screen shake switched off.
 */
export const useShake = (): { ref: RefObject<HTMLDivElement>; shake(strength: ShakeStrength): void } => {
  const ref = useRef<HTMLDivElement>(null);
  const running = useRef<{ animation: Animation; strength: ShakeStrength } | null>(null);

  return useMemo(() => ({
    ref,
    shake: (strength: ShakeStrength) => {
      const settings = getSettings();
      if (settings.reducedMotion || !settings.shake || !ref.current?.animate) return;
      const current = running.current;
      // A light knock never cuts a heavy one short.
      if (current?.animation.playState === 'running') {
        if (current.strength === 'heavy' && strength === 'light') return;
        current.animation.cancel();
      }
      // `translate` leaves any `transform` the element already has alone.
      const frames = shakeOffsets(strength).map(([x, y]) => ({ translate: `${x}px ${y}px` }));
      running.current = { animation: ref.current.animate(frames, SHAKES[strength].ms), strength };
    },
  }), []);
};
