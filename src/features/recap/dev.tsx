/**
 * Workbench for the recap, not part of the game. Run `npx vite --port 5315` and open /src/features/recap/dev.html.
 * Query: ?match=win|loss|collapse|short|daily&show=film|replay|share&frame=gold&still=1
 * The matches are played here by the bots of the engine tests, so they are always real ones.
 */
import { StrictMode, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { GameSession } from '../../game/session';
import { settleMatch } from '../../game/victory';
import type { FactionId } from '../../types/game';
import { getSettings, updateSettings, useSettings } from '../settings/settingsStore';
import { Recap, Replay, ShareCard, buildRecord, isRecord } from './index';
import type { FrameId, MatchRecord } from './index';
import '../../ui/tokens.css';

type Bots = { playMatch(f: FactionId, seed: number, bot: 'competent' | 'passive', options?: { untilTurn?: number }): { session: GameSession } };
// Not a plain import: the build of the game must not depend on the test code.
const BOTS = '/tests/engine/bots.ts';
const { playMatch } = await (import(/* @vite-ignore */ BOTS) as Promise<Bots>);

const query = new URLSearchParams(location.search);
const PLAYED_AT = Date.UTC(2026, 4, 31, 18);
const FRAMES: FrameId[] = ['plain', 'ice', 'aurora', 'brass', 'gold'];

/** The first match of a power that ends as asked. */
const find = (faction: FactionId, result: 'victory' | 'defeat'): GameSession => {
  let last: GameSession | null = null;
  for (let seed = 1; seed < 40; seed++) {
    last = playMatch(faction, seed, result === 'victory' ? 'competent' : 'passive').session;
    if (last.game.outcome?.result === result) break;
  }
  return last!;
};

/** Plays up to a turn and then lets the government fall. */
const collapse = (faction: FactionId, turn: number, seed: number): GameSession => {
  const session = structuredClone(playMatch(faction, seed, 'competent', { untilTurn: turn }).session);
  session.game.factions[faction].resources.legitimacy = 0;
  settleMatch(session.game);
  return session;
};

const MATCHES: Record<string, () => GameSession> = {
  win: () => find('usa', 'victory'),
  loss: () => find('china', 'defeat'),
  collapse: () => collapse('russia', 12, 5),
  short: () => collapse('eu', 2, 9),
  daily: () => {
    const session = structuredClone(find('eu', 'victory'));
    session.game.daily = '2026-05-31';
    return session;
  },
};

const Bench = () => {
  const [match, setMatch] = useState(query.get('match') ?? 'win');
  const [show, setShow] = useState(query.get('show') ?? 'replay');
  const [frame, setFrame] = useState<FrameId>((query.get('frame') as FrameId | null) ?? 'plain');
  const [done, setDone] = useState(0);
  const settings = useSettings();
  const record = useMemo((): MatchRecord => buildRecord((MATCHES[match] ?? MATCHES.win)(), PLAYED_AT)!, [match]);
  Object.assign(window, { record, updateSettings });
  return (
    <div style={{ minHeight: '100vh', boxSizing: 'border-box', padding: 12, background: '#0a1422', color: '#e6eef8', font: '13px system-ui' }}>
      {!query.has('bare') && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginBottom: 10 }}>
          {Object.keys(MATCHES).map(m => <button key={m} disabled={m === match} onClick={() => setMatch(m)}>{m}</button>)}
          {['film', 'replay', 'share'].map(s => <button key={s} disabled={s === show} onClick={() => setShow(s)}>{s}</button>)}
          {FRAMES.map(f => <button key={f} disabled={f === frame} onClick={() => setFrame(f)}>{f}</button>)}
          <button onClick={() => updateSettings({ reducedMotion: !settings.reducedMotion })}>reduced motion: {String(settings.reducedMotion)}</button>
          <span>{JSON.stringify(record).length} bytes, valid: {String(isRecord(record))}, done: <b id="done">{done}</b></span>
        </div>
      )}
      <div style={{ maxWidth: 900, margin: '0 auto' }}>
        {show === 'film' && <Recap record={record} onDone={() => { setDone(n => n + 1); setShow('replay'); }} />}
        {show === 'replay' && <Replay record={record} />}
        {show === 'share' && <ShareCard record={record} frame={frame} />}
      </div>
    </div>
  );
};

if (query.has('still')) updateSettings({ ...getSettings(), reducedMotion: true });
createRoot(document.getElementById('root')!).render(<StrictMode><Bench /></StrictMode>);
