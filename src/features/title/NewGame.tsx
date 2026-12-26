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
import { AllyPicker } from './AllyPicker';
import { LevelPoints, More } from './LevelPoints';
import { ModifierPicker } from './ModifierPicker';
import { PixelStage } from './PixelStage';
import { WorldLeaders } from './WorldLeaders';
import { moveByArrow } from './arrowKeys';
import { startingResources } from './starting';
import type { NewMatch } from './types';
import { makeVignette } from './vignettes';
import './NewGame.css';

interface NewGameProps {
  firstVisit: boolean;
  offerGuide: boolean;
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

interface PowerCardProps {
  id: FactionId;
  difficulty: DifficultyId;
  /** Shows the small print too. */
  open: boolean;
  ally: FactionId | null;
  onAlly(ally: FactionId | null): void;
  onMore(): void;
  onStart(): void;
}

const PowerCard: React.FC<PowerCardProps> = ({ id, difficulty, open, ally, onAlly, onMore, onStart }) => {
  const faction = FACTIONS[id];
  const { color, leader } = FACTION_VISUALS[id];
  const rating = CHALLENGE[id];
  const own = SIGNATURES[id];
  const start = startingResources(id, difficulty);
  const stats: [IconName, string, string][] = [
    ['flag', 'Zones', `${faction.controlledZones.length}`],
    ['economy', 'Economy', `${start.economicOutput}`],
    ['influence', 'Influence', `${start.influencePoints}`],
    ['legitimacy', 'Legitimacy', `${start.legitimacy}%`],
    ['icebreaker', 'Icebreakers', `${start.icebreakerCapacity}`],
  ];

  return (
    <article className="pick-card" data-power={id} style={{ '--power': color } as React.CSSProperties} aria-labelledby={`pick-${id}`}>
      <div className="pick-art">
        <PixelStage className="pick-scene" make={MAKERS[id]} stillAt={5} grain={cardGrain} fps={14} />
      </div>
      <div className="pick-who">
        {leader && <span className="pick-face"><PixelPortrait leader={leader} size={72} /></span>}
        <div className="pick-name">
          <h3 id={`pick-${id}`}>{faction.shortName}</h3>
          {rating && <Stars count={rating.stars} />}
        </div>
      </div>
      <div className="pick-body">
        {own && <p className="pick-line">{own.line}</p>}
        <dl className={`pick-stats${open ? ' is-named' : ''}`} aria-label="Starts with">
          {stats.map(([icon, label, value]) => (
            <div key={label} title={label}>
              <dt>{label}</dt>
              <dd><Icon name={icon} size={16} />{value}</dd>
            </div>
          ))}
        </dl>
        {open && (
          <div className="pick-own" id={`pick-${id}-more`}>
            <p>{leader && <strong>{LEADER_NAMES[leader]}. </strong>}{rating?.why}</p>
            {own && (
              <dl>
                <div className="is-order"><dt>Order: {own.orderName}</dt><dd>{own.orderText}</dd></div>
                <div className="is-weak"><dt>Weakness: {own.weaknessName}</dt><dd>{own.weaknessText}</dd></div>
                <div className="is-opening"><dt>Your start</dt><dd>{own.opening}</dd></div>
              </dl>
            )}
          </div>
        )}
        <More open={open} onToggle={onMore} about={faction.shortName} controls={`pick-${id}-more`} />
        <AllyPicker power={id} ally={ally} onChange={onAlly} />
      </div>
      <button type="button" className="pick-start" onClick={onStart} aria-label={`Start as ${faction.shortName}`}>
        <span>Start<i> as {faction.shortName}</i></span><Icon name="chevronRight" size={22} />
      </button>
    </article>
  );
};

const isStill = (): boolean =>
  document.documentElement.classList.contains('calm') || window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * One screen for the whole choice: the power, how hard, any modifiers, and the seed for those who share one.
 * On a phone the cards lie side by side in a strip, and four faces above it turn to each of them.
 */
export const NewGame: React.FC<NewGameProps> = ({ firstVisit, offerGuide, onStart, onBack }) => {
  // The first match is for finding the buttons. Rivals who stumble and a fuller purse leave room for that; the next one starts level.
  const [difficulty, setDifficulty] = useState<DifficultyId>(firstVisit ? 'observer' : DEFAULT_DIFFICULTY);
  const [guided, setGuided] = useState(offerGuide);
  const [seedText, setSeedText] = useState('');
  const [seedOpen, setSeedOpen] = useState(false);
  const [modifiers, setModifiers] = useState<ModifierId[]>([]);
  const [allies, setAllies] = useState<Partial<Record<FactionId, FactionId | null>>>({});
  const [rulesOpen, setRulesOpen] = useState(false);
  const [twists, setTwists] = useState(false);
  const [shown, setShown] = useState(0);
  const [told, setTold] = useState<FactionId | null>(null);
  const cards = useRef<HTMLDivElement>(null);
  const level = useMemo(() => DIFFICULTIES.find(d => d.id === difficulty), [difficulty]);

  useEffect(() => {
    cards.current?.querySelector<HTMLButtonElement>('.pick-start')?.focus({ preventScroll: true });
  }, []);

  const start = (faction: FactionId): void => {
    const ally = allies[faction];
    const seed = seedText.trim() ? parseSeed(seedText) : undefined;
    onStart({
      faction, difficulty, guided,
      ...(seed === undefined ? {} : { seed }),
      ...(modifiers.length > 0 ? { modifiers } : {}),
      ...(ally ? { ally } : {}),
    });
  };

  // In the strip a card left open would keep its neighbours as tall as itself.
  const show = (index: number): void => {
    setShown(index);
    if (index !== shown) setTold(null);
  };

  const turnTo = (index: number): void => {
    const strip = cards.current;
    const card = strip?.children[index];
    if (!strip || !(card instanceof HTMLElement)) return;
    strip.scrollTo({ left: card.offsetLeft - strip.offsetLeft, behavior: isStill() ? 'auto' : 'smooth' });
    show(index);
  };

  return (
    <div
      className="pick pick--new"
      onKeyDown={event => {
        if (event.key === 'Escape') onBack();
        else moveByArrow(event);
      }}
    >
      <header className="pick-head">
        <button type="button" className="title-back" onClick={onBack}><Icon name="chevronLeft" size={20} />Back</button>
        <h2>Your power</h2>
      </header>

      <WorldLeaders />

      <div className="pick-faces" role="group" aria-label="Powers">
        {PLAYABLE_FACTIONS.map((id, i) => {
          const { color, leader } = FACTION_VISUALS[id];
          return (
            <button
              key={id} type="button" className={i === shown ? 'is-on' : undefined} aria-pressed={i === shown}
              style={{ '--power': color } as React.CSSProperties} onClick={() => turnTo(i)}
            >
              {leader && <PixelPortrait leader={leader} size={48} />}
              <span>{FACTIONS[id].shortName}</span>
            </button>
          );
        })}
      </div>

      <div
        className="pick-cards" ref={cards}
        onScroll={({ currentTarget: strip }) => {
          if (strip.scrollWidth > strip.clientWidth + 8) show(Math.round(strip.scrollLeft / strip.clientWidth));
        }}
      >
        {PLAYABLE_FACTIONS.map(id => (
          <PowerCard
            key={id} id={id} difficulty={difficulty} open={told === id}
            ally={allies[id] ?? null} onAlly={ally => setAllies({ ...allies, [id]: ally })}
            onMore={() => setTold(told === id ? null : id)} onStart={() => start(id)}
          />
        ))}
      </div>

      <section className="pick-rules" aria-label="The match">
        <div className="pick-hard">
          <fieldset className="pick-levels" aria-describedby="pick-level-line">
            <legend>Difficulty</legend>
            {DIFFICULTIES.map(({ id, name }) => (
              <label key={id} className={id === difficulty ? 'on' : undefined}>
                <input type="radio" name="difficulty" value={id} checked={id === difficulty} onChange={() => setDifficulty(id)} />
                <strong>{name}</strong>
              </label>
            ))}
          </fieldset>
          <div className="pick-level-line">
            <p id="pick-level-line">{level?.line}</p>
            <More open={rulesOpen} onToggle={() => setRulesOpen(!rulesOpen)} about="the difficulty" controls="pick-level-rules" />
          </div>
          {rulesOpen && level && <div id="pick-level-rules" className="pick-level-rules" key={level.id}><LevelPoints points={level.points} /></div>}
        </div>

        <div className="pick-extra">
          <label className="pick-guide">
            <input type="checkbox" checked={guided} onChange={event => setGuided(event.target.checked)} />
            <span>Show me how</span>
          </label>
          <details className="pick-seed" onToggle={event => setSeedOpen(event.currentTarget.open)}>
            <summary><Icon name="dice" />Seed{seedText.trim() ? `: ${seedText.trim()}` : ''}</summary>
            {seedOpen && <div>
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
            </div>}
          </details>
          {MODIFIERS.length > 0 && (
            <button type="button" className="pick-twists" aria-expanded={twists} aria-controls="pick-mods" onClick={() => setTwists(!twists)}>
              <Icon name="opportunity" />Modifiers{modifiers.length > 0 ? `: ${modifiers.length}` : ''}
            </button>
          )}
        </div>
      </section>

      {twists && <ModifierPicker chosen={modifiers} onChange={setModifiers} />}
    </div>
  );
};
