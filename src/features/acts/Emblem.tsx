import { FactionIcon } from '../../components/PixelArt';
import type { FactionIconId } from '../../components/PixelArt';
import type { FactionId } from '../../types/game';
import { FACTION_VISUALS, factionColor } from '../../ui/factionVisuals';
import './emblem.css';

const DRAWN: Partial<Record<FactionId, FactionIconId>> = {
  usa: 'usa', russia: 'russia', china: 'china', eu: 'eu', canada: 'canada', norway: 'norway', denmark: 'greenland', nato: 'nato',
};

/** The emblem of a power in a frame of its own colour. The name must stand beside it. */
export const Emblem: React.FC<{ faction: FactionId; size: number }> = ({ faction, size }) => {
  const drawn = DRAWN[faction];
  return (
    <span className="act-emblem" style={{ '--power': factionColor(faction), '--size': `${size}px` } as React.CSSProperties} aria-hidden="true">
      {drawn ? <FactionIcon faction={drawn} size={size} /> : <b>{FACTION_VISUALS[faction].code}</b>}
    </span>
  );
};
