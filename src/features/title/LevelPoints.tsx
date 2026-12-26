import { Icon } from '../../ui/Icon';
import './LevelPoints.css';

/** The rules of a level one by one. */
export const LevelPoints: React.FC<{ points: readonly string[] }> = ({ points }) => (
  <ul className="level-points">
    {points.map(point => <li key={point}>{point}</li>)}
  </ul>
);

interface MoreProps {
  open: boolean;
  onToggle(): void;
  /** What there is more of, for whoever only hears the button. */
  about: string;
  controls?: string;
}

/** Opens the small print. The same button on every page before a match, and in How to play. */
export const More: React.FC<MoreProps> = ({ open, onToggle, about, controls }) => (
  <button
    type="button" className={`more-btn${open ? ' is-open' : ''}`} aria-expanded={open} aria-controls={open ? controls : undefined}
    aria-label={`${open ? 'Less' : 'More'} about ${about}`} onClick={onToggle}
  >
    {open ? 'Less' : 'More'}<Icon name="chevronDown" size={16} />
  </button>
);
