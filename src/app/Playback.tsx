import { useEffect, useRef } from 'react';
import type { CSSProperties } from 'react';
import { useFilm } from '../features/map';
import type { FilmView, NewsCard } from '../features/map';
import { RULES } from '../game/rules';
import type { FactionId, GameState } from '../types/game';
import { Icon } from '../ui/Icon';
import { factionColor } from '../ui/factionVisuals';
import { FlowBar } from './FlowBar';
import { skipToEnd } from './store';
import type { Presentation } from './store';
import type { PlaybackControls } from './usePlayback';
import './Playback.css';

const HOLD_MS = 250;
/** Clicks that arrive this soon after the last step were meant for the film, not for what is under it. */
const AFTERMATH_MS = 300;
const FILM_KEYS = [' ', 'Escape', 'Enter', 'ArrowRight'];
const WORLD_COLOR = '#d6ebff';

const colorOf = (id: FactionId | 'world'): string => (id === 'world' ? WORLD_COLOR : factionColor(id));

const halt = (event: Event): void => {
  event.preventDefault();
  event.stopPropagation();
};

/** A key that is still down when the film ends must not press the button that has the focus. */
const swallowUntilReleased = (key: string): void => {
  const onDown = (event: KeyboardEvent): void => {
    if (event.key !== key) return;
    // A press that is not a repeat is a new one: its release never reached this page.
    if (event.repeat) halt(event);
    else stop();
  };
  const onUp = (event: KeyboardEvent): void => {
    if (event.key !== key) return;
    halt(event);
    stop();
  };
  const stop = (): void => {
    document.removeEventListener('keydown', onDown, true);
    document.removeEventListener('keyup', onUp, true);
    window.removeEventListener('blur', stop);
  };
  document.addEventListener('keydown', onDown, true);
  document.addEventListener('keyup', onUp, true);
  window.addEventListener('blur', stop);
};

const swallowClicks = (ms: number): void => {
  document.addEventListener('click', halt, true);
  setTimeout(() => document.removeEventListener('click', halt, true), ms);
};

/** Ends the film and with it everything that would follow, up to a question or the map. */
const skipFilm = (controls: PlaybackControls): void => {
  skipToEnd();
  controls.skipAll();
};

/**
 * Enter or Space: on to the next step, like Continue. Escape: to the end, like Skip.
 * A tap on the picture or the right arrow: the next beat of the film. Holding the pointer or Space: fast. Keys are caught before the page sees them, because End turn may still have the focus.
 */
const useFilmInput = (controls: PlaybackControls): React.RefObject<HTMLDivElement> => {
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    let timer = 0;
    let fast = false;
    /** The key or pointer that is down now. */
    let holding: string | number | null = null;
    const keysDown = new Set<string>();
    let lastPointerStep = -Infinity;

    const press = (what: string | number): void => {
      holding = what;
      timer = window.setTimeout(() => {
        fast = true;
        controls.setFast(true);
      }, HOLD_MS);
    };
    /** Returns true when it was a short press. */
    const release = (what: string | number): boolean => {
      if (holding !== what) return false;
      window.clearTimeout(timer);
      holding = null;
      if (!fast) return true;
      fast = false;
      controls.setFast(false);
      return false;
    };
    const letGo = (): void => {
      if (holding !== null) release(holding);
      keysDown.clear();
    };
    /** The buttons of the bar answer their own keys. */
    const onButton = (event: Event): boolean => event.target instanceof Element && event.target.closest('.flow button') !== null;

    const onKeyDown = (event: KeyboardEvent): void => {
      if (!FILM_KEYS.includes(event.key)) return;
      if (onButton(event) && (event.key === ' ' || event.key === 'Enter')) return;
      halt(event);
      if (event.repeat) return;
      keysDown.add(event.key);
      if (event.key === 'Escape') skipFilm(controls);
      else if (event.key === 'Enter') controls.skipAll();
      else if (event.key === 'ArrowRight') controls.next();
      else if (holding === null) press(event.key);
    };
    const onKeyUp = (event: KeyboardEvent): void => {
      // Only a key that went down here belongs to the film, not the one that ended the turn.
      if (!keysDown.delete(event.key)) return;
      halt(event);
      if (event.key === ' ' && release(' ')) controls.skipAll();
    };
    const onPointerDown = (event: PointerEvent): void => {
      if (event.button !== 0 || holding !== null || onButton(event)) return;
      el.setPointerCapture(event.pointerId);
      press(event.pointerId);
    };
    const onPointerUp = (event: PointerEvent): void => {
      if (holding !== event.pointerId) return;
      lastPointerStep = performance.now();
      if (release(event.pointerId)) controls.next();
    };
    const onPointerCancel = (event: PointerEvent): void => void release(event.pointerId);
    // A long press would open a menu on touch screens.
    const onMenu = (event: Event): void => event.preventDefault();

    document.addEventListener('keydown', onKeyDown, true);
    document.addEventListener('keyup', onKeyUp, true);
    window.addEventListener('blur', letGo);
    el.addEventListener('pointerdown', onPointerDown);
    el.addEventListener('pointerup', onPointerUp);
    el.addEventListener('pointercancel', onPointerCancel);
    el.addEventListener('contextmenu', onMenu);
    return () => {
      window.clearTimeout(timer);
      if (fast) controls.setFast(false);
      document.removeEventListener('keydown', onKeyDown, true);
      document.removeEventListener('keyup', onKeyUp, true);
      window.removeEventListener('blur', letGo);
      el.removeEventListener('pointerdown', onPointerDown);
      el.removeEventListener('pointerup', onPointerUp);
      el.removeEventListener('pointercancel', onPointerCancel);
      el.removeEventListener('contextmenu', onMenu);
      keysDown.forEach(swallowUntilReleased);
      if (performance.now() - lastPointerStep < AFTERMATH_MS || typeof holding === 'number') swallowClicks(AFTERMATH_MS);
    };
  }, [controls]);

  return root;
};

