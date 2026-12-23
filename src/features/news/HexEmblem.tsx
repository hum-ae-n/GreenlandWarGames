import { useMemo } from 'react';
import { ZONES } from '../../data/zones';
import { factionColor } from '../../ui/factionVisuals';
import type { Owners } from './newsworthy';

const SIZE = 10;
const ROOT3 = Math.sqrt(3);
const HEXES = Object.values(ZONES).map(zone => ({
  id: zone.id,
  x: SIZE * 1.5 * zone.hex.q,
  y: SIZE * ROOT3 * (zone.hex.r + zone.hex.q / 2),
}));
const PAD = SIZE * 1.4;
const LEFT = Math.min(...HEXES.map(h => h.x)) - PAD;
const TOP = Math.min(...HEXES.map(h => h.y)) - PAD;
const WIDTH = Math.max(...HEXES.map(h => h.x)) + PAD - LEFT;
const HEIGHT = Math.max(...HEXES.map(h => h.y)) + PAD - TOP;

const outline = (x: number, y: number, r: number): string =>
  Array.from({ length: 6 }, (_, i) => {
    const angle = (i * Math.PI) / 3;
    return `${(x + r * Math.cos(angle)).toFixed(1)},${(y + r * Math.sin(angle)).toFixed(1)}`;
  }).join(' ');

/** The Arctic in the colours of whoever held each zone, with the zone in the news marked. */
export const HexEmblem: React.FC<{ owners: Owners; zoneId?: string; label: string }> = ({ owners, zoneId, label }) => {
  const shapes = useMemo(() => HEXES.map(h => ({ ...h, points: outline(h.x, h.y, SIZE * 0.93) })), []);
  const marked = shapes.find(h => h.id === zoneId);
  return (
    <svg className="emblem" viewBox={`${LEFT} ${TOP} ${WIDTH} ${HEIGHT}`} role="img" aria-label={label}>
      {shapes.map(h => (
        <polygon
          key={h.id}
          points={h.points}
          fill={factionColor(owners[h.id])}
          fillOpacity={owners[h.id] ? 0.85 : 0.3}
          stroke="#0b1626"
          strokeWidth="0.8"
        />
      ))}
      {marked && (
        <g className="emblem__mark">
          <polygon points={outline(marked.x, marked.y, SIZE * 1.12)} fill="none" stroke="#fff" strokeWidth="2.4" />
          <circle cx={marked.x} cy={marked.y} r="2.6" fill="#fff" />
        </g>
      )}
    </svg>
  );
};
