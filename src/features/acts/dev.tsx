// Development page for the pact and the offers that come with them. Not part of the build.
// #countdown #pact #pact-you #pact-three #offers
import { useCallback, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '../../ui/tokens.css';
import { runCommand } from '../../game/commands';
import { createSession } from '../../game/session';
import type { CommandResult, Dispatch, GameSession } from '../../game/session';
import { askPlayer, stepStories } from '../../game/stories';
import { OpportunityCards } from '../opportunities';
import CountdownCard from '../finish/CountdownCard';
import { PactCard } from '.';

const start = (view: string): GameSession => {
  const s = createSession('usa', 42);
  const { game } = s;
  Object.assign(game.factions.usa.resources, { influencePoints: 120, economicOutput: 160, legitimacy: 70 });
  Object.assign(game.factions.china.resources, { influencePoints: 100, legitimacy: 80 });
  game.turn = 16;
  if (view.startsWith('pact')) {
    game.pact = view === 'pact-you' ? { against: 'usa', members: ['russia', 'china'], startedTurn: 16, lead: 146 }
      : { against: 'russia', members: view === 'pact-three' ? ['china', 'eu', 'usa'] : ['china', 'eu'], startedTurn: 16, lead: 88 };
  }
  if (view === 'countdown') {
    // Late enough for any clock to run.
    game.turn = 14;
    Object.values(game.zones).slice(0, 9).forEach(z => { z.controller = 'russia'; });
  }
  if (view === 'offers') {
    game.turn = 15;
    game.pact = { against: 'usa', members: ['russia', 'china'], startedTurn: 16, lead: 146 };
    game.stories = { plan: [{ id: 'greenland', due: [5, 9, 15] }], told: { greenland: ['promise', 'towns'] }, partner: {}, ended: {} };
    askPlayer(game, 'china');
    stepStories(game);
    game.turn = 16;
  }
  return s;
};

function Dev() {
  const view = location.hash.slice(1) || 'pact';
  const [session, setSession] = useState(() => start(view));
  const [done, setDone] = useState(0);
  const dispatch: Dispatch = useCallback((command): CommandResult => {
    const result = runCommand(session, command);
    if (result.ok) setSession(result.session);
    return result;
  }, [session]);
  const finish = (): void => setDone(n => n + 1);
  if (view === 'offers') {
    return <main style={{ padding: 12, maxWidth: 340, margin: '0 auto' }}><OpportunityCards session={session} dispatch={dispatch} onShowZone={() => undefined} /></main>;
  }
  if (done > 0) return <button id="done" onClick={() => setDone(0)}>Done {done}</button>;
  if (view === 'countdown') return <CountdownCard session={session} onDone={finish} />;
  return <PactCard session={session} onDone={finish} />;
}

createRoot(document.getElementById('root')!).render(<Dev />);
