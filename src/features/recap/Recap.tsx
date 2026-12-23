import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { playSound } from '../../audio/eventSounds';
import type { SoundId } from '../../audio/eventSounds';
import { Icon } from '../../ui/Icon';
import { useFocusTrap } from '../../ui/useFocusTrap';
import { useSettings } from '../settings/settingsStore';
import { eventfulTurns } from './draw';
import { Film, spoken } from './film';
import type { MatchRecord } from './record';
import { beatAt, lengthOf, scriptOf, stillsOf } from './script';
import type { Beat } from './script';
import { runStage } from './stage';
import type { Stage } from './stage';
import './Recap.css';

export interface RecapProps {
  record: MatchRecord;
  onDone(): void;
}

const FAST = 1.6;
/** Room at the bottom for the bar and the button. */
const FOOT = 64;
const NOT_A_KEY = ['Shift', 'Control', 'Alt', 'Meta', 'CapsLock', 'AltGraph', 'Tab'];

const beatSound = (beat: Beat, busy: Set<number>): SoundId | null => {
  switch (beat.kind) {
    case 'turning': return 'contestOpen';
    case 'award': return 'milestone';
    case 'result': return 'stamp';
    case 'turn': return busy.has(beat.index) ? 'tick' : null;
    default: return null;
  }
};

/** The film of the match, then its awards. Any key, click or tap ends it. Without motion it is a series of pictures. */
export const Recap: React.FC<RecapProps> = ({ record, onDone }) => {
  const settings = useSettings();
  // Read once: a change of settings in the middle would tear the film.
  const [still] = useState(() => settings.reducedMotion || settings.speed === 'instant');
  const [rate] = useState(() => (settings.speed === 'fast' ? FAST : 1));
  const beats = useMemo(() => scriptOf(record, 'film'), [record]);
  const stills = useMemo(() => stillsOf(beats), [beats]);
  const [page, setPage] = useState(0);
  const [beat, setBeat] = useState<Beat>(beats[0]);
  const root = useFocusTrap();
  const canvas = useRef<HTMLCanvasElement>(null);
  const bar = useRef<HTMLElement>(null);
  const stage = useRef<Stage | null>(null);
  const shown = useRef(0);
  const over = useRef(false);
  const done = useRef(onDone);

  useEffect(() => {
    done.current = onDone;
  }, [onDone]);

  const finish = useCallback((): void => {
    if (over.current) return;
    over.current = true;
    done.current();
  }, []);

  const turnPage = useCallback((step: 1 | -1): void => {
    if (step > 0 && page >= stills.length - 1) finish();
    else setPage(Math.max(0, page + step));
  }, [page, stills, finish]);

  useEffect(() => {
    if (!canvas.current) return;
    const film = new Film(record, beats);
    const busy = new Set(eventfulTurns(record).map(e => e.index));
    const total = lengthOf(beats);
    let time = 0;
    let current: Beat | null = null;
    const show = (next: Beat): void => {
      if (next === current) return;
      const first = current === null;
      current = next;
      setBeat(next);
      const sound = first || still ? null : beatSound(next, busy);
      try {
        if (sound) playSound(sound);
      } catch {
        // Sound is decoration.
      }
    };
    const own = runStage(canvas.current, {
      resize: (w, h, scale) => film.resize(w, h, scale, FOOT),
      prepare: ms => film.prepare(ms),
      draw: (ctx, dt) => {
        if (still) {
          film.draw(ctx, stills[shown.current].from, true);
          return false;
        }
        time = Math.min(total, time + dt * rate);
        show(beatAt(beats, time));
        film.draw(ctx, Math.min(time, total - 0.001));
        if (bar.current) bar.current.style.transform = `scaleX(${time / total})`;
        if (time < total) return true;
        finish();
        return false;
      },
    });
    stage.current = own;
    return () => {
      own.stop();
      film.destroy();
      stage.current = null;
    };
  }, [record, beats, stills, still, rate, finish]);

  useEffect(() => {
    if (!still) return;
    shown.current = page;
    setBeat(stills[page]);
    if (bar.current) bar.current.style.transform = `scaleX(${(page + 1) / stills.length})`;
    stage.current?.wake();
  }, [still, page, stills]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      // The key that opened the film may still be held down.
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      if (NOT_A_KEY.includes(event.key) || /^F\d+$/.test(event.key)) return;
      event.stopPropagation();
      // Buttons keep their own keys.
      if (still && (event.key === 'Enter' || event.key === ' ') && event.target instanceof HTMLButtonElement) return;
      event.preventDefault();
      if (!still || event.key === 'Escape') finish();
      else if (['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace'].includes(event.key)) turnPage(-1);
      else if (['ArrowRight', 'ArrowDown', 'PageDown', 'Enter', ' '].includes(event.key)) turnPage(1);
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [still, finish, turnPage]);

  return createPortal(
    <div
      ref={root}
      className={`recap${still ? ' recap--still' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label={still ? 'The match in pictures' : 'Film of the match. Press any key to skip.'}
      tabIndex={-1}
      onClick={event => {
        event.stopPropagation();
        // The second half of a double click on the button that opened the film is not a wish to skip.
        if (!still && event.detail < 2) finish();
      }}
    >
      <div className="recap__picture" aria-hidden="true"><canvas ref={canvas} /></div>
      <p className="recap__spoken" aria-live="polite">{spoken(record, beat)}</p>
      <div className="recap__foot">
        <span className="recap__time" aria-hidden="true"><i ref={bar} /></span>
        {still ? (
          <>
            <button type="button" onClick={finish}>Close</button>
            <button type="button" disabled={page === 0} onClick={() => turnPage(-1)}>Back</button>
            <button type="button" className="recap__next" onClick={() => turnPage(1)}>{page === stills.length - 1 ? 'Done' : 'Next'}</button>
          </>
        ) : <button type="button">Skip<Icon name="skip" size={18} /></button>}
      </div>
    </div>,
    document.body,
  );
};
