import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { endingLine } from '../../app/endingLine';
import { TONE_MOODS } from '../../app/leaderLines';
import { endingMusic, leaveEndingMusic, skipEndingMusic, stampSound } from '../../app/music';
import { LEADER_NAMES, PixelPortrait } from '../../components/PixelArt';
import { DIFFICULTIES, difficultyOf } from '../../game/difficulty';
import { modifiersOf } from '../../game/modifiers';
import { newSeed } from '../../game/rng';
import { finalTable } from '../../game/victory';
import { Icon } from '../../ui/Icon';
import { factionColor } from '../../ui/factionVisuals';
import { Burst } from '../juice';
import { clamp } from '../map/util';
import { markSceneSeen, sceneWanted } from '../scenes/seen';
import { getSettings, useSettings } from '../settings/settingsStore';
import { runStage } from '../title/stage';
import { endingCue, staysSilent } from './cue';
import { captionsOf, endingName, tell } from './epilogue';
import { factsOf } from './facts';
import { makeFilm, stillAt } from './film';
import { artOf, readingOf } from './reading';
import { howClose, whyNotPoints } from './table';
import { lengthOf, shotsOf } from './timeline';
import type { EndingProps } from './types';
import './Ending.css';

const grain = (w: number, h: number): number => clamp(Math.round(Math.min(w / 300, h / 190)), 2, 9);
const ONLY_MODIFIERS = /^(Shift|Control|Alt|Meta|CapsLock|AltGraph|F\d+)$/;
/** The stamp lands this long after the result opens, when the sheet has arrived. The style sheet waits as long. */
const STAMP_MS = 820;

const prefersCalm = (): boolean => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

/** The end of a match: a scene, then the result over its last picture. */
export const Ending: React.FC<EndingProps> = ({ session, ...rest }) =>
  session.game.outcome ? <Scene session={session} {...rest} /> : null;

