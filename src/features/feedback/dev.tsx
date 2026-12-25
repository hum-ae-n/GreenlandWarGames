// Development page for the settings, audio, feedback and save pieces. Not part of the build.
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import '../../ui/tokens.css';
import { AudioControls } from '../../components/AudioControls';
import { getChiptuneEngine } from '../../audio/ChiptuneEngine';
import { playEventSound, playSound, SOUNDS } from '../../audio/eventSounds';
import type { SoundId } from '../../audio/eventSounds';
import type { GameEvt } from '../../game/events';
import { createSession } from '../../game/session';
import type { GameSession } from '../../game/session';
import { SettingsPanel } from '../settings/SettingsPanel';
import { SavePanel } from '../save/SavePanel';
import { autosave } from '../save/saveStore';
import { ToastStack } from './ToastStack';
import type { ToastNotice } from './ToastStack';
import { TurnLog } from './TurnLog';

let serial = 0;
const sample = (count: number, turn: number): GameEvt[] =>
  Array.from({ length: count }, () => {
    const n = serial++;
    const scope = (['you', 'rival', 'world'] as const)[n % 3];
    return {
      id: `dev_${n}`,
      kind: 'claim',
      turn,
      actor: scope === 'you' ? 'usa' : scope === 'rival' ? 'russia' : 'world',
      scope,
      importance: 2,
      title: `${scope === 'you' ? 'You claim' : scope === 'rival' ? 'Russia claims' : 'The ice shifts near'} Fram Strait (${n})`,
      text: 'Influence -25, shipping income +3 each turn.',
      zoneId: n % 2 ? 'fram_strait' : undefined,
      data: { previousOwner: null },
    };
  });

function Dev() {
  const [events, setEvents] = useState<GameEvt[]>([]);
  const [notice, setNotice] = useState<ToastNotice | null>(null);
  const [session, setSession] = useState<GameSession>(() => createSession('usa', 42));
  const [focus, setFocus] = useState('');

  const everySound = () => {
    for (let i = 0; i < 5; i++) {
      (Object.keys(SOUNDS) as SoundId[]).forEach(playSound);
      sample(3, 1).forEach(evt => playEventSound(evt, 'usa'));
      (['click', 'alert', 'success', 'warning', 'action'] as const).forEach(s => getChiptuneEngine().playSfx(s));
    }
  };

  return (
    <main style={{ color: '#e6eef8', fontFamily: 'system-ui', padding: 12, display: 'grid', gap: 16, maxWidth: 540 }}>
      <AudioControls />
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        <button onClick={() => setEvents(e => [...e, ...sample(1, 1)])}>One event</button>
        <button onClick={() => setEvents(e => [...e, ...sample(7, 2)])}>Seven events</button>
        <button onClick={() => setEvents(e => [...e, ...sample(500, 3)])}>500 events</button>
        <button onClick={() => setNotice({ id: ++serial, text: 'Needs 25 influence, you have 10.' })}>Refusal</button>
        <button id="every-sound" onClick={everySound}>Every sound</button>
        <button onClick={() => autosave(session)}>Autosave</button>
      </div>
      <p>Match turn {session.game.turn}. {focus}</p>
      <TurnLog log={events} currentTurn={3} onZoneFocus={zone => setFocus(`Focus: ${zone}`)} />
      <SettingsPanel onClose={() => setFocus('Settings closed')} />
      <SavePanel session={session} onLoad={setSession} onClose={() => setFocus('Saves closed')} />
      <ToastStack events={events} notice={notice} />
    </main>
  );
}

createRoot(document.getElementById('root')!).render(<Dev />);
