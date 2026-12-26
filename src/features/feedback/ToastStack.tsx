import { useCallback, useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { useApp } from '../../app/store';
import type { GameEvt } from '../../game/events';
import { useCompact } from '../../ui/useMediaQuery';
import { useSettings } from '../settings/settingsStore';
import { edgeColor, KIND_LABEL } from './kinds';
import { MoreButton } from './More';
import { useMessageSlot } from './MessageSlot';
import { eventKey, messageFrom } from './toastRules';
import './ToastStack.css';

export interface ToastNotice {
  id: number;
  text: string;
  /** Set when it is not a refusal. */
  title?: string;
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

const LIFETIME_MS = 4000;
/** A refusal gives a reason, which takes a moment longer to read. */
const REFUSAL_MS = 4500;

/** Where a panel shows the result of its own orders. */
const RESULTS = '.zone-note, .offers-result, .gp-news, .zone-report';

const inView = (element: Element): boolean => {
  const { left, top, width, height } = element.getBoundingClientRect();
  if (width === 0 || height === 0) return false;
  const at = document.elementFromPoint(left + width / 2, top + Math.min(height / 2, 20));
  return !!at && (element.contains(at) || at.contains(element));
};

/** True when the player can read the same result on the screen already. */
const isShown = ({ kind, title }: GameEvt): boolean =>
  [...document.querySelectorAll(RESULTS)].some(result =>
    (result.matches('.zone-report') ? kind === 'intel' : result.textContent?.includes(title)) && inView(result));

function ToastCard({ toast, paused, onDone }: { toast: Toast; paused: boolean; onDone(key: string): void }) {
  const remaining = useRef(toast.lifetime);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (paused || open) return;
    const started = Date.now();
    const timer = window.setTimeout(() => onDone(toast.key), remaining.current);
    return () => {
      window.clearTimeout(timer);
      remaining.current = Math.max(1200, remaining.current - (Date.now() - started));
    };
  }, [paused, open, toast.key, onDone]);

  return (
    <div className={`fb-toast${toast.warning ? ' fb-toast-warning' : ''}${open ? ' is-open' : ''}`} style={{ '--fb-edge': toast.color } as CSSProperties}>
      <p className="fb-toast-body">
        <span className="fb-toast-sr">{toast.label}.</span>
        {/* Why something was refused is all there is to say. What an order did fits in its title, and the rest is behind "More". */}
        {!toast.warning && <strong className="fb-toast-title">{toast.title}</strong>}
        {(toast.warning || open) && <span className="fb-toast-text">{toast.text}</span>}
      </p>
      {!toast.warning && toast.text && <MoreButton about="this message" open={open} onToggle={() => setOpen(!open)} small />}
      <button type="button" className="fb-toast-close" onClick={() => onDone(toast.key)} aria-label="Close message">
        <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true">
          <path d="M2 2l8 8M10 2l-8 8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      </button>
    </div>
  );
}

/** One message at a time, in the slot beside End turn, where it covers no zone, goal, tab or button. */
export function ToastStack({ events, notice }: ToastStackProps) {
  const { reducedMotion } = useSettings();
  const compact = useCompact();
  const slot = useMessageSlot();
  // A dialog lies over the slot. Panels show what their orders did, and a refusal waits until it can be read.
  const covered = useApp(app => app.panel !== null || app.moment !== null || app.presenting !== null);
  const panelOpen = useApp(app => app.panel !== null);
  const panel = useRef(panelOpen);
  panel.current = panelOpen;
  const [toast, setToast] = useState<Toast | null>(null);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const previous = useRef<Set<string> | null>(null);
  if (previous.current === null) previous.current = new Set(events.map(eventKey));
  const lastNotice = useRef<number | null>(null);

  useEffect(() => {
    const seen = previous.current!;
    const message = messageFrom(events.filter(evt => !seen.has(eventKey(evt))));
    previous.current = new Set(events.map(eventKey));
    if (!message || panel.current) return;
    const { key, main, text } = message;
    // By the next frame the panel that gave the order has drawn its result.
    requestAnimationFrame(() => {
      if (isShown(main)) return;
      setToast({ key, label: KIND_LABEL[main.kind], title: main.title, text, color: edgeColor(main), lifetime: LIFETIME_MS, warning: false });
    });
  }, [events]);

  useEffect(() => {
    if (!notice || notice.id === lastNotice.current) return;
    lastNotice.current = notice.id;
    setToast({
      key: `notice|${notice.id}`, label: notice.title ? 'Done' : 'Refused', title: notice.title ?? 'Not done', text: notice.text,
      color: notice.title ? 'var(--accent)' : 'var(--warn, #ffc93c)', lifetime: REFUSAL_MS, warning: !notice.title,
    });
  }, [notice]);

  const dismiss = useCallback((key: string) => {
    setToast(shown => (shown?.key === key ? null : shown));
    // The pointer or focus may have left with the message, without an event to say so.
    setHovered(false);
    setFocused(false);
  }, []);

  const stack = (
    <div
      className={`fb-toasts${reducedMotion ? ' fb-still' : ''}${compact ? ' fb-toasts-small' : ''}${slot ? '' : ' is-loose'}`}
      role="status"
      aria-live="polite"
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
    >
      {toast && <ToastCard key={toast.key} toast={toast} paused={hovered || focused || covered} onDone={dismiss} />}
    </div>
  );
  return slot ? createPortal(stack, slot) : stack;
}

export default ToastStack;
