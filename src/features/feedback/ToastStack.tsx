import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties, RefObject } from 'react';
import type { GameEvt } from '../../game/events';
import { useCompact } from '../../ui/useMediaQuery';
import { useSettings } from '../settings/settingsStore';
import { edgeColor, KIND_LABEL } from './kinds';
import { dodge, eventKey, MAX_SHOWN, toastsFrom } from './toastRules';
import type { Box } from './toastRules';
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

/** Phones have room for one, at the top and gone sooner. */
const PHONE_MS = 2600;

const newest = (toasts: Toast[], phone: boolean): Toast[] =>
  phone ? toasts.slice(-1).map(t => (t.warning ? t : { ...t, lifetime: PHONE_MS })) : toasts.slice(-MAX_SHOWN);

/** The guide's card and the ring round what it points at. */
const NEVER_COVER = '.guide__card.is-ready, .guide__ring';
const LEAVE_FREE = '.stage__zone, .stage__views, [data-guide="goals"]';

const boxesOf = (selector: string): Box[] =>
  [...document.querySelectorAll(selector)].map(e => e.getBoundingClientRect()).filter(r => r.width > 0 && r.height > 0)
    .map(({ left, top, width, height }) => ({ left, top, width, height }));

/** Moves the messages out of the way of the guide, which has something to say of its own. True while they have to wait for room. */
const useDodge = (stack: RefObject<HTMLDivElement>, active: boolean): boolean => {
  const [held, setHeld] = useState(false);
  useLayoutEffect(() => {
    if (!active) return;
    let frame = 0;
    // Every frame, as the card jumps when the next step begins. It only runs while there is a message.
    const look = (): void => {
      frame = requestAnimationFrame(look);
      const node = stack.current;
      const room = node?.parentElement?.getBoundingClientRect();
      if (!node || !room) return;
      const [dx, dy] = (node.style.translate || '0px 0px').split(' ').map(parseFloat);
      const { left, top, width, height } = node.getBoundingClientRect();
      const home = { left: left - dx, top: top - (dy || 0), width, height };
      const inner = { left: room.left + 8, top: room.top + 8, width: room.width - 16, height: room.height - 16 };
      const spot = dodge(home, inner, boxesOf(NEVER_COVER), boxesOf(LEAVE_FREE));
      const next = `${Math.round(spot.left - home.left)}px ${Math.round(spot.top - home.top)}px`;
      if (node.style.translate !== next) node.style.translate = next;
      setHeld(!spot.free);
      // Sliding in would take it across the card.
      node.classList.toggle('is-moved', next !== '0px 0px');
    };
    look();
    return () => cancelAnimationFrame(frame);
  }, [stack, active]);
  return held;
};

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
    // A tap anywhere on it is enough. The close button does the same for the keyboard and for screen readers.
    <div
      onClick={() => onDone(toast.key)}
      className={`fb-toast${toast.warning ? ' fb-toast-warning' : ''}`} style={{ '--fb-edge': toast.color } as CSSProperties}
    >
      <div className="fb-toast-body" tabIndex={0}>
        <span className="fb-toast-sr">{toast.label}.</span>
        <strong className="fb-toast-title" title={toast.title}>{toast.title}</strong>
        <span className="fb-toast-text" title={toast.text}>{toast.text}</span>
      </div>
      <button type="button" className="fb-toast-close" aria-label={`Close: ${toast.title}`} onClick={e => { e.stopPropagation(); onDone(toast.key); }}>
        <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true">
          <path d="M2 2l8 8M10 2l-8 8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      </button>
    </div>
  );
}

export function ToastStack({ events, notice }: ToastStackProps) {
  const { reducedMotion } = useSettings();
  const compact = useCompact();
  // Read by the effects below, which must not run again when a phone is turned.
  const phone = useRef(compact);
  phone.current = compact;
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const previous = useRef<Set<string> | null>(null);
  if (previous.current === null) previous.current = new Set(events.map(eventKey));
  const lastNotice = useRef<number | null>(null);

  useEffect(() => {
    const seen = previous.current!;
    const batch = toastsFrom(events.filter(evt => !seen.has(eventKey(evt))));
    const top = Math.max(...batch.map(evt => evt.importance));
    const added = (phone.current ? batch.filter(evt => evt.importance === top).slice(0, 1) : batch).map(fromEvent);
    previous.current = new Set(events.map(eventKey));
    if (added.length) setToasts(shown => newest([...shown, ...added], phone.current));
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
    setToasts(shown => newest([...shown.filter(t => !t.warning), toast], phone.current));
  }, [notice]);

  const dismiss = useCallback((key: string) => {
    setToasts(shown => shown.filter(t => t.key !== key));
    // The pointer or focus may have left with the toast, without an event to say so.
    setHovered(false);
    setFocused(false);
  }, []);

  const stack = useRef<HTMLDivElement>(null);
  const held = useDodge(stack, toasts.length > 0);
  const paused = hovered || focused || held;

  return (
    <div
      ref={stack}
      className={`fb-toasts${reducedMotion ? ' fb-still' : ''}`}
      style={{ opacity: held ? 0 : undefined }}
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
