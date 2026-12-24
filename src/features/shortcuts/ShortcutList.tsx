import { updateSettings, useSettings } from '../settings/settingsStore';
import { SHORTCUTS } from './keys';
import './shortcuts.css';

const GROUPS = [...new Set(SHORTCUTS.map(s => s.group))];

const MAP_KEYS = [
  { caps: ['Tab'], does: 'From control to control, then through the zones' },
  { caps: ['Enter'], does: 'Press a button or pick a zone' },
  { caps: ['←', '→', '↑', '↓'], does: 'Move the map while it has the focus' },
  { caps: ['+', '-'], does: 'Zoom the map while it has the focus' },
];

const Row: React.FC<{ caps: string[]; does: string }> = ({ caps, does }) => (
  <div className="keys__row">
    <dt>{caps.map(cap => <kbd key={cap}>{cap}</kbd>)}</dt>
    <dd>{does}</dd>
  </div>
);

/** Every shortcut of the match screen. Content only: the dialog frame belongs to the caller. */
export const ShortcutList: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const { shortcuts } = useSettings();
  return (
    <div className="keys">
      <h2>Keyboard shortcuts</h2>
      {!shortcuts && (
        <p className="keys__off">
          Single keys are switched off.
          <button type="button" className="ui-btn" onClick={() => updateSettings({ shortcuts: true })}>Switch on</button>
        </p>
      )}
      <div className="keys__groups">
        {GROUPS.map(group => (
          <section key={group}>
            <h3>{group}</h3>
            <dl>{SHORTCUTS.filter(s => s.group === group).map(s => <Row key={s.does} caps={s.caps} does={s.does} />)}</dl>
          </section>
        ))}
        <section className="keys__wide">
          <h3>Always</h3>
          <dl>{MAP_KEYS.map(k => <Row key={k.does} {...k} />)}</dl>
        </section>
      </div>
      <button type="button" className="ui-btn ui-btn--primary" onClick={onClose}>Done</button>
    </div>
  );
};
