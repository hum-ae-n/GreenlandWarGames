// The offers on the table: one card each, one button per answer, everything it costs and does in plain sight.
// The file is fetched with the first order: OpportunityCards.tsx shows it once there is something to show.
import { useState } from 'react';
import type { CSSProperties } from 'react';
import { ZONES } from '../../data/zones';
import { previewCommand } from '../../game/commands';
import type { Opportunity } from '../../game/opportunities';
import { openOffers, turnsLeft } from '../../game/opportunities';
import { activePlans } from '../../game/threats';
import type { GameCommand, GameSession, PanelProps } from '../../game/session';
import { factionColor } from '../../ui/factionVisuals';
import { Icon } from '../../ui/Icon';
import type { IconName } from '../../ui/Icon';
import { Emblem } from '../acts/Emblem';
import { More } from '../feedback/More';
import { punch } from '../feedback/punch';
import { Price } from '../feedback/Signs';
import { isSpent } from '../zone/OrderBits';
import { CounterCard } from './CounterCard';
import { Fold } from './Fold';
import { StandoffStrip, UltimatumCard } from './UltimatumCard';
import './OfferDesk.css';

interface Result {
  turn: number;
  title: string;
  text: string;
  tone: 'good' | 'bad' | 'plain';
}

/** Chapters of a story, one step each: told, open, still to come. */
const Chapters: React.FC<{ offer: Opportunity; small?: boolean }> = ({ offer: { story }, small = false }) => (story ? (
  <span className="offer-chapter">
    <span className="offer-steps" aria-hidden="true">
      {Array.from({ length: story.chapters }, (_, i) => <i key={i} className={i + 1 < story.chapter ? 'is-told' : i + 1 === story.chapter ? 'is-open' : ''} />)}
    </span>
    {small ? <span className="sign__sr">{story.name}, chapter {story.chapter} of {story.chapters}</span> : <>{story.name}, chapter {story.chapter} of {story.chapters}</>}
  </span>
) : null);

const iconFor = (offer: Opportunity): IconName =>
  (offer.kind === 'story' ? 'log' : offer.kind === 'treaty' ? 'handshake' : offer.kind === 'deal' ? 'coins' : offer.kind === 'pact' ? 'swords' : 'opportunity');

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
  const story = punch(offer.text, 15);
  return (
    <article
      className={`offer-card ${left <= 1 ? 'offer-card-last' : ''}`} aria-labelledby={titleId} tabIndex={-1}
      style={{ '--offer-accent': accent } as CSSProperties}
    >
      <header className="offer-head">
        <span className="offer-badge" aria-hidden="true"><Icon name={iconFor(offer)} size={20} /></span>
        <h3 id={titleId}>{offer.title}</h3>
        <span className="offer-clock">{left <= 1 ? 'Last turn' : `${left} turns left`}</span>
      </header>
      <Chapters offer={offer} />
      <p className="offer-text">{story.front}</p>
      {story.rest && <More about={offer.title}><p className="offer-text">{story.rest}</p></More>}
      <div className="offer-options">
        {offer.options.map(option => {
          const command: GameCommand = { type: 'take_opportunity', opportunityId: offer.id, optionId: option.id };
          const check = previewCommand(session, command);
          return (
            <button
              key={option.id} type="button" className="offer-option" data-option={option.id} disabled={!check.ok}
              onClick={() => onTake(command)}
            >
              <span className="offer-option-label">{option.label}</span>
              <span className="offer-option-cost"><Price cost={option.cost} /></span>
              <span className="offer-option-detail">{option.detail}</span>
              {!check.ok && !isSpent(game, check.reason) && <span className="offer-option-reason"><Icon name="lock" size={14} />{check.reason}</span>}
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

export const OfferDesk: React.FC<PanelProps & { onShowZone?: (zoneId: string) => void }> = ({
  session, dispatch, onShowZone,
}) => {
  const [result, setResult] = useState<Result | null>(null);
  const { game } = session;
  // An army at the gate comes first and is never folded away.
  const all = game.outcome ? [] : openOffers(game);
  const ultimatum = all.find(o => o.kind === 'ultimatum');
  // A rival at the player's goal comes next, and is never folded away either.
  const counters = all.filter(o => o.kind === 'counter');
  // Of the rest the one that closes first comes first, and is open on its last turn, unless something above wants to be read.
  const offers = all.filter(o => o !== ultimatum && o.kind !== 'counter').sort((a, b) => a.expiresTurn - b.expiresTurn);
  const refused = !game.outcome && activePlans(game).some(p => p.answered === 'refused' && p.turn === game.turn);
  const shown = result && result.turn === game.turn ? result : null;
  if (all.length === 0 && !shown && !refused) return null;

  const take = (command: GameCommand): void => {
    const answer = dispatch(command);
    const evt = answer.events.find(e => e.kind === 'opportunity');
    const text = evt?.text ?? answer.reason ?? '';
    setResult({
      turn: game.turn,
      title: evt?.title ?? 'That did not go through',
      text,
      tone: !answer.ok || /gamble backfires|not bluffing/i.test(text) ? 'bad' : /gamble pays off|it was a bluff/i.test(text) ? 'good' : 'plain',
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
      {(ultimatum || refused) && (
        <>
          {ultimatum && <UltimatumCard session={session} offer={ultimatum} onTake={take} onShowZone={onShowZone} />}
          {refused && <StandoffStrip session={session} onShowZone={onShowZone} />}
        </>
      )}
      {counters.map(offer => <CounterCard key={offer.id} session={session} offer={offer} onTake={take} onShowZone={onShowZone} />)}
      {offers.map(offer => {
        const left = turnsLeft(game, offer);
        const last = left <= 1;
        const open = offer.options.filter(o => previewCommand(session, { type: 'take_opportunity', opportunityId: offer.id, optionId: o.id }).ok).length;
        return (
          <Fold
            key={`${offer.id}|${last}`} offer={offer.id} icon={iconFor(offer)} title={offer.title} urgent={last}
            accent={offer.partner ? factionColor(offer.partner) : undefined} badge={<><Icon name="clock" size={14} />{left}<span className="sign__sr"> {left === 1 ? 'turn' : 'turns'} left</span></>}
            mark={(offer.kind === 'treaty' || offer.kind === 'deal') && offer.partner ? <Emblem faction={offer.partner} size={24} /> : undefined}
            note={open === 0 ? <><Icon name="lock" size={13} /> No answer you can pay</> : offer.story ? <Chapters offer={offer} small /> : offer.options.map((o, i) => <i key={o.id} className={i < open ? 'offer-dot is-open' : 'offer-dot'} />)}
          >
            <OfferCard session={session} offer={offer} onTake={take} onShowZone={onShowZone} />
          </Fold>
        );
      })}
    </section>
  );
};
