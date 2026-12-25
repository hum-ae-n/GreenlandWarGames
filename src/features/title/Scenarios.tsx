import { useEffect, useRef, useState } from 'react';
import { LEADER_NAMES, PixelPortrait } from '../../components/PixelArt';
import { FACTIONS } from '../../data/factions';
import { SCENARIOS, scenarioLength, scenarioMatch, turnsIn } from '../../data/scenarios';
import type { ScenarioInfo } from '../../data/scenarios';
import { DIFFICULTIES } from '../../game/difficulty';
import { Icon } from '../../ui/Icon';
import { FACTION_VISUALS } from '../../ui/factionVisuals';
import { readProfile } from '../career/profile';
import { Stars } from '../scenario/Stars';
import { PixelStage } from './PixelStage';
import { moveByArrow } from './arrowKeys';
import type { NewMatch } from './types';
import { makeVignette } from './vignettes';
import './NewGame.css';
import './Scenarios.css';

interface ScenariosProps {
  onStart(match: NewMatch): void;
  onBack(): void;
}

const grain = (): number => 2;
const MAKERS = Object.fromEntries(SCENARIOS.map(({ id, faction }) => [id, (w: number, h: number) => makeVignette(faction, w, h)]));

const ScenarioTile: React.FC<{ info: ScenarioInfo; best: number | undefined; onStart(): void }> = ({ info, best, onStart }) => {
  const { id, name, faction, brief, orders, difficulty } = info;
  const { color, leader } = FACTION_VISUALS[faction];
  return (
    <article className="pick-card scn-pick" style={{ '--power': color } as React.CSSProperties} aria-labelledby={`scn-${id}`}>
      <div className="pick-art">
        <PixelStage className="pick-scene" make={MAKERS[id]} stillAt={5} grain={grain} fps={14} />
        <span className="scn-pick__length">{turnsIn(info)} turns</span>
      </div>
      <div className="pick-who">
        {leader && <span className="pick-face"><PixelPortrait leader={leader} size={72} /></span>}
        <div className="pick-name">
          <h3 id={`scn-${id}`}>{name}</h3>
          <p>{FACTIONS[faction].shortName}{leader ? `, ${LEADER_NAMES[leader]}` : ''}</p>
        </div>
      </div>
      <div className="pick-body">
        <p className="scn-pick__brief">{brief}</p>
        <div className="scn-pick__orders">
          <h4>Orders from above</h4>
          <ol>{orders.map(order => <li key={order}>{order}</li>)}</ol>
        </div>
        <p className="scn-pick__foot">
          <span>{best === undefined ? 'Not played yet' : 'Best so far'}</span><Stars count={best ?? 0} />
          <small>{scenarioLength(info)}. {DIFFICULTIES.find(d => d.id === difficulty)?.name}.</small>
        </p>
      </div>
      <button type="button" className="pick-start" onClick={onStart} aria-label={`Start ${name}`}>
        <span>Take the orders</span><Icon name="chevronRight" size={22} />
      </button>
    </article>
  );
};

/** Four short matches. All of them are open from the start. */
export const Scenarios: React.FC<ScenariosProps> = ({ onStart, onBack }) => {
  const [best] = useState(() => readProfile().scenarios);
  const cards = useRef<HTMLDivElement>(null);
  const total = SCENARIOS.reduce((sum, { id }) => sum + (best[id] ?? 0), 0);

  useEffect(() => {
    cards.current?.querySelector<HTMLButtonElement>('.pick-start')?.focus({ preventScroll: true });
  }, []);

  return (
    <div
      className="pick scn-page"
      onKeyDown={event => {
        if (event.key === 'Escape') onBack();
        else moveByArrow(event);
      }}
    >
      <header className="pick-head">
        <button type="button" className="title-back" onClick={onBack}><Icon name="chevronLeft" size={20} />Back</button>
        <h2>Scenarios</h2>
        <p className="scn-page__total">{total} of {SCENARIOS.length * 3} stars</p>
      </header>
      <p className="scn-page__intro">
        The match has begun without you, and it is going the way you would expect. Each order carried out is a star, whoever wins.
        What has happened so far is partly true and mostly invented. The usual rules apply, also to you.
      </p>
      <div className="pick-cards" ref={cards}>
        {SCENARIOS.map(info => (
          <ScenarioTile key={info.id} info={info} best={best[info.id]} onStart={() => onStart(scenarioMatch(info))} />
        ))}
      </div>
    </div>
  );
};
