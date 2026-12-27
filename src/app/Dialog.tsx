import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Icon } from '../ui/Icon';
import { useFocusTrap } from '../ui/useFocusTrap';
import { FlowSlot } from './FlowBar';
import './Dialog.css';

interface DialogProps {
  label: string;
  children: ReactNode;
  onClose: () => void;
  /** Widest the dialog may get, in pixels. */
  width?: number;
  /** 'panel' has a frame and a close button, 'moment' is a bare stage, 'scene' sits low like a film caption. */
  look?: 'panel' | 'moment' | 'scene';
  /** False for decisions: Escape and clicks outside then explain why it stays open. */
  dismissible?: boolean;
  /** Gone in the same frame, for a question whose answer starts a film. */
  leavesAtOnce?: boolean;
  /** Changes when the content is a new page in the same frame. The frame stays open and the page turns. */
  page?: string;
}

const NUDGE_MS = 2600;
const LEAVE_MS = 180;
/** A second click this soon was meant for the page before. */
const TURN_MS = 260;

const isStill = (): boolean =>
  document.documentElement.classList.contains('calm') || window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Lets a dialog that has just left the page fade out. Panels close themselves in many ways, so the old
 * element is shown again for a moment as a picture: no clicks, no focus, nothing for a screen reader.
 */
const fadeOut = (dialog: HTMLElement, scrolled: number): void => {
  dialog.className = 'dlg-gone';
  dialog.setAttribute('inert', '');
  dialog.setAttribute('aria-hidden', 'true');
  dialog.querySelector('.dlg__body')?.classList.replace('dlg__body', 'dlg-gone__body');
  document.body.append(dialog);
  const content = dialog.querySelector('.dlg__content');
  if (content) content.scrollTop = scrolled;
  window.setTimeout(() => dialog.remove(), LEAVE_MS);
};

/** Backdrop, layer, focus and closing for everything that opens over the game. */
export const Dialog: React.FC<DialogProps> = ({
  label, children, onClose, width = 640, look = 'panel', dismissible = true, leavesAtOnce = false, page,
}) => {
  const frame = useRef<HTMLDivElement>(null);
  const ref = useFocusTrap();
  const [nudge, setNudge] = useState(0);
  /** Where the page puts the bar with Continue. */
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const pressedOutside = useRef(false);

  // The listeners below live as long as the dialog; this keeps them calling the latest callback.
  const dismiss = useRef<() => void>(onClose);
  dismiss.current = dismissible ? onClose : () => setNudge(n => n + 1);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      event.preventDefault();
      dismiss.current();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, []);

  useLayoutEffect(() => {
    const dialog = frame.current;
    return () => {
      if (!dialog || leavesAtOnce || isStill()) return;
      const scrolled = dialog.querySelector('.dlg__content')?.scrollTop ?? 0;
      // Still on the page means this was only a rehearsal by strict mode.
      queueMicrotask(() => { if (!dialog.isConnected) fadeOut(dialog, scrolled); });
    };
  }, [leavesAtOnce]);

  // A new page starts at the top and takes over the keyboard, unless it has already put the focus somewhere itself.
  const first = useRef(page);
  const [turned, setTurned] = useState(false);
  useLayoutEffect(() => {
    if (page === first.current) return;
    first.current = page;
    setTurned(true);
    setNudge(0);
    const body = ref.current;
    const content = body?.querySelector('.dlg__content');
    if (content) content.scrollTop = 0;
    if (body && !(document.activeElement !== body && body.contains(document.activeElement))) body.focus({ preventScroll: true });
    const until = performance.now() + TURN_MS;
    const onClick = (event: MouseEvent): void => {
      // Keys press buttons too, without a position. They are guarded below.
      if (event.detail === 0 || performance.now() > until) return;
      event.preventDefault();
      event.stopPropagation();
    };
    document.addEventListener('click', onClick, true);
    const timer = window.setTimeout(() => document.removeEventListener('click', onClick, true), TURN_MS);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('click', onClick, true);
    };
  }, [page, ref]);

  // A key that is held down must not run through several pages.
  useEffect(() => {
    if (look === 'panel') return;
    const onKeyDown = (event: KeyboardEvent): void => {
      if (!event.repeat || (event.key !== 'Enter' && event.key !== ' ')) return;
      event.preventDefault();
      event.stopPropagation();
    };
    document.addEventListener('keydown', onKeyDown, true);
    return () => document.removeEventListener('keydown', onKeyDown, true);
  }, [look]);

  useEffect(() => {
    if (nudge === 0) return;
    const timer = window.setTimeout(() => setNudge(0), NUDGE_MS);
    return () => window.clearTimeout(timer);
  }, [nudge]);

  const isBackdrop = (target: EventTarget): boolean =>
    target instanceof HTMLElement && target.hasAttribute('data-backdrop');

  return (
    <div
      ref={frame}
      className={`dlg dlg--${look}`}
      data-look={look}
      data-backdrop
      // Dragging out of a slider or a text field must not count as a click outside.
      onPointerDown={e => { pressedOutside.current = isBackdrop(e.target); }}
      onClick={e => { if (pressedOutside.current && isBackdrop(e.target)) dismiss.current(); }}
    >
      <div
        ref={ref}
        className={`dlg__body${nudge ? ' dlg__body--nudge' : ''}`}
        role={dismissible ? 'dialog' : 'alertdialog'}
        style={{ maxWidth: width }}
        aria-modal="true"
        aria-label={label}
        tabIndex={-1}
      >
        {look === 'panel' && dismissible && (
          <button className="dlg__close" onClick={onClose} aria-label={`Close ${label}`} title="Close (Esc)">
            <Icon name="close" />
          </button>
        )}
        <div className="dlg__content" data-backdrop={look === 'panel' ? undefined : true}>
          <FlowSlot.Provider value={look === 'panel' ? null : slot ?? undefined}>
            {page === undefined ? children
              : <div key={page} className={`dlg__page${turned ? ' is-turned' : ''}`} data-backdrop>{children}</div>}
          </FlowSlot.Provider>
        </div>
        {/* Part of the window for the keyboard and a screen reader, and fixed to the edge of the screen for the eye. */}
        {look !== 'panel' && <div ref={setSlot} className="flow-slot" />}
      </div>
      {!dismissible && (
        <p className={`dlg__note${nudge ? ' dlg__note--loud' : ''}`} role="status">
          {nudge ? 'This needs your answer before the game goes on.' : 'Decision required'}
        </p>
      )}
    </div>
  );
};
