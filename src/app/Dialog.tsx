import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Icon } from '../ui/Icon';
import { useFocusTrap } from '../ui/useFocusTrap';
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
}

const NUDGE_MS = 2600;

/** Backdrop, layer, focus and closing for everything that opens over the game. */
export const Dialog: React.FC<DialogProps> = ({
  label, children, onClose, width = 640, look = 'panel', dismissible = true,
}) => {
  const ref = useFocusTrap();
  const [nudge, setNudge] = useState(0);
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

  useEffect(() => {
    if (nudge === 0) return;
    const timer = window.setTimeout(() => setNudge(0), NUDGE_MS);
    return () => window.clearTimeout(timer);
  }, [nudge]);

  const isBackdrop = (target: EventTarget): boolean =>
    target instanceof HTMLElement && target.hasAttribute('data-backdrop');

  return (
    <div
      className={`dlg dlg--${look}`}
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
        <div className="dlg__content" data-backdrop={look === 'panel' ? undefined : true}>{children}</div>
      </div>
      {!dismissible && (
        <p className={`dlg__note${nudge ? ' dlg__note--loud' : ''}`} role="status">
          {nudge ? 'This needs your answer before the game goes on.' : 'Decision required'}
        </p>
      )}
    </div>
  );
};
