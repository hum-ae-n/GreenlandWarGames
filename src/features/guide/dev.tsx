// Development page for the walkthrough on the real match screen. Not part of the build.
// ?faction=usa&seed=4&unguided
import { createRoot } from 'react-dom/client';
import '../../ui/tokens.css';
import '../../App.css';
import { GameLayout } from '../../app/GameLayout';
import { ModalHost } from '../../app/ModalHost';
import { getAppState, loadSession, useApp } from '../../app/store';
import { createSession } from '../../game/session';
import type { FactionId } from '../../types/game';
import { replayGuide } from '.';

const query = new URLSearchParams(location.search);
loadSession(createSession((query.get('faction') ?? 'usa') as FactionId, Number(query.get('seed') ?? 4), { guided: !query.has('unguided') }));
Object.assign(window, { appState: getAppState, loadSession, replayGuide });

const Dev: React.FC = () => {
  const session = useApp(app => app.session)!;
  return (
    <>
      <GameLayout session={session} />
      <ModalHost />
    </>
  );
};

createRoot(document.getElementById('root')!).render(<Dev />);