/** A small pixel scene for each season. */
const SeasonArt: React.FC<{ winter: boolean }> = ({ winter }) => (
  <svg className="season-card__art" viewBox="0 0 64 28" shapeRendering="crispEdges" aria-hidden="true">
    <rect width="64" height="28" fill={winter ? '#0b1a33' : '#2c6f9e'} />
    {winter ? (
      <>
        <g className="season-card__glow" fill="#46e0a0">
          {[4, 8, 12, 16, 20, 24, 28, 32, 36, 40].map((x, i) => (
            <rect key={x} x={x + 8} y={5 + Math.round(Math.sin(i * 0.9) * 2)} width="3" height={7 + (i % 3) * 2} opacity={0.3 + (i % 4) * 0.14} />
          ))}
        </g>
        {[[5, 3], [13, 2], [30, 1], [49, 4], [58, 2], [55, 9], [3, 11]].map(([x, y]) => <rect key={x} x={x} y={y} width="1" height="1" fill="#eaf6ff" />)}
      </>
    ) : (
      <g className="season-card__glow">
        <rect x="27" y="7" width="10" height="10" fill="#ffd97a" />
        <rect x="25" y="9" width="14" height="6" fill="#ffd97a" />
        <rect x="29" y="5" width="6" height="14" fill="#ffd97a" />
        <rect x="29" y="8" width="6" height="7" fill="#fff3c4" />
      </g>
    )}
    <rect y="18" width="64" height="10" fill={winter ? '#1c3b5e' : '#1f5a86'} />
    <path d={winter ? 'M0 18h64v3h-9v2h-7v-2h-11v3H26v-2h-9v2H6v-3H0z' : 'M3 19h12v2h-3v1H6v-1H3zM42 20h15v2h-4v1h-8v-1h-3zM24 24h9v1h-9z'} fill="#eaf6ff" />
    <path d="M8 18v-3h3v-3h3v-2h2v3h3v2h3v3zM44 18v-2h2v-3h3v-2h3v3h3v2h3v2z" fill={winter ? '#9fc3dc' : '#cfe6f2'} />
  </svg>
);

const SeasonCard: React.FC<{ game: GameState }> = ({ game }) => {
  const winter = game.season === 'winter';
  return (
    <div className={`season-card is-${game.season}`}>
      <SeasonArt winter={winter} />
      <p className="season-card__title">{winter ? 'Winter' : 'Summer'} <span>{game.year}</span></p>
      <div className="season-card__track" aria-hidden="true">
        {Array.from({ length: RULES.maxTurns }, (_, i) => (
          <i key={i} className={i + 1 < game.turn ? 'is-past' : i + 1 === game.turn ? 'is-now' : undefined} />
        ))}
      </div>
      <p className="season-card__turn">Turn {game.turn} of {RULES.maxTurns}</p>
    </div>
  );
};

const News: React.FC<{ news: NewsCard }> = ({ news }) => (
  <article className={`playback-news is-${news.tone}`}>
    <header>
      <Icon name={news.tone === 'crisis' ? 'warning' : 'world'} size={18} />
      Arctic report
    </header>
    <h2>{news.title}</h2>
    {news.text && <p>{news.text}</p>}
  </article>
);

/** One dot per beat, in the colour of the power it is about. */
const Dots: React.FC<{ film: FilmView }> = ({ film }) => (
  <ol className="playback__dots" aria-hidden="true">
    {film.dots.map((dot, i) => (
      <li
        key={i}
        className={i < film.index ? 'is-past' : i === film.index ? 'is-now' : undefined}
        style={{ '--who': colorOf(dot.faction) } as CSSProperties}
      />
    ))}
  </ol>
);

/** The film frame around the map while a battle or a finished turn plays, with everything it says in words. */
export const Playback: React.FC<{ game: GameState; what: Presentation; controls: PlaybackControls }> = ({ game, what, controls }) => {
  const root = useFilmInput(controls);
  const film = useFilm();

  return (
    <div ref={root} className={`playback${film?.fast ? ' is-fast' : ''}${film?.cut ? ' is-cut' : ''}`} role="group" aria-label="Turn playback">
      <div className="playback__curtain" aria-hidden="true" />
      <div className="playback__bar playback__bar--top">
        <strong>{game.season === 'summer' ? 'Summer' : 'Winter'} {game.year}</strong>
        <span className="playback__note">
          {film?.fast ? <b><Icon name="skip" size={14} /> Fast</b> : what === 'order' ? 'Your forces set out' : `Turn ${game.turn} of ${RULES.maxTurns}`}
        </span>
      </div>

      <div className="playback__scene">
        {film?.card && <SeasonCard game={game} />}
        {film?.news && <News key={film.key} news={film.news} />}
      </div>

      <div
        className="playback__bar playback__bar--bottom"
        style={{ '--who': colorOf(film?.faction ?? 'world') } as CSSProperties}
      >
        {film && film.dots.length > 1 && <Dots film={film} />}
        <FlowBar onGo={controls.skipAll} onSkip={() => skipFilm(controls)}>
          <div className="playback__words" aria-live="polite">
            {film && (
              <p key={film.key} className="playback__caption">
                {film.caption.map((part, i) => (
                  <span key={i} style={part.faction && { color: factionColor(part.faction), fontWeight: 800 }}>
                    {i > 0 ? ' ' : ''}{part.text}
                  </span>
                ))}
              </p>
            )}
          </div>
        </FlowBar>
      </div>
    </div>
  );
};
