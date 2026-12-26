import { useEffect, useRef, useState } from 'react';
import type { CSSProperties, FC, ReactNode } from 'react';
import { dispatch } from '../../app/store';
import { playSound } from '../../audio/eventSounds';
import { counterOf } from '../../game/countermoves';
import { givesAtOnce } from '../../game/nextStep';
import type { NextStep, StepOrder } from '../../game/nextStep';
import { openOffers, turnsLeft } from '../../game/opportunities';
import type { GameSession } from '../../game/session';
import { factionColor } from '../../ui/factionVisuals';
import { Icon } from '../../ui/Icon';
import type { IconName } from '../../ui/Icon';
import { Emblem } from '../acts/Emblem';
import { More } from '../feedback/More';
import { PriceText } from '../feedback/Signs';
import { Burst } from '../juice';
import { threatText } from '../opportunities/threatText';
import { progressOf, whenOf } from './firstSeen';
import { leadTo } from './leadTo';
import { leadsTo, remarkFor, shortPrice, verbOf, voteFirst } from './stepWords';
import './goals.css';
import './step.css';

export interface StepOpeners {
  onShowZone(zoneId: string): void;
  onOpen(panel: NonNullable<StepOrder['panel']>): void;
}

interface StepProps extends StepOpeners {
  session: GameSession;
  step: NextStep;
}

/** Gives the order, or leads to where it is given. True when it was given. */
const follow = (session: GameSession, order: StepOrder, { onShowZone, onOpen }: StepOpeners): boolean => {
  if (givesAtOnce(order)) return dispatch(order.command!).ok;
  const place = leadsTo(order);
  if (place === 'zone') onShowZone(order.zoneId!);
  else {
    onOpen(place);
    if (order.command) leadTo(session.game, order.command);
  }
  return false;
};

/** What it costs, in pictures. An offer that will not be there tomorrow says so on the button. */
const PriceOf: FC<{ session: GameSession; order: StepOrder }> = ({ session: { game }, order: { price = '', command } }) => {
  const offer = command?.type === 'take_opportunity' ? openOffers(game).find(o => o.id === command.opportunityId) : undefined;
  return <>{price && <PriceText text={price} />}{offer && turnsLeft(game, offer) <= 1 && <span className="gt-next__last"><Icon name="clock" size={13} />Last turn</span>}</>;
};

/** One dry line, or nothing once everything has been said. */
const Remark: FC<{ session: GameSession; step: NextStep }> = ({ session, step }) => {
  const text = remarkFor(session, step);
  return text ? <p className="gt-next__remark">{text}</p> : null;
};

/** The id of the offer behind an order, for whoever checks that the press leads there. */
const opens = ({ command }: StepOrder): string | undefined => (command?.type === 'take_opportunity' ? command.opportunityId : undefined);

const ICONS: Record<string, IconName> = { 'Do it': 'check', Show: 'locate', 'Why?': 'clock' };

const titleOf = (order: StepOrder, verb: string): string | undefined =>
  (order.ok ? `${verb === 'Do it' ? 'Gives the order at once' : 'Opens the place where it is decided'}: ${order.label}. ${order.price ?? ''}` : order.reason);

/** One of the other uses for what is left of the turn. Works like the order, and is no more important than its neighbour. */
const Idea: FC<{ session: GameSession; order: StepOrder; onGive(): void } & StepOpeners> = ({ session, order, onGive, ...openers }) => {
  const verb = verbOf(order);
  return (
    <li>
      <button
        type="button" className={`gt-idea${order.ok ? '' : ' is-waiting'}`} title={order.ok ? `${titleOf(order, verb)}. ${order.gain}` : order.reason} data-opens={opens(order)}
        onClick={() => { if (follow(session, order, openers)) onGive(); }}
      >
        <span>
          <strong>{order.label}</strong>
          <small className="gt-next__gain">{order.ok ? order.gain : order.reason}</small>{' '}
          {order.ok && <small className="gt-next__price"><PriceOf session={session} order={order} /></small>}
        </span>
        <Icon name={ICONS[verb] ?? 'chevronRight'} size={16} />
      </button>
    </li>
  );
};

