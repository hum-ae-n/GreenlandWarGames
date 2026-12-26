import { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import { ErrorBoundary } from './app/ErrorBoundary';
import { menuMusic } from './app/music';
import { declineGuide, guideSeen, hasPlayed } from './features/guide/progress';
import { introLength } from './features/intro/introLength';
import { useSettings } from './features/settings/settingsStore';
import { TitleScreen, readSavedMatch } from './features/title';
import type { NewMatch, TitlePanel } from './features/title';
import './ui/tokens.css';
import './App.css';

// The title loads alone. The rules, the match and its dialogs follow while the player is choosing.
const importGame = () => import('./app/Game');
const importIntro = () => import('./features/intro');
const Game = lazy(() => importGame().then(m => ({ default: m.Game })));
const Intro = lazy(() => importIntro().then(m => ({ default: m.Intro })));

/** Stays true after a crash, so the screen that comes back shows the match again. */
let gameLoaded = false;
const loadGame = async () => {
  const game = await importGame();
  gameLoaded = true;
  return game;
};

const PRELOAD_AFTER_MS = 1200;

const Splash: React.FC = () => <div className="splash" role="status">Entering the Arctic…</div>;

const Screens: React.FC = () => {
  const [stage, setStage] = useState<'title' | 'intro' | 'opening' | 'game'>('title');
  const [match, setMatch] = useState<{ match: NewMatch; length: 'full' | 'short' } | null>(null);
  const [gameReady, setGameReady] = useState(gameLoaded);
  const saved = useMemo(() => (stage === 'title' ? readSavedMatch() : null), [stage]);

  const onScreen = useCallback((screen: 'select' | 'playing' | 'over') => {
    if (screen !== 'select') setStage('game');
    else setStage(now => (now === 'game' ? 'title' : now));
  }, []);

  const launch = useCallback((next: NewMatch) => {
    setStage('opening');
    loadGame().then(game => {
      setGameReady(true);
      game.begin(next);
    }).catch(error => setStage(() => { throw error; })); // shown by the ErrorBoundary
  }, []);

  const onStart = useCallback((next: NewMatch) => {
    importGame().catch(() => undefined);
    // Only for whoever took the tick away. A daily operation or a scenario says nothing about being shown around.
    if (!next.guided && !next.daily && !next.scenario) declineGuide();
    const length = introLength();
    if (!length) {
      launch(next);
      return;
    }
    setMatch({ match: next, length });
    setStage('intro');
  }, [launch]);

  const onContinue = useCallback(async () => {
    const game = await loadGame();
    setGameReady(true);
    return game.resume();
  }, []);

  const onOpenPanel = useCallback((panel: TitlePanel) => {
    loadGame().then(game => {
      setGameReady(true);
      game.show(panel);
    }).catch(() => undefined); // The menu stays; pressing again tries again.
  }, []);

  return (
    <>
      {stage === 'title' && (
        <TitleScreen
          saved={saved}
          firstVisit={!hasPlayed()}
          offerGuide={!guideSeen()}
          onContinue={onContinue}
          onStart={onStart}
          onOpenPanel={onOpenPanel}
        />
      )}
      {stage === 'intro' && match && (
        <Suspense fallback={<Splash />}>
          <Intro
            faction={match.match.faction}
            length={match.length}
            scenario={match.match.scenario}
            onDone={() => launch(match.match)}
          />
        </Suspense>
      )}
      {stage === 'opening' && <Splash />}
      {gameReady && <Suspense fallback={null}><Game onScreen={onScreen} /></Suspense>}
    </>
  );
};

const App: React.FC = () => {
  const { reducedMotion } = useSettings();

  useEffect(() => {
    document.documentElement.classList.toggle('calm', reducedMotion);
  }, [reducedMotion]);

  useEffect(() => {
    menuMusic();
    const timer = window.setTimeout(() => {
      // Only a head start: if this fails, the real request reports the problem.
      Promise.all([importGame(), importIntro()]).catch(() => undefined);
    }, PRELOAD_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <ErrorBoundary>
      <Screens />
    </ErrorBoundary>
  );
};

export default App;
