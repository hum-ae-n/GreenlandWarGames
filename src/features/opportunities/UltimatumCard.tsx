// An ultimatum: who sent it, what it wants, how likely it means it, and three answers with everything they cost.
import type { CSSProperties } from 'react';
import { ZONES } from '../../data/zones';
import { previewCommand } from '../../game/commands';
import { describeEffects } from '../../game/commands/offerEffects';
import { describeCost } from '../../game/commands/effects';
import type { Opportunity } from '../../game/opportunities';
import type { GameCommand, GameSession } from '../../game/session';
import type { AttackPlan } from '../../game/threats';
import { activePlans } from '../../game/threats';
import { demandWords, threatNumbers } from '../../game/ultimatum';
import { factionColor } from '../../ui/factionVisuals';
import { Icon } from '../../ui/Icon';
import type { IconName } from '../../ui/Icon';
import { Emblem } from '../acts/Emblem';
import './UltimatumCard.css';

const ANSWER_ICONS: Record<string, IconName> = { pay: 'coins', refuse: 'shield', call: 'eye' };

const upper = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

/** One likelihood as a bar with its number. The number is what is read aloud. */
const Meter: React.FC<{ label: string; value: number; tone: 'bad' | 'warn' }> = ({ label, value, tone }) => (
  <div className={`ult-meter ult-meter-${tone}`}>
    <span>{label}</span><strong>{value}%</strong>
    <i aria-hidden="true"><b style={{ width: `${value}%` }} /></i>
  </div>
);

const Meters: React.FC<{ session: GameSession; plan: AttackPlan }> = ({ session, plan }) => {
  const { odds, win, off } = threatNumbers(session.game, plan);
  return (
    <>
      <div className="ult-meters">
        <Meter label="It attacks" value={odds} tone="bad" />
        {!off && <Meter label="And wins" value={win} tone="warn" />}
      </div>
      {off && <p className="ult-off"><Icon name="check" size={16} />As things stand it stays at home. {off}</p>}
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
  const plan = activePlans(game).find(p => p.offerId === offer.id);
  if (!plan?.demand) return null;
  const titleId = `ultimatum-${offer.id}`;
  return (
    <article className="ult-card" aria-labelledby={titleId} style={{ '--ult-accent': factionColor(plan.by) } as CSSProperties}>
      <header className="ult-head">
        <Emblem faction={plan.by} size={40} />
        <div>
          <p className="ult-stamp">Ultimatum</p>
          <h3 id={titleId}>{game.factions[plan.by].shortName} over {game.zones[plan.zoneId].name}</h3>
        </div>
        <span className="ult-clock">Ends with this turn</span>
      </header>
      <p className="ult-demand"><span>It wants</span> <strong>{demandWords(game, plan.demand)}</strong></p>
      <p className="ult-letter">{offer.text}</p>
      <Meters session={session} plan={plan} />
      <div className="ult-answers">
        {offer.options.map(option => {
          const command: GameCommand = { type: 'take_opportunity', opportunityId: offer.id, optionId: option.id };
          const check = previewCommand(session, command);
          return (
            <button key={option.id} type="button" className={`ult-answer ult-answer-${option.id}`} disabled={!check.ok} onClick={() => onTake(command)}>
              <Icon name={ANSWER_ICONS[option.id] ?? 'check'} size={20} />
              <span className="ult-answer-name">{option.label}</span>
              <span className="ult-answer-cost">{describeCost(option.cost) || 'Free'}</span>
              {/* Worked out now, so that a stronger garrison shows here at once. */}
              <span className="ult-answer-detail">{upper(describeEffects(game, option.effects))}.</span>
              {!check.ok && <span className="ult-answer-detail ult-answer-reason"><Icon name="lock" size={14} />{check.reason}</span>}
            </button>
          );
        })}
      </div>
      <p className="ult-other">A stronger garrison, more units there or calmer relations can stop it too. The bars show it at once.</p>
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
      <Meters session={session} plan={plan} />
      <ShowZone zoneId={plan.zoneId} onShowZone={onShowZone} />
    </section>
  );
};
