import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { playSound } from '../../audio/eventSounds';
import type { Slip } from '../../app/moments';
import { LeaderSays } from '../../components/LeaderDialog';
import { ACHIEVEMENTS } from '../../game/drama';
import type { GameSession } from '../../game/session';
import { factionColor } from '../../ui/factionVisuals';
import { Icon } from '../../ui/Icon';
import { gagFor, jokes } from '../gags';
import { useLate } from '../news/late';
import { OddsLine } from '../odds';
import { dateOf, dateText, lastFinishedTurn } from '../news/calendar';
import { forwardHook } from './hook';
import { rivalMoves } from './rivals';
import { changesFor, placeLine } from './summary';
import { piecesOf, wholeCut } from './wholeLines';
import './TurnSlip.css';

export interface TurnSlipProps {
  slip: Slip;
  session: GameSession;
  /** False while a window or a film has the stage. The slip then waits, out of sight and without losing time. */
  visible: boolean;
  onDismiss(): void;
  onOpenBriefing(): void;
  onShowZone(zoneId: string): void;
}

/** Long enough to read it twice. */
const TURN_MS = 16_000;
const RESULT_MS = 22_000;

const signed = (n: number): string => (n > 0 ? `+${n}` : n < 0 ? `${n}` : 'unchanged');

