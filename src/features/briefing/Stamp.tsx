import type { Season } from '../../types/game';

const HEX = 'M60 5l47.6 27.5v55L60 115 12.4 87.5v-55z';
const INNER = 'M60 14l39.8 23v46L60 106 20.2 83V37z';

/** The mark of the polar desk: a hexagon like the map's zones, with the season in its middle and the turn below. */
export const Stamp: React.FC<{ turn: number; season: Season }> = ({ turn, season }) => (
  <svg className="briefing__stamp" viewBox="0 0 120 120" aria-hidden="true">
    <defs>
      {/* Worn rubber: the ink misses a few spots, the same ones every time. */}
      <mask id="briefing-wear">
        <path d="M0 0h120v120H0z" fill="#fff" />
        <g fill="#000">
          {Array.from({ length: 34 }, (_, i) => (
            <circle key={i} cx={(i * 37 + 9) % 120} cy={(i * 53 + 17) % 120} r={0.6 + (i % 4) * 0.45} />
          ))}
        </g>
      </mask>
    </defs>
    <g mask="url(#briefing-wear)" fill="none" stroke="currentColor" strokeLinejoin="round">
      <path d={HEX} strokeWidth="5" />
      <path d={INNER} strokeWidth="1.6" />
      <g strokeWidth="3" strokeLinecap="round" transform="translate(60 45)">
        {season === 'summer' ? (
          <>
            <circle r="7" />
            {Array.from({ length: 8 }, (_, i) => <path key={i} d="M0-12v-6" transform={`rotate(${i * 45})`} />)}
          </>
        ) : (
          Array.from({ length: 6 }, (_, i) => (
            <path key={i} d="M0 0v-18M0-11l5-4M0-11l-5-4" transform={`rotate(${i * 60})`} />
          ))
        )}
      </g>
      <text
        x="60" y="90" textAnchor="middle" fill="currentColor" stroke="none"
        fontSize="24" fontWeight="900" fontFamily="var(--font-mono)"
      >
        T{String(turn).padStart(2, '0')}
      </text>
    </g>
  </svg>
);