const Scene: React.FC<EndingProps> = ({ session, onNewGame, onRematch, news, onRecap, extras }) => {
  const { game } = session;
  const outcome = game.outcome!;
  const { type, side } = readingOf(outcome);
  const { reducedMotion } = useSettings();
  const calm = reducedMotion || prefersCalm();
  const won = outcome.result === 'victory';
  const quiet = staysSilent(type);
  const length = lengthOf(type);

  const canvas = useRef<HTMLCanvasElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const skipButton = useRef<HTMLButtonElement>(null);
  /** When the running scene began. */
  const began = useRef(0);

  const [phase, setPhase] = useState<'scene' | 'result'>(() => (calm || !sceneWanted(`end:${type}`) ? 'result' : 'scene'));
  /** The result stays mounted once it has been seen, so that a replay does not run the news again. */
  const [seen, setSeen] = useState(phase === 'result');
  const [run, setRun] = useState(0);
  const [shot, setShot] = useState(0);
  const [burst, setBurst] = useState(0);
  const inScene = phase === 'scene';
  const captions = useMemo(() => captionsOf(session), [session]);

  // --- The picture. It keeps moving behind the result.
  useEffect(() => {
    if (!canvas.current) return;
    const art = artOf(session, { flashes: getSettings().flashes, still: calm });
    return runStage(canvas.current, {
      make: makeFilm(art), grain, still: calm ? stillAt(type) : null,
      clock: () => (performance.now() - began.current) / 1000,
    });
  }, [session, calm, type]);

  const toResult = useCallback((): void => {
    setPhase('result');
    setSeen(true);
  }, []);

  const skip = useCallback((): void => {
    // The last shot, a moment after it has settled.
    began.current = Math.min(began.current, performance.now() - length * 1000);
    skipEndingMusic(quiet);
    toResult();
  }, [length, quiet, toResult]);

  // --- Clock, cuts and music. Timers, so that the scene also ends in a hidden tab.
  useEffect(() => {
    if (!inScene) return;
    began.current = performance.now();
    markSceneSeen(`end:${type}`);
    endingMusic(won ? 'victory' : 'defeat', endingCue({ type, side }), length, quiet);
    const timers = shotsOf(type).slice(1).map((s, i) => window.setTimeout(() => setShot(i + 1), s.from * 1000));
    timers.push(window.setTimeout(toResult, length * 1000));
    skipButton.current?.focus({ preventScroll: true });
    return () => timers.forEach(timer => window.clearTimeout(timer));
  }, [inScene, run, type, side, won, length, quiet, toResult]);

  useEffect(() => {
    if (!inScene) return;
    const onKey = (event: KeyboardEvent): void => {
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey || ONLY_MODIFIERS.test(event.key)) return;
      event.preventDefault();
      event.stopPropagation();
      skip();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [inScene, skip]);

  // --- Straight to the result: no scene, so the song of the result begins at once.
  const opening = useRef(phase);
  useEffect(() => {
    if (opening.current !== 'result') return;
    began.current = performance.now() - length * 1000;
    endingMusic(won ? 'victory' : 'defeat', [], 0.05, quiet);
  }, [won, quiet, length]);

  useEffect(() => leaveEndingMusic, []);

  useEffect(() => {
    if (inScene) return;
    heading.current?.focus({ preventScroll: true });
    const timer = window.setTimeout(() => {
      if (type !== 'nuclear_apocalypse') stampSound(won);
      // One burst for one win, however often the scene is watched.
      if (won) setBurst(1);
    }, calm ? 0 : STAMP_MS);
    return () => window.clearTimeout(timer);
  }, [inScene, type, won, calm]);

  const again = (): void => {
    setShot(0);
    setRun(n => n + 1);
    setPhase('scene');
  };

  const style = { '--lead': factionColor(outcome.winner ?? game.playerFaction) } as CSSProperties;
  const tone = side === 'fall' ? type.split('_')[0] : side;

  return (
    <main className={`ending${calm ? ' ending-calm' : ''}`} data-phase={phase} data-tone={tone} data-type={type} style={style} onClick={inScene ? event => event.detail < 2 && skip() : undefined}>
      <div className="ending-picture" aria-hidden="true"><canvas ref={canvas} /></div>
      <div className="ending-shade" aria-hidden="true" />
      {inScene && (
        <>
          <i className="ending-bar ending-bar-top" />
          <i className="ending-bar ending-bar-low" />
          <p className="ending-caption" key={`${run}-${shot}`} aria-live="polite">{captions[shot]}</p>
          <button type="button" className="ending-skip" ref={skipButton}>
            Skip <Icon name="skip" size={16} />
          </button>
        </>
      )}
      {seen && (
        <Result
          session={session} hidden={inScene} heading={heading} burst={burst} news={news} extras={extras}
          onAgain={calm ? undefined : again} onNewGame={onNewGame} onRematch={onRematch} onRecap={onRecap}
        />
      )}
    </main>
  );
};

interface ResultProps extends EndingProps {
  hidden: boolean;
  heading: React.RefObject<HTMLHeadingElement>;
  burst: number;
  onAgain?(): void;
}

const Result: React.FC<ResultProps> = ({ session, hidden, heading, burst, news, extras, onAgain, onNewGame, onRematch, onRecap }) => {
  const { game } = session;
  const outcome = game.outcome!;
  const { headline, stamp, lines } = useMemo(() => tell(session), [session]);
  const said = useMemo(() => endingLine(session), [session]);
  const facts = useMemo(() => factsOf(session), [session]);
  const seed = game.rng?.seed;

  return (
    <div className="ending-result" hidden={hidden}>
      <div className="ending-sheet">
        <div className="ending-scroll">
          {/* At the head of the sheet, so that it can never lie over the picture, a face or a line of the result. */}
          <p className="ending-stamp">
            <span className="juice-host">
              <b>{stamp}</b>
              <small>{endingName(outcome.type)} · turn {outcome.turn}</small>
              <Burst run={burst} tone="gold" size="medium" />
            </span>
          </p>
          <h1 ref={heading} tabIndex={-1}>{headline}</h1>
          <div className="ending-tale">
            {lines.map(({ text }, i) => <p key={i} style={{ '--i': i } as CSSProperties}>{text}</p>)}
          </div>

          <div className="ending-rest" style={{ '--i': lines.length } as CSSProperties}>
            {news && <div className="ending-news">{news}</div>}
            {said && (
              <figure className="ending-quote">
                <PixelPortrait leader={said.leaderId} size={64} mood={TONE_MOODS[said.tone]} />
                <blockquote>
                  <p>“{said.message}”</p>
                  <cite>{LEADER_NAMES[said.leaderId]}</cite>
                </blockquote>
              </figure>
            )}
            <Table session={session} />
            {extras && <div className="ending-extras">{extras}</div>}
            <h2>Your match</h2>
            <ul className="ending-facts">
              {facts.map(({ icon, value, label }) => (
                <li key={label}><Icon name={icon} size={16} /><b>{value}</b> <span>{label}</span></li>
              ))}
            </ul>
            <Setup session={session} />
            <div className="ending-links">
              <button type="button" onClick={() => onRematch(newSeed())}><Icon name="dice" size={16} /> Same power, new seed</button>
              {onAgain && <button type="button" onClick={onAgain}><Icon name="play" size={16} /> Play the scene again</button>}
            </div>
          </div>
        </div>

        <div className="ending-actions">
          <button type="button" className="ending-main" title="The same power, seed and rules once more" onClick={() => onRematch(seed ?? newSeed())}>Rematch</button>
          {onRecap && <button type="button" onClick={onRecap}>Watch the match</button>}
          <button type="button" onClick={onNewGame}>New game</button>
        </div>
      </div>
    </div>
  );
};

const Table: React.FC<{ session: EndingProps['session'] }> = ({ session }) => {
  const { game } = session;
  const rows = finalTable(game);
  const top = Math.max(1, ...rows.map(row => row.points));
  const why = whyNotPoints(game, game.outcome!);
  const close = howClose(session);
  return (
    <section className="ending-table">
      <h2>Final table</h2>
      <table>
        <thead>
          <tr><th scope="col">Power</th><th scope="col">Zones</th><th scope="col">Points</th></tr>
        </thead>
        <tbody>
          {rows.map(({ faction, points, zones, winner }) => (
            <tr key={faction} className={winner ? 'ending-first' : undefined} style={{ '--power': factionColor(faction), '--share': points / top } as CSSProperties}>
              <th scope="row">
                <span>
                  {game.factions[faction].shortName}
                  {winner && <small className="ending-won">Winner</small>}
                  {faction === game.playerFaction && <small>You</small>}
                </span>
                <i aria-hidden="true" />
              </th>
              <td>{zones}</td>
              <td>{points}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {why && <p>{why}</p>}
      {close && <p>{close}</p>}
    </section>
  );
};

const dayOf = (iso: string): string => {
  const date = new Date(`${iso}T00:00:00Z`);
  return Number.isNaN(date.getTime()) ? iso
    : date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
};

/** What somebody else needs to play the same match. */
const Setup: React.FC<{ session: EndingProps['session'] }> = ({ session: { game } }) => {
  const [note, setNote] = useState('');
  const seed = game.rng?.seed;
  const difficulty = DIFFICULTIES.find(d => d.id === difficultyOf(game));
  const modifiers = modifiersOf(game);

  useEffect(() => {
    if (!note) return;
    const timer = window.setTimeout(() => setNote(''), 2000);
    return () => window.clearTimeout(timer);
  }, [note]);

  const copy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(String(seed));
      setNote('Copied');
    } catch {
      setNote('Copying is blocked');
    }
  };

  return (
    <dl className="ending-setup">
      {game.daily && <div><dt>Daily operation</dt><dd>{dayOf(game.daily)}</dd></div>}
      {!!game.ladderRank && <div><dt>Challenge ladder</dt><dd>Rank {game.ladderRank}</dd></div>}
      {difficulty && <div><dt>Difficulty</dt><dd>{difficulty.name}<small>{difficulty.summary}</small></dd></div>}
      {modifiers.length > 0 && (
        <div>
          <dt>{modifiers.length === 1 ? 'Modifier' : 'Modifiers'}</dt>
          <dd>{modifiers.map(m => <span key={m.id}>{m.name}<small>{m.text}</small></span>)}</dd>
        </div>
      )}
      {seed !== undefined && (
        <div>
          <dt>Seed</dt>
          <dd className="ending-seed">
            <code>{seed}</code>
            <button type="button" onClick={() => void copy()} aria-live="polite">{note || 'Copy'}</button>
          </dd>
        </div>
      )}
    </dl>
  );
};
