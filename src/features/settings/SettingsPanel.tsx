import { useId } from 'react';
import { MapLooks } from './MapLooks';
import { updateSettings, useSettings } from './settingsStore';
import type { Settings } from './settingsStore';
import { playSound } from '../../audio/eventSounds';
import './SettingsPanel.css';

type ToggleKey = 'reducedMotion' | 'shake' | 'flashes' | 'muted' | 'confirmEndTurn' | 'shortcuts';
type VolumeKey = 'musicVolume' | 'sfxVolume';

function Toggle({ field, title, help, settings }: { field: ToggleKey; title: string; help: string; settings: Settings }) {
  const id = useId();
  const on = settings[field];
  return (
    <div className="set-row">
      <label className="set-switch" htmlFor={id}>
        <span className="set-title">{title}</span>
        <input
          id={id}
          type="checkbox"
          role="switch"
          checked={on}
          aria-describedby={`${id}-help`}
          onChange={e => updateSettings({ [field]: e.target.checked })}
        />
        <span className="set-state" aria-hidden="true">{on ? 'On' : 'Off'}</span>
      </label>
      <p className="set-help" id={`${id}-help`}>{help}</p>
    </div>
  );
}

function Volume({ field, title, help, settings, onDone }: {
  field: VolumeKey; title: string; help: string; settings: Settings; onDone?: () => void;
}) {
  const id = useId();
  return (
    <div className="set-row">
      <label className="set-title" htmlFor={id}>{title}</label>
      <div className="set-slider">
        <input
          id={id}
          type="range"
          min="0"
          max="100"
          step="5"
          value={settings[field]}
          aria-describedby={`${id}-help`}
          onChange={e => updateSettings({ [field]: Number(e.target.value) })}
          onPointerUp={onDone}
          onKeyUp={onDone}
        />
        <output htmlFor={id}>{settings[field]}%</output>
      </div>
      <p className="set-help" id={`${id}-help`}>{help}</p>
    </div>
  );
}

const SPEEDS: { value: Settings['speed']; label: string }[] = [
  { value: 'normal', label: 'Normal' },
  { value: 'fast', label: 'Fast' },
  { value: 'instant', label: 'Instant' },
];

const SCENES: { value: Settings['scenes']; label: string }[] = [
  { value: 'on', label: 'On' },
  { value: 'first', label: 'First time only' },
  { value: 'off', label: 'Off' },
];

const BRIEFINGS: { value: Settings['briefing']; label: string }[] = [
  { value: 'auto', label: 'Automatic' },
  { value: 'full', label: 'Always in full' },
];

/** One choice out of a few, side by side. */
function Segments<T extends string>({ name, title, help, options, value, onPick }: {
  name: string; title: string; help: string; options: { value: T; label: string }[]; value: T; onPick: (value: T) => void;
}) {
  return (
    <fieldset className="set-row set-speed">
      <legend className="set-title">{title}</legend>
      <div className="set-segments">
        {options.map(option => (
          <label key={option.value} className={value === option.value ? 'set-picked' : undefined}>
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={value === option.value}
              onChange={() => onPick(option.value)}
            />
            {option.label}
          </label>
        ))}
      </div>
      <p className="set-help">{help}</p>
    </fieldset>
  );
}

/** Comfort and sound choices. Content only: the dialog frame belongs to the caller. */
export function SettingsPanel({ onClose }: { onClose: () => void }) {
  const settings = useSettings();

  return (
    <div className="set-panel">
      <h2 className="set-heading">Settings</h2>

      <fieldset className="set-group">
        <legend>Motion</legend>
        <Toggle field="reducedMotion" title="Reduced motion" settings={settings}
          help="Calms camera moves, sliding panels and other animation." />
        <Toggle field="shake" title="Screen shake" settings={settings}
          help="Lets the view jolt when a battle or a disaster hits." />
        <Toggle field="flashes" title="Flashes" settings={settings}
          help="Lets bright flashes mark explosions and alarms." />
        <Segments name="set-speed" title="Animation speed" options={SPEEDS} value={settings.speed}
          onPick={speed => updateSettings({ speed })}
          help="Sets how quickly turns and effects play out; instant skips them, and every cut scene." />
        <Segments name="set-scenes" title="Cut scenes" options={SCENES} value={settings.scenes}
          onPick={scenes => updateSettings({ scenes, intro: scenes === 'off' ? 'off' : 'auto' })}
          help="A few seconds for the big moments. Any key or tap ends one." />
      </fieldset>

      <fieldset className="set-group">
        <legend>Map</legend>
        <MapLooks value={settings.mapStyle} onPick={mapStyle => updateSettings({ mapStyle })} />
      </fieldset>

      <fieldset className="set-group">
        <legend>Sound</legend>
        <Volume field="musicVolume" title="Music volume" settings={settings}
          help="How loud the soundtrack plays." />
        <Volume field="sfxVolume" title="Effects volume" settings={settings} onDone={() => playSound('deal')}
          help="How loud claims, battles and alerts sound." />
        <Toggle field="muted" title="Mute everything" settings={settings}
          help="Silences music and effects without losing your volume levels." />
      </fieldset>

      <fieldset className="set-group">
        <legend>Turns</legend>
        <Toggle field="confirmEndTurn" title="Ask before ending a turn with unspent points" settings={settings}
          help="Warns you if you still have action points when you press End Turn." />
        <Segments name="set-briefing" title="Briefing after each turn" options={BRIEFINGS} value={settings.briefing}
          onPick={briefing => updateSettings({ briefing })}
          help="Automatic keeps the window for turns that need you. After a quiet one a slip over the map tells the news." />
      </fieldset>

      <fieldset className="set-group">
        <legend>Keyboard</legend>
        <Toggle field="shortcuts" title="Keyboard shortcuts" settings={settings}
          help="Lets single keys end the turn, pick zones and open sections. Press ? in a match for the list." />
      </fieldset>

      <button type="button" className="set-done" onClick={onClose}>Done</button>
    </div>
  );
}

export default SettingsPanel;