/** The account of a quiet turn: where the player stands, one thing a rival did, one reason to go on, and the joke. */
const Account: React.FC<{ session: GameSession; turn: NonNullable<Slip['turn']>; brief: boolean } & Pick<TurnSlipProps, 'onOpenBriefing' | 'onShowZone'>> = ({
  session, turn: { events, leaderLine, found }, brief, onOpenBriefing, onShowZone,
}) => {
  // On a slow network the joke may arrive after the page it belongs to.
  const book = useLate(jokes);
  const view = useMemo(() => {
    const points = changesFor(session).find(change => change.key === 'points')!;
    // The banner of the finish line stands beside the slip, and the outlook speaks for the campaign it is about.
    const hook = forwardHook(session, true);
    const moves = rivalMoves(session, events, new Set(
      events.filter(e => e.kind === 'support' && hook.kind === 'vote' && e.zoneId === hook.zoneId).map(e => e.id)));
    return {
      points, place: placeLine(session), hook, gag: gagFor(session, events),
      move: moves.find(move => move.main) ?? moves[0],
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, events, book]);
  const { points, place, hook, gag, move } = view;
  const change = points.from === null ? null : points.to - points.from;

  return (
    <>
      <div className="slip__top">
        <p className="slip__place">
          <strong>{place}</strong>
          <span><b>{points.to}</b> points{change !== null && <em className={change > 0 ? 'is-up' : change < 0 ? 'is-down' : ''}> {signed(change)}</em>}</span>
        </p>
        <button type="button" className="slip__more" onClick={onOpenBriefing}>Full briefing<Icon name="chevronRight" size={16} /></button>
      </div>
      <OddsLine session={session} narrow brief={brief || !!leaderLine} onShowZone={onShowZone} />
      {found && !brief && <p className="slip__find"><Icon name="minerals" size={16} />{found}</p>}
      {move && !leaderLine && !brief && (
        <p className="slip__rival" style={{ '--power': factionColor(move.faction) } as CSSProperties}>{move.text}.</p>
      )}
      {hook.zoneId ? (
        <button type="button" className={`slip__hook is-${hook.tone}`} onClick={() => onShowZone(hook.zoneId!)} title={`${hook.text} Show on the map.`}>
          <Icon name={hook.icon} size={18} /><span>{hook.title}</span><Icon name="locate" size={16} />
        </button>
      ) : (
        <p className={`slip__hook is-${hook.tone}`} title={hook.text}><Icon name={hook.icon} size={18} /><span>{hook.title}</span></p>
      )}
      {leaderLine && <LeaderSays {...leaderLine} size={44} />}
      {gag && !leaderLine && !brief && <p className="slip__gag"><strong>Meanwhile</strong> {gag.text}</p>}
    </>
  );
};

/**
 * True while something in this box lies below its lower edge. With `whole` the box also ends between two lines, so that
 * what a leader says is never sliced: a line is all there, or it waits behind "More".
 */
const useHasMore = (box: React.RefObject<HTMLElement>, active: boolean, whole: boolean): boolean => {
  const [more, setMore] = useState(false);
  useLayoutEffect(() => {
    const element = box.current;
    if (!active || !element) return;
    const look = (): void => {
      // Measured with all the room that there is, and then cut.
      element.style.maxHeight = '';
      const room = element.clientHeight;
      const pieces = piecesOf(element);
      const left = pieces.some(p => p.bottom > room + element.scrollTop + 0.5);
      if (whole && left && element.scrollTop === 0) {
        const cut = wholeCut(pieces, room);
        // A box with room for nothing whole keeps what it has: an empty slip says even less.
        if (cut > 16) element.style.maxHeight = `${cut}px`;
      }
      setMore(left);
    };
    look();
    const sizes = new ResizeObserver(look);
    const watch = (): void => [element, element.parentElement!, ...element.children].forEach(e => sizes.observe(e));
    watch();
    const content = new MutationObserver(() => {
      watch();
      look();
    });
    content.observe(element, { childList: true, subtree: true, characterData: true });
    element.addEventListener('scroll', look, { passive: true });
    return () => {
      sizes.disconnect();
      content.disconnect();
      element.removeEventListener('scroll', look);
      element.style.maxHeight = '';
    };
  }, [box, active, whole]);
  return more;
};

/** Slides in over the map after a quiet turn or a plain answer. It asks for nothing, and the player can order at once. */
export const TurnSlip: React.FC<TurnSlipProps> = ({ slip, session, visible, onDismiss, onOpenBriefing, onShowZone }) => {
  const { turn, result } = slip;
  const [held, setHeld] = useState(false);
  const [open, setOpen] = useState(false);
  const body = useRef<HTMLDivElement>(null);
  const more = useHasMore(body, visible, !open);
  const left = useRef(result ? RESULT_MS : TURN_MS);
  const dismiss = useRef(onDismiss);
  dismiss.current = onDismiss;

  const running = visible && !held;
  useEffect(() => {
    if (!running) return;
    const started = performance.now();
    const timer = window.setTimeout(() => dismiss.current(), left.current);
    return () => {
      window.clearTimeout(timer);
      // Whoever has just looked at it gets a moment more.
      left.current = Math.max(4000, left.current - (performance.now() - started));
    };
  }, [running]);

  useEffect(() => {
    if (!visible) return;
    const timer = window.setTimeout(() => playSound('tick'), 60);
    return () => window.clearTimeout(timer);
  }, [visible]);

  if (!visible) return null;
  const finished = lastFinishedTurn(session.game);
  return (
    <aside
      className={`slip${result ? ` slip--${result.tone}` : ''}${open ? ' is-open' : ''}${more ? ' has-more' : ''}`}
      aria-label={result ? 'What your answer brought' : 'The turn in short'}
      onPointerEnter={event => { if (event.pointerType === 'mouse') setHeld(true); }}
      onPointerLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
    >
      <header className="slip__head">
        <h2>{turn ? <>{dateText(dateOf(session.game, finished))} <small>Turn {finished} is over</small></> : result?.subject}</h2>
        {more && !open && (
          <button type="button" className="slip__rest" onClick={() => setOpen(true)}>More<Icon name="chevronDown" size={16} /></button>
        )}
        <button type="button" className="slip__close" onClick={onDismiss} aria-label="Close" title="Close (Esc)"><Icon name="close" size={16} /></button>
      </header>
      <div className="slip__body" ref={body}>
        {result && (
          <section className="slip__result" role="status">
            <p><strong>{result.stamp}: {result.title}.</strong> {result.details.join(' ')}</p>
            {result.achievements.flatMap(id => ACHIEVEMENTS[id] ?? []).map(({ id, name, description }) => (
              <p key={id} className="slip__find"><Icon name="trophy" size={16} /><span><strong>{name}.</strong> {description}</span></p>
            ))}
            {result.leaderLine && <LeaderSays {...result.leaderLine} size={48} />}
          </section>
        )}
        {turn && <Account session={session} turn={turn} brief={!!result} onOpenBriefing={onOpenBriefing} onShowZone={onShowZone} />}
      </div>
    </aside>
  );
};
