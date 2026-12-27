import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { playSound } from '../../audio/eventSounds';
import { FlowBar } from '../../app/FlowBar';
import type { LeaderLine as Line } from '../../app/moments';
import type { BattleReport, GameEvt } from '../../game/events';
import { RULES } from '../../game/rules';
import type { GameSession } from '../../game/session';
import { Icon } from '../../ui/Icon';
import { dateOf, dateText, lastFinishedTurn } from '../news/calendar';
import { editionFor, press } from '../news/edition';
import { LowerThird } from '../news/LowerThird';
import { useStill } from '../news/useStill';
import { gagFor, jokes } from '../gags';
import { useLate } from '../news/late';
import { OddsLine, slate } from '../odds';
import { MoreButton } from '../feedback/More';
import { wordsIn } from '../feedback/punch';
import { OUTLETS } from '../news/outlets';
import { autosaveInfo } from '../save/saveStore';
import { frontOf, roomOn } from './front';
import { forwardHook } from './hook';
import { Also, LeaderLine, Powers, Score, Stores, Why } from './parts';
import { Stamp } from './Stamp';
import { changesFor, lastTwo, lostLine, placesOf } from './summary';
import { tellTurn } from './told';
import { useEntrance } from './useEntrance';
import { VoiceStage } from './Voice';
import { printed, speakersOf } from './voices';
import { reasonsFor } from './why';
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
  /** The question that waits behind this page, such as "Submarine contact". It is named above the button, which is always called Continue. */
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

