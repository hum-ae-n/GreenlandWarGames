import type { CSSProperties, ReactNode } from 'react';
import { FactionIcon, LEADER_FACTIONS, PixelPortrait } from '../../components/PixelArt';
import type { FactionIconId, LeaderId, PortraitMood } from '../../components/PixelArt';
import type { FactionId } from '../../types/game';
import { FACTION_VISUALS } from '../../ui/factionVisuals';
import './LeaderStage.css';

/** Guests who lead no power in the match still bring their own colours. */
const GUEST_COLORS: Partial<Record<LeaderId, string>> = {
  kim: '#ff6b61', burnham: '#ffcf5a', macron: '#6f8bff', merz: '#d8b04a', nielsen: '#ff8a94',
  stubb: '#8fc3ff', modi: '#ffab4a', erdogan: '#ff7a6f', lukashenko: '#7fcf7a',
};

/** Greenland has a flag of its own, and its prime minister stands in front of it. */
const EMBLEMS: Partial<Record<LeaderId, FactionIconId>> = { nielsen: 'greenland' };

export const leaderColor = (leader: LeaderId): string =>
  GUEST_COLORS[leader] ?? FACTION_VISUALS[LEADER_FACTIONS[leader] as FactionId]?.color ?? 'var(--accent)';

interface LeaderStageProps {
  leader: LeaderId;
  mood: PortraitMood;
  speaking?: boolean;
  /** Size of the figure in pixels; a multiple of 32 keeps every pixel the same size. */
  size?: number;
  className?: string;
  children?: ReactNode;
}

/** A leader at the lectern, in front of the colours and the emblem of their power. */
export const LeaderStage: React.FC<LeaderStageProps> = ({
  leader, mood, speaking = false, size = 160, className = '', children,
}) => (
  <div className={`lstage lstage--${mood} ${className}`} style={{ '--side': leaderColor(leader) } as CSSProperties}>
    <div className="lstage__set" aria-hidden="true">
      <i className="lstage__beam" />
      <i className="lstage__beam lstage__beam--two" />
      <div className="lstage__emblem"><FactionIcon faction={EMBLEMS[leader] ?? (LEADER_FACTIONS[leader] as FactionIconId)} size={176} /></div>
      <i className="lstage__drape" />
      <i className="lstage__drape lstage__drape--right" />
    </div>
    {/* A new leader enters; a new mood only changes the face. */}
    <div key={leader} className="lstage__figure">
      <PixelPortrait leader={leader} size={size} mood={mood} speaking={speaking} />
    </div>
    <i className="lstage__floor" aria-hidden="true" />
    {children}
  </div>
);
