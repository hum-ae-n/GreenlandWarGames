import { useEffect, useRef, useState } from 'react';
import { voiceBlip } from '../audio/voice';
import { TONE_MOODS, aboutLine } from '../app/leaderLines';
import type { LeaderTone } from '../app/moments';
import { LeaderStage, leaderColor } from '../features/leaders/LeaderStage';
import { useSettings } from '../features/settings/settingsStore';
import { LEADERS } from '../game/leaders';
import { useMediaQuery } from '../ui/useMediaQuery';
import { LEADER_NAMES } from './PixelArt';
import type { LeaderId } from './PixelArt';
import '../app/LeaderDialog.css';

const CHAR_MS = 26;
/** Sentences breathe: a full stop holds much longer than a comma. */
const PAUSE: Record<string, number> = { '.': 260, '!': 220, '?': 260, ',': 110, ':': 140 };

interface LeaderDialogProps {
  leaderId: LeaderId;
  tone: LeaderTone;
  message: string;
  onDismiss: () => void;
  /** What the line is about, in a few words. Found by the message when left out. */
  about?: string;
}

/** A leader speaks, staged like a broadcast. The first press or key finishes the line, the next one closes it. */
export const LeaderDialog: React.FC<LeaderDialogProps> = ({ leaderId, tone, message, onDismiss, about }) => {
  const { reducedMotion, speed } = useSettings();
  const small = useMediaQuery('(max-width: 560px), (max-height: 560px)');
  const typed = !reducedMotion && speed !== 'instant';
  const [shown, setShown] = useState(typed ? 0 : message.length);
  const done = shown >= message.length;
  const subject = about ?? aboutLine(message);

  useEffect(() => {
    if (done) return;
    const last = message[shown - 1];
    const pause = message[shown] === ' ' ? PAUSE[last] ?? 0 : 0;
    const timer = window.setTimeout(() => {
      if (/[\p{L}\p{N}]/u.test(message[shown])) voiceBlip(leaderId);
      setShown(n => n + 1);
    }, (CHAR_MS + pause) / (speed === 'fast' ? 2 : 1));
    return () => window.clearTimeout(timer);
  }, [shown, done, speed, message, leaderId]);

  // The listeners live as long as the dialog and always see the latest state.
  const next = useRef<() => boolean>(() => false);
  next.current = () => {
    if (done) return false;
    setShown(message.length);
    return true;
  };
  const dismiss = useRef(onDismiss);
  dismiss.current = onDismiss;

  useEffect(() => {
    // Caught before the dialog frame sees them: while text runs, Escape and a click outside finish it too.
    const onClick = (event: MouseEvent): void => {
      if (!next.current()) return;
      event.preventDefault();
      event.stopPropagation();
    };
    const onKeyDown = (event: KeyboardEvent): void => {
      const { key } = event;
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (key.length > 1 && key !== 'Enter' && key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      // A key held down must not run through the line and the dialog in one go.
      if (event.repeat || next.current()) return;
      dismiss.current();
    };
    document.addEventListener('click', onClick, true);
    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('click', onClick, true);
      document.removeEventListener('keydown', onKeyDown, true);
    };
  }, []);

  return (
    <article className={`leader leader--${tone}`} style={{ '--side': leaderColor(leaderId) } as React.CSSProperties}>
      <LeaderStage
        className="leader__stage"
        leader={leaderId}
        mood={TONE_MOODS[tone]}
        speaking={!done}
        size={small ? 128 : 192}
      >
        <header className="leader__plate">
          <h2>{LEADER_NAMES[leaderId]}</h2>
          <p>{LEADERS[leaderId].title}</p>
        </header>
      </LeaderStage>
      {/* A click on the box closes it once the line is out. The button is there for everyone else. */}
      <div className="leader__speech" onClick={onDismiss}>
        {subject && <p className="leader__about">{subject}</p>}
        <p className="leader__sr">{message}</p>
        {/* The whole line is always laid out, so the box does not grow while it types. */}
        <p className="leader__line" aria-hidden="true">
          <span>{message.slice(0, shown)}</span>
          <span className="leader__rest">{message.slice(shown)}</span>
        </p>
        <button className="ui-btn ui-btn--primary" onClick={event => { event.stopPropagation(); onDismiss(); }}>
          Continue
        </button>
      </div>
    </article>
  );
};

export default LeaderDialog;
