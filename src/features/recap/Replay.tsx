import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { factionColor } from '../../ui/factionVisuals';
import { Icon } from '../../ui/Icon';
import { easeInOut } from '../map/util';
import { getSettings } from '../settings/settingsStore';
import { BoardPainter } from './board';
import { eventfulTurns, shade } from './draw';
import type { Rect } from './draw';
import { drawRace } from './race';
import { ZONE_ORDER, ownersAt } from './record';
import type { MatchRecord } from './record';
import { saveFile, sizeText } from './saveFile';
import { fileName } from './shareText';
import { runStage } from './stage';
import type { Stage } from './stage';
import { canSaveVideo, recordVideo } from './video';
import { dateOf, firstYearOf } from './words';
import './Replay.css';

export interface ReplayProps {
  record: MatchRecord;
}

const SPEEDS = [1, 2, 4] as const;
/** Seconds a turn takes at speed 1. */
const TURN_S = 1.05;
const QUIET_S = 0.65;
const TURNING_S = 2.2;

/** Fewer pixels than the film: then every turn can be kept ready while somebody drags through the match. */
const SCRUB_PIXELS = 1.1e6;

const areas = (w: number, h: number): { board: Rect; race: Rect } => {
  if (w < 620) {
    const bh = Math.min(h - 116, w * 1.02);
    return { board: { x: 0, y: 0, w, h: bh }, race: { x: 12, y: bh + 4, w: w - 20, h: h - bh - 8 } };
  }
  const bw = Math.min(w * 0.64, h * 1.25);
  return { board: { x: 0, y: 0, w: bw, h }, race: { x: bw + 14, y: h * 0.14, w: w - bw - 26, h: h * 0.76 } };
};

/** What the film has at each turn: the colours of the zones that changed, and whether the match turned there. */
const marksOf = (record: MatchRecord) => eventfulTurns(record).map(({ index, turning }) => {
  const [before, now] = [ownersAt(record, index - 1), ownersAt(record, index)];
  return { index, turning, colors: ZONE_ORDER.filter(id => now[id] !== before[id]).slice(0, 3).map(id => factionColor(now[id])) };
});

type VideoState = { share: number } | { text: string } | null;

const VideoButton: React.FC<{ record: MatchRecord }> = ({ record }) => {
  const [state, setState] = useState<VideoState>(null);
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => abort.current?.abort(), []);
  const recording = state !== null && 'share' in state;

  const start = (): void => {
    const own = new AbortController();
    abort.current = own;
    setState({ share: 0 });
    const report = (next: VideoState): void => {
      if (abort.current === own && !(own.signal.aborted && next && 'share' in next)) setState(next);
    };
    // The button changes before the first, slow frame is drawn.
    const begin = new Promise<void>(resolve => { window.setTimeout(resolve, 60); });
    begin.then(() => recordVideo(record, share => report({ share }), own.signal)).then(({ blob, extension }) => {
      const name = fileName(record, extension);
      saveFile(blob, name);
      report({ text: `Download started: ${name}, ${sizeText(blob.size)}.` });
    }).catch((error: unknown) => {
      const cancelled = error instanceof DOMException && error.name === 'AbortError';
      report({ text: cancelled ? 'Recording cancelled. Nothing was saved.' : `The video could not be made. ${error instanceof Error ? error.message : ''}`.trim() });
    });
  };

  return (
    <div className="replay__video">
      {recording ? (
        <>
          <span className="replay__progress" role="progressbar" aria-label="Recording" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(state.share * 100)}>
            <i style={{ transform: `scaleX(${state.share})` }} />
          </span>
          <span className="replay__percent">Recording {Math.round(state.share * 100)}%</span>
          <button type="button" onClick={() => abort.current?.abort()}>Cancel</button>
        </>
      ) : (
        <>
          <button type="button" onClick={start}><Icon name="save" size={18} />Save video</button>
          <span className="replay__note" role="status">
            {state && 'text' in state ? state.text
              : record.daily ? 'Shows the whole operation, so it gives the daily away.' : 'Keep this tab in front for 10 to 20 seconds.'}
          </span>
        </>
      )}
    </div>
  );
};

