// Every "More" of the game: a button that says of what, opens in place, and works by tap and by key.
import { useId, useState } from 'react';
import type { ReactNode } from 'react';
import { Icon } from '../../ui/Icon';
import './More.css';

export interface MoreButtonProps {
  /** What there is more of, as it stands after "More about": "Russia", "this crisis". Never changes while the thing is the same. */
  about: string;
  open: boolean;
  onToggle(): void;
  /** The id of what it opens. */
  controls?: string;
  /** Only the arrow, where the word has no room. The name stays. */
  small?: boolean;
  /** Stands before the word, such as the face of whoever has more to say. */
  children?: ReactNode;
  className?: string;
}

export const MoreButton: React.FC<MoreButtonProps> = ({ about, open, onToggle, controls, small = false, children, className = '' }) => (
  <button
    type="button" className={`tell-more${small ? ' tell-more--small' : ''}${open ? ' is-open' : ''}${className ? ` ${className}` : ''}`}
    aria-expanded={open} aria-controls={open ? controls : undefined} aria-label={`More about ${about}`}
    onClick={event => { event.stopPropagation(); onToggle(); }}
  >
    {children}
    {!small && <span>More</span>}
    <Icon name="chevronDown" size={16} />
  </button>
);

/** The button and what it opens, one under the other. */
export const More: React.FC<{ about: string; small?: boolean; className?: string; children: ReactNode }> = ({ about, small, className = '', children }) => {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div className={`more-box${className ? ` ${className}` : ''}`}>
      <MoreButton about={about} open={open} onToggle={() => setOpen(!open)} controls={id} small={small} />
      {open && <div id={id} className="more-box__body">{children}</div>}
    </div>
  );
};
