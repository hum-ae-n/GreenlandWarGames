import { useState } from 'react';
import type { CSSProperties } from 'react';
import { TONE_MOODS } from '../../app/leaderLines';
import { FactionIcon, LEADER_NAMES, PixelPortrait } from '../../components/PixelArt';
import type { FactionIconId } from '../../components/PixelArt';
import type { BattleReport } from '../../game/events';
import type { GameSession } from '../../game/session';
import type { FactionId } from '../../types/game';
import { factionColor } from '../../ui/factionVisuals';
import { Icon } from '../../ui/Icon';
import { CountUp } from '../juice';
import type { BriefingCard } from './cards';
import type { RivalMove } from './rivals';
import type { Change, PlaceRow } from './summary';
import type { Item, Telling } from './told';

const signed = (n: number): string => (n > 0 ? `+${n}` : `${n}`);

/** New value large, and below it the change and the old value. */
export const Changes = ({ changes, counting, instant }: { changes: Change[]; counting: boolean; instant: boolean }) => (
  <dl className="changes">
    {changes.map(({ key, label, icon, unit, from, to }) => {
      const delta = from === null ? null : to - from;
      return (
        <div key={key} className={`changes__item${delta ? (delta > 0 ? ' is-up' : ' is-down') : ''}`}>
          <dt><Icon name={icon} size={16} />{label}</dt>
          <dd>
            <CountUp
              className="changes__value"
              value={counting || from === null ? to : from}
              unit={unit}
              durationMs={instant ? 0 : 600}
              silent={key !== 'points'}
            />
            {delta !== null && (
              <span className="changes__delta">{delta === 0 ? 'unchanged' : <><b>{signed(delta)}</b> from {from}{unit}</>}</span>
            )}
          </dd>
        </div>
      );
    })}
  </dl>
);

const Movement = ({ row }: { row: PlaceRow }) => {
  if (row.was === null || row.was === row.rank) return <span className="powers__move" />;
  const up = row.rank < row.was;
  return (
    <span className={`powers__move ${up ? 'is-up' : 'is-down'}`} title={`${up ? 'Up' : 'Down'} from place ${row.was}`}>
      <Icon name={up ? 'chevronUp' : 'chevronDown'} size={16} />
      <span className="briefing__sr">{up ? 'up' : 'down'} from {row.was}</span>
    </span>
  );
};

/** The four major powers in order of points, each rival with the one move that mattered. */
export const Powers = ({ session, places, moves }: { session: GameSession; places: PlaceRow[]; moves: RivalMove[] }) => {
  const { game } = session;
  return (
    <ol className="powers">
      {places.map(row => {
        const me = row.faction === game.playerFaction;
        const move = moves.find(m => m.faction === row.faction);
        return (
          <li
            key={row.faction}
            className={`${me ? 'is-me' : ''}${move && !move.main ? ' is-quiet' : ''}`}
            style={{ '--power': factionColor(row.faction) } as CSSProperties}
          >
            <span className="powers__rank">{row.rank}</span>
            <Movement row={row} />
            <span className="powers__emblem"><FactionIcon faction={row.faction as FactionId & FactionIconId} size={28} /></span>
            <span className="powers__copy">
              <strong>{game.factions[row.faction].shortName}{me && ' (you)'}</strong>
              {move && (
                <span>{move.text}.{move.more > 0 && <em> And {move.more} more.</em>}</span>
              )}
            </span>
            <b className="powers__points">{row.points}<span className="briefing__sr"> points</span></b>
          </li>
        );
      })}
    </ol>
  );
};

const Card: React.FC<{ card: BriefingCard; onShowBattle(battle: BattleReport): void }> = ({ card: { tone, icon, label, title, text, battle }, onShowBattle }) => (
  <li className={`cards__item is-${tone}`}>
    <Icon name={icon} size={20} />
    <div>
      <span className="cards__label">{label}</span>
      <h4>{title}</h4>
      <p>{text}</p>
      {battle && <button type="button" className="ui-btn" onClick={() => onShowBattle(battle)}>See battle report</button>}
    </div>
  </li>
);

/** What else happened, the most important first. The rest is one tap away, and the log has it all. */
export const Also = ({ items, most, onShowBattle }: { items: Item[]; most: number; onShowBattle(battle: BattleReport): void }) => {
  const [all, setAll] = useState(false);
  // One more than fits is shown rather than counted: the button would be as high.
  const shown = all || items.length <= most + 1 ? items : items.slice(0, most);
  return (
    <>
      <ul className="cards">
        {shown.map(({ id, card, note }) => (card ? <Card key={id} card={card} onShowBattle={onShowBattle} /> : (
          <li key={id} className="cards__note"><Icon name={note.icon} size={16} /><span>{note.title}{note.text && <em>{note.text}</em>}</span></li>
        )))}
      </ul>
      {shown.length < items.length && (
        <button type="button" className="cards__more" onClick={() => setAll(true)}>
          And {items.length - shown.length} more<Icon name="chevronDown" size={16} />
        </button>
      )}
    </>
  );
};

export const LeaderLine = ({ leaderId, message, tone, about, effect }: NonNullable<Telling['leader']>) => (
  <figure className="line">
    <PixelPortrait leader={leaderId} size={52} mood={TONE_MOODS[tone]} />
    <div>
      <figcaption>{LEADER_NAMES[leaderId]}{about && <small>{about}</small>}</figcaption>
      <blockquote>{message}</blockquote>
      {effect && <p className="line__effect">{effect}</p>}
    </div>
  </figure>
);
