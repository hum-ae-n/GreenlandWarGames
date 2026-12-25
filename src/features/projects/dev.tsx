// Development page for grand projects, contested zones, the crisis dialog and toasts. Not part of the build.
import { useCallback, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '../../ui/tokens.css';
import { Dialog } from '../../app/Dialog';
import { ActionPanel } from '../../components/ActionPanel';
import { CrisisModal } from '../../components/CrisisModal';
import { runCommand } from '../../game/commands';
import { crisisPending } from '../../game/commands/crisis';
import { createBoatsInIceCrisis } from '../../game/drama';
import type { GameEvt } from '../../game/events';
import { openFlashpoints } from '../../game/flashpoints';
import { createSession } from '../../game/session';
import type { CommandResult, Dispatch, GameSession } from '../../game/session';
import { ToastStack } from '../feedback/ToastStack';
import { FlashpointCard } from './FlashpointCard';

/** A match with everything these cards can show: open, half-built, contested and finished projects. */
const start = (): GameSession => {
  let s = createSession('usa', 42, { guided: true });
  for (let i = 0; i < 20 && s.game.turn < 8; i++) {
    const crisis = s.game.activeCrisis;
    if (crisis) s = runCommand(s, { type: 'resolve_crisis', choiceId: crisis.choices[0].id }).session;
    if (s.game.nuclearPrompt) s = runCommand(s, { type: 'resolve_nuclear', choice: 'deescalate' }).session;
    s = runCommand(s, { type: 'end_turn' }).session;
  }
  s = structuredClone(s);
  const { game } = s;
  Object.assign(game.factions.usa.resources, { economicOutput: 300, influencePoints: 150 });
  const [a, b, c] = game.grandProjects ?? [];
  if (a) Object.assign(a, { owner: undefined, zoneId: 'alaska', paid: { usa: 2, russia: 1 }, lastPaid: { usa: game.turn - 1 } });
  if (b) Object.assign(b, { owner: undefined, zoneId: 'svalbard', paid: { china: 2 }, lastPaid: {} });
  if (c) Object.assign(c, { owner: 'russia', zoneId: 'nsr_east', holder: 'russia', paid: { russia: 4 } });
  openFlashpoints(game).forEach(f => { f.score = { usa: 5, russia: 4 }; });
  game.activeCrisis = null;
  return s;
};

const withCrisis = (s: GameSession): GameSession => {
  const next = structuredClone(s);
  const crisis = createBoatsInIceCrisis(next.game);
  next.game.activeCrisis = {
    ...crisis, targetZone: 'svalbard', turnsToRespond: 3, dueTurn: next.game.turn + 2,
    choices: crisis.choices.map((c, i) => ({ ...c, consequences: { ...c.consequences }, ...(i === 0 ? { successChance: 70, failureConsequences: { legitimacyChange: -8 } } : {}) })),
    timeout: crisis.timeout && { text: crisis.timeout.text, consequences: { ...crisis.timeout.consequences } },
  };
  return next;
};

function Dev() {
  const [session, setSession] = useState<GameSession>(() => (location.hash === '#crisis' ? withCrisis(start()) : start()));
  const [events, setEvents] = useState<GameEvt[]>([]);
  const [open, setOpen] = useState(location.hash === '#crisis');
  const [zone, setZone] = useState('');

  const dispatch: Dispatch = useCallback((command): CommandResult => {
    const result = runCommand(session, command);
    if (result.ok) {
      setSession(result.session);
      setEvents(log => [...log, ...result.events]);
      if (crisisPending(result.session.game)) setOpen(true);
    }
    return result;
  }, [session]);

  return (
    <main style={{ color: 'var(--text)', fontFamily: 'var(--font-ui)', padding: 12, display: 'grid', gap: 16, maxWidth: 420, margin: '0 auto' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        <button onClick={() => { setSession(withCrisis(session)); setOpen(true); }}>Crisis</button>
        <button id="end" onClick={() => dispatch({ type: 'end_turn' })}>End turn {session.game.turn}</button>
        <span>{zone}</span>
      </div>
      <FlashpointCard session={session} onShowZone={setZone} />
      <ActionPanel session={session} dispatch={dispatch} selectedZone={null} onShowZone={setZone} />
      <ToastStack events={events} notice={null} />
      {open && session.game.activeCrisis && (
        <Dialog label="Crisis" look="moment" dismissible={false} width={640} onClose={() => setOpen(false)}>
          <CrisisModal crisis={session.game.activeCrisis} session={session} dispatch={dispatch} onClose={() => setOpen(false)} />
        </Dialog>
      )}
    </main>
  );
}

createRoot(document.getElementById('root')!).render(<Dev />);
