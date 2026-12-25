/**
 * Workbench for leaders, not part of the game. Run `npx vite --port 5304` and open /src/features/leaders/dev.html.
 * Query: nothing for all portraits, ?view=dialog&leader=xi&tone=threat for a line in its dialog,
 * ?view=dossier&faction=russia&match=played|new|old for the dossier, ?view=idle for ten resting portraits.
 */
import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Dialog } from '../../app/Dialog';
import { talkTo } from '../../app/leaderLines';
import type { LeaderTone, Moment } from '../../app/moments';
import { LeaderDialog } from '../../components/LeaderDialog';
import { LEADER_NAMES, PixelPortrait } from '../../components/PixelArt';
import type { LeaderId, PortraitMood } from '../../components/PixelArt';
import { runCommand } from '../../game/commands';
import { createSession } from '../../game/session';
import type { GameCommand, GameSession } from '../../game/session';
import type { FactionId } from '../../types/game';
import '../../ui/tokens.css';
import '../../App.css';
import { RivalDossier } from '.';

const query = new URLSearchParams(location.search);
const LEADERS = Object.keys(LEADER_NAMES) as LeaderId[];
const MOODS: PortraitMood[] = ['neutral', 'pleased', 'angry'];

const Portraits = () => {
  const [speaking, setSpeaking] = useState(false);
  return (
    <main style={{ padding: 16, color: '#e6eef8' }}>
      <button className="ui-btn" onClick={() => setSpeaking(s => !s)}>{speaking ? 'Be quiet' : 'Speak'}</button>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, marginTop: 16 }}>
        {LEADERS.map(id => (
          <figure key={id} style={{ margin: 0 }}>
            {MOODS.map(mood => <PixelPortrait key={mood} leader={id} mood={mood} size={64} speaking={speaking} />)}
            <PixelPortrait leader={id} size={96} speaking={speaking} />
            <figcaption>{LEADER_NAMES[id]}</figcaption>
          </figure>
        ))}
      </div>
    </main>
  );
};

/** A match a few turns in, with a treaty offer, a sanction and two reports on Russia. */
const played = (): GameSession => {
  let session = createSession('usa', 7);
  const give = (command: GameCommand): void => { session = runCommand(session, command).session; };
  for (let i = 0; i < 6 && !session.game.outcome; i++) {
    if (i < 2 || i === 5) give({ type: 'policy', actionId: 'intelligence_gathering', target: 'russia' });
    if (i === 2) give({ type: 'impose_sanction', sanctionType: 'technology_ban', target: 'russia' });
    if (i > 2) give({ type: 'policy', actionId: 'propose_treaty', target: i === 3 ? 'norway' : 'canada' });
    if (i < 5) give({ type: 'end_turn' });
  }
  return session;
};

/** A save from before rivals had minds of their own. */
const old = (): GameSession => {
  const session = createSession('usa', 7);
  const game = { ...session.game };
  delete game.rivalMinds;
  return { ...session, game };
};

const Dossier = () => {
  const [session, setSession] = useState(() =>
    query.get('match') === 'old' ? old() : query.get('match') === 'new' ? createSession('usa', 7) : played());
  const [faction, setFaction] = useState((query.get('faction') ?? 'russia') as FactionId);
  const [line, setLine] = useState<Moment | null>(null);
  if (line?.kind === 'leader') {
    return <Dialog label="Talk" look="scene" onClose={() => setLine(null)}><LeaderDialog {...line} onDismiss={() => setLine(null)} /></Dialog>;
  }
  return (
    <Dialog label="Rival" width={980} onClose={() => undefined}>
      <RivalDossier
        session={session} faction={faction} onFaction={setFaction}
        dispatch={command => { const result = runCommand(session, command); setSession(result.session); return result; }}
        onTalk={id => setLine(talkTo(session.game, id))} onShowZone={id => console.info('show', id)}
      />
    </Dialog>
  );
};

const Line = () => {
  const [round, setRound] = useState(0);
  return (
    <Dialog label="Line" look="scene" onClose={() => setRound(n => n + 1)}>
      <LeaderDialog
        key={round} leaderId={(query.get('leader') ?? 'trump') as LeaderId} tone={(query.get('tone') ?? 'threat') as LeaderTone}
        about="Chukchi Sea (RU)" onDismiss={() => setRound(n => n + 1)}
        message="You took the Chukchi Sea from us. I had a big, warm speech about you ready. Gone. In the shredder."
      />
    </Dialog>
  );
};

const Idle = () => <div>{LEADERS.slice(0, 10).map(id => <PixelPortrait key={id} leader={id} size={96} />)}</div>;

const VIEWS: Record<string, React.FC> = { dialog: Line, dossier: Dossier, idle: Idle };
const View = VIEWS[query.get('view') ?? ''] ?? Portraits;

createRoot(document.getElementById('root')!).render(<StrictMode><View /></StrictMode>);