/** Money that will find no room tonight, and what to buy with it. The button works like an idea. */
const Brim: FC<{ session: GameSession; brim: NonNullable<NextStep['brim']>; onGive(): void } & StepOpeners> = ({ session, brim: { what, spill, order }, onGive, ...openers }) => (
  <ul className="gt-ideas gt-brim" aria-label="Before it is wasted">
    <li className="gt-brim__head"><Icon name={what} size={15} /><strong>+{spill} {what} spills tonight.</strong> Buy:</li>
    <Idea session={session} order={order} onGive={onGive} {...openers} />
  </ul>
);

/** The order of the turn is given, or the goal is held: a sentence in place of the button, and two other things to do. */
const Settled: FC<StepProps & { just: boolean }> = ({ session, step, just, ...openers }) => {
  const { state, note, ideas = [] } = step;
  const [run, setRun] = useState(0);
  // Sparks fly on a change, not on the first picture.
  useEffect(() => { if (just) setRun(n => n + 1); }, [just]);
  const safe = state === 'safe';
  // "Given for today: ..." says itself what the heading would say.
  const [, head = safe ? 'The goal is held' : 'Order given', text = note] = /^(Given for today): (.+)$/.exec(note ?? '') ?? [];
  return (
    <div className={`gt-next gt-given${safe ? ' is-safe' : ''}${just ? ' is-just' : ''}`} data-state={state}>
      <div className="gt-given__note" role="status">
        <span className="gt-given__tick" aria-hidden="true"><Icon name={safe ? 'shield' : 'check'} size={18} /><Burst run={run} tone="good" size="small" /></span>
        <strong>{head}</strong>
        {text && <More about={safe ? 'your goal' : 'this order'} small><small>{text.charAt(0).toUpperCase()}{text.slice(1)}</small></More>}
      </div>
      {step.brim && <Brim session={session} brim={step.brim} onGive={() => setRun(n => n + 1)} {...openers} />}
      {ideas.length > 0 && (
        <ul className="gt-ideas" aria-label="Other uses for this turn">
          {ideas.slice(0, 2).map(order => <Idea key={order.label} session={session} order={order} onGive={() => setRun(n => n + 1)} {...openers} />)}
        </ul>
      )}
      <Remark session={session} step={step} />
    </div>
  );
};

/** The one order of this turn, with its price and what it adds. One press gives it, or opens the place where it is decided. */
export const StepButton: FC<StepProps & {
  /** The alert above asks for the same order. It is said there, and here only what comes first. */
  waits?: boolean;
  /** What else the order pays, such as the reward of a goal. */
  extra?: ReactNode;
}> = ({ session, step, waits = false, extra, ...openers }) => {
  const { game } = session;
  const { order, state } = step;
  const [given, setGiven] = useState(0);
  const before = useRef({ state, turn: game.turn });
  const [just, setJust] = useState(false);
  useEffect(() => {
    const last = before.current;
    before.current = { state, turn: game.turn };
    if (last.state === state && last.turn === game.turn) return;
    setJust(last.turn === game.turn && (state === 'given' || state === 'safe'));
  }, [state, game.turn]);

  if (waits) return (
    <div className="gt-next gt-said">
      <p><Icon name="flag" size={16} /><span><strong>First the vote above.</strong> {voteFirst(game.turn)}</span></p>
      {extra}
    </div>
  );
  if (!order) return <Settled session={session} step={step} just={just} {...openers} />;
  const { ok, label, gain, reason } = order;
  const answer = state === 'answer';
  const counter = answer ? counterOf(game) : null;
  const verb = answer && ok ? 'Answer' : verbOf(order);
  return (
    <div
      className={`gt-next${ok ? '' : ' is-waiting'}${answer ? ' is-answer' : ''}`} data-state={state}
      style={counter ? { '--rival': factionColor(counter.by) } as CSSProperties : undefined}
    >
      <button
        type="button" className="gt-next__btn" data-opens={opens(order)} onClick={() => { if (follow(session, order, openers)) setGiven(n => n + 1); }}
        title={titleOf(order, verb)}
      >
        {/* A new order slides in where the last one was. */}
        <span className="gt-next__copy" key={label + ok}>
          {counter && <small className="gt-next__who"><Emblem faction={counter.by} size={16} />{game.factions[counter.by].shortName} is at your goal</small>}
          <strong>{label}</strong>
          {!counter && <><small className="gt-next__gain">{ok ? gain : reason}</small>{' '}</>}
          {(ok || answer) && <small className="gt-next__price">{ok ? <PriceOf session={session} order={order} /> : reason}</small>}
        </span>
        <span className="gt-next__verb" aria-hidden="true">
          {ok && verb}<Icon name={ICONS[ok ? verb : 'Why?'] ?? 'chevronRight'} size={16} />
          <Burst run={given} tone="good" size="small" />
        </span>
        {counter && <small className="gt-next__stake">{threatText(counter.threat)}</small>}
      </button>
      {extra}
      {step.brim ? <Brim session={session} brim={step.brim} onGive={() => setGiven(n => n + 1)} {...openers} /> : <Remark session={session} step={step} />}
    </div>
  );
};

