import { useEffect, useRef, useState } from 'react';
import { LEADER_NAMES, PixelPortrait } from '../../components/PixelArt';
import type { LeaderId } from '../../components/PixelArt';
import { Icon } from '../../ui/Icon';
import { More } from './LevelPoints';
import './Credits.css';

/** Everybody who can speak in the game. */
export const CAST: { id: LeaderId; from: string }[] = [
  { id: 'trump', from: 'USA' },
  { id: 'putin', from: 'Russia' },
  { id: 'xi', from: 'China' },
  { id: 'eu_president', from: 'EU' },
  { id: 'carney', from: 'Canada' },
  { id: 'nielsen', from: 'Greenland' },
  { id: 'frederiksen', from: 'Denmark' },
  { id: 'store', from: 'Norway' },
  { id: 'nato_chief', from: 'NATO' },
  { id: 'indigenous_elder', from: 'Arctic Council' },
  { id: 'kim', from: 'DPRK' },
  { id: 'lukashenko', from: 'Belarus' },
  { id: 'macron', from: 'France' },
  { id: 'merz', from: 'Germany' },
  { id: 'burnham', from: 'UK' },
  { id: 'stubb', from: 'Finland' },
  { id: 'modi', from: 'India' },
  { id: 'erdogan', from: 'Türkiye' },
];

export const Credits: React.FC<{ onBack(): void }> = ({ onBack }) => {
  const [open, setOpen] = useState(false);
  const back = useRef<HTMLButtonElement>(null);

  useEffect(() => back.current?.focus({ preventScroll: true }), []);

  return (
    <div className="credits" onKeyDown={event => event.key === 'Escape' && onBack()}>
      <div className="credits-page">
        <button ref={back} type="button" className="title-back" onClick={onBack}><Icon name="chevronLeft" size={20} />Back</button>
        <h2>Credits</h2>
        <p>Developed by <strong>Claude</strong> and <strong>Kaipability Ltd.</strong></p>
        <p className="credits-links">
          <a href="https://www.kaipability.com" target="_blank" rel="noopener noreferrer">kaipability.com</a>
          <a href="https://www.airl.io" target="_blank" rel="noopener noreferrer">airl.io</a>
          <a href="https://github.com/hum-ae-n/GreenlandWarGames" target="_blank" rel="noopener noreferrer">GitHub</a>
        </p>
        <h3>You will hear from<More open={open} onToggle={() => setOpen(!open)} about="the cast" /></h3>
        <ul>
          {CAST.map(({ id, from }) => (
            <li key={id}>
              <PixelPortrait leader={id} size={56} />
              <strong>{LEADER_NAMES[id]}</strong>
              {open && <span>{from}</span>}
            </li>
          ))}
        </ul>
        {open && <p className="credits-cast-note">Leaders as of December 2026. The ice is allowed to change. They are not.</p>}
        <p className="credits-legal">© 2026 Kaipability Ltd. All Rights Reserved. A game, not real life. We checked.</p>
      </div>
    </div>
  );
};
