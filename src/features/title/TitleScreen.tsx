import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { AudioControls } from '../../app/titleSlots';
import { Icon } from '../../ui/Icon';
import { FACTION_VISUALS, factionColor } from '../../ui/factionVisuals';
import { Logo } from './Logo';
import { PixelStage } from './PixelStage';
import { moveByArrow } from './arrowKeys';
import { STILL_AT, makeTitleScene } from './scene';
import type { NewMatch, TitleScreenProps } from './types';
import './TitleScreen.css';

const importNewGame = () => import('./NewGame');
const importCredits = () => import('./Credits');
const importDaily = () => import('./Daily');
const importScenarios = () => import('./Scenarios');
const importClaude = () => import('../coplay');
const NewGame = lazy(() => importNewGame().then(m => ({ default: m.NewGame })));
const Credits = lazy(() => importCredits().then(m => ({ default: m.Credits })));
const Daily = lazy(() => importDaily().then(m => ({ default: m.Daily })));
const Scenarios = lazy(() => importScenarios().then(m => ({ default: m.Scenarios })));
const ClaudePlays = lazy(() => importClaude().then(m => ({ default: m.ClaudePlays })));

type View = 'menu' | 'new' | 'claude' | 'daily' | 'scenarios' | 'credits';

const FACTION_NAMES = { usa: 'USA', russia: 'Russia', china: 'China', eu: 'EU' } as Partial<Record<string, string>>;

export const TitleScreen: React.FC<TitleScreenProps> = ({ saved, onContinue, onStart, onOpenPanel, firstVisit, offerGuide }) => {
  const [view, setView] = useState<View>('menu');
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const first = useRef<HTMLButtonElement | null>(null);
  const newGame = useRef<HTMLButtonElement | null>(null);
  const claude = useRef<HTMLButtonElement>(null);
  const credits = useRef<HTMLButtonElement>(null);
  const daily = useRef<HTMLButtonElement>(null);
  const scenarios = useRef<HTMLButtonElement>(null);
  const cameFrom = useRef<View>('menu');
  const started = useRef(false);

  useEffect(() => {
    // The next step follows while the player looks at the menu. The other pages set out when the pointer comes near.
    const timer = window.setTimeout(() => {
      importNewGame().catch(() => undefined);
    }, 700);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (view !== 'menu') {
      cameFrom.current = view;
      return;
    }
    const back = { menu: first, new: newGame, claude, daily, scenarios, credits }[cameFrom.current];
    back.current?.focus({ preventScroll: true });
  }, [view]);

  useEffect(() => {
    // An arrow key brings the menu back into focus after a click beside it.
    const onKeyDown = (event: KeyboardEvent): void => {
      if (document.activeElement !== document.body || !event.key.startsWith('Arrow')) return;
      if (view === 'menu') first.current?.focus({ preventScroll: true });
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [view]);

  const resume = async (): Promise<void> => {
    if (busy) return;
    setBusy(true);
    setProblem(null);
    const reason = await onContinue().catch(() => 'The match could not be opened. Check your connection and try again.');
    setBusy(false);
    setProblem(reason);
  };

  const start = useCallback((match: NewMatch): void => {
    // A second press while the match opens must not start another one.
    if (started.current) return;
    started.current = true;
    onStart(match);
  }, [onStart]);

  const toMenu = useCallback(() => setView('menu'), []);

  return (
    <main className={`title-screen title-screen--${view}`}>
      <PixelStage className="title-scene" make={makeTitleScene} stillAt={STILL_AT} looks />
      <div className="title-shade" aria-hidden="true" />

      {view === 'menu' && (
        <div className="title-front" onKeyDown={moveByArrow}>
          <div className="title-sound"><AudioControls /></div>
          <div className="title-head">
            <Logo />
            <p className="title-line">Finders keepers, internationally.</p>
          </div>

          <nav className="title-menu" aria-label="Main menu">
            {saved && (
              <button
                ref={first}
                type="button"
                className="title-item title-item--main title-item--continue"
                style={{ '--power': factionColor(saved.faction) } as React.CSSProperties}
                // The name stays the same whatever match waits behind it.
                aria-label="Continue"
                aria-describedby="title-saved"
                aria-busy={busy}
                onClick={() => void resume()}
              >
                <Icon name="play" size={22} />
                <span>
                  <strong>{busy ? 'Opening your match' : 'Continue'}</strong>
                  <small id="title-saved">
                    <i aria-hidden="true" />
                    {FACTION_NAMES[saved.faction] ?? FACTION_VISUALS[saved.faction].code}, turn {saved.turn}, {saved.date}
                  </small>
                </span>
              </button>
            )}
            <button
              ref={el => {
                newGame.current = el;
                if (!saved) first.current = el;
              }}
              type="button"
              className={`title-item title-item--main${saved ? '' : ' title-item--lead'}`}
              onPointerEnter={() => void importNewGame().catch(() => undefined)}
              onClick={() => setView('new')}
            >
              <Icon name="flag" size={22} />
              <span><strong>New Game</strong></span>
            </button>
            <button type="button" className="title-item" onClick={() => onOpenPanel('help')}>
              <Icon name="help" />How to play
            </button>
            <button
              ref={claude}
              type="button"
              className="title-item"
              onPointerEnter={() => void importClaude().catch(() => undefined)}
              onClick={() => setView('claude')}
            >
              <Icon name="eye" />Let your LLM play
            </button>
            <button
              ref={daily}
              type="button"
              className="title-item"
              onPointerEnter={() => void importDaily().catch(() => undefined)}
              onClick={() => setView('daily')}
            >
              <Icon name="season" />Daily operation
            </button>
            <button
              ref={scenarios}
              type="button"
              className="title-item"
              onPointerEnter={() => void importScenarios().catch(() => undefined)}
              onClick={() => setView('scenarios')}
            >
              <Icon name="objectives" />Scenarios
            </button>
            <button type="button" className="title-item" onClick={() => onOpenPanel('career')}>
              <Icon name="trophy" />Career
            </button>
            <button type="button" className="title-item" onClick={() => onOpenPanel('save')}>
              <Icon name="save" />Saved games
            </button>
            <button type="button" className="title-item" onClick={() => onOpenPanel('settings')}>
              <Icon name="settings" />Settings
            </button>
            <button
              ref={credits}
              type="button"
              className="title-item"
              onPointerEnter={() => void importCredits().catch(() => undefined)}
              onClick={() => setView('credits')}
            >
              <Icon name="more" />Credits
            </button>
            {problem && <p className="title-problem" role="alert">{problem}</p>}
          </nav>
        </div>
      )}

      {view !== 'menu' && (
        <Suspense fallback={<p className="title-wait" role="status">One moment…</p>}>
          {view === 'new' && <NewGame firstVisit={firstVisit} offerGuide={offerGuide} onStart={start} onBack={toMenu} />}
          {view === 'claude' && <ClaudePlays onBack={toMenu} />}
          {view === 'daily' && <Daily onStart={start} onBack={toMenu} />}
          {view === 'scenarios' && <Scenarios onStart={start} onBack={toMenu} />}
          {view === 'credits' && <Credits onBack={toMenu} />}
        </Suspense>
      )}
    </main>
  );
};
