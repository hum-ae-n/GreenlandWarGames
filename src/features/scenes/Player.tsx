import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties, MouseEvent as ReactMouseEvent, ReactNode } from 'react';
import { Icon } from '../../ui/Icon';
import { useFocusTrap } from '../../ui/useFocusTrap';
import { clamp } from '../map/util';
import { getSettings } from '../settings/settingsStore';
import { runStage } from '../title/stage';
import type { Painter } from '../title/stage';
import type { Looks } from './types';
import './Player.css';

/** A still picture never keeps anyone longer than this, in seconds. */
export const STILL_FOR = 2.5;
/** What arrives this soon after the scene, in milliseconds, was meant for the button before it. */
const GRACE_MS = 200;
/** The second half of a double tap that ended the scene must not press what lies under it. */
const ECHO_MS = 260;
const ECHO_PX = 30;
const FADE_IN = 0.25;
const FADE_OUT = 0.3;
const NOT_A_WISH = /^(Shift|Control|Alt|Meta|CapsLock|AltGraph|F\d+)$/;

export interface PlayerProps {
  /** What a screen reader says: the words of the scene. */
  label: string;
  /** Seconds. */
  length: number;
  /** The second that is shown when nothing may move. */
  still: number;
  /** Seconds at which the words change. */
  cuts?: readonly number[];
  make(looks: Looks): (w: number, h: number) => Painter;
  grain?(w: number, h: number): number;
  /** Starts the sound and returns what ends it. It is told whether the scene ran to its end. */
  sound(length: number): (ran: boolean) => void;
  className?: string;
  style?: CSSProperties;
  /** The words, for the part between two cuts. They lie on the page, not in the picture. */
  children(part: number): ReactNode;
  /** Called once: when the time is up, or the moment the player wants to go on. */
  onDone(): void;
  /** What ends the scene by hand, along the lower edge. Without it there is a Skip in the upper corner. */
  bar?(finish: () => void): ReactNode;
  /** Escape may go further than the end of the scene. True when it did. */
  onEscape?(): boolean;
}

const isCalm = (): boolean =>
  getSettings().reducedMotion || (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false);

const PRESSES = ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click'] as const;

/** Eats the second press of a double tap, at the place of the first: the map listens to pointers, windows to clicks. A press anywhere else goes through at once. */
const muffleEcho = (x: number, y: number): void => {
  const onPress = (event: MouseEvent): void => {
    // A key presses a button too, without a position.
    if ((event.type === 'click' && event.detail === 0) || Math.hypot(event.clientX - x, event.clientY - y) > ECHO_PX) return;
    event.preventDefault();
    event.stopPropagation();
  };
  PRESSES.forEach(type => window.addEventListener(type, onPress, true));
  window.setTimeout(() => PRESSES.forEach(type => window.removeEventListener(type, onPress, true)), ECHO_MS);
};

/** Plays one scene over the whole window: picture, words and sound on one clock. Any key, click or tap ends it at once. */
export const Player: React.FC<PlayerProps> = ({
  label, length: full, still, cuts = NO_CUTS, make, grain, sound, className = '', style, children, onDone, bar: ownBar, onEscape,
}) => {
  const root = useFocusTrap();
  const canvas = useRef<HTMLCanvasElement>(null);
  const veil = useRef<HTMLDivElement>(null);
  const line = useRef<HTMLElement>(null);
  const over = useRef(false);
  const ran = useRef(false);
  const opened = useRef(0);
  // Read once: a change of settings in the middle would tear the scene.
  const [calm] = useState(isCalm);
  const length = calm ? Math.min(full, STILL_FOR) : full;
  const [part, setPart] = useState(calm ? cuts.length : 0);
  const latest = useRef({ make, grain, sound, onDone, cuts, still, onEscape });
  latest.current = { make, grain, sound, onDone, cuts, still, onEscape };

  const finish = useCallback((): void => {
    if (over.current) return;
    over.current = true;
    latest.current.onDone();
  }, []);

  useLayoutEffect(() => {
    const now = latest.current;
    const from = performance.now();
    opened.current = from;
    const clock = (): number => (performance.now() - from) / 1000;
    const stopSound = now.sound(length);
    const stopPicture = canvas.current
      ? runStage(canvas.current, {
        make: now.make({ flashes: getSettings().flashes, still: calm }), clock, still: calm ? now.still : null, ...(now.grain ? { grain: now.grain } : {}),
      })
      : () => undefined;

    // Cuts and the end run on timers, so that a scene also ends in a hidden tab, where nothing is drawn.
    const timers = calm ? [] : now.cuts.map((at, i) => window.setTimeout(() => setPart(i + 1), at * 1000));
    timers.push(window.setTimeout(() => { ran.current = true; finish(); }, length * 1000));

    let frame = requestAnimationFrame(function fade() {
      frame = requestAnimationFrame(fade);
      const t = clock();
      const dark = Math.max(1 - t / FADE_IN, 1 - (length - t) / FADE_OUT);
      if (veil.current) veil.current.style.opacity = String(clamp(dark, 0, 1));
      if (line.current) line.current.style.transform = `scaleX(${clamp(t / length, 0, 1)})`;
    });

    return () => {
      stopPicture();
      timers.forEach(timer => window.clearTimeout(timer));
      cancelAnimationFrame(frame);
      stopSound(ran.current);
    };
  }, [calm, length, finish]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.ctrlKey || event.metaKey || event.altKey || NOT_A_WISH.test(event.key)) return;
      event.preventDefault();
      event.stopPropagation();
      // The key that ended the turn may still be held down.
      if (event.repeat || performance.now() - opened.current < GRACE_MS) return;
      if (event.key === 'Escape' && latest.current.onEscape?.()) return;
      finish();
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [finish]);

  const onClick = (event: ReactMouseEvent): void => {
    // Neither the second half of a double click on End turn nor a very quick tap is a wish to skip.
    if (event.detail > 1 || performance.now() - opened.current < GRACE_MS) return;
    if (event.detail === 1) muffleEcho(event.clientX, event.clientY);
    finish();
  };

  return (
    <div
      ref={root} className={`cutscene ${className}${ownBar ? ' cutscene--flow' : ''}${calm ? ' cutscene--still' : ''}`} style={style} data-scene
      role="dialog" aria-modal="true" aria-label={`${label} Press any key to skip.`} tabIndex={-1} onClick={onClick}
    >
      <div className="cutscene__picture" aria-hidden="true"><canvas ref={canvas} /></div>
      <div className="cutscene__shade" aria-hidden="true" />
      <div className="cutscene__words" key={part}>{children(part)}</div>
      <div className="cutscene__veil" ref={veil} aria-hidden="true" />
      <div className="cutscene__foot">
        <span className="cutscene__time" aria-hidden="true"><i ref={line} /></span>
        {!ownBar && <button type="button" className="cutscene__skip">Skip<Icon name="skip" size={18} /></button>}
      </div>
      {ownBar?.(finish)}
    </div>
  );
};

const NO_CUTS: readonly number[] = [];
