import { useState } from 'react';
import type { FactionId, GameState } from '../../types/game';
import { UNCLAIMED_COLOR, factionColor } from '../../ui/factionVisuals';
import { emblemUrl } from './emblems';
import { spriteUrl } from './sprites';
import type { SpriteName } from './sprites';

interface MapLegendProps {
  gameState: GameState;
  /** Owner on display, which can lag behind the real one while a turn plays. */
  ownerOf: (zoneId: string) => FactionId | null;
  startOpen: boolean;
}

/** Marks that are drawn, not sprites. Each has a shape of its own. */
const MARKS: { id: string; label: string; icon?: SpriteName }[] = [
  { id: 'claim', label: 'You can claim' },
  { id: 'watch', label: 'Rivals in reach' },
  { id: 'danger', label: 'Attack expected', icon: 'strike' },
  { id: 'ice', label: 'Frozen, ships needed' },
  { id: 'lead', label: 'Frozen, you get through' },
  { id: 'route', label: 'Open sea route' },
  { id: 'storm', label: 'Closed by weather', icon: 'storm' },
  { id: 'intent', label: 'Rival\'s next move' },
  { id: 'rough', label: 'Its rough direction' },
  { id: 'prize', label: 'Contested, turns left', icon: 'cup' },
  { id: 'support', label: 'Local support, earliest vote', icon: 'ballot' },
  { id: 'project', label: 'Grand project', icon: 'crane' },
];

const HEX = '8,1 15,4.8 15,11.2 8,15 1,11.2 1,4.8';
const FLAKE = 'M8 4.4v7.2M4.9 6.2l6.2 3.6M11.1 6.2 4.9 9.8';

/** The three things that water can be besides open. Each has a shape of its own, as on the map. */
const WATER: Record<string, JSX.Element> = {
  ice: (
    <svg className="map-legend__mark is-ice" viewBox="0 0 16 16" aria-hidden="true">
      <polygon points={HEX} /><path d={FLAKE} />
    </svg>
  ),
  lead: (
    <svg className="map-legend__mark is-lead" viewBox="0 0 16 16" aria-hidden="true">
      <polygon points={HEX} /><path d="M1.6 8.6 6 11l4-1.6 4.4 2.2" />
    </svg>
  ),
  route: (
    <svg className="map-legend__mark is-route" viewBox="0 0 16 16" aria-hidden="true">
      <path d="M1.5 11.5C5 4 9 13 14.5 4.5" />
    </svg>
  ),
};

const SYMBOLS: { icon: SpriteName; label: string }[] = [
  { icon: 'choke', label: 'Chokepoint' },
  { icon: 'shield', label: 'Garrison' },
  { icon: 'oil', label: 'Oil' },
  { icon: 'gas', label: 'Gas' },
  { icon: 'minerals', label: 'Minerals' },
  { icon: 'fish', label: 'Fish' },
  { icon: 'shipping', label: 'Shipping' },
];

export const MapLegend = ({ gameState, ownerOf, startOpen }: MapLegendProps) => {
  const [open, setOpen] = useState(startOpen);
  const counts = new Map<FactionId | null, number>();
  Object.keys(gameState.zones).forEach(id => {
    const o = ownerOf(id);
    counts.set(o, (counts.get(o) ?? 0) + 1);
  });
  const free = counts.get(null) ?? 0;
  const owners = [...counts]
    .filter((e): e is [FactionId, number] => e[0] !== null)
    .sort((a, b) => b[1] - a[1]);

  return (
    <section className={`map-legend${open ? ' is-open' : ''}`} data-map-ui aria-label="Map legend">
      <button type="button" className="map-legend__toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span>Legend</span>
        <span className="map-legend__chevron" aria-hidden="true" />
      </button>
      {open && (
        <div className="map-legend__body" data-map-scroll>
          <ul className="map-legend__owners">
            {owners.map(([id, n]) => (
              <li key={id} className={id === gameState.playerFaction ? 'is-you' : undefined}>
                <img src={emblemUrl(id)} alt="" />
                <span>{gameState.factions[id]?.shortName ?? id}{id === gameState.playerFaction ? ' (you)' : ''}</span>
                <b>{n}</b>
              </li>
            ))}
            {free > 0 && (
              <li>
                <i className="is-free" style={{ borderColor: UNCLAIMED_COLOR }} />
                <span>Unclaimed</span>
                <b>{free}</b>
              </li>
            )}
          </ul>
          <ul className="map-legend__symbols">
            {MARKS.map(m => (
              <li key={m.id}>
                {m.id in WATER ? WATER[m.id] : m.icon ? <img src={spriteUrl(m.icon)} alt="" /> : (
                  <svg className={`map-legend__mark is-${m.id}`} viewBox="0 0 16 16" aria-hidden="true">
                    {m.id === 'intent' || m.id === 'rough'
                      ? <circle cx="8" cy="8" r="6" />
                      : <polygon points={HEX} style={m.id === 'claim' ? { stroke: factionColor(gameState.playerFaction) } : undefined} />}
                  </svg>
                )}
                <span>{m.label}</span>
              </li>
            ))}
            {SYMBOLS.map(s => (
              <li key={s.icon}>
                <img src={spriteUrl(s.icon)} alt="" />
                <span>{s.label}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
};
