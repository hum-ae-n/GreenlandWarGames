/**
 * Workbench for the endings, not part of the game. Run `npx vite --port 5314` and open
 * /src/features/ending/dev.html. Query: ?type=economic&side=theirs&power=china&rival=eu&turns=12 for one ending with its
 * music (click once for sound), &result=1 to begin at the result, &full=1 with news, a film button, modifiers and a daily
 * date, &strip=1 for film strips of all 18 readings, &strip=1&type=points for one, &tall=1 for the shape of a
 * phone, &projects=1 with every grand project built.
 */
import { StrictMode, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { EndType } from '../../game/events';
import type { FactionId } from '../../types/game';
import { updateSettings } from '../settings/settingsStore';
import { Ending } from './Ending';
import { captionsOf } from './epilogue';
import { makeFilm } from './film';
import { READINGS, artOf } from './reading';
import { sampleOf } from './samples';
import { lengthOf, shotsOf } from './timeline';
import type { Reading } from './types';
import '../../ui/tokens.css';
import '../../App.css';

const query = new URLSearchParams(location.search);
const power = (query.get('power') ?? 'usa') as FactionId;
const rival = (query.get('rival') ?? undefined) as FactionId | undefined;
const turns = Number(query.get('turns') ?? 9);
const flashes = !query.has('dim');

const Strip: React.FC<{ reading: Reading }> = ({ reading }) => {
  const row = useRef<HTMLDivElement>(null);
  const session = useMemo(() => sampleOf(reading, { power, rival, turns, projects: query.has('projects') }), [reading]);
  const [cost, setCost] = useState('');
  const [w, h] = query.has('tall') ? [195, 422] : [360, 225];
  // Early and late in every shot, and once long after the end
  const times = [...shotsOf(reading.type).flatMap(({ from, to }) => [from + (to - from) * 0.45, to - 0.3]), lengthOf(reading.type) + 9];
  useEffect(() => {
    const painter = makeFilm(artOf(session, { flashes, still: false }))(w, h);
    let worst = 0;
    row.current?.querySelectorAll('canvas').forEach((canvas, i) => {
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;
      painter.draw(ctx, times[i], { x: 0, y: 0 });
      const from = performance.now();
      painter.draw(ctx, times[i], { x: 0, y: 0 });
      worst = Math.max(worst, performance.now() - from);
    });
    setCost(`${worst.toFixed(1)} ms`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session]);
  return (
    <section>
      <p style={{ margin: '10px 0 4px' }}><b>{reading.type} / {reading.side}</b> {cost} | {captionsOf(session).join(' | ')}</p>
      <div ref={row} style={{ display: 'flex', gap: 4 }}>
        {times.map((t, i) => <canvas key={i} width={w} height={h} title={t.toFixed(1)} style={{ imageRendering: 'pixelated', width: w * 1.3 }} />)}
      </div>
    </section>
  );
};

const type = query.get('type') as EndType | null;
const side = query.get('side');

const One: React.FC = () => {
  const [match, setMatch] = useState(0);
  const session = useMemo(() => {
    const reading = READINGS.find(r => r.type === (type ?? 'hegemonic') && (!side || r.side === side))!;
    const sample = sampleOf(reading, { power, rival, turns, seed: 4711 + match });
    if (query.has('full')) Object.assign(sample.game, { modifiers: ['oil_boom', 'long_memories'], ladderRank: 3, daily: '2026-05-31' });
    return sample;
  }, [match]);
  const full = query.has('full');
  return (
    <Ending
      key={match} session={session}
      onNewGame={() => setMatch(n => n + 1)} onRematch={() => setMatch(n => n + 1)}
      onRecap={full ? () => undefined : undefined}
      news={full ? <p style={{ margin: 0 }}>News from the career goes here.</p> : undefined}
      extras={full ? <p style={{ margin: 0 }}>Extras go here.</p> : undefined}
    />
  );
};

updateSettings({ speed: query.has('result') ? 'instant' : 'normal', reducedMotion: query.has('still') });

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {query.has('strip')
      ? <main style={{ padding: 12, background: '#111', color: '#ddd', font: '13px system-ui' }}>{READINGS.filter(r => (!type || r.type === type) && (!side || r.side === side)).map(r => <Strip key={r.type + r.side} reading={r} />)}</main>
      : <One />}
  </StrictMode>,
);
