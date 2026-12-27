import { createContext, forwardRef, useCallback, useContext, useState } from 'react';
import type { MouseEvent, ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from '../ui/Icon';
import { isDecision } from './moments';
import { skipToEnd, useApp } from './store';
import './FlowBar.css';

/**
 * Where a window keeps the bar: outside of what scrolls and turns in it. Undefined until the place is there, and null where a
 * screen has no such place and the bar stands where it is written.
 */
export const FlowSlot = createContext<HTMLElement | null | undefined>(null);

/** What arrives this soon after the bar was meant for the button before it, such as the second half of a double click on End turn. */
const GRACE_MS = 250;

interface FlowBarProps {
  onGo(): void;
  /** Continue, except where an answer is confirmed. */
  label?: string;
  /** Why the button waits. */
  waits?: string;
  /** What else a screen reader should know about the button. */
  about?: string;
  /** Goes to the end of the turn at once. By default the store does; the film has to end itself as well. */
  onSkip?(): void;
  /** The place left of the buttons: the words of the film, "More", or the other way to answer. */
  children?: ReactNode;
  className?: string;
  /** A name of its own for the button, by which the checks in docs/v3/qa find it. */
  mark?: string;
}

/**
 * The one control of everything that follows End turn: the film, a cut scene, the report, a question. It is always at the lower
 * edge, with Continue in the right corner: one press goes on to the next step. Skip goes to the end, which is the map or a
 * question that needs an answer. The dots say how many steps there are.
 */
export const FlowBar = forwardRef<HTMLButtonElement, FlowBarProps>(function FlowBar(
  { onGo, label = 'Continue', waits, about, onSkip, children, className = '', mark = '' }, ref,
) {
  const slot = useContext(FlowSlot);
  const flow = useApp(app => app.flow);
  const done = useApp(app => app.pages);
  const film = useApp(app => app.presenting !== null);
  const left = useApp(app => app.queue.length + 1);
  const last = useApp(app => app.moment !== null && isDecision(app.moment));
  const at = film ? 0 : done;
  const [opened] = useState(() => performance.now());
  const press = useCallback((run: () => void) => (event: MouseEvent): void => {
    event.stopPropagation();
    // A key presses a button too, and has a guard of its own.
    if (event.detail > 0 && performance.now() - opened < GRACE_MS) return;
    run();
  }, [opened]);
  // Where nothing plays and nothing follows, Continue is already the end.
  const skips = flow && !last && (film || left > 1);

  const bar = (
    <div className={`flow ${className}`} data-flow>
      {flow && at + left > 1 && (
        <span className="flow__steps" role="img" aria-label={`Step ${at + 1} of ${at + left}`}>
          {Array.from({ length: at + left }, (_, i) => <i key={i} className={i < at ? 'is-past' : i === at ? 'is-now' : undefined} />)}
        </span>
      )}
      <div className="flow__say">{children}</div>
      {skips && (
        <button type="button" className={`flow__skip${film ? ' playback__skip' : ''}`} data-keeps title="Skip to the end of the turn (Escape)" onClick={press(onSkip ?? (() => { skipToEnd(); }))}>
          Skip<Icon name="skip" size={16} />
        </button>
      )}
      <button
        ref={ref} type="button" className={`flow__go${film && !skips ? ' playback__skip' : ''} ${mark}`} data-guide="continue" data-keeps
        disabled={!!waits} aria-description={waits ?? about} title={waits} onClick={press(onGo)}
      >
        <span>{label}</span><Icon name="chevronRight" size={18} />
      </button>
    </div>
  );
  if (slot === undefined) return null;
  return slot ? createPortal(bar, slot) : bar;
});
