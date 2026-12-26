import { useEffect, useMemo, useRef, useState } from 'react';
import { LEADER_NAMES, PixelPortrait } from '../../components/PixelArt';
import { FACTIONS, PLAYABLE_FACTIONS } from '../../data/factions';
import { CHALLENGE, DEFAULT_DIFFICULTY, DIFFICULTIES } from '../../game/difficulty';
import type { DifficultyId } from '../../game/difficulty';
import { MODIFIERS } from '../../game/modifiers';
import type { ModifierId } from '../../game/modifiers';
import { parseSeed } from '../../game/rng';
import { SIGNATURES } from '../../game/signatures';
import type { FactionId } from '../../types/game';
import { Icon } from '../../ui/Icon';
import type { IconName } from '../../ui/Icon';
import { FACTION_VISUALS } from '../../ui/factionVisuals';
import { LevelPoints } from './LevelPoints';
import { ModifierPicker } from './ModifierPicker';
import { PixelStage } from './PixelStage';
import { moveByArrow } from './arrowKeys';
import { startingResources } from './starting';
import type { NewMatch } from './types';
import { makeVignette } from './vignettes';
import './NewGame.css';

interface NewGameProps {
  firstVisit: boolean;
  onStart(match: NewMatch): void;
  onBack(): void;
}

const cardGrain = (): number => 2;
const MAKERS = Object.fromEntries(
  PLAYABLE_FACTIONS.map(id => [id, (w: number, h: number) => makeVignette(id, w, h)]),
) as Record<FactionId, (w: number, h: number) => ReturnType<typeof makeVignette>>;

const STAR = 'M12 2.5l2.9 6.2 6.8.8-5 4.7 1.3 6.7L12 17.6 6 20.9l1.3-6.7-5-4.7 6.8-.8z';

const Stars: React.FC<{ count: number }> = ({ count }) => (
  <span className="pick-stars" role="img" aria-label={`Challenge ${count} of 4`}>
    {[1, 2, 3, 4].map(n => (
      <svg key={n} viewBox="0 0 24 24" width="16" height="16" className={n <= count ? 'on' : undefined}><path d={STAR} /></svg>
    ))}
  </span>
);

