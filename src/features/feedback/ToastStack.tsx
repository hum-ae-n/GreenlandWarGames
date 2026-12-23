import { useCallback, useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import type { GameEvt } from '../../game/events';
import { useSettings } from '../settings/settingsStore';
import { actorCode, edgeColor, KIND_LABEL } from './kinds';
import './ToastStack.css';

export interface ToastNotice {
  id: number;
  text: string;
}

export interface ToastStackProps {
  /** The latest events (or the whole log): anything not in the previous value is new. */
  events: GameEvt[];
  /** Why the last command was refused. */
  notice?: ToastNotice | null;
}

interface Toast {
  key: string;
  label: string;
  title: string;
  text: string;
  color: string;
  lifetime: number;
  warning: boolean;
}

const MAX_SHOWN = 3;

const eventKey = (evt: GameEvt): string => `${evt.turn}|${evt.id}|${evt.title}`;

const worthShowing = (evt: GameEvt): boolean => evt.scope === 'you' || evt.importance >= 2;

/** The player's own results and the biggest news win the three places. */
const rank = (evt: GameEvt): number => (evt.scope === 'you' ? 10 : 0) + evt.importance;

const fromEvent = (evt: GameEvt): Toast => ({
  key: eventKey(evt),
  label: `${actorCode(evt)} · ${KIND_LABEL[evt.kind]}`,
  title: evt.title,
  text: evt.text,
  color: edgeColor(evt),
  lifetime: evt.importance === 3 ? 9000 : 6000,
  warning: false,
});

function ToastCard({ toast, paused, onDone }: { toast: Toast; paused: boolean; onDone(key: string): void }) {
  const remaining = useRef(toast.lifetime);

  useEffect(() => {
    if (paused) return;
    const started = Date.now();
    const timer = window.setTimeout(() => onDone(toast.key), remaining.current);
    return () => {
      window.clearTimeout(timer);
      remaining.current = Math.max(1200, remaining.current - (Date.now() - started));
    };
  }, [paused, toast.key, onDone]);

  return (
    <div className={`fb-toast${toast.warning ? ' fb-toast-warning' : ''}`} style={{ '--fb-edge': toast.color } as CSSProperties}>
      <div className="fb-toast-body" tabIndex={0}>
        <span className="fb-toast-label">{toast.label}</span>
        <strong className="fb-toast-title">{toast.title}</strong>
        <span className="fb-toast-text" title={toast.text}>{toast.text}</span>
      </div>
      <button type="button" className="fb-toast-close" aria-label={`Close: ${toast.title}`} onClick={() => onDone(toast.key)}>
        <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true">
          <path d="M2 2l8 8M10 2l-8 8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      </button>
    </div>
  );
}

export function ToastStack({ events, notice }: ToastStackProps) {
  const { reducedMotion } = useSettings();
  const [stack, setStack] = useState<{ toasts: Toast[]; hidden: number }>({ toasts: [], hidden: 0 });
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const previous = useRef<Set<string> | null>(null);
  if (previous.current === null) previous.current = new Set(events.map(eventKey));
  const lastNotice = useRef<number | null>(null);

  useEffect(() => {
    const seen = previous.current!;
    const fresh = events.filter(evt => !seen.has(eventKey(evt)) && worthShowing(evt));
    previous.current = new Set(events.map(eventKey));
    if (!fresh.length) return;

    const best = new Set([...fresh].sort((a, b) => rank(b) - rank(a)).slice(0, MAX_SHOWN));
    const added = fresh.filter(evt => best.has(evt)).map(fromEvent);
    setStack(({ toasts, hidden }) => {
      const all = [...toasts, ...added];
      const dropped = Math.max(0, all.length - MAX_SHOWN);
      return { toasts: all.slice(dropped), hidden: hidden + dropped + fresh.length - added.length };
    });
  }, [events]);

  useEffect(() => {
    if (!notice || notice.id === lastNotice.current) return;
    lastNotice.current = notice.id;
    const toast: Toast = {
      key: `notice|${notice.id}`,
      label: 'Not done',
      title: notice.text,
      text: '',
      color: 'var(--warn, #ffc93c)',
      lifetime: 6000,
      warning: true,
    };
    setStack(({ toasts, hidden }) => {
      // Only one refusal at a time: the latest reason replaces the last.
      const all = [...toasts.filter(t => !t.warning), toast];
      const dropped = Math.max(0, all.length - MAX_SHOWN);
      return { toasts: all.slice(dropped), hidden: hidden + dropped };
    });
  }, [notice]);

  const dismiss = useCallback((key: string) => {
    setStack(({ toasts, hidden }) => {
      const left = toasts.filter(t => t.key !== key);
      return { toasts: left, hidden: left.length ? hidden : 0 };
    });
    // The pointer or focus may have left with the toast, without an event to say so.
    setHovered(false);
    setFocused(false);
  }, []);

  const paused = hovered || focused;

  return (
    <div
      className={`fb-toasts${reducedMotion ? ' fb-still' : ''}`}
      role="status"
      aria-live="polite"
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setFocused(false); }}
    >
      {stack.hidden > 0 && <div className="fb-toast-more">+{stack.hidden} more in the log</div>}
      {stack.toasts.map(toast => (
        <ToastCard key={toast.key} toast={toast} paused={paused} onDone={dismiss} />
      ))}
    </div>
  );
}

export default ToastStack;
