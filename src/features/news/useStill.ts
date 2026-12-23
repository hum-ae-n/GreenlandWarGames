import { useMediaQuery } from '../../ui/useMediaQuery';
import { useSettings } from '../settings/settingsStore';

/** True when movement is switched off, in the game's settings or in the system's. */
export const useStill = (): boolean => {
  const { reducedMotion } = useSettings();
  const system = useMediaQuery('(prefers-reduced-motion: reduce)');
  return reducedMotion || system;
};