/** What the player plays for: the goal, the step, how far it is and what it pays. */
export const StepHead: FC<{ step: NextStep; onOpenRace(): void }> = ({ step, onOpenRace }) => {
  const { goal, name, title, have, need, pays, at, instead, lost, state } = step;
  const [up, setUp] = useState(0);
  const before = useRef({ goal, have, step: at?.step ?? 0 });
  useEffect(() => {
    const last = before.current;
    before.current = { goal, have, step: at?.step ?? 0 };
    if (last.goal !== goal || !(have > last.have || (at?.step ?? 0) > last.step)) return;
    setUp(n => n + 1);
    playSound('tick');
  }, [goal, have, at?.step]);
  const head = (
    <button type="button" className={`gt-goal gt-goal--match gt-step${state === 'safe' ? ' is-held' : ''}`} onClick={onOpenRace} title={`${name}: ${title}. See the race`}>
      <span className="gt-icon"><Icon name="crown" size={20} /><Burst run={up} tone="gold" size="small" /></span>
      <span className="gt-copy">
        <span className="gt-when">
          <span className="gt-time">{name}</span>
          {instead && <em className="gt-step__open">Plan B</em>}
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
  // The end of a dream is said once, by its name, and under it stands what is left.
  return lost ? (
    <>
      <div className="gt-gone" role="status"><Icon name="close" size={18} /><p><strong>{lost.title}</strong><small>{lost.text}</small></p></div>
      {head}
    </>
  ) : head;
};

/** On a phone, beside the closed strip: the same press, with the price on it. When it has to wait, the strip opens and says why. */
export const StepGo: FC<StepProps & { onWhy(): void }> = ({ session, step, onWhy, ...openers }) => {
  const { order, state } = step;
  if (!order) return null;
  const { ok, label, price, gain, reason } = order;
  const answer = state === 'answer';
  const verb = answer && ok ? 'Answer' : verbOf(order);
  return (
    <button
      type="button" className={`gt-go${ok ? '' : ' is-waiting'}${answer ? ' is-answer' : ''}`} data-opens={opens(order)} onClick={() => (ok || answer ? follow(session, order, openers) : onWhy())}
      aria-label={verb} aria-description={ok ? `${label}. ${price}. ${gain}` : `${label}: ${reason}`}
    >
      <strong>{verb}</strong>
      <small>{ok ? (price && !answer ? <PriceText text={price} /> : shortPrice(price ?? '')) : whenOf(order)}</small>
    </button>
  );
};

/** The whole step for a page with room, such as the Objectives panel. */
export const StepCard: FC<StepProps & { onOpenRace(): void }> = ({ session, step, onOpenRace, ...openers }) => (
  <div className="gt gt-lead">
    <StepHead step={step} onOpenRace={onOpenRace} />
    <StepButton session={session} step={step} {...openers} />
  </div>
);
