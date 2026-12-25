// Development page for the briefing, the ticker, the front page and the toasts. Not part of the build.
// ?faction=usa&seed=4&turn=9&view=briefing|page|bar|scenes&resumed&line
import { useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '../../ui/tokens.css';
import '../../App.css';
import { Dialog } from '../../app/Dialog';
import { runCommand } from '../../game/commands';
import { createSession } from '../../game/session';
import type { GameCommand, GameSession } from '../../game/session';
import { TECH_TREE } from '../../game/technology';
import type { FactionId } from '../../types/game';
import { ToastStack } from '../feedback/ToastStack';
import { TurnLog } from '../feedback/TurnLog';
import { FrontPage, NewsTicker } from '../news';
import { NewsScene } from '../news/NewsScene';
import { autosave } from '../save/saveStore';
import { lastTurnEvents, TurnBriefing } from '.';

const query = new URLSearchParams(location.search);
const NONE: never[] = [];

/** A simple player: answers what is asked, claims what is free, keeps a research project going. */
const play = (faction: FactionId, seed: number, untilTurn: number): GameSession => {
  let session = createSession(faction, seed);
  const run = (command: GameCommand): void => { session = runCommand(session, command).session; };
  for (let i = 0; i < 25 && session.game.turn < untilTurn && !session.game.outcome; i++) {
    if (session.game.activeCrisis) run({ type: 'resolve_crisis', choiceId: session.game.activeCrisis.choices[0].id });
    if (session.game.nuclearPrompt) run({ type: 'resolve_nuclear', choice: 'deescalate' });
    if (!session.tech.currentResearch) Object.keys(TECH_TREE).forEach(techId => run({ type: 'start_research', techId }));
    Object.keys(session.game.zones).forEach(zoneId => run({ type: 'zone_action', actionId: 'claim', zoneId }));
    run({ type: 'end_turn' });
  }
  return session;
};

function Dev() {
  const session = useMemo(() => play(
    (query.get('faction') ?? 'usa') as FactionId, Number(query.get('seed') ?? 4), Number(query.get('turn') ?? 6),
  ), []);
  const [open, setOpen] = useState(query.get('view') ?? 'briefing');
  const [page, setPage] = useState(session.game.turn - 1);
  const [said, setSaid] = useState('');
  const [notice, setNotice] = useState<{ id: number; text: string } | null>(null);
  const events = useMemo(() => lastTurnEvents(session), [session]);
  const mine = useMemo(() => (session.game.log ?? []).filter(e => e.scope === 'you' && e.kind !== 'income').slice(-2), [session]);
  const [toasts, setToasts] = useState<typeof mine>(NONE);
  autosave(session);

  return (
    <main>
      <NewsTicker session={session} />
      <p id="said" style={{ padding: 12 }}>{said || 'Nothing said'}</p>
      <button className="ui-btn" onClick={() => setOpen('briefing')}>Briefing</button>
      <button className="ui-btn" onClick={() => setOpen('page')}>Front page</button>
      <button className="ui-btn" id="toast" onClick={() => setToasts(mine)}>Orders</button>
      <button className="ui-btn" id="refuse" onClick={() => setNotice({ id: Date.now(), text: 'Needs 25 influence, you have 10.' })}>Refusal</button>
      <div style={{ maxWidth: 320, height: 500, display: 'flex' }}>
        <TurnLog log={session.game.log ?? []} currentTurn={session.game.turn} onOpenFrontPage={t => { setPage(t); setOpen('page'); }} />
      </div>
      <ToastStack events={toasts} notice={notice} />
      {open === 'scenes' && (
        <div className="scenes" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 320px)', gap: 8 }}>
          {(['claim', 'battle', 'threat', 'treaty', 'weather', 'world'] as const).map(kind => (
            <div key={kind} style={{ height: 180 }}><NewsScene kind={kind} color="#ff5f56" /></div>
          ))}
        </div>
      )}
      {open === 'briefing' && (
        <Dialog label="Turn briefing" look="moment" width={1080} onClose={() => setOpen('')}>
          <TurnBriefing
            session={session}
            events={events}
            resumed={query.has('resumed')}
            leaderLine={query.has('line') ? { leaderId: 'indigenous_elder', message: 'The ice remembers every footprint.', tone: 'negotiation' } : undefined}
            onContinue={() => { setOpen(''); setSaid('Continued'); }}
            onShowBattle={battle => setSaid(`Battle at ${battle.zoneId}`)}
            onShowZone={zone => { setOpen(''); setSaid(`Zone ${zone}`); }}
            onOpenFrontPage={t => { setPage(t); setOpen('page'); }}
          />
        </Dialog>
      )}
      {open === 'page' && (
        <Dialog label="Front page" width={860} onClose={() => setOpen('')}>
          <FrontPage session={session} turn={page} onTurn={setPage} />
        </Dialog>
      )}
    </main>
  );
}

createRoot(document.getElementById('root')!).render(<Dev />);
