// Development page for the countdown and the choice of an ambition. Not part of the build.
// #banner #strip #card #card-peace #choose #declared #objectives #dossier
import { useCallback, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '../../ui/tokens.css';
import { ObjectivesPanel } from '../../components/ObjectivesPanel';
import { declareAmbition } from '../../game/ambitions';
import type { AmbitionId } from '../../game/ambitions';
import { runCommand } from '../../game/commands';
import { TREATIES } from '../../game/actions';
import { trackOf } from '../../game/history';
import { needOf } from '../../game/rules';
import { createSession } from '../../game/session';
import type { CommandResult, Dispatch, GameSession } from '../../game/session';
import { MAJOR_POWERS } from '../../game/victory';
import type { FactionId } from '../../types/game';
import { RivalDossier } from '../leaders';
import AmbitionPanel from './AmbitionPanel';
import CountdownCard from './CountdownCard';
import { FinishBanner } from './FinishBanner';

/** Makes the condition of a goal true and lets the clock stand at `held`. */
const put = ({ game }: GameSession, f: FactionId, id: AmbitionId, held: number): void => {
  const need = needOf(game, f);
  if (id === 'hegemonic') Object.values(game.zones).slice(0, need.hegemonicZones).forEach(z => { z.controller = f; });
  if (id === 'economic') trackOf(game).income = { ...trackOf(game).income, [f]: need.economicIncome + 12 };
  if (id === 'nobel_peace') game.relations.filter(r => r.factions.includes(f) && r.factions.every(x => MAJOR_POWERS.includes(x)))
    .forEach(r => { r.tensionLevel = 'cooperation'; r.tensionValue = 96; });
  if (id === 'military') game.militaryUnits.filter(u => u.owner !== f).forEach(u => { u.strength = 12; });
  if (id === 'diplomatic') {
    let left = need.diplomaticTreaties;
    game.relations.filter(r => r.factions.includes(f)).forEach(r => TREATIES.forEach(name => {
      if (left > 0 && !r.treaties.includes(name)) { r.treaties.push(name); left--; }
      r.tensionLevel = 'competition';
    }));
  }
  if (held > 0) trackOf(game).streaks[f] = { ...trackOf(game).streaks[f], [id]: held };
};

const start = (view: string): GameSession => {
  const s = createSession('usa', 42);
  const { game } = s;
  Object.assign(game.factions.usa.resources, { influencePoints: 120, economicOutput: 160, legitimacy: 70 });
  game.turn = view.startsWith('card') ? 14 : 11; // No clock runs before the last act.
  trackOf(game).income = { usa: 40, russia: 60, china: 95, eu: 72 };
  if (view === 'choose') { game.turn = 7; return s; }
  (['russia', 'china', 'eu'] as const).forEach((f, i) => declareAmbition(s, f, (['military', 'economic', 'diplomatic'] as const)[i]));
  if (view !== 'declared') declareAmbition(s, 'usa', 'scientific');
  if (view === 'card-peace') { game.ambitions!.eu = { id: 'nobel_peace', declaredTurn: 8, stepsDone: 1, marks: [1, 2] }; put(s, 'eu', 'nobel_peace', 2); }
  else if (view === 'card') put(s, 'china', 'economic', 1);
  else if (view !== 'declared') put(s, 'eu', 'diplomatic', 1);
  return s;
};

const BANNERS: [string, (s: GameSession) => void][] = [
  ['treaties, 1 turn', s => put(s, 'eu', 'diplomatic', 1)],
  ['income, 2 turns', s => put(s, 'china', 'economic', 0)],
  ['zones, no influence', s => { put(s, 'russia', 'hegemonic', 1); s.game.factions.usa.resources.influencePoints = 3; }],
  ['two at once', s => { put(s, 'eu', 'diplomatic', 1); put(s, 'china', 'economic', 1); }],
  ['forces', s => put(s, 'russia', 'military', 1)],
  ['peace, 3 turns', s => { s.game.ambitions!.eu = { id: 'nobel_peace', declaredTurn: 8, stepsDone: 1, marks: [1, 2] }; put(s, 'eu', 'nobel_peace', 1); }],
  ['last turn, long name', s => {
    const north = s.game.zones.canadian_archipelago ?? Object.values(s.game.zones)[0];
    put(s, 'russia', 'hegemonic', 1);
    north.controller = 'russia';
    s.game.militaryUnits.filter(u => u.owner === 'usa').forEach(u => { u.strength = 100; });
  }],
  ['mine', s => { put(s, 'usa', 'economic', 1); trackOf(s.game).income.usa = 300; }],
  ['stopped', s => { put(s, 'eu', 'diplomatic', 1); s.game.relations.find(r => r.factions.includes('eu') && r.treaties.length > 1)!.treaties = []; }],
];

const Row: React.FC<{ make: (s: GameSession) => void; compact: boolean }> = ({ make, compact }) => {
  const [session, setSession] = useState(() => { const s = start('declared'); make(s); return s; });
  const dispatch: Dispatch = useCallback((command): CommandResult => {
    const result = runCommand(session, command);
    if (result.ok) setSession(result.session);
    return result;
  }, [session]);
  return <FinishBanner session={session} compact={compact} dispatch={dispatch} onShowZone={() => undefined} onOpen={() => undefined} />;
};

function Dev() {
  const view = location.hash.slice(1) || 'banner';
  const [session, setSession] = useState(() => start(view));
  const [done, setDone] = useState(false);
  const dispatch: Dispatch = useCallback((command): CommandResult => {
    const result = runCommand(session, command);
    if (result.ok) setSession(result.session);
    return result;
  }, [session]);
  if (view === 'banner' || view === 'strip') return (
    <main style={{ display: 'flex', flexWrap: 'wrap', gap: 14, padding: 14, color: '#fff', font: '12px system-ui' }}>
      {BANNERS.map(([name, make]) => (
        <div key={name} style={{ width: view === 'banner' ? 243 : 340 }}><p style={{ margin: '0 0 4px' }}>{name}</p><Row make={make} compact={view === 'strip'} /></div>
      ))}
    </main>
  );
  if (view.startsWith('card')) return done ? <button id="done">Done</button> : <CountdownCard session={session} onDone={() => setDone(true)} />;
  return (
    <main style={{ maxWidth: 860, margin: '0 auto', padding: 18, background: '#101b2d', color: '#e6eef8' }}>
      {view === 'objectives' ? <ObjectivesPanel session={session} />
        : view === 'dossier' ? <RivalDossier session={session} dispatch={dispatch} faction="eu" onFaction={() => undefined} onTalk={() => undefined} onShowZone={() => undefined} />
          : <AmbitionPanel session={session} dispatch={dispatch} onClose={() => undefined} />}
    </main>
  );
}

createRoot(document.getElementById('root')!).render(<Dev />);
