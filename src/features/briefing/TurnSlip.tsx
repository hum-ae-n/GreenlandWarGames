import { useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { playSound } from '../../audio/eventSounds';
import { TONE_MOODS } from '../../app/leaderLines';
import type { Slip } from '../../app/moments';
import { LeaderSays } from '../../components/LeaderDialog';
import { PixelPortrait } from '../../components/PixelArt';
import { ACHIEVEMENTS } from '../../game/drama';
import type { GameSession } from '../../game/session';
import { factionColor } from '../../ui/factionVisuals';
import { Icon } from '../../ui/Icon';
import type { IconName } from '../../ui/Icon';
import { MoreButton } from '../feedback/More';
import { punch } from '../feedback/punch';
import { gagFor, jokes } from '../gags';
import { editionFor, press } from '../news/edition';
import { useLate } from '../news/late';
import { OddsLine, slate } from '../odds';
import { dateOf, dateText, lastFinishedTurn } from '../news/calendar';
import { cardsFor } from './cards';
import { NOTE_WORDS, noteLine } from './front';
import { forwardHook } from './hook';
import { hasWarning, isColdNews, isNoteNews, isShots } from './quiet';
import { rivalMoves } from './rivals';
import { ORDINALS, changesFor, lostLine, placesOf } from './summary';
import { reasonsFor } from './why';
import { speakersOf } from './voices';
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
const RESULT_MS = 14_000;

/** Research that is ready, a contest between others. More of them wait in the briefing. */
const NEWS_ROWS = 2;

const signed = (n: number): string => (n > 0 ? `+${n}` : n < 0 ? `${n}` : '±0');

type Turn = NonNullable<Slip['turn']>;

/** Everything the note has to say about a quiet turn. */
const useAccount = (session: GameSession, turn: Turn | undefined) => {
  // On a slow network the words may arrive after the page they belong to.
  const [book, chalk, paper] = [useLate(jokes), useLate(slate), useLate(press)];
  return useMemo(() => {
    if (!turn) return null;
    const { events, leaderLine } = turn;
    const finished = lastFinishedTurn(session.game);
    // The banner of the finish line stands beside the slip, and the outlook speaks for the campaign it is about.
    const hook = forwardHook(session, true);
    const edition = editionFor(session, finished);
    const gag = gagFor(session, events);
    const lost = lostLine(session, events);
    return {
      why: reasonsFor(session, hook.kind),
      news: [
        ...(lost ? [{ id: 'lost', title: lost, icon: 'economy' as IconName }] : []),
        // Bad news first, since no window has told it.
        ...events.filter(evt => isShots(evt, session.game.playerFaction) || isColdNews(evt, session.game.playerFaction)).map(({ id, title }) => ({ id, title, icon: 'warning' as IconName })),
        // A contest of the player's own stands among the reasons already.
        ...cardsFor(session, events.filter(evt => isNoteNews(evt, session.game.playerFaction)
          && !(evt.kind === 'flashpoint' && evt.data.winner === session.game.playerFaction))),
      ],
      hook, gag, line: noteLine(finished, hook, speakersOf(session, edition, gag, leaderLine)),
      points: changesFor(session).find(change => change.key === 'points')!,
      me: placesOf(session).find(row => row.faction === session.game.playerFaction),
      moves: rivalMoves(session, events, new Set(
        events.filter(e => e.kind === 'support' && hook.kind === 'vote' && e.zoneId === hook.zoneId).map(e => e.id))),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, turn, book, chalk, paper]);
};
type Account = NonNullable<ReturnType<typeof useAccount>>;

/** The place and the points, and how both have moved: the head of the note. */
const Standing: React.FC<Pick<Account, 'me' | 'points'>> = ({ me, points }) => {
  const change = points.from === null ? null : points.to - points.from;
  const moved = me && me.was !== null && me.was !== me.rank ? (me.rank < me.was ? 'up' : 'down') : null;
  return (
    <p className="slip__place">
      {me && <strong className={moved ? `is-${moved}` : undefined}>{ORDINALS[me.rank - 1]}{moved && <Icon name={moved === 'up' ? 'chevronUp' : 'chevronDown'} size={18} />}</strong>}
      <span><Icon name="trophy" size={16} /><b>{points.to}</b><span className="slip__sr"> points</span>{change !== null && <em className={change > 0 ? 'is-up' : change < 0 ? 'is-down' : ''}> {signed(change)}</em>}</span>
    </p>
  );
};

/** What waits behind "More". */
const Rest: React.FC<{ session: GameSession; turn: Turn; account: Account } & Pick<TurnSlipProps, 'onOpenBriefing' | 'onShowZone'>> = ({
  session, turn: { leaderLine, found }, account: { hook, gag, line, moves }, onOpenBriefing, onShowZone,
}) => (
  <div className="slip__rest">
    <div className={`slip__hook is-${hook.tone}`}>
      <p>{line?.text !== hook.title && <strong>{hook.title}. </strong>}{hook.text}</p>
      {hook.zoneId && (
        <button type="button" onClick={() => onShowZone(hook.zoneId!)} aria-label={`Show ${session.game.zones[hook.zoneId].name} on the map`}><Icon name="locate" size={18} /></button>
      )}
    </div>
    {found && <p className="slip__find"><Icon name="minerals" size={16} />{found}</p>}
    {moves.map(move => <p key={move.faction} className="slip__rival" style={{ '--power': factionColor(move.faction) } as CSSProperties}>{move.text}.</p>)}
    {leaderLine && <LeaderSays {...leaderLine} size={44} whole />}
    <OddsLine session={session} narrow brief={line?.kind === 'odds'} onShowZone={onShowZone} />
    {gag && line?.kind !== 'gag' && <p className="slip__gag"><strong>Meanwhile</strong> {gag.text}</p>}
    <button type="button" className="slip__more" onClick={onOpenBriefing}>Full briefing<Icon name="chevronRight" size={16} /></button>
  </div>
);

const SIGNS: Record<string, IconName> = { news: 'news', gag: 'eye', odds: 'dice', leader: 'influence' };

/** A strip over the upper edge of the map after a quiet turn or a plain answer. It asks for nothing, and the map beside it can be used at once. */
export const TurnSlip: React.FC<TurnSlipProps> = ({ slip, session, visible, onDismiss, onOpenBriefing, onShowZone }) => {
  const { turn, result } = slip;
  const [held, setHeld] = useState(false);
  const [open, setOpen] = useState(false);
  const account = useAccount(session, turn);
  const left = useRef(result ? RESULT_MS : TURN_MS);
  const dismiss = useRef(onDismiss);
  dismiss.current = onDismiss;

  // Whoever has opened it is reading, and a warning waits to be read.
  const stays = useMemo(() => !!turn && hasWarning(session, turn.events), [session, turn]);
  const running = visible && !held && !open && !stays;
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
  // What the dice did is news and has the one line. What the card had promised is behind "More".
  const told = result && punch(`${result.stamp}: ${result.title}.`, NOTE_WORDS);
  const awards = result?.achievements.flatMap(id => ACHIEVEMENTS[id] ?? []) ?? [];
  const hasRest = !!turn || (!!result && (result.details.length > 0 || awards.length > 0 || !!result.leaderLine));
  const line = account?.line;
  // The rows about the player add up to the change above them, so where there is little room it is the rival that waits.
  const why = account?.why.filter(({ rival }) => !rival || !told) ?? [];
  return (
    <aside
      className={`slip${result ? ` slip--${result.tone}` : ''}${open ? ' is-open' : ''}`} data-guide="briefing"
      aria-label={result ? 'What your answer brought' : 'The turn in short'}
      onPointerEnter={event => { if (event.pointerType === 'mouse') setHeld(true); }}
      onPointerLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
    >
      <header className="slip__head">
        <h2 className={account ? 'slip__sr' : undefined}>{turn ? dateText(dateOf(session.game, lastFinishedTurn(session.game))) : result?.subject}</h2>
        {account && <Standing me={account.me} points={account.points} />}
        {hasRest && <MoreButton about="this turn" open={open} onToggle={() => setOpen(!open)} controls="slip-body" />}
        <button type="button" className="slip__close" data-guide="continue" onClick={onDismiss} aria-label="Continue" title="Continue (Esc)"><Icon name="close" size={16} /></button>
      </header>
      {told && (
        <p className="slip__line slip__told" role="status">
          {awards.length > 0 && <Icon name="trophy" size={16} />}
          <span>{told.front}{result.details[0] && <small>{punch(result.details[0], NOTE_WORDS).front}</small>}</span>
        </p>
      )}
      {account && why.length > 0 && (
        <ul className="slip__why" aria-label="Why the points moved">
          {why.map(({ id, points, text, rival }) => (
            <li key={id} className={rival ? 'is-rival' : points > 0 ? 'is-up' : 'is-down'}>{rival ? <i style={{ background: factionColor(rival) }} aria-hidden="true" /> : <b>{signed(points)}</b>} {text}</li>
          ))}
        </ul>
      )}
      {account?.news.slice(0, line?.kind === 'ahead' && line.tone !== 'good' ? 1 : NEWS_ROWS).map(({ id, icon, title }) => <p key={id} className="slip__news"><Icon name={icon} size={16} /><span>{title}</span></p>)}
      {/* A danger is always said. A joke only where nothing else wants the line. */}
      {line && (line.kind === 'ahead' ? !told || line.tone !== 'good' : !told && account.news.length === 0) && (
        <p className={`slip__line is-${line.tone}`}>
          {line.kind === 'leader' && turn?.leaderLine
            ? <PixelPortrait leader={turn.leaderLine.leaderId} size={32} mood={TONE_MOODS[turn.leaderLine.tone]} />
            : <Icon name={line.icon ?? SIGNS[line.kind]} size={16} />}
          <span>{line.caption && <span className="slip__sr">{line.caption}: </span>}{line.text}{line.kind === 'ahead' && line.tone !== 'good' && account.hook.act && <small>{account.hook.act}</small>}</span>
        </p>
      )}
      {open && (
        <div className="slip__body" id="slip-body">
          {result && (
            <section className="slip__result">
              {awards.map(({ id, name, description }) => <p key={id} className="slip__find"><Icon name="trophy" size={16} /><span><strong>{name}</strong>. {description}</span></p>)}
              {result.details.length > 0 && <p>{result.details.join(' ')}</p>}
              {result.leaderLine && <LeaderSays {...result.leaderLine} size={48} whole />}
            </section>
          )}
          {turn && account && <Rest session={session} turn={turn} account={account} onOpenBriefing={onOpenBriefing} onShowZone={onShowZone} />}
        </div>
      )}
    </aside>
  );
};
