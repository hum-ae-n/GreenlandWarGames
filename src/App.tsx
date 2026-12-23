import { Suspense, lazy, useEffect } from 'react';
import { ErrorBoundary } from './app/ErrorBoundary';
import { menuMusic } from './app/music';
import { getAppState, loadSession, openPanel, quit, startMatch, useApp } from './app/store';
import { FactionSelect } from './components/FactionSelect';
import { loadAutosave } from './features/save/saveStore';
import { useSettings } from './features/settings/settingsStore';
import './ui/tokens.css';
import './App.css';

// The title screen loads alone; the match and its dialogs follow while the player is choosing.
const importMatch = () => import('./app/GameLayout');
const importHost = () => import('./app/ModalHost');
const GameLayout = lazy(importMatch);
const ModalHost = lazy(() => importHost().then(m => ({ default: m.ModalHost })));
const GameOver = lazy(() => import('./components/GameOver').then(m => ({ default: m.GameOver })));

const PRELOAD_AFTER_MS = 1200;

const continueMatch = (): string | null => {
  const saved = loadAutosave();
  if (saved.status === 'ok') {
    loadSession(saved.session);
    return null;
  }
  return saved.status === 'none' ? 'There is no saved match to continue.' : saved.message;
};

const rematch = (seed: number): void => {
  const faction = getAppState().session?.game.playerFaction;
  if (faction) startMatch(faction, seed);
};

const Splash: React.FC = () => <div className="splash" role="status">Entering the Arctic…</div>;

const Screens: React.FC = () => {
  const screen = useApp(app => app.screen);
  const session = useApp(app => app.session);
  const matchId = useApp(app => app.matchId);
  const panel = useApp(app => app.panel);

  return (
    <>
      <Suspense fallback={<Splash />}>
        {screen === 'playing' && session && <GameLayout key={matchId} session={session} />}
        {screen === 'over' && session && <GameOver session={session} onNewGame={quit} onRematch={rematch} />}
      </Suspense>
      {screen === 'select' && (
        <FactionSelect onSelect={startMatch} onContinue={continueMatch} onOpenPanel={openPanel} />
      )}
      {(screen === 'playing' || panel) && (
        <Suspense fallback={null}>
          <ModalHost />
        </Suspense>
      )}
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
      Promise.all([importMatch(), importHost()]).catch(() => undefined);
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
