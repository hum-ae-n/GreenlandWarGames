import { getChiptuneEngine } from '../../audio/ChiptuneEngine';
import { getSettings, updateSettings } from '../settings/settingsStore';

/** What the music button does: silence if anything can be heard, otherwise music at a volume that can. */
export const toggleMusic = (): void => {
  const engine = getChiptuneEngine();
  if (engine.isAudible()) {
    updateSettings({ muted: true });
    return;
  }
  updateSettings(getSettings().musicVolume > 0 ? { muted: false } : { muted: false, musicVolume: 30 });
  engine.start();
};
