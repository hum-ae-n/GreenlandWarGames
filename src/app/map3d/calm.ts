import { getSettings } from '../../features/settings/settingsStore';

/** Idle motion stops when the player asked for calm. */
export const isCalm = (): boolean => getSettings().reducedMotion;
