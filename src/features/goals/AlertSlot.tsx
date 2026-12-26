import { useEffect, useRef, useState } from 'react';
import { dispatch, reopenCrisis } from '../../app/store';
import { playSound } from '../../audio/eventSounds';
import { describeCost } from '../../game/commands/effects';
import type { ActionCost } from '../../game/rules';
import { factionColor } from '../../ui/factionVisuals';
import { Icon } from '../../ui/Icon';
import type { IconName } from '../../ui/Icon';
import type { AlertKind, HudAlert } from './alerts';
import { openOffer } from './openOffer';
import './alerts.css';

interface AlertSlotProps {
  /** From alertsFor: the most urgent first. */
  alerts: HudAlert[];
  /** Folds the list again when a new turn begins. */
  turn: number;
  /** Something worse is on the screen, so this one says what it has to say without flashing. */
  quiet?: boolean;
  onShowZone(zoneId: string): void;
  onOpenOffers(): void;
}

const LOOKS: Record<AlertKind, { icon: IconName; label: string }> = {
  vote: { icon: 'flag', label: 'Vote' },
  attack: { icon: 'threat', label: 'Attack' },
  watch: { icon: 'threat', label: 'Forces in reach' },
  crisis: { icon: 'clock', label: 'Crisis' },
  offer: { icon: 'opportunity', label: 'Offer' },
  contest: { icon: 'contest', label: 'Contested zone' },
};

const priceOf = (cost: ActionCost): string => [`${cost.ap} AP`, describeCost(cost)].filter(Boolean).join(', ');

interface VoteButtonsProps {
  alert: HudAlert;
  /** The rest of the story is open. */
  asked: boolean;
  onAsk(): void;
  onShowZone(zoneId: string): void;
}

const VoteButtons: React.FC<VoteButtonsProps> = ({ alert, asked, onAsk, onShowZone }) => {
  const { ok, why, cost } = alert.vote!;
  const zoneId = alert.zoneId!;
  return (
    <div className="alert__buttons">
      <button type="button" className="alert__ask" aria-expanded={asked} aria-label={asked ? 'Say less' : 'What does this mean?'} onClick={onAsk}>
        <Icon name={asked ? 'chevronUp' : 'help'} size={18} />
      </button>
      <button type="button" className="alert__quiet" title={`Show ${alert.title} on the map`} onClick={() => onShowZone(zoneId)}>
        <Icon name="locate" size={18} /><span className="alert__sr">Show</span>
      </button>
      <button type="button" disabled={!ok} onClick={() => dispatch({ type: 'answer_campaign', zoneId })}>
        Answer<small>{why ?? priceOf(cost)}</small>
      </button>
    </div>
  );
};

/** What the others behind the first line are, in a few words. */
const othersOf = ({ kind, others = [] }: HudAlert): string => {
  const n = others.length;
  switch (kind) {
    case 'vote': return `${n} more ${n === 1 ? 'zone' : 'zones'}`;
    case 'attack': return `${n} more under threat`;
    case 'offer': return `${n} more ${n === 1 ? 'offer ends' : 'offers end'}`;
    default: return `${n} more like it`;
  }
};

type Fold = 'why' | 'others' | 'rest';

/** One place for everything urgent: the first in full, what is like it behind one word, and the rest behind another. */
export const AlertSlot: React.FC<AlertSlotProps> = ({ alerts, turn, quiet = false, onShowZone, onOpenOffers }) => {
  // One at a time, and closed again when a new turn begins.
  const [opened, setOpened] = useState<{ fold: Fold; turn: number } | null>(null);
  const open = opened?.turn === turn ? opened.fold : null;
  const toggle = (fold: Fold) => (): void => setOpened(open === fold ? null : { fold, turn });
  const [first, ...rest] = alerts;

  // The last turn before a vote is announced, once.
  const alarm = first?.kind === 'vote' && first.last ? `${first.id}:${turn}` : null;
  const sounded = useRef(alarm);
  useEffect(() => {
    if (alarm && sounded.current !== alarm) playSound('alert');
    sounded.current = alarm;
  }, [alarm]);

  if (!first) return null;

  const act = ({ kind, zoneId, offerId }: HudAlert): void => {
    if (kind === 'crisis') reopenCrisis();
    // A demand is answered where the offers are, on its own card.
    else if (offerId) {
      onOpenOffers();
      openOffer(offerId);
    } else onShowZone(zoneId!);
  };
  const verb = ({ kind, offerId }: HudAlert): string => (kind === 'offer' ? 'View' : kind === 'crisis' || offerId ? 'Answer' : 'Show');
  const { others = [], more } = first;
  const listed = open === 'others' ? others : open === 'rest' ? rest.flatMap(alert => [alert, ...(alert.others ?? [])]) : [];

  return (
    <section className={`alerts${quiet ? ' is-quiet' : ''}`} aria-label="Alerts">
      <div
        key={first.id} role={first.last ? 'alert' : undefined}
        className={`alert is-${first.kind}${first.last ? ' is-last' : ''}`}
        style={first.vote && { '--rival': factionColor(first.vote.by) } as React.CSSProperties}
      >
        <Icon name={LOOKS[first.kind].icon} size={18} />
        <p>
          <span className="alert__sr">{LOOKS[first.kind].label}. </span>
          <strong>{first.title}</strong>
          <small>{first.text}</small>
        </p>
        {open === 'why' && <p className="alert__why">{more}</p>}
        {first.vote ? <VoteButtons alert={first} asked={open === 'why'} onAsk={toggle('why')} onShowZone={onShowZone} />
          : <button type="button" data-guide={first.kind === 'crisis' ? 'crisis' : undefined} onClick={() => act(first)}>{verb(first)}</button>}
      </div>
      {(others.length > 0 || rest.length > 0) && (
        <div className="alerts__folds">
          {others.length > 0 && (
            <button type="button" className={`alerts__count is-${first.kind}`} aria-expanded={open === 'others'} onClick={toggle('others')}>
              {othersOf(first)}<Icon name={open === 'others' ? 'chevronUp' : 'chevronDown'} size={16} />
            </button>
          )}
          {rest.length > 0 && (
            <button type="button" className="alerts__count" aria-expanded={open === 'rest'} onClick={toggle('rest')}>
              {others.length === 0 && (
                <span className="alerts__kinds" aria-hidden="true">
                  {rest.map(({ id, kind }) => <i key={id} className={`is-${kind}`}><Icon name={LOOKS[kind].icon} size={14} /></i>)}
                </span>
              )}
              {`${rest.length} more ${rest.length === 1 ? 'alert' : 'alerts'}`}
              <Icon name={open === 'rest' ? 'chevronUp' : 'chevronDown'} size={16} />
            </button>
          )}
        </div>
      )}
      {listed.length > 0 && (
        <ul className="alerts__more">
          {listed.map(alert => (
            <li key={alert.id}>
              <button
                type="button" className={`is-${alert.kind}`} onClick={() => act(alert)}
                data-guide={alert.kind === 'crisis' ? 'crisis' : undefined}
              >
                <Icon name={LOOKS[alert.kind].icon} size={16} />
                <span><span className="alert__sr">{LOOKS[alert.kind].label}. </span><strong>{alert.title}</strong><small>{alert.text}</small></span>
                <Icon name="chevronRight" size={16} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};
