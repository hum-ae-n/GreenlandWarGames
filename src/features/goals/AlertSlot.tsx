import { useEffect, useRef, useState } from 'react';
import { dispatch, reopenCrisis } from '../../app/store';
import { playSound } from '../../audio/eventSounds';
import { describeCost } from '../../game/commands/effects';
import type { ActionCost } from '../../game/rules';
import { factionColor } from '../../ui/factionVisuals';
import { Icon } from '../../ui/Icon';
import type { IconName } from '../../ui/Icon';
import type { AlertKind, HudAlert } from './alerts';
import './alerts.css';

interface AlertSlotProps {
  /** From alertsFor: the most urgent first. */
  alerts: HudAlert[];
  /** Folds the list again when a new turn begins. */
  turn: number;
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

const VoteButtons: React.FC<{ alert: HudAlert; onShowZone(zoneId: string): void }> = ({ alert, onShowZone }) => {
  const { ok, reason, cost } = alert.vote!;
  const zoneId = alert.zoneId!;
  return (
    <div className="alert__buttons">
      <button type="button" className="alert__quiet" onClick={() => onShowZone(zoneId)}>Show</button>
      <button type="button" disabled={!ok} title={reason} onClick={() => dispatch({ type: 'answer_campaign', zoneId })}>
        Answer<small>{priceOf(cost)}</small>
      </button>
    </div>
  );
};

/** One place for everything urgent: the first in full, the others behind a count. */
export const AlertSlot: React.FC<AlertSlotProps> = ({ alerts, turn, onShowZone, onOpenOffers }) => {
  const [openOn, setOpenOn] = useState(0);
  const open = openOn === turn;
  const [first, ...rest] = alerts;

  // The last turn before a vote is announced, once.
  const alarm = first?.kind === 'vote' && first.last ? `${first.id}:${turn}` : null;
  const sounded = useRef(alarm);
  useEffect(() => {
    if (alarm && sounded.current !== alarm) playSound('alert');
    sounded.current = alarm;
  }, [alarm]);

  if (!first) return null;

  const act = ({ kind, zoneId }: HudAlert): void => {
    if (kind === 'crisis') reopenCrisis();
    else if (kind === 'offer') onOpenOffers();
    else onShowZone(zoneId!);
  };
  const verb = ({ kind }: HudAlert): string => (kind === 'crisis' ? 'Answer' : kind === 'offer' ? 'View' : 'Show');

  return (
    <section className="alerts" aria-label="Alerts">
      <div
        key={first.id} role={first.last ? 'alert' : undefined}
        className={`alert is-${first.kind}${first.last ? ' is-last' : ''}`}
        style={first.vote && { '--rival': factionColor(first.vote.by) } as React.CSSProperties}
      >
        <Icon name={LOOKS[first.kind].icon} size={18} />
        <p>
          <span className="alert__sr">{LOOKS[first.kind].label}. </span>
          <strong title={first.title}>{first.title}</strong>
          <small>{first.text}{first.vote && !first.vote.ok && ` ${first.vote.reason}`}</small>
        </p>
        {first.vote ? <VoteButtons alert={first} onShowZone={onShowZone} />
          : <button type="button" data-guide={first.kind === 'crisis' ? 'crisis' : undefined} onClick={() => act(first)}>{verb(first)}</button>}
      </div>
      {rest.length > 0 && (
        <button type="button" className="alerts__count" aria-expanded={open} onClick={() => setOpenOn(open ? 0 : turn)}>
          <span className="alerts__kinds" aria-hidden="true">
            {[...new Set(rest.map(a => a.kind))].map(kind => <i key={kind} className={`is-${kind}`}><Icon name={LOOKS[kind].icon} size={14} /></i>)}
          </span>
          {open ? 'Fewer alerts' : `${rest.length} more ${rest.length === 1 ? 'alert' : 'alerts'}`}
          <Icon name={open ? 'chevronUp' : 'chevronDown'} size={16} />
        </button>
      )}
      {open && rest.length > 0 && (
        <ul className="alerts__more">
          {rest.map(alert => (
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
