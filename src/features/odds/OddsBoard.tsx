import { useMemo } from 'react';
import type { CSSProperties } from 'react';
import { FactionIcon } from '../../components/PixelArt';
import type { FactionIconId } from '../../components/PixelArt';
import { oddsOf, quoteFor, quotesOf } from '../../game/odds';
import type { Quote } from '../../game/odds';
import type { GameSession } from '../../game/session';
import type { FactionId } from '../../types/game';
import { factionColor } from '../../ui/factionVisuals';
import { Icon } from '../../ui/Icon';
import { useLate } from '../news/late';
import { More } from '../feedback/More';
import { FIRM } from './firm';
import { slate } from './slate';
import { inPlain, lastMove, moveText } from './view';
import './board.css';

const W = 120;
const H = 34;
const PAD = 4;
/** An even share. Everybody starts out near it. */
const EVEN = 25;

/** Fewer turns than this do not fill the width yet. */
const SPAN = 6;
/** The top of the scale, unless somebody is above it. In percent. */
const TOP = 50;

/** The chances of one power over the match. All four have the same scale, so the lines can be compared: the bottom is no chance at all. */
const Line: React.FC<{ quotes: Quote[]; faction: FactionId; name: string; top: number }> = ({ quotes, faction, name, top }) => {
  const rows = quotes.map(q => ({ turn: q.turn, percent: quoteFor(q, faction).percent }));
  const [first] = rows;
  const last = rows[rows.length - 1];
  const best = rows.reduce((a, b) => (b.percent > a.percent ? b : a));
  const x = (turn: number): number => PAD + ((turn - first.turn) / Math.max(SPAN, last.turn - first.turn)) * (W - 2 * PAD);
  const y = (percent: number): number => H - PAD - (percent / top) * (H - 2 * PAD);
  return (
    <svg className="odds-board__line" viewBox={`0 0 ${W} ${H}`} role="img"
      aria-label={`${name}: ${first.percent} in 100 after turn ${first.turn}, best ${best.percent} after turn ${best.turn}, now ${last.percent}.`}>
      <line className="odds-board__even" x1={PAD} x2={W - PAD} y1={y(EVEN)} y2={y(EVEN)} />
      <polyline points={rows.map(r => `${x(r.turn).toFixed(1)},${y(r.percent).toFixed(1)}`).join(' ')} />
      <circle cx={x(last.turn)} cy={y(last.percent)} r="3" />
    </svg>
  );
};

/** The slate in the shed in Nuuk: all four powers, the favourite on top. */
export const OddsBoard: React.FC<{ session: GameSession }> = ({ session }) => {
  const words = useLate(slate);
  const { game } = session;
  const view = useMemo(() => {
    if (!words) void slate.load();
    const quotes = quotesOf(session);
    return { quotes, rows: quotes[quotes.length - 1]?.odds ?? oddsOf(session), remark: words?.remarkFor(session) };
  }, [session, words]);
  const { quotes, rows, remark } = view;
  if (game.outcome || quotes.length === 0) return null;
  const top = Math.max(TOP, ...quotes.map(q => q.odds[0].percent));
  return (
    <section className="odds-board" aria-label="The odds">
      <header className="odds-board__head">
        <h2>The odds</h2>
        <p>{FIRM.name}: boats, and an opinion</p>
      </header>
      <ol>
        {rows.map(row => {
          const me = row.faction === game.playerFaction;
          const name = game.factions[row.faction].shortName;
          const { before, move } = lastMove(quotes, row.faction)!;
          return (
            <li key={row.faction} className={`is-${move}${me ? ' is-me' : ''}`} style={{ '--power': factionColor(row.faction) } as CSSProperties}>
              <span className="odds-board__emblem"><FactionIcon faction={row.faction as FactionId & FactionIconId} size={22} /></span>
              <span className="odds-board__name"><strong>{name}{me && ' (you)'}</strong>
                <em>{(move === 'shorter' || move === 'longer') && <Icon name={move === 'shorter' ? 'chevronUp' : 'chevronDown'} size={14} />}{moveText({ move, was: before?.text ?? null })}</em>
              </span>
              <Line quotes={quotes} faction={row.faction} name={name} top={top} />
              <b>{row.text}<span className="sign__sr">. {inPlain(row)}</span></b>
            </li>
          );
        })}
      </ol>
      {remark && <blockquote>{remark}</blockquote>}
      <More about="the odds"><p className="odds-board__key">{inPlain(rows.find(r => r.faction === game.playerFaction)!)} The lines show the match so far, dotted is an even share. {FIRM.about}</p></More>
    </section>
  );
};
