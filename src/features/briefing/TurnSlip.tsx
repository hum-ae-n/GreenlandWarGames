import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { playSound } from '../../audio/eventSounds';
import type { Slip } from '../../app/moments';
import { LeaderSays } from '../../components/LeaderDialog';
import { ACHIEVEMENTS } from '../../game/drama';
import type { GameSession } from '../../game/session';
import { factionColor } from '../../ui/factionVisuals';
import { Icon } from '../../ui/Icon';
import { MoreButton } from '../feedback/More';
import { punch, wordsIn } from '../feedback/punch';
import { gagFor, jokes } from '../gags';
import { editionFor, press } from '../news/edition';
import { useLate } from '../news/late';
import { OddsLine, slate } from '../odds';
import { dateOf, dateText, lastFinishedTurn } from '../news/calendar';
import { SLIP_WORDS, frontOf, roomOn } from './front';
import { forwardHook } from './hook';
import { rivalMoves } from './rivals';
import { ORDINALS, changesFor, placesOf } from './summary';
import { VoiceStage } from './Voice';
import { speakersOf } from './voices';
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
const TURN_MS = 14_000;
const RESULT_MS = 18_000;
/** The map is under it, so it says less than a page would. */
const ROOM = 26;
const RESULT_WORDS = 12;

const signed = (n: number): string => (n > 0 ? `+${n}` : n < 0 ? `${n}` : '±0');

interface AccountProps extends Pick<TurnSlipProps, 'onOpenBriefing' | 'onShowZone'> {
  session: GameSession;
  turn: NonNullable<Slip['turn']>;
  /** Words that stand above it already, such as what an answer brought. */
  said: number;
  /** "More" has been pressed. */
  open: boolean;
}

/** The account of a quiet turn: where the player stands, one warning and one voice. The rest opens in place. */
const Account: React.FC<AccountProps> = ({ session, turn: { events, leaderLine, found }, said, open, onOpenBriefing, onShowZone }) => {
  // On a slow network the words may arrive after the page they belong to.
  const [book, chalk, paper] = [useLate(jokes), useLate(slate), useLate(press)];
  const view = useMemo(() => {
    const finished = lastFinishedTurn(session.game);
    // The banner of the finish line stands beside the slip, and the outlook speaks for the campaign it is about.
    const hook = forwardHook(session, true);
    const edition = editionFor(session, finished);
    const gag = gagFor(session, events);
    return {
      hook, edition, gag,
      points: changesFor(session).find(change => change.key === 'points')!,
      me: placesOf(session).find(row => row.faction === session.game.playerFaction),
      moves: rivalMoves(session, events, new Set(
        events.filter(e => e.kind === 'support' && hook.kind === 'vote' && e.zoneId === hook.zoneId).map(e => e.id))),
      front: frontOf(finished, hook, undefined, speakersOf(session, edition, gag, leaderLine), Math.min(ROOM, roomOn(finished, SLIP_WORDS + said))),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, events, leaderLine, said, book, chalk, paper]);
  const { points, me, hook, edition, gag, moves, front: { warning, voice } } = view;
  const change = points.from === null ? null : points.to - points.from;
  const moved = me && me.was !== null && me.was !== me.rank ? (me.rank < me.was ? 'up' : 'down') : null;
  const whole = (kind: string): boolean => voice?.kind === kind && !voice.rest;

  return (
    <>
      <p className="slip__place">
        {me && <strong className={moved ? `is-${moved}` : undefined}>{ORDINALS[me.rank - 1]}{moved && <Icon name={moved === 'up' ? 'chevronUp' : 'chevronDown'} size={20} />}</strong>}
        <span><Icon name="trophy" size={18} /><b>{points.to}</b><span className="slip__sr"> points</span>{change !== null && <em className={change > 0 ? 'is-up' : change < 0 ? 'is-down' : ''}> {signed(change)}</em>}</span>
      </p>
      {warning && (
        <div className={`slip__hook is-${hook.tone}`}>
          <Icon name={hook.icon} size={18} /><span>{warning}</span>
          {hook.zoneId && (
            <button type="button" onClick={() => onShowZone(hook.zoneId!)} aria-label={`Show ${session.game.zones[hook.zoneId].name} on the map`}><Icon name="locate" size={18} /></button>
          )}
        </div>
      )}
      {voice && <VoiceStage voice={voice} session={session} edition={edition} leaderLine={leaderLine} small still />}
      {open && (
        <div className="slip__rest">
          <p>{hook.title !== warning && <strong>{hook.title}. </strong>}{hook.text}</p>
          {found && <p className="slip__find"><Icon name="minerals" size={16} />{found}</p>}
          {moves.map(move => <p key={move.faction} className="slip__rival" style={{ '--power': factionColor(move.faction) } as CSSProperties}>{move.text}.</p>)}
          {leaderLine && !whole('leader') && <LeaderSays {...leaderLine} size={44} whole />}
          <OddsLine session={session} narrow brief={whole('odds')} onShowZone={onShowZone} />
          {gag && !whole('gag') && <p className="slip__gag"><strong>Meanwhile</strong> {gag.text}</p>}
          <button type="button" className="slip__more" onClick={onOpenBriefing}>Full briefing<Icon name="chevronRight" size={16} /></button>
        </div>
      )}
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

  // Whoever has opened it is reading.
  const running = visible && !held && !open;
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
  // What the dice did is news. What the card had promised is behind "More".
  const told = result && punch(`${result.stamp}: ${result.title}.`, RESULT_WORDS);
  const awards = result?.achievements.flatMap(id => ACHIEVEMENTS[id] ?? []) ?? [];
  const hasRest = !!turn || (!!result && (result.details.length > 0 || awards.length > 0 || !!result.leaderLine));
  return (
    <aside
      className={`slip${result ? ` slip--${result.tone}` : ''}${open ? ' is-open' : ''}${more ? ' has-more' : ''}`} data-guide="briefing"
      aria-label={result ? 'What your answer brought' : 'The turn in short'}
      onPointerEnter={event => { if (event.pointerType === 'mouse') setHeld(true); }}
      onPointerLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
    >
      <header className="slip__head">
        <h2>{turn ? dateText(dateOf(session.game, finished)) : result?.subject}</h2>
        {hasRest && <MoreButton about="this turn" open={open} onToggle={() => setOpen(!open)} controls="slip-body" />}
        <button type="button" className="slip__close" data-guide="continue" onClick={onDismiss} aria-label="Continue" title="Continue (Esc)"><Icon name="close" size={16} /></button>
      </header>
      <div className="slip__body" id="slip-body" ref={body}>
        {result && told && (
          <section className="slip__result" role="status">
            <p><strong>{told.front}</strong></p>
            {awards.map(({ id, name, description }) => (
              <p key={id} className="slip__find"><Icon name="trophy" size={16} /><span><strong>{name}</strong>{open && `. ${description}`}</span></p>
            ))}
            {open && result.details.length > 0 && <p>{result.details.join(' ')}</p>}
            {result.leaderLine && (open || !turn) && <LeaderSays {...result.leaderLine} size={48} whole={open} />}
          </section>
        )}
        {turn && <Account session={session} turn={turn} said={told ? wordsIn(told.front) : 0} open={open} onOpenBriefing={onOpenBriefing} onShowZone={onShowZone} />}
      </div>
    </aside>
  );
};
