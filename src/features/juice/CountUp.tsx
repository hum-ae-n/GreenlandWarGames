import { useEffect, useRef, useState } from 'react';
import { playSound } from '../../audio/eventSounds';
import { useSettings } from '../settings/settingsStore';
import { countAt, countDuration, ticksBy } from './logic';

interface CountUpProps {
  value: number;
  unit?: string;
  /** Show a plus sign on positive numbers. */
  signed?: boolean;
  durationMs?: number;
  className?: string;
  /** No tick sounds, for numbers that change often or in large groups. */
  silent?: boolean;
}

const format = (n: number, signed: boolean): string => (signed && n > 0 ? `+${n}` : String(n));

/** A number that counts to its new value. Screen readers only get the final one. */
export const CountUp: React.FC<CountUpProps> = ({
  value, unit = '', signed = false, durationMs, className, silent = false,
}) => {
  const { reducedMotion } = useSettings();
  const [state, setState] = useState({ shown: value, from: value });
  // What is on screen, so a change half-way carries on from there.
  const onScreen = useRef(value);

  useEffect(() => {
    const from = onScreen.current;
    const duration = reducedMotion ? 0 : durationMs ?? countDuration(value - from);
    if (duration <= 0 || from === value) {
      onScreen.current = value;
      setState({ shown: value, from: value });
      return;
    }
    const start = performance.now();
    let ticked = 0;
    let frame = requestAnimationFrame(function step(now) {
      const next = countAt(from, value, now - start, duration);
      onScreen.current = next;
      setState({ shown: next, from });
      const due = ticksBy(from, value, next);
      if (due > ticked && !silent) playSound('tick');
      ticked = due;
      if (now - start < duration) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [value, reducedMotion, durationMs, silent]);

  const shown = reducedMotion ? value : state.shown;
  const width = Math.max(format(value, signed).length, format(state.from, signed).length);

  return (
    <span className={className ? `juice-count ${className}` : 'juice-count'}>
      <span aria-hidden="true">
        <span className="juice-count__digits" style={{ minWidth: `${width}ch` }}>{format(shown, signed)}</span>
        {unit}
      </span>
      <span className="juice-sr">{format(value, signed)}{unit}</span>
    </span>
  );
};
