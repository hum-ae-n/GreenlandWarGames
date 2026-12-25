import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { playSound } from '../../audio/eventSounds';
import type { LeaderLine as Line } from '../../app/moments';
import type { BattleReport, GameEvt } from '../../game/events';
import { RULES } from '../../game/rules';
import type { GameSession } from '../../game/session';
import { Icon } from '../../ui/Icon';
import { dateOf, dateText, lastFinishedTurn } from '../news/calendar';
import { editionFor } from '../news/edition';
import { LowerThird } from '../news/LowerThird';
import { useStill } from '../news/useStill';
import { gagFor, jokes } from '../gags';
import { useLate } from '../news/late';
import { OddsLine, slate } from '../odds';
import { useMediaQuery } from '../../ui/useMediaQuery';
import { autosaveInfo } from '../save/saveStore';
import { forwardHook } from './hook';
import { Also, Changes, LeaderLine, Powers } from './parts';
import { Stamp } from './Stamp';
import { changesFor, placeLine, placesOf } from './summary';
import { ITEMS, tellTurn } from './told';
import { useEntrance } from './useEntrance';
import './TurnBriefing.css';
import './parts.css';

export interface TurnBriefingProps {
  session: GameSession;
  /** Everything the finished turn produced. */
  events: GameEvt[];
  /** True when shown again after a reload. */
  resumed?: boolean;
  leaderLine?: Line;
  /** The player has read it and comes back from a battle or the front page: no entrance and no sounds. */
  read?: boolean;
  /** The question that waits behind this page, such as "Submarine contact". The button then leads there by name. */
  question?: string;
  onContinue(): void;
  onShowBattle(battle: BattleReport): void;
  onShowZone(zoneId: string): void;
  onOpenFrontPage(turn: number): void;
}

const NEWS_SOUND_MS = 450;

/** Says what is true about the save, which some browsers refuse to keep. */
const saveLine = ({ game }: GameSession): string => {
  if (game.outcome) return '';
  const { status, summary } = autosaveInfo();
  return status === 'ok' && summary?.turn === game.turn
    ? 'Saved. Safe to leave.'
    : 'Not saved: this browser does not keep saves.';
};

const at = (order: number): CSSProperties => ({ '--order': order }) as CSSProperties;

/** How much of the foot has given way: nothing, the running joke, the bookmaker's remark as well. */
const useRoom = (body: React.RefObject<HTMLElement>, active: boolean, key: unknown): number => {
  const [given, give] = useState(0);
  useLayoutEffect(() => {
    const powers = body.current?.querySelector<HTMLElement>('.briefing__powers');
    if (!active || !body.current || !powers || given >= 2) return;
    // Offsets do not mind the entrance that is still running. All four powers have to be in view, above the fade at the edge.
    if (powers.offsetTop + powers.offsetHeight > body.current.offsetTop + body.current.clientHeight) give(given + 1);
  }, [body, active, given, key]);
  return given;
};

