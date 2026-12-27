import { useState } from 'react';
import { LEADER_NAMES, PixelPortrait } from '../../components/PixelArt';
import type { LeaderId } from '../../components/PixelArt';
import { LEADERS } from '../../game/leaders';
import type { FactionId } from '../../types/game';
import { FACTION_VISUALS, UNCLAIMED_COLOR } from '../../ui/factionVisuals';
import { WORLD_LEADERS } from './worldLeaders';
import './WorldLeaders.css';

const colorOf = (id: LeaderId): string => FACTION_VISUALS[LEADERS[id].factionId as FactionId]?.color ?? UNCLAIMED_COLOR;

/** Every leader in the game in one row. A tap says who it is, a second tap sends them back. */
export const WorldLeaders: React.FC = () => {
  const [chosen, setChosen] = useState<LeaderId | null>(null);
  const line = WORLD_LEADERS.find(([id]) => id === chosen)?.[1];

  return (
    <section className="cast" aria-label="World leaders">
      <div className="cast-row">
        {WORLD_LEADERS.map(([id]) => (
          <button
            key={id} type="button" aria-label={LEADER_NAMES[id]} title={LEADER_NAMES[id]} aria-pressed={id === chosen}
            style={{ '--power': colorOf(id) } as React.CSSProperties} onClick={() => setChosen(id === chosen ? null : id)}
          >
            <PixelPortrait leader={id} size={44} />
          </button>
        ))}
      </div>
      <div role="status">
        {chosen && (
          <div className="cast-spot" key={chosen} style={{ '--power': colorOf(chosen) } as React.CSSProperties}>
            <PixelPortrait leader={chosen} size={64} />
            <p><strong>{LEADER_NAMES[chosen]}</strong><small>{LEADERS[chosen].title}</small>{line}</p>
          </div>
        )}
      </div>
    </section>
  );
};
