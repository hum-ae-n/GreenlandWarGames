import './Stars.css';

const STAR = 'M12 2.5l2.9 6.2 6.8.8-5 4.7 1.3 6.7L12 17.6 6 20.9l1.3-6.7-5-4.7 6.8-.8z';

interface StarsProps {
  count: number;
  size?: number;
  /** The stars land one after the other. */
  landing?: boolean;
}

/** One to three stars for a scenario. */
export const Stars: React.FC<StarsProps> = ({ count, size = 20, landing = false }) => (
  <span className={`scn-stars${landing ? ' is-landing' : ''}`} role="img" aria-label={`${count} of 3 stars`}>
    {[1, 2, 3].map(n => (
      <span key={n} className={n <= count ? 'on' : undefined} style={{ '--n': n } as React.CSSProperties}>
        <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true"><path d={STAR} /></svg>
      </span>
    ))}
  </span>
);
