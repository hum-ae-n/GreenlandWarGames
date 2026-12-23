import { useEffect, useState } from 'react';
import type { LeaderTone } from '../app/moments';
import { useSettings } from '../features/settings/settingsStore';
import { LEADERS } from '../game/leaders';
import { LEADER_NAMES, PixelPortrait } from './PixelArt';
import type { LeaderId } from './PixelArt';
import '../app/LeaderDialog.css';

const CHAR_MS = 26;

interface LeaderDialogProps {
  leaderId: LeaderId;
  tone: LeaderTone;
  message: string;
  onDismiss: () => void;
}

/** A leader speaks, staged like a film caption. The first press finishes the line, the next one closes it. */
export const LeaderDialog: React.FC<LeaderDialogProps> = ({ leaderId, tone, message, onDismiss }) => {
  const { reducedMotion, speed } = useSettings();
  const typed = !reducedMotion && speed !== 'instant';
  const [shown, setShown] = useState(typed ? 0 : message.length);
  const done = shown >= message.length;

  useEffect(() => {
    if (done) return;
    const timer = window.setTimeout(() => setShown(n => n + 1), speed === 'fast' ? CHAR_MS / 2 : CHAR_MS);
    return () => window.clearTimeout(timer);
  }, [shown, done, speed]);

  return (
    <article className={`leader leader--${tone}`}>
      <div className="leader__portrait">
        <PixelPortrait leader={leaderId} size={112} />
      </div>
      <div className="leader__speech">
        <h2>{LEADER_NAMES[leaderId]}</h2>
        <p className="leader__title">{LEADERS[leaderId]?.title}</p>
        {/* The whole line is always laid out, so the box does not grow while it types. */}
        <p className="leader__line" aria-label={message}>
          <span aria-hidden="true">{message.slice(0, shown)}</span>
          <span className="leader__rest" aria-hidden="true">{message.slice(shown)}</span>
        </p>
        <button className="ui-btn ui-btn--primary" onClick={done ? onDismiss : () => setShown(message.length)}>
          Continue
        </button>
      </div>
    </article>
  );
};

export default LeaderDialog;
