// Development page for the goal tray and the race. Not part of the build.
// ?faction=usa&seed=4&turn=6&width=268&compact
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import '../../ui/tokens.css';
import '../../App.css';
import { ObjectivesPanel } from '../../components/ObjectivesPanel';
import { runCommand } from '../../game/commands';
import { trayGoals } from '../../game/goals';
import { createSession } from '../../game/session';
import type { GameCommand, GameSession } from '../../game/session';
import { TECH_TREE } from '../../game/technology';
import type { FactionId } from '../../types/game';
import { GoalTray } from '.';

const query = new URLSearchParams(location.search);

const settle = (session: GameSession): GameSession => {
  let now = session;
  if (now.game.activeCrisis) now = runCommand(now, { type: 'resolve_crisis', choiceId: now.game.activeCrisis.choices[0].id }).session;
  if (now.game.nuclearPrompt) now = runCommand(now, { type: 'resolve_nuclear', choice: 'deescalate' }).session;
  return now;
};

const start = (): GameSession => {
  let session = createSession((query.get('faction') ?? 'usa') as FactionId, Number(query.get('seed') ?? 4));
  while (session.game.turn < Number(query.get('turn') ?? 1) && !session.game.outcome) session = runCommand(settle(session), { type: 'end_turn' }).session;
  return settle(session);
};

function Dev() {
  const [session, setSession] = useState(start);
  const [said, setSaid] = useState('Nothing yet');
  const run = (command: GameCommand): void => {
    const { ok, reason, session: next } = runCommand(session, command);
    setSaid(ok ? command.type : reason ?? 'Refused');
    if (ok) setSession(settle(next));
  };
  const [goal] = trayGoals(session);
  return (
    <main style={{ display: 'flex', flexWrap: 'wrap', gap: 24, padding: 16 }}>
      <div style={{ width: Number(query.get('width') ?? 260), display: 'grid', alignContent: 'start' }}>
        <GoalTray
          session={session} compact={query.has('compact')} onShowZone={id => setSaid(`Zone ${id}`)}
          onOpenRace={() => setSaid('Race')} onOpenPlace={place => setSaid(`Open ${place}`)}
        />
        <p id="said" style={{ margin: '12px 0' }}>Turn {session.game.turn}: {said}</p>
        {goal.task.kind === 'claim' && <button className="ui-btn" id="claim" onClick={() => run({ type: 'zone_action', actionId: 'claim', zoneId: goal.zoneId! })}>Claim it</button>}
        <button className="ui-btn" id="research" onClick={() => Object.keys(TECH_TREE).find(techId => runCommand(session, { type: 'start_research', techId }).ok && (run({ type: 'start_research', techId }), true))}>Research</button>
        <button className="ui-btn" id="end" onClick={() => run({ type: 'end_turn' })}>End turn</button>
      </div>
      <div style={{ flex: '1 1 340px', maxWidth: 700, padding: 16, background: 'var(--bg-panel)' }}><ObjectivesPanel session={session} /></div>
    </main>
  );
}

createRoot(document.getElementById('root')!).render(<Dev />);