/** The map of a match turn by turn. Needs nothing but the record. */
export const Replay: React.FC<ReplayProps> = ({ record }) => {
  const last = record.turns.length - 1;
  // Opens on the final map; Play goes back to the start.
  const [index, setIndex] = useState(last);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<number>(() => (getSettings().speed === 'fast' ? 2 : 1));
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<Stage | null>(null);
  /** Where the picture is. The drawing reads this; React only hears of whole turns. */
  const at = useRef({ index: last, t: 1, playing: false, speed });
  const marks = useMemo(() => marksOf(record), [record]);
  const row = record.turns[index];
  const turning = record.turningPoint?.turn === row.turn ? record.turningPoint : null;

  useEffect(() => {
    if (!canvas.current) return;
    const painter = new BoardPainter(record);
    const byIndex = new Map(marks.map(m => [m.index, m]));
    const { reducedMotion, speed: pace } = getSettings();
    const still = reducedMotion || pace === 'instant';
    let area = areas(1, 1);
    let size = { w: 1, h: 1 };
    // Another match starts from its own end.
    Object.assign(at.current, { index: last, t: 1, playing: false });
    setIndex(last);
    setPlaying(false);
    const own = runStage(canvas.current, {
      resize: (w, h, scale) => {
        size = { w, h };
        area = areas(w, h);
        painter.resize(w, h, scale, area.board);
      },
      prepare: ms => painter.prepare(ms),
      draw: (ctx, dt) => {
        const now = at.current;
        if (now.playing) {
          const mark = byIndex.get(now.index);
          const s = now.index === 0 ? 0.7 : mark?.turning ? TURNING_S : mark ? TURN_S : QUIET_S;
          now.t += (dt * now.speed) / s;
          if (now.t >= 1) {
            if (now.index >= last) {
              now.t = 1;
              now.playing = false;
              setPlaying(false);
            } else {
              now.index++;
              now.t = 0;
              setIndex(now.index);
            }
          }
        }
        // The last part of a turn holds still, so that the eye can rest on the new map.
        const t = still ? 1 : Math.min(1, now.t / 0.86);
        painter.draw(ctx, { index: now.index, t });
        const { w, h } = size;
        const { board, race } = area;
        if (w < 620) shade(ctx, { x: 0, y: board.h - 26, w, h: h - board.h + 26 }, [0, board.h - 26], [0, board.h + 12], 0.96);
        else shade(ctx, { x: board.w - 60, y: 0, w: w - board.w + 60, h }, [board.w - 60, 0], [board.w + 30, 0], 0.94);
        drawRace(ctx, race, record, now.index === 0 ? 0 : now.index - 1 + easeInOut(t), Math.max(11.5, Math.min(16, w / 58)));
        return now.playing;
      },
    }, SCRUB_PIXELS);
    stage.current = own;
    return () => {
      own.stop();
      painter.destroy();
      stage.current = null;
    };
  }, [record, marks, last]);

  const go = useCallback((to: number): void => {
    const next = Math.max(0, Math.min(last, to));
    Object.assign(at.current, { index: next, t: 1, playing: false });
    setIndex(next);
    setPlaying(false);
    stage.current?.wake();
  }, [last]);

  const toggle = useCallback((): void => {
    const now = at.current;
    now.playing = !now.playing;
    if (now.playing && now.index >= last && now.t >= 1) Object.assign(now, { index: 0, t: 0 });
    setIndex(now.index);
    setPlaying(now.playing);
    stage.current?.wake();
  }, [last]);

  const nextSpeed = (): void => {
    const next = SPEEDS[(SPEEDS.indexOf(speed as 1 | 2 | 4) + 1) % SPEEDS.length];
    at.current.speed = next;
    setSpeed(next);
  };

  const onKeyDown = (event: React.KeyboardEvent): void => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const step = { ArrowLeft: index - 1, ArrowDown: index - 1, ArrowRight: index + 1, ArrowUp: index + 1, Home: 0, End: last }[event.key];
    const onButton = event.target instanceof HTMLButtonElement;
    if (step !== undefined) go(step);
    else if (event.key === ' ' && !onButton) toggle();
    else return;
    event.preventDefault();
    // The game behind this must not hear the same key.
    event.stopPropagation();
  };

  const label = row.turn === 0 ? 'Opening' : `Turn ${row.turn}`;
  return (
    <section className="replay" aria-label="Replay of the match" onKeyDown={onKeyDown}>
      <div className="replay__stage" onClick={toggle}>
        <canvas ref={canvas} role="img" aria-label={`Map of the Arctic, ${label.toLowerCase()}`} />
      </div>
      <p className="replay__when"><strong>{label}</strong> <span>{row.turn === 0 ? firstYearOf(record) : dateOf(record, row.turn)} · ice {row.ice}%</span></p>
      <div className="replay__news">
        {turning && <p className="replay__turning"><b>Turning point</b> {turning.text}</p>}
        {row.notes.slice(0, turning ? 1 : 2).map(note => <p key={note}>{note}</p>)}
        {!turning && row.notes.length === 0 && <p>{row.turn === 0 ? 'Everybody is still being polite.' : 'A quiet turn.'}</p>}
      </div>
      <div className="replay__scrub">
        <input
          type="range" min={0} max={last} step={1} value={index} aria-label="Turn" aria-valuetext={`${label} of ${record.turns[last].turn}`}
          onChange={event => go(Number(event.target.value))}
        />
        <div className="replay__marks" aria-hidden="true">
          {marks.map(m => (
            <span key={m.index} className={m.turning ? 'is-turning' : undefined} style={{ left: `${(m.index / last) * 100}%` }}>
              {m.colors.map((color, i) => <i key={i} style={{ background: color }} />)}
            </span>
          ))}
        </div>
      </div>
      <div className="replay__controls">
        <button type="button" aria-label="Turn before" disabled={index === 0} onClick={() => go(index - 1)}><Icon name="chevronLeft" size={22} /></button>
        <button type="button" className="replay__play" onClick={toggle}>
          {playing
            ? <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6 4h4v16H6zM14 4h4v16h-4z" /></svg>
            : <Icon name="play" size={18} />}
          {playing ? 'Pause' : 'Play'}
        </button>
        <button type="button" aria-label="Next turn" disabled={index === last} onClick={() => go(index + 1)}><Icon name="chevronRight" size={22} /></button>
        <button type="button" className="replay__speed" aria-label={`Speed ${speed} times`} onClick={nextSpeed}>{speed}×</button>
      </div>
      {canSaveVideo() && <VideoButton key={record.id} record={record} />}
    </section>
  );
};
