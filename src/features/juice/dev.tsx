// Development page for the juice pieces and every sound. Not part of the build.
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import '../../ui/tokens.css';
import { playSound, SOUNDS } from '../../audio/eventSounds';
import type { SoundId } from '../../audio/eventSounds';
import { updateSettings, useSettings } from '../settings/settingsStore';
import { Burst, CountUp, FloatingDelta, useShake } from '.';

const TONES = ['good', 'bad', 'gold'] as const;
const SIZES = ['small', 'medium', 'large'] as const;

const card: React.CSSProperties = {
  background: 'var(--bg-panel)', border: '1px solid var(--line)', borderRadius: 8, padding: 16,
};

function Dev() {
  const settings = useSettings();
  const [value, setValue] = useState(100);
  const [change, setChange] = useState({ amount: 0, n: 0 });
  const [runs, setRuns] = useState({ small: 0, medium: 0, large: 0 });
  const [tone, setTone] = useState<(typeof TONES)[number]>('gold');
  const [entry, setEntry] = useState(0);
  const { ref, shake } = useShake();

  const add = (amount: number) => {
    setValue(v => v + amount);
    setChange(c => ({ amount, n: c.n + 1 }));
  };
  const button = (label: string, onClick: () => void) => (
    <button key={label} id={label.replace('+', 'plus-').replace(/[^\w-]+/g, '-')} className="juice-press" onClick={onClick}>{label}</button>
  );
  const row: React.CSSProperties = { display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 12 };

  return (
    <main style={{ color: 'var(--text)', fontFamily: 'var(--font-ui)', padding: 12, display: 'grid', gap: 12, maxWidth: 560 }}>
      <div style={{ ...row, marginTop: 0 }}>
        {(['reducedMotion', 'shake', 'muted'] as const).map(key => (
          <label key={key}>
            <input
              id={key} type="checkbox" checked={settings[key]}
              onChange={e => {
                updateSettings({ [key]: e.target.checked });
                if (key === 'reducedMotion') document.documentElement.classList.toggle('calm', e.target.checked);
              }}
            /> {key}
          </label>
        ))}
      </div>

      <section style={card}>
        <div className="juice-host" style={{ display: 'inline-block', fontSize: 32, padding: '8px 16px' }}>
          <CountUp value={value} />
          <FloatingDelta value={change.amount} nonce={change.n} />
        </div>
        <div style={row}>
          {[1, 12, 250, -5, -80].map(n => button(`${n > 0 ? '+' : ''}${n}`, () => add(n)))}
        </div>
        <p>Signed, with a unit: <CountUp value={value - 100} unit="%" signed silent /></p>
      </section>

      <section ref={ref} style={card}>
        <div className="juice-host" style={{ height: 120, display: 'grid', placeItems: 'center' }}>
          Burst centre
          {SIZES.map(size => <Burst key={size} run={runs[size]} size={size} tone={tone} />)}
        </div>
        <div style={row}>
          {TONES.map(t => button(t === tone ? `${t} (on)` : t, () => setTone(t)))}
          {SIZES.map(size => button(`burst ${size}`, () => setRuns(r => ({ ...r, [size]: r[size] + 1 }))))}
          {button('shake light', () => shake('light'))}
          {button('shake heavy', () => shake('heavy'))}
          {button('entrance', () => setEntry(n => n + 1))}
        </div>
      </section>

      <section key={entry} className="juice-enter" style={card}>
        <span className="juice-pop" style={{ display: 'inline-block' }}>Entrance and pop</span>
        <div style={row}>
          {(Object.keys(SOUNDS) as SoundId[]).map(id => button(`sound ${id}`, () => playSound(id)))}
        </div>
      </section>
    </main>
  );
}

createRoot(document.getElementById('root')!).render(<Dev />);
