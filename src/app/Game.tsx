import { useEffect } from 'react';
import { GameOver } from '../components/GameOver';
import { loadAutosave } from '../features/save/saveStore';
import { difficultyOf } from '../game/difficulty';
import type { NewMatch } from '../features/title';
import { GameLayout } from './GameLayout';
import { ModalHost } from './ModalHost';
import { getAppState, loadSession, openPanel, quit, startMatch, useApp } from './store';
import type { PanelId, Screen } from './store';

/** What the title can ask for once the rules are here. */
export const begin = ({ faction, seed, difficulty, guided }: NewMatch): void =>
  startMatch(faction, seed, { difficulty, guided });

export const show = (panel: PanelId): void => openPanel(panel);

/** Goes back to the saved match. Returns why when it cannot. */
export const resume = (): string | null => {
  const saved = loadAutosave();
  if (saved.status === 'ok') {
    loadSession(saved.session);
    return null;
  }
  return saved.status === 'none' ? 'There is no saved match to continue.' : saved.message;
};

/** The same power, seed and difficulty, without the guide. */
const rematch = (seed: number): void => {
  const game = getAppState().session?.game;
  if (game) startMatch(game.playerFaction, seed, { difficulty: difficultyOf(game) });
};

interface GameProps {
  /** Tells the title when to step aside and when to come back. */
  onScreen(screen: Screen): void;
}

/** The match, its end, and every dialog. On the title it shows nothing except a panel that was opened there. */
export const Game: React.FC<GameProps> = ({ onScreen }) => {
  const screen = useApp(app => app.screen);
  const session = useApp(app => app.session);
  const matchId = useApp(app => app.matchId);

  useEffect(() => onScreen(screen), [screen, onScreen]);

  return (
    <>
      {screen === 'playing' && session && <GameLayout key={matchId} session={session} />}
      {screen === 'over' && session && <GameOver session={session} onNewGame={quit} onRematch={rematch} />}
      <ModalHost />
    </>
  );
};
