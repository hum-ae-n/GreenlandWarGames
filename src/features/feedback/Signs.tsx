// A price or an effect as a picture and a number: read at a glance, and the same everywhere.
import type { ActionCost } from '../../game/rules';
import type { FactionId } from '../../types/game';
import { Icon } from '../../ui/Icon';
import type { IconName } from '../../ui/Icon';
import { Emblem } from '../acts/Emblem';
import './More.css';

const ICONS: Record<string, IconName> = {
  influence: 'influence', economy: 'economy', legitimacy: 'legitimacy', readiness: 'military', icebreakers: 'icebreaker', garrison: 'shield',
  support: 'flag', points: 'trophy', tension: 'threat', treaty: 'handshake', treaties: 'handshake', oil: 'oil', gas: 'gas', minerals: 'minerals', shipping: 'anchor',
  zone: 'flag', achievement: 'trophy', unit: 'military', fighting: 'swords', ice: 'ice', closed: 'lock', launch: 'space',
};

export interface SignProps {
  /** "+6", "-15%", "60%". */
  value: string;
  /** What it is, in a word: "influence". Said aloud, and drawn where there is a picture for it. */
  what: string;
  good?: boolean;
  /** Whose it is, when it is not the player's own: tension with Norway. */
  with?: FactionId;
  name?: string;
}

export const Sign: React.FC<SignProps> = ({ value, what, good, with: other, name }) => {
  const icon = ICONS[what];
  return (
    <span className={`sign${good === undefined ? '' : good ? ' is-good' : ' is-bad'}`}>
      {icon && <Icon name={icon} size={15} />}
      {other && <Emblem faction={other} size={16} />}
      {value}
      {icon ? <span className="sign__sr"> {what}{name && ` with ${name}`}</span> : ` ${what}`}
    </span>
  );
};

/** What an order costs. */
export const Price: React.FC<{ cost: ActionCost }> = ({ cost }) => {
  const { ap, ip, eo, legitimacy } = cost;
  return (
    <span className="signs price">
      {ap > 0 && <span className="sign price__ap"><Icon name="actions" size={15} />{ap}<span className="sign__sr"> {ap === 1 ? 'action' : 'actions'}</span></span>}
      {!!ip && <Sign value={String(ip)} what="influence" />}
      {!!eo && <Sign value={String(eo)} what="economy" />}
      {!!legitimacy && <Sign value={String(legitimacy)} what="legitimacy" />}
      {!ap && !ip && !eo && !legitimacy && <span className="sign">Free</span>}
    </span>
  );
};

/** "+6 legitimacy" as a picture and a number. Anything it does not know stays in words. */
export const effectOf = (text: string): { value: string; what: string } | null => {
  const [, value, what] = /^([+\-−]?[\d.]+%?) ([a-z]+)$/i.exec(text) ?? [];
  return value && ICONS[what] ? { value, what } : null;
};

/** One part of a price in words: "1 AP", "15 influence". */
const PartOf: React.FC<{ part: string }> = ({ part }) => {
  const [, ap] = /^(\d+) AP$/.exec(part) ?? [];
  if (ap) return <span className="sign price__ap"><Icon name="actions" size={15} />{ap}<span className="sign__sr"> {ap === '1' ? 'action' : 'actions'}</span></span>;
  const sign = effectOf(part);
  return sign ? <Sign {...sign} /> : <span className="sign">{part}</span>;
};

/** The same for a price that is already a line of text: "1 AP, 15 influence", or "45 economy or 22 influence" where there is a choice. */
export const PriceText: React.FC<{ text: string }> = ({ text }) => (
  <span className="signs price">
    {text.split(/(, (?=[+\d])| or (?=\d))/).map((part, i) => (
      i % 2 === 0 ? <PartOf key={i} part={part} /> : part.trim() === 'or' && <span key={i}> or </span>
    ))}
  </span>
);
