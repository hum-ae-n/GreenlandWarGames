import { useState, useSyncExternalStore } from 'react';
import { getChiptuneEngine } from '../audio/ChiptuneEngine';
import { updateSettings, useSettings } from '../features/settings/settingsStore';
import './AudioControls.css';

/** One button that always tells the truth about the music, and its volume. */
export function AudioControls() {
  const [engine] = useState(getChiptuneEngine);
  const { musicVolume, muted } = useSettings();
  const audible = useSyncExternalStore(
    fn => engine.subscribe(fn),
    () => engine.isAudible(),
  );

  const toggle = () => {
    if (audible) {
      updateSettings({ muted: true });
      return;
    }
    updateSettings(musicVolume > 0 ? { muted: false } : { muted: false, musicVolume: 30 });
    engine.start();
  };

  const label = audible ? 'Mute sound' : 'Play music';

  return (
    <div className="audio-controls" data-audio-control>
      <button type="button" className={`audio-toggle${audible ? ' audio-on' : ''}`} onClick={toggle} aria-label={label} title={label}>
        <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
          <path d="M3 9h4l5-4v14l-5-4H3z" fill="currentColor" />
          {audible ? (
            <path d="M15.5 8.5a5 5 0 0 1 0 7M18 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          ) : (
            <path d="M16 9l6 6M22 9l-6 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          )}
        </svg>
        <span className="audio-state">{audible ? 'On' : muted ? 'Muted' : 'Off'}</span>
      </button>
      <label className="audio-volume">
        <span className="audio-sr">Music volume</span>
        <input
          type="range"
          min="0"
          max="100"
          value={musicVolume}
          onChange={e => updateSettings({ musicVolume: Number(e.target.value) })}
        />
        <span className="audio-value" aria-hidden="true">{musicVolume}%</span>
      </label>
    </div>
  );
}

export default AudioControls;
