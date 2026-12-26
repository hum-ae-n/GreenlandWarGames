import { useEffect, useMemo, useRef, useState } from 'react';
import { voiceBlip } from '../audio/voice';
import { TONE_MOODS, aboutLine } from '../app/leaderLines';
import type { LeaderLine, LeaderTone } from '../app/moments';
import { LeaderStage, leaderColor } from '../features/leaders/LeaderStage';
import { MoreButton } from '../features/feedback/More';
import { punch } from '../features/feedback/punch';
import { useSettings } from '../features/settings/settingsStore';
import { LEADERS } from '../game/leaders';
import { useMediaQuery } from '../ui/useMediaQuery';
import { LEADER_NAMES, PixelPortrait } from './PixelArt';
import type { LeaderId } from './PixelArt';
import '../app/LeaderDialog.css';

const CHAR_MS = 26;
/** Said in one breath. The rest is there for whoever asks. */
const BREATH = 15;
/** Sentences breathe: a full stop holds much longer than a comma. */
const PAUSE: Record<string, number> = { '.': 260, '!': 220, '?': 260, ',': 110, ':': 140 };

/** Types a line out with the leader's own voice. `finish` puts the rest there at once. A message that grows goes on where it was. */
const useSpeech = (leaderId: LeaderId, message: string): { shown: number; done: boolean; finish: () => void } => {
  const { reducedMotion, speed } = useSettings();
  const typed = !reducedMotion && speed !== 'instant';
  const [shown, setShown] = useState(typed ? 0 : message.length);
  const done = shown >= message.length;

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

  return { shown, done, finish: () => setShown(message.length) };
};

/** The whole line is always laid out, so nothing around it moves while it types. */
const Typed: React.FC<{ message: string; shown: number; className?: string }> = ({ message, shown, className = '' }) => (
  <>
    <span className="leader__sr">{message}</span>
    <span className={className} aria-hidden="true">
      <span>{message.slice(0, shown)}</span>
      <span className="leader__rest">{message.slice(shown)}</span>
    </span>
  </>
);

/** A leader joins a page that is about something else: a portrait, a voice and one line. It blocks nothing. `whole` says all of it at once. */
export const LeaderSays: React.FC<LeaderLine & { size?: number; whole?: boolean }> = ({ leaderId, tone, message, size = 72, whole = false }) => {
  const [open, setOpen] = useState(false);
  const { front, rest } = useMemo(() => punch(message, BREATH), [message]);
  const all = whole || open;
  const { shown, done, finish } = useSpeech(leaderId, all ? message : front);
  return (
    <figure className="leader-says" style={{ '--side': leaderColor(leaderId) } as React.CSSProperties} onClick={finish}>
      <PixelPortrait leader={leaderId} size={size} mood={TONE_MOODS[tone]} speaking={!done} />
      <figcaption>
        <strong>{LEADER_NAMES[leaderId]}</strong>
        <Typed message={all ? message : front} shown={shown} className="leader-says__line" />
      </figcaption>
      {rest && !whole && <MoreButton about={LEADER_NAMES[leaderId]} open={open} onToggle={() => setOpen(!open)} small />}
    </figure>
  );
};

interface LeaderDialogProps {
  leaderId: LeaderId;
  tone: LeaderTone;
  message: string;
  onDismiss: () => void;
  /** What the line is about, in a few words. Found by the message when left out. */
  about?: string;
}

/** The one button that does not send the leader away. */
const isMore = (target: EventTarget | null): boolean => target instanceof Element && !!target.closest('.tell-more');

/** A leader speaks, staged like a broadcast. The first press or key finishes the line, the next one closes it. */
export const LeaderDialog: React.FC<LeaderDialogProps> = ({ leaderId, tone, message, onDismiss, about }) => {
  const small = useMediaQuery('(max-width: 560px), (max-height: 560px)');
  const { front, rest } = useMemo(() => punch(message, BREATH), [message]);
  const [open, setOpen] = useState(false);
  const { shown, done, finish } = useSpeech(leaderId, open ? message : front);
  const subject = about ?? aboutLine(message);

  // The listeners live as long as the dialog and always see the latest state.
  const next = useRef<() => boolean>(() => false);
  next.current = () => {
    if (done) return false;
    finish();
    return true;
  };
  const dismiss = useRef(onDismiss);
  dismiss.current = onDismiss;

  useEffect(() => {
    // Caught before the dialog frame sees them: while text runs, Escape and a click outside finish it too.
    const onClick = (event: MouseEvent): void => {
      if (isMore(event.target) || !next.current()) return;
      event.preventDefault();
      event.stopPropagation();
    };
    const onKeyDown = (event: KeyboardEvent): void => {
      const { key } = event;
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (key.length > 1 && key !== 'Enter' && key !== 'Escape') return;
      if ((key === 'Enter' || key === ' ') && isMore(event.target)) return;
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
        {open && subject && <p className="leader__about">{subject}</p>}
        <p className="leader__line"><Typed message={open ? message : front} shown={shown} /></p>
        <div className="leader__end">
          {(rest || subject) && <MoreButton about={LEADER_NAMES[leaderId]} open={open} onToggle={() => setOpen(!open)} />}
          <button type="button" className="ui-btn ui-btn--primary" onClick={event => { event.stopPropagation(); onDismiss(); }}>
            Continue
          </button>
        </div>
      </div>
    </article>
  );
};

export default LeaderDialog;