const PowerCard: React.FC<{ id: FactionId; difficulty: DifficultyId; onStart(): void }> = ({ id, difficulty, onStart }) => {
  const faction = FACTIONS[id];
  const { color, leader } = FACTION_VISUALS[id];
  const rating = CHALLENGE[id];
  const own = SIGNATURES[id];
  const start = startingResources(id, difficulty);
  const stats: [IconName, string, string][] = [
    ['objectives', 'Zones', `${faction.controlledZones.length}`],
    ['economy', 'Economy', `${start.economicOutput}`],
    ['influence', 'Influence', `${start.influencePoints}`],
    ['legitimacy', 'Legitimacy', `${start.legitimacy}%`],
    ['icebreaker', 'Icebreakers', `${start.icebreakerCapacity}`],
  ];

  return (
    <article className="pick-card" style={{ '--power': color } as React.CSSProperties} aria-labelledby={`pick-${id}`}>
      <div className="pick-art">
        <PixelStage className="pick-scene" make={MAKERS[id]} stillAt={5} grain={cardGrain} fps={14} />
      </div>
      <div className="pick-who">
        {leader && <span className="pick-face"><PixelPortrait leader={leader} size={72} /></span>}
        <div className="pick-name">
          <h3 id={`pick-${id}`}>{faction.name}</h3>
          {leader && <p>{LEADER_NAMES[leader]}</p>}
        </div>
      </div>
      <div className="pick-body">
        {rating && (
          <p className="pick-rating">
            <span className="pick-challenge"><small>Challenge</small><Stars count={rating.stars} /></span>
            <span>{rating.why}</span>
          </p>
        )}
        <dl className="pick-stats" aria-label="Starts with">
          {stats.map(([icon, label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd><Icon name={icon} size={16} />{value}</dd>
            </div>
          ))}
        </dl>
        {own && (
          <dl className="pick-own">
            <div className="is-order"><dt>Order: {own.orderName}</dt><dd>{own.orderText}</dd></div>
            <div className="is-weak"><dt>Weakness: {own.weaknessName}</dt><dd>{own.weaknessText}</dd></div>
            <div className="is-opening"><dt>Your start</dt><dd>{own.opening}</dd></div>
          </dl>
        )}
      </div>
      <button type="button" className="pick-start" onClick={onStart} aria-label={`Start as ${faction.name}`}>
        <span>Start as {faction.shortName}</span><Icon name="chevronRight" size={22} />
      </button>
    </article>
  );
};

/** One screen for the whole choice: the power, how hard, any modifiers, and the seed for those who share one. */
export const NewGame: React.FC<NewGameProps> = ({ firstVisit, onStart, onBack }) => {
  const [difficulty, setDifficulty] = useState<DifficultyId>(DEFAULT_DIFFICULTY);
  const [guided, setGuided] = useState(firstVisit);
  const [seedText, setSeedText] = useState('');
  const [modifiers, setModifiers] = useState<ModifierId[]>([]);
  const root = useRef<HTMLDivElement>(null);
  const cards = useRef<HTMLDivElement>(null);
  const rules = useRef<HTMLElement>(null);
  const level = useMemo(() => DIFFICULTIES.find(d => d.id === difficulty), [difficulty]);

  useEffect(() => {
    cards.current?.querySelector<HTMLButtonElement>('.pick-start')?.focus({ preventScroll: true });
  }, []);

  const start = (faction: FactionId): void => {
    const seed = seedText.trim() ? parseSeed(seedText) : undefined;
    onStart({
      faction, difficulty, guided,
      ...(seed === undefined ? {} : { seed }),
      ...(modifiers.length > 0 ? { modifiers } : {}),
    });
  };

  const toRules = (): void => {
    rules.current?.scrollIntoView({ block: 'start' });
    rules.current?.querySelector<HTMLInputElement>('input:checked')?.focus({ preventScroll: true });
  };

  return (
    <div
      ref={root}
      className="pick"
      onKeyDown={event => {
        if (event.key === 'Escape') onBack();
        else moveByArrow(event);
      }}
    >
      <header className="pick-head">
        <button type="button" className="title-back" onClick={onBack}><Icon name="chevronLeft" size={20} />Back</button>
        <h2>Choose your power</h2>
        <button type="button" className="pick-level" onClick={toRules}>
          <span>{level?.name}{guided ? ', guided' : ''}{modifiers.length > 0 ? `, ${modifiers.length} modifier${modifiers.length > 1 ? 's' : ''}` : ''}</span>
          <u>Change</u>
        </button>
      </header>

      <div className="pick-cards" ref={cards}>
        {PLAYABLE_FACTIONS.map(id => <PowerCard key={id} id={id} difficulty={difficulty} onStart={() => start(id)} />)}
      </div>

      <section className="pick-rules" ref={rules} aria-labelledby="pick-rules-title">
        <fieldset
          className="pick-levels"
          // The chosen level has all its rules to show and takes the wider column.
          style={{ '--level-columns': DIFFICULTIES.map(d => `minmax(0, ${d.id === difficulty ? 2.1 : 1}fr)`).join(' ') } as React.CSSProperties}
        >
          <legend id="pick-rules-title">Difficulty</legend>
          {DIFFICULTIES.map(({ id, name, points }) => (
            <label key={id} className={id === difficulty ? 'on' : undefined}>
              <input type="radio" name="difficulty" value={id} checked={id === difficulty} onChange={() => setDifficulty(id)} />
              <strong>{name}</strong>
              {id === difficulty
                ? <LevelPoints points={points} />
                : <span className="pick-first">{points[0]}</span>}
            </label>
          ))}
        </fieldset>

        <div className="pick-extra">
          <label className="pick-guide">
            <input type="checkbox" checked={guided} onChange={event => setGuided(event.target.checked)} />
            <span>Guide me through the first turns</span>
          </label>
          <details className="pick-seed">
            <summary><Icon name="dice" />Seed{seedText.trim() ? `: ${seedText.trim()}` : ''}</summary>
            <div>
              <label htmlFor="pick-seed">Play the same match as someone else</label>
              <input
                id="pick-seed"
                value={seedText}
                onChange={event => setSeedText(event.target.value)}
                placeholder="Random"
                maxLength={40}
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                aria-describedby="pick-seed-help"
              />
              <p id="pick-seed-help">A number or any words. The same seed, power, difficulty and choices give the same match.</p>
            </div>
          </details>
        </div>
      </section>

      {MODIFIERS.length > 0 && <ModifierPicker chosen={modifiers} onChange={setModifiers} />}
    </div>
  );
};
