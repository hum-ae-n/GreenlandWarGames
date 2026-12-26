import { useId, useState } from 'react';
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
import { OrderIcon } from '../zone/OrderIcon';
import type { BriefingCard } from './cards';
import type { MovedLandmark } from './moved';
import { signOf } from './rivals';
import type { RivalMove } from './rivals';
import { ORDINALS } from './summary';
import type { Change, PlaceRow } from './summary';
import type { Item, Telling } from './told';

const signed = (n: number): string => (n > 0 ? `+${n}` : `${n}`);

const deltaOf = ({ from, to }: Change): number | null => (from === null ? null : to - from);

const Delta: React.FC<{ change: Change }> = ({ change }) => {
  const delta = deltaOf(change);
  return delta === null ? null : (
    <span className={`score__delta${delta > 0 ? ' is-up' : delta < 0 ? ' is-down' : ''}`}>
      {delta === 0 ? '±0' : signed(delta)}<span className="briefing__sr"> since the turn before</span>
    </span>
  );
};

/** The place, the points and the zones: what a match is won by, as large as a scoreboard. */
export const Score: React.FC<{ changes: Change[]; me?: PlaceRow; counting: boolean; instant: boolean }> = ({ changes, me, counting, instant }) => {
  const moved = me && me.was !== null && me.was !== me.rank ? (me.rank < me.was ? 'up' : 'down') : null;
  return (
    <div className="score">
      {me && (
        <p className={`score__place${moved ? ` is-${moved}` : ''}`}>
          <b>{ORDINALS[me.rank - 1]}</b>
          {moved && <><Icon name={moved === 'up' ? 'chevronUp' : 'chevronDown'} size={26} /><span className="briefing__sr">{moved} from {ORDINALS[me.was! - 1]}</span></>}
        </p>
      )}
      {changes.filter(({ key }) => key === 'points' || key === 'zones').map(change => (
        <p key={change.key} className={`score__item score__item--${change.key}`}>
          <Icon name={change.icon} size={20} /><span className="briefing__sr">{change.label}: </span>
          <CountUp className="score__value" value={counting || change.from === null ? change.to : change.from} durationMs={instant ? 0 : 600} silent={change.key !== 'points'} />
          <Delta change={change} />
        </p>
      ))}
    </div>
  );
};

/** A landmark that went with its zone, and what that did to the points above. */
export const Moved: React.FC<{ landmarks: MovedLandmark[] }> = ({ landmarks }) => (
  <ul className="moved">
    {landmarks.map(({ zoneId, name, points }) => (
      <li key={zoneId} className={points > 0 ? 'is-up' : 'is-down'}>
        <OrderIcon name="landmark" size={20} /><b>{signed(points)}<span className="briefing__sr"> points</span></b>{name}
      </li>
    ))}
  </ul>
);

/** The other resources, each a picture and a number. A tap on any of them brings up their names. */
export const Stores: React.FC<{ changes: Change[] }> = ({ changes }) => {
  const [named, setNamed] = useState(false);
  return (
    <div className={`stores${named ? ' is-named' : ''}`}>
      {changes.filter(({ key }) => key !== 'points' && key !== 'zones').map(change => (
        <button key={change.key} type="button" className="stores__item" aria-pressed={named} onClick={() => setNamed(!named)}>
          <span className="stores__row">
            <Icon name={change.icon} size={18} />
            <b>{change.to}{change.unit}</b>
          </span>
          <Delta change={change} />
          <small className={named ? undefined : 'briefing__sr'}>{change.label}</small>
        </button>
      ))}
    </div>
  );
};

/** The four major powers in order of points. What a rival did is a picture, and a tap on it tells the rest. */
export const Powers: React.FC<{ session: GameSession; places: PlaceRow[]; moves: RivalMove[]; all: boolean }> = ({ session, places, moves, all }) => {
  const { game } = session;
  const [opened, setOpened] = useState<FactionId | null>(null);
  const id = useId();
  return (
    <ol className="powers">
      {places.map(row => {
        const { faction, rank, points } = row;
        const me = faction === game.playerFaction;
        const move = moves.find(m => m.faction === faction);
        const sign = move && signOf(move, game.playerFaction);
        const open = !!move && (all || opened === faction);
        const name = game.factions[faction].shortName;
        return (
          <li key={faction} className={me ? 'is-me' : undefined} style={{ '--power': factionColor(faction) } as CSSProperties}>
            <span className="powers__rank">{rank}</span>
            <span className="powers__emblem"><FactionIcon faction={faction as FactionId & FactionIconId} size={24} /></span>
            <strong>{name}{me && <span className="briefing__sr"> (you)</span>}</strong>
            <b className="powers__points">{points}<span className="briefing__sr"> points</span></b>
            {move && sign ? (
              <button
                type="button" className={`powers__sign${sign.bad ? ' is-bad' : ''}${move.main ? '' : ' is-quiet'}`} aria-expanded={open} aria-controls={open ? `${id}${faction}` : undefined}
                aria-label={`More about ${name}`} onClick={() => setOpened(opened === faction ? null : faction)}
              >
                <Icon name={sign.icon} size={18} />
              </button>
            ) : <span className="powers__sign is-none" />}
            {move && open && <p id={`${id}${faction}`} className="powers__told">{move.text}.{move.more > 0 && <em> And {move.more} more.</em>}</p>}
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

/** What else happened, the most important first. The log has it all. */
export const Also = ({ items, onShowBattle }: { items: Item[]; onShowBattle(battle: BattleReport): void }) => (
  <ul className="cards">
    {items.map(({ id, card, note }) => (card ? <Card key={id} card={card} onShowBattle={onShowBattle} /> : (
      <li key={id} className="cards__note"><Icon name={note.icon} size={16} /><span>{note.title}{note.text && <em>{note.text}</em>}</span></li>
    )))}
  </ul>
);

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
