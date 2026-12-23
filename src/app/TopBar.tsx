import { useEffect, useRef, useState } from 'react';
import type { GameSession } from '../game/session';
import { LEADER_NAMES, PixelPortrait } from '../components/PixelArt';
import { FACTIONS } from '../data/factions';
import { RULES } from '../game/rules';
import { Icon } from '../ui/Icon';
import type { IconName } from '../ui/Icon';
import { FACTION_VISUALS } from '../ui/factionVisuals';
import { nuclearStatus } from './hud';
import { AudioControls } from './slots';
import { openPanel } from './store';
import type { PanelId } from './store';
import './TopBar.css';

const FLASH_MS = 1600;

/** A number that shows how much it just moved. */
const Stat: React.FC<{ icon: IconName; label: string; value: number; unit?: string }> = ({
  icon, label, value, unit = '',
}) => {
  const shown = Math.round(value);
  const previous = useRef(shown);
  const [change, setChange] = useState<{ amount: number; id: number } | null>(null);

  useEffect(() => {
    const amount = shown - previous.current;
    previous.current = shown;
    if (amount === 0) return;
    setChange(last => ({ amount, id: (last?.id ?? 0) + 1 }));
    const timer = window.setTimeout(() => setChange(null), FLASH_MS);
    return () => window.clearTimeout(timer);
  }, [shown]);

  return (
    <div className="stat-chip" title={`${label}: ${shown}${unit}`}>
      <Icon name={icon} size={17} />
      <span className="stat-chip__label">{label}</span>
      <span className="stat-chip__value">{shown}{unit}</span>
      {change && (
        <span key={change.id} className={`stat-chip__change ${change.amount > 0 ? 'is-up' : 'is-down'}`} aria-hidden="true">
          {change.amount > 0 ? '+' : ''}{change.amount}
        </span>
      )}
    </div>
  );
};

const TOOLS: { panel: PanelId; icon: IconName; label: string }[] = [
  { panel: 'save', icon: 'save', label: 'Saved games' },
  { panel: 'settings', icon: 'settings', label: 'Settings' },
  { panel: 'help', icon: 'help', label: 'How to play' },
  { panel: 'leave', icon: 'leave', label: 'Leave match' },
];

export const TopBar: React.FC<{ session: GameSession; compact: boolean }> = ({ session, compact }) => {
  const { game } = session;
  const me = game.playerFaction;
  const { color, leader } = FACTION_VISUALS[me];
  const res = game.factions[me].resources;
  const nuclear = nuclearStatus(game);
  const season = game.season === 'summer' ? 'Summer' : 'Winter';

  return (
    <header className="topbar">
      <div className="topbar__me" style={{ borderColor: color }}>
        {leader && <PixelPortrait leader={leader} size={compact ? 28 : 38} />}
        <div className="topbar__names">
          <strong style={{ color }}>{FACTIONS[me].shortName}</strong>
          {!compact && leader && <span>{LEADER_NAMES[leader]}</span>}
        </div>
      </div>

      <div className="topbar__date">
        <strong>{season} {game.year}</strong>
        <span>Turn {game.turn} of {RULES.maxTurns}</span>
        <div className="topbar__track" aria-hidden="true">
          <i style={{ transform: `scaleX(${Math.min(1, game.turn / RULES.maxTurns)})` }} />
        </div>
      </div>

      <div className="topbar__stats">
        <Stat icon="influence" label="Influence" value={res.influencePoints} />
        <Stat icon="economy" label="Economy" value={res.economicOutput} />
        <Stat icon="legitimacy" label="Legitimacy" value={res.legitimacy} unit="%" />
        <Stat icon="military" label="Readiness" value={res.militaryReadiness} unit="%" />
        <Stat icon="icebreaker" label="Icebreakers" value={res.icebreakerCapacity} />
      </div>

      <div
        className={`topbar__nuclear step-${nuclear.step}`}
        title={`Nuclear readiness: ${nuclear.label}. ${nuclear.cause}`}
      >
        <Icon name="nuclear" size={compact ? 18 : 24} />
        <div>
          <strong>{nuclear.label}</strong>
          <span>{nuclear.cause}</span>
        </div>
      </div>

      {!compact && (
        <div className="topbar__tools">
          <AudioControls />
          {TOOLS.map(tool => (
            <button
              key={tool.panel}
              className="ui-icon-btn"
              onClick={() => openPanel(tool.panel)}
              aria-label={tool.label}
              title={tool.label}
            >
              <Icon name={tool.icon} size={20} />
            </button>
          ))}
        </div>
      )}
    </header>
  );
};
