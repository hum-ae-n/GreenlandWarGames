// Development page for the guide on the real match screen. Not part of the build.
// ?faction=usa&seed=4&unguided&help
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { createRoot } from 'react-dom/client';
import '../../ui/tokens.css';
import '../../App.css';
import { GameLayout } from '../../app/GameLayout';
import { showZone } from '../../app/hud';
import { ModalHost } from '../../app/ModalHost';
import { getAppState, loadSession, openPanel, useApp } from '../../app/store';
import { markTutorialSeen } from '../../app/tutorialSeen';
import { createSession } from '../../game/session';
import type { FactionId } from '../../types/game';
import { useCompact, useNarrow } from '../../ui/useMediaQuery';
import { GoalTray } from '../goals';
import { Guide } from '.';

const query = new URLSearchParams(location.search);
markTutorialSeen();
loadSession(createSession((query.get('faction') ?? 'usa') as FactionId, Number(query.get('seed') ?? 4), { guided: !query.has('unguided') }));
Object.assign(window, { appState: getAppState, loadSession });

function Dev() {
  const session = useApp(app => app.session)!;
  const free = useApp(app => app.presenting === null && app.moment === null && app.panel === null);
  const small = [useCompact(), useNarrow()].some(Boolean);
  const [shell, setShell] = useState<Element | null>(null);
  useEffect(() => setShell(document.querySelector('.shell')), []);
  return (
    <>
      <GameLayout session={session} />
      {small && shell && free && createPortal(
        <GoalTray session={session} compact onShowZone={showZone} onOpenRace={() => openPanel('objectives')} />, shell)}
      <Guide session={session} selectedZone={null} visible={free} onShowZone={showZone} onLeave={() => undefined} />
      <ModalHost />
    </>
  );
}

createRoot(document.getElementById('root')!).render(<Dev />);
