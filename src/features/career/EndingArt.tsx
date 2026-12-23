// A small picture for each ending, drawn in code. One that has not been seen is only its outline.
import { Icon } from '../../ui/Icon';
import type { IconName } from '../../ui/Icon';
import type { EndType } from '../../game/events';

const LOOKS: Record<EndType, { icon: IconName; sky: [string, string]; ice: string }> = {
  hegemonic: { icon: 'crown', sky: ['#2b1d5c', '#d8893a'], ice: '#cfe9ff' },
  economic: { icon: 'coins', sky: ['#0d3b3a', '#d9b24a'], ice: '#d7f2ea' },
  diplomatic: { icon: 'handshake', sky: ['#12356b', '#7fc4ff'], ice: '#e2f3ff' },
  military: { icon: 'swords', sky: ['#1b2234', '#7a5a63'], ice: '#b9c8da' },
  scientific: { icon: 'eye', sky: ['#062a2e', '#37c99a'], ice: '#cdf5e6' },
  nobel_peace: { icon: 'dove', sky: ['#2c4a86', '#ffc9b0'], ice: '#f4f8ff' },
  points: { icon: 'trophy', sky: ['#0b2447', '#3f86c4'], ice: '#d6ecff' },
  nuclear_apocalypse: { icon: 'nuclear', sky: ['#2a0a05', '#ff7b2e'], ice: '#6d4a44' },
  regime_collapse: { icon: 'warning', sky: ['#1a1426', '#6b5a7c'], ice: '#a79fb8' },
  total_defeat: { icon: 'flag', sky: ['#0c1220', '#3a4a63'], ice: '#8696ad' },
  climate_catastrophe: { icon: 'world', sky: ['#3b1a0c', '#d96b45'], ice: '#2f6d86' },
};

export const EndingArt: React.FC<{ type: EndType; seen: boolean }> = ({ type, seen }) => {
  const { icon, sky, ice } = LOOKS[type];
  const sunken = type === 'climate_catastrophe';
  return (
    <span
      className={`career-art${seen ? '' : ' career-art--unseen'}`}
      style={seen ? ({ '--sky-top': sky[0], '--sky-low': sky[1], '--ice': ice } as React.CSSProperties) : undefined}
      aria-hidden="true"
    >
      <svg viewBox="0 0 120 70" preserveAspectRatio="none" shapeRendering="crispEdges">
        <path
          className="career-art__far"
          d="M0 52 L14 40 L22 44 L36 30 L48 46 L60 42 L74 50 L90 34 L100 41 L108 37 L120 48 L120 70 L0 70Z"
        />
        <path
          className="career-art__near"
          d={sunken
            ? 'M0 62 L30 60 L38 62 L70 61 L78 63 L120 60 L120 70 L0 70Z'
            : 'M0 60 L26 56 L40 61 L64 55 L82 62 L104 57 L120 61 L120 70 L0 70Z'}
        />
      </svg>
      <Icon name={icon} size={30} />
    </span>
  );
};
