// The offers on the table: one card each, one button per answer, everything it costs and does in plain sight.
import { useState } from 'react';
import type { CSSProperties } from 'react';
import { ZONES } from '../../data/zones';
import { previewCommand } from '../../game/commands';
import { describeCost } from '../../game/commands/effects';
import type { Opportunity } from '../../game/opportunities';
import { openOpportunities, turnsLeft } from '../../game/opportunities';
import type { ActionCost } from '../../game/rules';
import type { GameCommand, GameSession, PanelProps } from '../../game/session';
import { factionColor } from '../../ui/factionVisuals';
import { Icon } from '../../ui/Icon';
import { Fold } from './Fold';
import './OpportunityCards.css';

interface Result {
  turn: number;
  title: string;
  text: string;
  tone: 'good' | 'bad' | 'plain';
}

const priceOf = (cost: ActionCost): string =>
  [`${cost.ap} ${cost.ap === 1 ? 'action point' : 'action points'}`, describeCost(cost)].filter(Boolean).join(', ');

interface CardProps {
  session: GameSession;
  offer: Opportunity;
  onTake: (command: GameCommand) => void;
  onShowZone?: (zoneId: string) => void;
}

const OfferCard: React.FC<CardProps> = ({ session, offer, onTake, onShowZone }) => {
  const { game } = session;
  const left = turnsLeft(game, offer);
  const accent = offer.partner ? factionColor(offer.partner) : 'var(--accent)';
  const titleId = `offer-${offer.id}`;
  return (
    <article
      className={`offer-card ${left <= 1 ? 'offer-card-last' : ''}`} aria-labelledby={titleId}
      style={{ '--offer-accent': accent } as CSSProperties}
    >
      <header className="offer-head">
        <span className="offer-badge" aria-hidden="true"><Icon name="opportunity" size={20} /></span>
        <h3 id={titleId}>{offer.title}</h3>
        <span className="offer-clock">{left <= 1 ? 'Last turn' : `${left} turns left`}</span>
      </header>
      <p className="offer-text">{offer.text}</p>
      <div className="offer-options">
        {offer.options.map(option => {
          const command: GameCommand = { type: 'take_opportunity', opportunityId: offer.id, optionId: option.id };
          const check = previewCommand(session, command);
          return (
            <button
              key={option.id} type="button" className="offer-option" disabled={!check.ok}
              onClick={() => onTake(command)}
            >
              <span className="offer-option-label">{option.label}</span>
              <span className="offer-option-cost">{priceOf(option.cost)}</span>
              <span className="offer-option-detail">{option.detail}</span>
              {!check.ok && <span className="offer-option-reason"><Icon name="lock" size={14} />{check.reason}</span>}
            </button>
          );
        })}
      </div>
      {offer.zoneId && onShowZone && (
        <button type="button" className="offer-show" onClick={() => onShowZone(offer.zoneId!)}>
          <Icon name="locate" size={18} />Show {ZONES[offer.zoneId]?.name ?? 'the zone'} on the map
        </button>
      )}
    </article>
  );
};

export const OpportunityCards: React.FC<PanelProps & { onShowZone?: (zoneId: string) => void }> = ({
  session, dispatch, onShowZone,
}) => {
  const [result, setResult] = useState<Result | null>(null);
  const { game } = session;
  // The one that closes first comes first, and is open on its last turn.
  const offers = game.outcome ? [] : openOpportunities(game).sort((a, b) => a.expiresTurn - b.expiresTurn);
  const shown = result && result.turn === game.turn ? result : null;
  if (offers.length === 0 && !shown) return null;

  const take = (command: GameCommand): void => {
    const answer = dispatch(command);
    const evt = answer.events.find(e => e.kind === 'opportunity');
    const text = evt?.text ?? answer.reason ?? '';
    setResult({
      turn: game.turn,
      title: evt?.title ?? 'That did not go through',
      text,
      tone: !answer.ok || /gamble backfires/i.test(text) ? 'bad' : /gamble pays off/i.test(text) ? 'good' : 'plain',
    });
  };

  return (
    <section className="offers" data-guide="offers" aria-label="Offers">
      <div className="offers-result-slot" aria-live="polite">
        {shown && (
          <div className={`offers-result offers-result-${shown.tone}`} key={shown.title}>
            <Icon name={shown.tone === 'bad' ? 'warning' : 'check'} size={20} />
            <p><strong>{shown.title}</strong> {shown.text}</p>
            <button type="button" onClick={() => setResult(null)} aria-label="Dismiss"><Icon name="close" size={18} /></button>
          </div>
        )}
      </div>
      {offers.map((offer, i) => {
        const left = turnsLeft(game, offer);
        const last = left <= 1;
        const open = offer.options.filter(o => previewCommand(session, { type: 'take_opportunity', opportunityId: offer.id, optionId: o.id }).ok).length;
        return (
          <Fold
            key={`${offer.id}|${last}`} icon="opportunity" title={offer.title} urgent={last} open={last && i === 0}
            accent={offer.partner ? factionColor(offer.partner) : undefined} badge={last ? 'Last turn' : `${left} turns`}
            note={open === 0 ? 'No answer you can pay' : `${open} of ${offer.options.length} open`}
          >
            <OfferCard session={session} offer={offer} onTake={take} onShowZone={onShowZone} />
          </Fold>
        );
      })}
    </section>
  );
};
