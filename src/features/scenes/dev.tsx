/**
 * Workbench for the cut scenes, not part of the game. Run `npx vite --port 5315` and open /src/features/scenes/dev.html.
 * A list of all scenes; ?play=4 plays one again and again (click once for sound), ?strip=1 shows film strips of all of them,
 * ?strip=1&tall=1 in the shape of a phone, ?intro=china plays an opening (&short=1, &scenario=january_2026), &still=1 without motion.
 */
import { StrictMode, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { penOf } from '../map/util';
import type { ScenarioId } from '../../data/scenarios';
import type { FactionId } from '../../types/game';
import { Intro } from '../intro';
import { updateSettings } from '../settings/settingsStore';
import { SAMPLES } from './samples';
import { Scene } from './Scene';
import { sceneFor } from './scenes';
import type { SceneSpec } from './types';
import '../../ui/tokens.css';
import '../../App.css';

const query = new URLSearchParams(location.search);

const Strip: React.FC<{ spec: SceneSpec }> = ({ spec }) => {
  const row = useRef<HTMLDivElement>(null);
  const [cost, setCost] = useState('');
  const def = sceneFor(spec);
  const [w, h] = query.has('tall') ? [206, 458] : query.has('flat') ? [422, 195] : [360, 225];
  const times = [0.12, 0.3, 0.5, 0.7, 0.93].map(p => p * def.length).concat(def.still);
  useEffect(() => {
    const from = performance.now();
    const painter = def.picture(spec, { flashes: true, still: false })(w, h);
    const made = performance.now() - from;
    let worst = 0;
    row.current?.querySelectorAll('canvas').forEach((canvas, i) => {
      const ctx = penOf(canvas);
      if (!ctx) return;
      ctx.imageSmoothingEnabled = false;
      painter.draw(ctx, times[i], { x: 0, y: 0 });
      const start = performance.now();
      painter.draw(ctx, times[i], { x: 0, y: 0 });
      worst = Math.max(worst, performance.now() - start);
    });
    setCost(`built in ${made.toFixed(0)} ms, ${worst.toFixed(1)} ms a frame`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spec]);
  const { tag, head, line } = def.words(spec);
  return (
    <section>
      <p style={{ margin: '10px 0 4px' }}><b>{spec.kind}</b> {def.length} s, {cost} | {[tag, head, line].filter(Boolean).join(' | ')}</p>
      <div ref={row} style={{ display: 'flex', gap: 4 }}>
        {times.map((t, i) => <canvas key={i} width={w} height={h} title={t.toFixed(1)} style={{ imageRendering: 'pixelated', width: w * (query.has('tall') ? 1.2 : 1) }} />)}
      </div>
    </section>
  );
};

const Loop: React.FC<{ children: (again: () => void) => React.ReactNode }> = ({ children }) => {
  const [run, setRun] = useState(0);
  const [on, setOn] = useState(true);
  return on ? <div key={run}>{children(() => setOn(false))}</div>
    : <button id="done" style={{ margin: 40 }} onClick={() => { setRun(n => n + 1); setOn(true); }}>Again</button>;
};

updateSettings({ reducedMotion: query.has('still'), speed: 'normal' });
const play = query.get('play');
const intro = query.get('intro') as FactionId | null;
const list: React.CSSProperties = { padding: 12, color: '#ddd', font: '13px system-ui' };

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {query.has('strip') ? <main style={list}>{SAMPLES.filter(s => !query.get('kind') || s.kind === query.get('kind')).map((spec, i) => <Strip key={i} spec={spec} />)}</main>
      : intro ? <Loop>{again => <Intro faction={intro} length={query.has('short') ? 'short' : 'full'} scenario={(query.get('scenario') ?? undefined) as ScenarioId | undefined} onDone={again} />}</Loop>
        : play ? <Loop>{again => <Scene spec={SAMPLES[Number(play)]} onDone={again} />}</Loop>
          : <main style={list}>{SAMPLES.map((s, i) => <p key={i}><a style={{ color: '#6cc6ff' }} href={`?play=${i}`}>{s.kind}</a></p>)}</main>}
  </StrictMode>,
);