/** The end of a turn as a scoreboard: where the player stands, what each rival did, one voice, one warning. Everything else is behind "More". */
export const TurnBriefing: React.FC<TurnBriefingProps> = ({
  session, events, resumed = false, leaderLine, read = false, question, onContinue, onShowBattle, onShowZone, onOpenFrontPage,
}) => {
  const { game } = session;
  const calm = useStill();
  const still = calm || read;
  const main = useRef<HTMLButtonElement>(null);
  const { done, counting, skipped } = useEntrance(still, main, onContinue);
  const [more, setMore] = useState(false);
  const rest = useRef<HTMLElement>(null);
  const restId = useId();

  const turn = lastFinishedTurn(game);
  const date = dateOf(game, turn);
  // On a slow network the words may arrive after the page they belong to.
  const [book, chalk, paper] = [useLate(jokes), useLate(slate), useLate(press)];
  const view = useMemo(() => {
    const hook = forwardHook(session);
    const edition = editionFor(session, turn);
    const gag = gagFor(session, events);
    // Without the evening before there is nothing to compare with, and no reasons are made up.
    const why = lastTwo(game).before ? reasonsFor(session, hook.kind) : null;
    const told = [...(why ?? []).map(cause => cause.text), hook.tone !== 'good' ? hook.act ?? '' : ''].join(' ');
    return {
      why, lost: lostLine(session, events),
      edition, hook, gag,
      changes: changesFor(session),
      places: placesOf(session),
      ...tellTurn(session, events, hook, leaderLine),
      saved: saveLine(session),
      front: frontOf(turn, hook, question, speakersOf(session, edition, gag, leaderLine), roomOn(turn) - wordsIn(told)),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, events, turn, leaderLine, question, book, chalk, paper]);
  const { edition, hook, items, leader, front, gag } = view;
  const { voice, warning } = front;
  const hasNews = !!edition.lead;
  /** True when somebody has said it all in front already. */
  const whole = (kind: NonNullable<typeof voice>['kind']): boolean => voice?.kind === kind && !voice.rest;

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

  useEffect(() => {
    if (more) rest.current?.scrollIntoView({ block: 'start', behavior: calm ? 'auto' : 'smooth' });
  }, [more, calm]);

  const frontPage = (
    <button type="button" className="briefing__link" onClick={() => onOpenFrontPage(turn)}>
      <Icon name="news" size={18} />Front page
    </button>
  );
  const echo = printed(edition).echoes[0];

  return (
    <article
      className={`briefing${done ? ' is-done' : ''}${still ? ' is-still' : ''}${more ? ' is-open' : ''}`}
      aria-labelledby="briefing-title" data-guide="briefing"
    >
      <header className="briefing__head">
        <div>
          <h2 id="briefing-title">{dateText(date)}</h2>
          <p>{`Turn ${turn} of ${RULES.maxTurns}`}<span className="briefing__sr">{resumed ? ' is over. This is where you left off.' : ' is over.'}</span></p>
        </div>
        <Stamp turn={turn} season={date.season} />
      </header>

      <div className={`briefing__body${voice ? '' : ' is-silent'}`} tabIndex={-1}>
        <section className="briefing__part briefing__score" style={at(1)} aria-label="Where you stand">
          <Score changes={view.changes} me={view.places.find(row => row.faction === game.playerFaction)} counting={counting} instant={skipped} />
          {view.why && <Why causes={view.why} />}
          <Stores changes={view.changes} />
          {view.lost && <p className="why__lost"><Icon name="economy" size={16} />{view.lost}</p>}
        </section>
        <section className="briefing__part briefing__powers" style={at(3)} aria-label="The great powers">
          <Powers session={session} places={view.places} moves={view.moves} all={more} />
        </section>
        {voice && (
          <div className="briefing__part briefing__voice" style={at(5)}>
            <VoiceStage voice={voice} session={session} edition={edition} leaderLine={leaderLine} still={still || skipped} />
          </div>
        )}

        {more && (
          <section ref={rest} id={restId} className="briefing__rest" aria-label="The whole briefing">
            <div className="briefing__rest-column">
              <div className={`briefing__ahead is-${hook.tone}`}>
                <h3><Icon name={hook.icon} size={18} />{hook.title}</h3>
                <p>{hook.text}</p>
              </div>
              {leader && !whole('leader') && <LeaderLine {...leader} />}
              {items.length > 0 && <Also items={items} onShowBattle={onShowBattle} />}
              {view.saved && <p className="briefing__saved">{view.saved}</p>}
            </div>
            <div className="briefing__rest-column">
              {hasNews && (voice?.kind === 'news' ? (
                <div className="briefing__echo">
                  {echo && <p><b style={{ color: OUTLETS[echo.outlet].color }}>{OUTLETS[echo.outlet].short}</b> {echo.headline}</p>}
                  {frontPage}
                </div>
              ) : <LowerThird edition={edition} still>{frontPage}</LowerThird>)}
              <OddsLine session={session} brief={whole('odds')} onShowZone={onShowZone} />
              {gag && !whole('gag') && <p className="briefing__gag"><strong>Meanwhile</strong> {gag.text}</p>}
            </div>
          </section>
        )}
      </div>

      <footer className="briefing__foot">
        {warning && (
          <div className={`briefing__hook briefing__part is-${hook.tone}`} style={at(6)}>
            <Icon name={hook.icon} size={24} />
            <p><strong>{warning}</strong>{hook.act && hook.tone !== 'good' && <span>{hook.act}</span>}</p>
            {hook.zoneId && (
              <button type="button" className="briefing__locate" onClick={() => onShowZone(hook.zoneId!)} aria-label={`Show ${game.zones[hook.zoneId].name} on the map`}>
                <Icon name="locate" size={20} />
              </button>
            )}
          </div>
        )}
        {question && <p className="briefing__next briefing__part" style={at(7)}><Icon name="clock" size={18} /><span>Next: <strong>{question}</strong></span></p>}
        <div className="briefing__end">
          <MoreButton about="this turn" open={more} onToggle={() => setMore(!more)} controls={restId} className="briefing__more" />
        </div>
      </footer>
      <FlowBar ref={main} onGo={onContinue} about={question ? `Next: ${question}` : undefined} mark="briefing__continue" />
    </article>
  );
};
