import { useCallback, useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import type { GameEvt } from '../../game/events';
import { useSettings } from '../settings/settingsStore';
import { edgeColor, KIND_LABEL } from './kinds';
import { eventKey, MAX_SHOWN, toastsFrom } from './toastRules';
import './ToastStack.css';

export interface ToastNotice {
  id: number;
  text: string;
}

export interface ToastStackProps {
  /** The latest events (or the whole log): anything not in the previous value is new. See toastRules.ts. */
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

const LIFETIME_MS = 3500;
/** A refusal gives a reason, which takes a moment longer to read. */
const REFUSAL_MS = 4500;

const fromEvent = (evt: GameEvt): Toast => ({
  key: eventKey(evt),
  label: KIND_LABEL[evt.kind],
  title: evt.title,
  text: evt.text,
  color: edgeColor(evt),
  lifetime: LIFETIME_MS,
  warning: false,
});

const newest = (toasts: Toast[]): Toast[] => toasts.slice(-MAX_SHOWN);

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
        <span className="fb-toast-sr">{toast.label}.</span>
        <strong className="fb-toast-title" title={toast.title}>{toast.title}</strong>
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
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const previous = useRef<Set<string> | null>(null);
  if (previous.current === null) previous.current = new Set(events.map(eventKey));
  const lastNotice = useRef<number | null>(null);

  useEffect(() => {
    const seen = previous.current!;
    const added = toastsFrom(events.filter(evt => !seen.has(eventKey(evt)))).map(fromEvent);
    previous.current = new Set(events.map(eventKey));
    if (added.length) setToasts(shown => newest([...shown, ...added]));
  }, [events]);

  useEffect(() => {
    if (!notice || notice.id === lastNotice.current) return;
    lastNotice.current = notice.id;
    const toast: Toast = {
      key: `notice|${notice.id}`,
      label: 'Refused',
      title: 'Not done',
      text: notice.text,
      color: 'var(--warn, #ffc93c)',
      lifetime: REFUSAL_MS,
      warning: true,
    };
    // Only one refusal at a time: the latest reason replaces the last.
    setToasts(shown => newest([...shown.filter(t => !t.warning), toast]));
  }, [notice]);

  const dismiss = useCallback((key: string) => {
    setToasts(shown => shown.filter(t => t.key !== key));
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
      {toasts.map(toast => (
        <ToastCard key={toast.key} toast={toast} paused={paused} onDone={dismiss} />
      ))}
    </div>
  );
}

export default ToastStack;
