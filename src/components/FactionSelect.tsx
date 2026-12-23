import { useState } from 'react';
import { AudioControls } from '../app/titleSlots';
import { getPlayableFactions } from '../data/factions';
import { hasAutosave } from '../features/save/saveStore';
import { parseSeed } from '../game/rng';
import { RULES } from '../game/rules';
import { DEFEATS, VICTORY_GOALS } from '../game/victory';
import type { FactionId } from '../types/game';
import { Icon } from '../ui/Icon';
import type { IconName } from '../ui/Icon';
import { FACTION_VISUALS, factionColor } from '../ui/factionVisuals';
import { LEADER_NAMES, PixelPortrait } from './PixelArt';
import type { LeaderId } from './PixelArt';
import './FactionSelect.css';

interface FactionSelectProps {
  onSelect: (faction: FactionId, seed?: number) => void;
  /** Resumes the autosave. Returns what went wrong, or null. */
  onContinue: () => string | null;
  onOpenPanel: (panel: 'save' | 'settings' | 'help') => void;
}

const CAST: { id: LeaderId; from: string }[] = [
  { id: 'trump', from: 'USA' },
  { id: 'putin', from: 'Russia' },
  { id: 'xi', from: 'China' },
  { id: 'eu_president', from: 'EU' },
  { id: 'carney', from: 'Canada' },
  { id: 'frederiksen', from: 'Denmark' },
  { id: 'store', from: 'Norway' },
  { id: 'nato_chief', from: 'NATO' },
  { id: 'indigenous_elder', from: 'Arctic Council' },
  { id: 'kim', from: 'DPRK' },
  { id: 'macron', from: 'France' },
  { id: 'scholz', from: 'Germany' },
  { id: 'starmer', from: 'UK' },
  { id: 'stubb', from: 'Finland' },
  { id: 'modi', from: 'India' },
  { id: 'erdogan', from: 'Turkey' },
];

const SNOW = Array.from({ length: 28 }, (_, i) => ({
  left: `${(i * 37) % 100}%`,
  animationDelay: `${-((i * 53) % 24)}s`,
  animationDuration: `${16 + ((i * 7) % 14)}s`,
  scale: `${0.5 + ((i * 11) % 10) / 10}`,
}));

export const FactionSelect: React.FC<FactionSelectProps> = ({ onSelect, onContinue, onOpenPanel }) => {
  const [seedText, setSeedText] = useState('');
  const [canContinue] = useState(hasAutosave);
  const [problem, setProblem] = useState<string | null>(null);

  const play = (faction: FactionId): void =>
    onSelect(faction, seedText.trim() ? parseSeed(seedText) : undefined);

  const stats = (faction: ReturnType<typeof getPlayableFactions>[number]): [IconName, string, string][] => [
    ['influence', 'Influence', `${faction.resources.influencePoints}`],
    ['economy', 'Economy', `${faction.resources.economicOutput}`],
    ['legitimacy', 'Legitimacy', `${faction.resources.legitimacy}%`],
    ['icebreaker', 'Icebreakers', `${faction.resources.icebreakerCapacity}`],
    ['objectives', 'Zones', `${faction.controlledZones.length}`],
  ];

  return (
    <main className="title">
      <div className="title__sky" aria-hidden="true">
        <div className="title__aurora" />
        <div className="title__aurora title__aurora--two" />
        {SNOW.map((style, i) => <i key={i} style={style} />)}
      </div>

      <div className="title__tools">
        <AudioControls />
        <button className="ui-btn" onClick={() => onOpenPanel('save')}>Saved games</button>
        <button className="ui-btn" onClick={() => onOpenPanel('settings')}>Settings</button>
        <button className="ui-btn" onClick={() => onOpenPanel('help')}>How to play</button>
      </div>

      <header className="title__hero">
        <h1><span>Arctic</span> <span>Dominion</span></h1>
        <p>The ice is melting. The great powers are converging. You have {RULES.maxTurns} turns, from summer 2030 to winter 2039.</p>
        {canContinue && (
          <button className="ui-btn ui-btn--primary title__continue" onClick={() => setProblem(onContinue())}>
            <Icon name="play" />
            Continue your match
          </button>
        )}
        {problem && <p className="title__problem" role="alert">{problem}</p>}
      </header>

      <section className="title__pick" aria-labelledby="pick-heading">
        <div className="title__pick-head">
          <h2 id="pick-heading">{canContinue ? 'Or start again as' : 'Choose your power'}</h2>
          <label className="title__seed">
            <Icon name="dice" />
            <span>Seed</span>
            <input
              value={seedText}
              onChange={e => setSeedText(e.target.value)}
              placeholder="Random"
              maxLength={40}
              autoComplete="off"
              spellCheck={false}
              title="Same seed, same faction and same choices give the same match. Leave empty for a new one."
            />
          </label>
        </div>
        <div className="title__cards">
          {getPlayableFactions().map(faction => {
            const { leader } = FACTION_VISUALS[faction.id];
            return (
              <button
                key={faction.id}
                className="power"
                style={{ '--power': factionColor(faction.id) } as React.CSSProperties}
                onClick={() => play(faction.id)}
              >
                <span className="power__top">
                  {leader && <PixelPortrait leader={leader} size={84} />}
                  <span>
                    <strong>{faction.name}</strong>
                    {leader && <small>{LEADER_NAMES[leader]}</small>}
                  </span>
                </span>
                <span className="power__desc">{faction.description}</span>
                <span className="power__stats">
                  {stats(faction).map(([icon, label, value]) => (
                    <span key={label} title={label} aria-label={`${label}: ${value}`}>
                      <Icon name={icon} size={16} />
                      {value}
                    </span>
                  ))}
                </span>
                <span className="power__go">Play as {faction.shortName}<Icon name="chevronRight" /></span>
              </button>
            );
          })}
        </div>
      </section>

      <section className="title__ways">
        <div>
          <h2>Ways to win</h2>
          <dl>
            {VICTORY_GOALS.map(goal => (
              <div key={goal.type}><dt>{goal.name}</dt><dd>{goal.howToWin}</dd></div>
            ))}
          </dl>
        </div>
        <div className="title__lose">
          <h2>Ways to lose</h2>
          <dl>
            {DEFEATS.map(defeat => (
              <div key={defeat.type}><dt>{defeat.name}</dt><dd>{defeat.description}</dd></div>
            ))}
          </dl>
        </div>
      </section>

      <section className="title__cast">
        <h2>You will hear from</h2>
        <ul>
          {CAST.map(({ id, from }) => (
            <li key={id}>
              <PixelPortrait leader={id} size={56} />
              <strong>{LEADER_NAMES[id]}</strong>
              <span>{from}</span>
            </li>
          ))}
        </ul>
      </section>

      <footer className="title__credits">
        <p>Developed by <strong>Claude</strong> and <strong>Kaipability Ltd.</strong></p>
        <p>
          <a href="https://www.kaipability.com" target="_blank" rel="noopener noreferrer">kaipability.com</a>
          <a href="https://www.airl.io" target="_blank" rel="noopener noreferrer">airl.io</a>
          <a href="https://github.com/hum-ae-n/GreenlandWarGames" target="_blank" rel="noopener noreferrer">GitHub</a>
        </p>
        <p>© 2025 Kaipability Ltd. All Rights Reserved. This is a game, not real life.</p>
      </footer>
    </main>
  );
};

export default FactionSelect;
