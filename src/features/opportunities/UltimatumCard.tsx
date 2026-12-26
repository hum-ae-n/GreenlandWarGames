// An ultimatum: who sent it, what it wants, how likely it means it, and three answers with everything they cost.
import { useState } from 'react';
import type { CSSProperties } from 'react';
import { ZONES } from '../../data/zones';
import { previewCommand } from '../../game/commands';
import { describeEffects } from '../../game/commands/offerEffects';
import type { Opportunity } from '../../game/opportunities';
import type { GameCommand, GameSession } from '../../game/session';
import type { AttackPlan } from '../../game/threats';
import { activePlans } from '../../game/threats';
import { demandWords, threatNumbers } from '../../game/ultimatum';
import { factionColor } from '../../ui/factionVisuals';
import { Icon } from '../../ui/Icon';
import type { IconName } from '../../ui/Icon';
import { Emblem } from '../acts/Emblem';
import { MoreButton } from '../feedback/More';
import { Price } from '../feedback/Signs';
import './UltimatumCard.css';

const ANSWER_ICONS: Record<string, IconName> = { pay: 'coins', refuse: 'shield', call: 'eye' };

const upper = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

/** What may happen tonight, as shares of one whole. Whoever reads it has nothing to add up. */
const Outcomes: React.FC<{ session: GameSession; plan: AttackPlan; words: boolean }> = ({ session, plan, words }) => {
  const { odds, win, bluff, off } = threatNumbers(session.game, plan);
  const talk = Math.min(bluff, 100 - odds);
  const shares = [
    { id: 'bluff', label: 'It is only a bluff', value: talk },
    { id: 'home', label: off ? 'It thinks better of it' : 'It means it, and stays at home', value: 100 - odds - talk },
    { id: 'comes', label: 'It comes', value: odds },
  ].filter(({ value }) => value > 0);
  return (
    <>
      <div className="ult-outcomes">
        {words && <p>When this turn ends</p>}
        <div className="ult-bar" aria-hidden="true">
          {shares.map(({ id, value }) => <i key={id} className={`is-${id}`} style={{ flexGrow: value }}>{value >= 14 && `${value}%`}</i>)}
        </div>
        <ul>
          {shares.map(({ id, label, value }) => <li key={id} className={`is-${id}`}><i aria-hidden="true" />{label}<b>{value}%</b></li>)}
        </ul>
      </div>
      {off ? <p className="ult-off"><Icon name="check" size={16} />As things stand it stays at home. {off}</p>
        : words && <p className="ult-win"><Icon name="swords" size={16} /><span>If it comes: <b>{win}%</b> that it takes the zone, <b>{100 - win}%</b> that it goes home wet.</span></p>}
    </>
  );
};

const ShowZone: React.FC<{ zoneId: string; onShowZone?: (zoneId: string) => void }> = ({ zoneId, onShowZone }) => (onShowZone ? (
  <button type="button" className="offer-show" onClick={() => onShowZone(zoneId)}>
    <Icon name="locate" size={18} />Show {ZONES[zoneId]?.name ?? 'the zone'} on the map
  </button>
) : null);

export const UltimatumCard: React.FC<{
  session: GameSession;
  offer: Opportunity;
  onTake: (command: GameCommand) => void;
  onShowZone?: (zoneId: string) => void;
}> = ({ session, offer, onTake, onShowZone }) => {
  const { game } = session;
  const [open, setOpen] = useState(false);
  const plan = activePlans(game).find(p => p.offerId === offer.id);
  if (!plan?.demand) return null;
  const titleId = `ultimatum-${offer.id}`;
  return (
    <article className="ult-card" data-offer={offer.id} tabIndex={-1} aria-labelledby={titleId} style={{ '--ult-accent': factionColor(plan.by) } as CSSProperties}>
      <header className="ult-head">
        <Emblem faction={plan.by} size={40} />
        <div>
          <p className="ult-stamp">Ultimatum</p>
          <h3 id={titleId}>{game.factions[plan.by].shortName} over {game.zones[plan.zoneId].name}</h3>
        </div>
        <span className="ult-clock"><Icon name="clock" size={14} />1<span className="sign__sr">: ends with this turn</span></span>
      </header>
      <p className="ult-demand"><span>It wants</span> <strong>{demandWords(game, plan.demand)}</strong></p>
      {open && <p className="ult-letter">{offer.text}</p>}
      <Outcomes session={session} plan={plan} words={open} />
      <div className="ult-answers">
        {offer.options.map(option => {
          const command: GameCommand = { type: 'take_opportunity', opportunityId: offer.id, optionId: option.id };
          const check = previewCommand(session, command);
          return (
            <button key={option.id} type="button" data-option={option.id} className={`ult-answer ult-answer-${option.id}`} disabled={!check.ok} onClick={() => onTake(command)}>
              <Icon name={ANSWER_ICONS[option.id] ?? 'check'} size={20} />
              <span className="ult-answer-name">{option.label}</span>
              <span className="ult-answer-cost"><Price cost={option.cost} /></span>
              {/* Worked out now, so that a stronger garrison shows here at once. */}
              {open && <span className="ult-answer-detail">{upper(describeEffects(game, option.effects))}.</span>}
              {!check.ok && <span className="ult-answer-detail ult-answer-reason"><Icon name="lock" size={14} />{check.reason}</span>}
            </button>
          );
        })}
      </div>
      <MoreButton about="this ultimatum" open={open} onToggle={() => setOpen(!open)} className="ult-more" />
      {open && <p className="ult-other">A stronger garrison, more units there or calmer relations can stop it too. The bar shows it at once.</p>}
      <ShowZone zoneId={plan.zoneId} onShowZone={onShowZone} />
    </article>
  );
};

/** After a no: what is still coming, with numbers that follow every order. */
export const StandoffStrip: React.FC<{ session: GameSession; onShowZone?: (zoneId: string) => void }> = ({ session, onShowZone }) => {
  const { game } = session;
  const plan = activePlans(game).find(p => p.answered === 'refused' && p.turn === game.turn);
  if (!plan || game.outcome) return null;
  return (
    <section className="ult-card ult-strip" style={{ '--ult-accent': factionColor(plan.by) } as CSSProperties} aria-label="Refused ultimatum">
      <header className="ult-head">
        <Emblem faction={plan.by} size={28} />
        <div>
          <p className="ult-stamp">{plan.firm ? 'Not a bluff' : 'Refused'}</p>
          <h3>{game.factions[plan.by].shortName} over {game.zones[plan.zoneId].name}</h3>
        </div>
      </header>
      <Outcomes session={session} plan={plan} words={false} />
      <ShowZone zoneId={plan.zoneId} onShowZone={onShowZone} />
    </section>
  );
};