/** The end of a turn on one page: what changed, who did what, and one reason to play the next. */
export const TurnBriefing: React.FC<TurnBriefingProps> = ({
  session, events, resumed = false, leaderLine, read = false, question, onContinue, onShowBattle, onShowZone, onOpenFrontPage,
}) => {
  const { game } = session;
  const calm = useStill();
  const still = calm || read;
  const main = useRef<HTMLButtonElement>(null);
  const { done, counting, skipped } = useEntrance(still, main, onContinue);

  const turn = lastFinishedTurn(game);
  const date = dateOf(game, turn);
  // On a slow network the joke may arrive after the page it belongs to.
  const book = useLate(jokes);
  const view = useMemo(() => {
    const hook = forwardHook(session);
    return {
      edition: editionFor(session, turn),
      changes: changesFor(session),
      places: placesOf(session),
      place: placeLine(session),
      ...tellTurn(session, events, hook, leaderLine),
      hook,
      saved: saveLine(session),
      gag: gagFor(session, events),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, events, turn, leaderLine, book]);
  const { edition, hook, items, leader } = view;
  // A phone has no room for it at the foot, so there it follows the powers.
  const flat = useMediaQuery('(max-height: 500px), (max-width: 767px)');
  const slim = useMediaQuery('(max-width: 767px)');
  const hasNews = !!edition.lead;
  const hasSide = items.length > 0 || !!leader;
  // A quiet turn leaves most of the column beside the powers empty. The running joke moves up there and is set larger.
  const body = useRef<HTMLDivElement>(null);
  const wide = useMediaQuery('(min-width: 1000px) and (min-height: 501px)');
  // The bookmaker's line may arrive after the page, and takes room then.
  const given = useRoom(body, wide, useLate(slate));
  const roomy = !flat && hasSide && !leader && items.length <= 2 && items.every(item => !item.card);
  const gag = view.gag && (
    <p className={`briefing__gag briefing__part${roomy ? ' briefing__gag--large' : ''}`} style={at(7)}><strong>Meanwhile</strong> {view.gag.text}</p>
  );

  useEffect(() => {
    if (read) return;
    // Started by timers, so a dialog that is set up twice in development sounds once.
    const stamp = window.setTimeout(() => playSound('stamp'), 40);
    const news = hasNews ? window.setTimeout(() => playSound('news'), NEWS_SOUND_MS) : 0;
    return () => {
      window.clearTimeout(stamp);
      window.clearTimeout(news);
    };
  }, [hasNews, read]);

  return (
    <article
      className={`briefing${done ? ' is-done' : ''}${still ? ' is-still' : ''}`}
      aria-labelledby="briefing-title"
    >
      <header className="briefing__head">
        <div>
          <h2 id="briefing-title">{resumed ? 'Where you left off' : dateText(date)}</h2>
          <p>{resumed ? `${dateText(date)}, turn ${turn}` : `Turn ${turn}`} of {RULES.maxTurns} is over{view.saved && <span className="briefing__saved">{view.saved}</span>}</p>
        </div>
        <Stamp turn={turn} season={date.season} />
      </header>

      <div className={`briefing__body${hasSide ? '' : ' is-calm'}${hasNews ? '' : ' is-newsless'}`} tabIndex={-1} ref={body}>
        <section className="briefing__part briefing__changes" style={at(1)} aria-label="What changed for you">
          <Changes changes={view.changes} counting={counting} instant={skipped} />
        </section>

        {hasNews && (
          <div className="briefing__part briefing__news" style={at(3)}>
            <LowerThird edition={edition} still={still || skipped}>
              <button type="button" className="briefing__link" onClick={() => onOpenFrontPage(turn)}>
                <Icon name="news" size={18} />Front page
              </button>
            </LowerThird>
          </div>
        )}

        <div className={`briefing__columns${hasSide ? '' : ' is-single'}`}>
          <section className="briefing__part briefing__powers" style={at(4)}>
            <h3>You are {view.place}</h3>
            <Powers session={session} places={view.places} moves={view.moves} />
          </section>
          {hasSide && (
            <section className="briefing__part briefing__also" style={at(6)}>
              <h3>Also this turn</h3>
              {leader && <LeaderLine {...leader} />}
              {items.length > 0 && <Also items={items} most={leader ? ITEMS - 1 : ITEMS} onShowBattle={onShowBattle} />}
              {roomy && gag}
            </section>
          )}
        </div>
        {flat && <div className="briefing__part briefing__odds" style={at(6)}><OddsLine session={session} narrow={slim} onShowZone={onShowZone} /></div>}
        {flat && gag}
      </div>

      <footer className="briefing__foot">
        {!flat && <div className="briefing__part briefing__odds" style={at(7)}><OddsLine session={session} brief={given > 1} onShowZone={onShowZone} /></div>}
        {!flat && !roomy && given === 0 && gag}
        <div className={`briefing__hook briefing__part is-${hook.tone}`} style={at(8)}>
          <Icon name={hook.icon} size={24} />
          <div>
            <h3>{hook.title}</h3>
            <p>{hook.text}</p>
          </div>
        </div>
        <div className="briefing__end">
          {hook.zoneId && (
            <button type="button" className="ui-btn" onClick={() => onShowZone(hook.zoneId!)}>
              <Icon name="locate" size={16} />Show on map
            </button>
          )}
          <button type="button" ref={main} className="ui-btn ui-btn--primary briefing__continue" onClick={onContinue}>
            <span>{question ? `Answer: ${question}` : 'Continue'}</span><Icon name="chevronRight" size={18} />
          </button>
        </div>
      </footer>
    </article>
  );
};
