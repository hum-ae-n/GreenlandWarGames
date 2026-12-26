// A rival at the player's goal: who it is, what happens without an answer, and the two answers side by side.
import { useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { ZONES } from '../../data/zones';
import { previewCommand } from '../../game/commands';
import { counterOf } from '../../game/countermoves';
import type { Opportunity } from '../../game/opportunities';
import { turnsLeft } from '../../game/opportunities';
import type { GameCommand, GameSession } from '../../game/session';
import { factionColor } from '../../ui/factionVisuals';
import { Icon } from '../../ui/Icon';
import { Emblem } from '../acts/Emblem';
import { MoreButton } from '../feedback/More';
import { Price } from '../feedback/Signs';
import { threatText } from './threatText';
import './CounterCard.css';

/** The numbers of a sentence, set so that they are read first. */
const withNumbers = (text: string): ReactNode[] =>
  text.split(/([+-]?\d+(?:%| of \d+)?)/).map((part, i) => (i % 2 ? <b key={i}>{part}</b> : part));

export const CounterCard: React.FC<{
  session: GameSession;
  offer: Opportunity;
  onTake: (command: GameCommand) => void;
  onShowZone?: (zoneId: string) => void;
}> = ({ session, offer, onTake, onShowZone }) => {
  const { game } = session;
  const [open, setOpen] = useState(false);
  const move = counterOf(game);
  const mine = move?.offerId === offer.id ? move : null;
  const by = mine?.by ?? offer.partner;
  const left = turnsLeft(game, offer);
  const threat = mine?.threat ?? offer.silence?.text;
  const titleId = `counter-${offer.id}`;
  return (
    <article
      className="counter-card" data-offer={offer.id} aria-labelledby={titleId} tabIndex={-1}
      style={by ? { '--counter-accent': factionColor(by) } as CSSProperties : undefined}
    >
      <header className="counter-head">
        {by ? <Emblem faction={by} size={36} /> : <Icon name="warning" size={28} />}
        <div>
          <p className="counter-stamp">Against your goal <span className="counter-clock"><Icon name="clock" size={13} />{left}<span className="sign__sr"> {left === 1 ? 'turn' : 'turns'} left</span></span></p>
          <h3 id={titleId}>{offer.title}</h3>
        </div>
      </header>
      {threat && (
        <p className="counter-threat">
          <Icon name="clock" size={18} />
          <span><span className="sign__sr">If you do nothing: </span>{withNumbers(threatText(threat))}</span>
        </p>
      )}
      <div className="counter-answers">
        {offer.options.map(option => {
          const command: GameCommand = { type: 'take_opportunity', opportunityId: offer.id, optionId: option.id };
          const check = previewCommand(session, command);
          return (
            <button key={option.id} type="button" className="offer-option counter-answer" data-option={option.id} disabled={!check.ok} onClick={() => onTake(command)}>
              <span className="offer-option-label">{option.label}</span>
              <span className="offer-option-cost"><Price cost={check.cost} /></span>
              {open && <span className="offer-option-detail">{option.detail}</span>}
              {!check.ok && <span className="offer-option-reason"><Icon name="lock" size={14} />{check.reason}</span>}
            </button>
          );
        })}
      </div>
      <MoreButton about={offer.title} open={open} onToggle={() => setOpen(!open)} className="counter-more" />
      {open && <p className="counter-text">{offer.text}</p>}
      {offer.zoneId && onShowZone && (
        <button type="button" className="offer-show" onClick={() => onShowZone(offer.zoneId!)}>
          <Icon name="locate" size={18} />Show {ZONES[offer.zoneId]?.name ?? 'the zone'} on the map
        </button>
      )}
    </article>
  );
};
