import { useEffect, useRef, useState } from 'react';
import type { FC } from 'react';
import { dispatch, getAppState } from '../../app/store';
import { playSound } from '../../audio/eventSounds';
import { givesAtOnce } from '../../game/nextStep';
import type { NextStep, StepOrder } from '../../game/nextStep';
import { Icon } from '../../ui/Icon';
import { Burst } from '../juice';
import { progressOf, whenOf } from './firstSeen';
import { leadTo } from './leadTo';
import { remarkOf, shortPrice, verbOf } from './stepWords';
import './goals.css';
import './step.css';

export interface StepOpeners {
  onShowZone(zoneId: string): void;
  onOpen(panel: NonNullable<StepOrder['panel']>): void;
}

/** Gives the order, or leads to where it is given. True when it was given. */
const follow = (order: StepOrder, { onShowZone, onOpen }: StepOpeners): boolean => {
  if (givesAtOnce(order)) return dispatch(order.command!).ok;
  if (order.zoneId) onShowZone(order.zoneId);
  else {
    onOpen(order.panel ?? 'objectives');
    const { session } = getAppState();
    if (session && order.command) leadTo(session.game, order.command);
  }
  return false;
};

/** The one order of this turn, with its price and what it adds. One press gives it, or opens the place where it is decided. */
export const StepButton: FC<{ step: NextStep; turn: number } & StepOpeners> = ({ step, turn, ...openers }) => {
  const [given, setGiven] = useState(0);
  const { order } = step;
  if (!order) return null;
  const { ok, label, gain, price, reason } = order;
  const verb = verbOf(order);
  return (
    <div className={`gt-next${ok ? '' : ' is-waiting'}`}>
      <button
        type="button" className="gt-next__btn" onClick={() => { if (follow(order, openers)) setGiven(n => n + 1); }}
        title={ok ? `${verb === 'Do it' ? 'Gives the order at once' : 'Opens the place where it is decided'}: ${label}. ${price}` : reason}
      >
        {/* A new order slides in where the last one was. */}
        <span className="gt-next__copy" key={label + ok}>
          <strong>{label}</strong>
          <small className="gt-next__gain">{ok ? gain : reason}</small>
          {ok && <small className="gt-next__price">{shortPrice(price ?? '')}</small>}
        </span>
        <span className="gt-next__verb" aria-hidden="true">
          {ok && verb}<Icon name={!ok ? 'clock' : verb === 'Do it' ? 'check' : verb === 'Show' ? 'locate' : 'chevronRight'} size={16} />
          <Burst run={given} tone="good" size="small" />
        </span>
      </button>
      <p className="gt-next__remark">{remarkOf(step, turn)}</p>
    </div>
  );
};

/** What the player plays for: the goal, the step, how far it is and what it pays. */
export const StepHead: FC<{ step: NextStep; onOpenRace(): void }> = ({ step, onOpenRace }) => {
  const { goal, name, title, have, need, pays, at, declared } = step;
  const [up, setUp] = useState(0);
  const before = useRef({ goal, have, step: at?.step ?? 0 });
  useEffect(() => {
    const last = before.current;
    before.current = { goal, have, step: at?.step ?? 0 };
    if (last.goal !== goal || !(have > last.have || (at?.step ?? 0) > last.step)) return;
    setUp(n => n + 1);
    playSound('tick');
  }, [goal, have, at?.step]);
  return (
    <button type="button" className="gt-goal gt-goal--match gt-step" onClick={onOpenRace} title={`${name}: ${title}. See the race`}>
      <span className="gt-icon"><Icon name="crown" size={20} /><Burst run={up} tone="gold" size="small" /></span>
      <span className="gt-copy">
        <span className="gt-when">
          <span className="gt-time">{name}</span>
          {!declared && <em className="gt-step__open">not declared</em>}
        </span>
        <strong>{title}</strong>
        <span className="gt-step__track">
          <span className="gt-bar" aria-hidden="true"><i style={{ transform: `scaleX(${need > 0 ? Math.min(1, Math.max(0, have / need)) : 1})` }} /></span>
          <b key={up} className={up ? 'is-up' : undefined}>{progressOf(step)}</b>
        </span>
        {at && <span className="gt-step__at">Step {at.step} of {at.of}{have >= need && at.step < at.of && ', paid tonight'}<span className="gt-reward">{pays}</span></span>}
      </span>
      <Icon name="chevronRight" size={16} />
    </button>
  );
};

/** On a phone, beside the closed strip: the same press, with the price on it. When it has to wait, the strip opens and says why. */
export const StepGo: FC<{ step: NextStep; onWhy(): void } & StepOpeners> = ({ step, onWhy, ...openers }) => {
  const { order } = step;
  if (!order) return null;
  const { ok, label, price, gain, reason } = order;
  return (
    <button
      type="button" className={`gt-go${ok ? '' : ' is-waiting'}`} onClick={() => (ok ? follow(order, openers) : onWhy())}
      aria-label={ok ? `${verbOf(order)}: ${label}. ${price}. ${gain}` : `${label}: ${reason}`}
    >
      <strong>{verbOf(order)}</strong>
      <small>{ok ? shortPrice(price ?? '') : whenOf(order)}</small>
    </button>
  );
};

/** The whole step for a page with room, such as the Objectives panel. */
export const StepCard: FC<{ step: NextStep; turn: number; onOpenRace(): void } & StepOpeners> = ({ step, turn, onOpenRace, ...openers }) => (
  <div className="gt gt-lead">
    <StepHead step={step} onOpenRace={onOpenRace} />
    <StepButton step={step} turn={turn} {...openers} />
  </div>
);
