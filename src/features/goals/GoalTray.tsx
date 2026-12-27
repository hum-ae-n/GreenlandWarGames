import { Suspense, lazy, useEffect, useId, useMemo, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { dispatch, openPanel } from '../../app/store';
import { playSound } from '../../audio/eventSounds';
import type { GameEvt } from '../../game/events';
import { AMBITIONS } from '../../game/ambitions';
import { trayGoals } from '../../game/goals';
import type { TrayGoal } from '../../game/goals';
import { finishLinesOf } from '../../game/finishLine';
import { RULES } from '../../game/rules';
import type { GameSession } from '../../game/session';
import { FACTIONS } from '../../data/factions';
import type { Resources } from '../../types/game';
import { factionColor } from '../../ui/factionVisuals';
import { Icon } from '../../ui/Icon';
import type { IconName } from '../../ui/Icon';
import type { FinishBannerProps } from '../finish';
import { Burst, CountUp } from '../juice';
import { MoreButton } from '../feedback/More';
import { wordsIn } from '../feedback/punch';
import { AlertSlot } from './AlertSlot';
import { alertsFor, stripAlert } from './alerts';
import type { HudAlert } from './alerts';
import { CHOICE_TITLE, ChoiceRow, choiceIsOpen } from './Choice';
import { hintOf, isNewWarning, progressOf, targetOf, whenOf } from './firstSeen';
import type { GoalPlace, GoalTarget } from './firstSeen';
import { sayOnce } from './once';
import { openOffer } from './openOffer';
import { STEP_AHEAD, useStep } from './step';
import './goals.css';

interface GoalTrayProps {
  session: GameSession;
  /** One line that opens on a tap, for phones. It floats over the top of the map. */
  compact?: boolean;
  /** True while something covers the tray. The reward for a goal waits until it can be seen. */
  hold?: boolean;
  onShowZone(zoneId: string): void;
  onOpenRace(): void;
  /** Goals carried out in a panel open it. Without this they are only text, unless they have a zone. */
  onOpenPlace?(place: GoalPlace): void;
}

export type { GoalPlace };

// The countdown comes long after the first turn, like the line to win by (step.ts).
const importBanner = () => import('../finish/FinishBanner');
const FinishBanner = lazy(() => importBanner().then(m => ({ default: m.FinishBanner })));

type Milestone = GameEvt<'milestone'>;

const REWARD_MS = 5200;

const SPAN_NAMES: Record<TrayGoal['span'], string> = { turn: 'This turn', soon: 'Soon', match: 'This match' };
const ICONS: Record<TrayGoal['span'], IconName> = { turn: 'objectives', soon: 'flag', match: 'crown' };
const RESOURCES: Partial<Record<keyof Resources, { icon: IconName; label: string }>> = {
  influencePoints: { icon: 'influence', label: 'influence' },
  economicOutput: { icon: 'economy', label: 'economy' },
};

const timeOf = ({ span, dueTurn, task }: TrayGoal, turn: number): string => {
  if (task.kind === 'survive') return 'In danger';
  if (span === 'match' || dueTurn === undefined) return SPAN_NAMES[span];
  const left = dueTurn - turn + 1;
  return left <= 1 ? 'This turn' : `${left} turns left`;
};

const gains = (delta: Partial<Resources> | undefined): { key: keyof Resources; value: number; icon: IconName; label: string }[] =>
  (Object.keys(delta ?? {}) as (keyof Resources)[]).flatMap(key => {
    const look = RESOURCES[key];
    const value = delta?.[key] ?? 0;
    return look && value > 0 ? [{ key, value, ...look }] : [];
  });

const Reward: React.FC<{ goal: TrayGoal }> = ({ goal }) => (
  <>
    {gains(goal.reward).map(({ key, value, icon, label }) => (
      <span key={key} className="gt-reward" title={`Reward: ${value} ${label}`}>
        <Icon name={icon} size={14} />+{value}
        <span className="gt-sr"> {label} as a reward</span>
      </span>
    ))}
  </>
);

/** "Goal reached: claim Svalbard" is the line for the log. The card says the first half on its own. */
const nameOfGoal = (title: string): string => {
  const goal = title.replace(/^Goal reached: /, '');
  return goal.charAt(0).toUpperCase() + goal.slice(1);
};

/** A reward is counted out from nothing, so that the player sees it arrive. */
const Counting: React.FC<{ value: number }> = ({ value }) => {
  const [shown, setShown] = useState(0);
  useEffect(() => setShown(value), [value]);
  return <CountUp value={shown} durationMs={900} silent />;
};

/** What a goal paid, in the place of the goal it belongs to. */
const Paid: React.FC<{ paid: Milestone[] }> = ({ paid }) => {
  const [run, setRun] = useState(0);
  // Sparks fly on a change, not on the first picture.
  useEffect(() => setRun(1), []);
  const total = gains(paid.reduce<Partial<Resources>>((sum, { data: { delta } }) => ({
    influencePoints: (sum.influencePoints ?? 0) + (delta?.influencePoints ?? 0),
    economicOutput: (sum.economicOutput ?? 0) + (delta?.economicOutput ?? 0),
  }), {}));
  return (
    <div className="gt-paid is-on" aria-hidden="true">
      <Icon name="trophy" size={20} />
      <div>
        <small>
          {paid.length === 1 ? 'Goal reached' : `${paid.length} goals reached`}
          <span className="gt-gains">
            {total.map(({ key, value, label }) => <span key={key} className="gt-gain">+<Counting value={value} /> {label}</span>)}
          </span>
        </small>
        {paid.map(p => <strong key={p.data.goalId}>{nameOfGoal(p.title)}</strong>)}
      </div>
      <Burst run={run} tone="gold" size="medium" />
    </div>
  );
};

interface GoalProps {
  goal: TrayGoal;
  turn: number;
  /** A warning that says the same as last turn. */
  old: boolean;
  /** Where a press leads. */
  target: GoalTarget | null;
  /** Goals of the last turn that have just been paid. They lie over this one for a moment. */
  paid: Milestone[];
  onPick: (() => void) | null;
  /** One line, while something else is the first thing to read. */
  line?: boolean;
}

/** What there is to say about a goal besides its title. */
const storyOf = ({ status, reward, reason, next, text, insteadOf }: TrayGoal): string => {
  if (status === 'done') return reward ? 'The reward comes when you end the turn.' : 'Well done. The reward went with the first goal.';
  if (status === 'missed') return `${reason ?? ''} ${next ?? ''}`.trim();
  return insteadOf ? `${insteadOf.reason} This one instead, without a reward. ${text}` : text;
};

/** A deed, how far it is and what it pays. A press leads there, and "More" says why. */
const Goal: React.FC<GoalProps> = ({ goal, turn, old, target, paid, onPick, line = false }) => {
  const { span, title, have, need, status, insteadOf } = goal;
  const danger = goal.task.kind === 'survive';
  // Opened for this turn. The next one starts with short lines again.
  const [openOn, setOpenOn] = useState(0);
  const open = openOn === turn;
  const id = useId();
  const lined = (line && !danger) || (danger && old);
  const [done, setDone] = useState(0);
  const before = useRef({ id: goal.id, status });
  useEffect(() => {
    const last = before.current;
    before.current = { id: goal.id, status };
    if (last.id !== goal.id || last.status === status || status !== 'done') return;
    setDone(n => n + 1);
    playSound('tick');
  }, [goal.id, status]);

  const body = (
    <>
      <span className="gt-icon">
        <Icon name={status === 'done' ? 'check' : status === 'missed' ? 'close' : danger ? 'warning' : ICONS[span]} size={18} />
        <Burst run={done} tone="good" size="small" />
      </span>
      <span className="gt-copy">
        <span className="gt-when">
          <span className="gt-time">{status === 'done' ? 'Done' : status === 'missed' ? 'Out of reach' : timeOf(goal, turn)}</span>
          {need > 1 && status === 'open' && <b>{have} of {need}</b>}
          {status !== 'missed' && <Reward goal={goal} />}
        </span>
        <strong>{title}</strong>
        {need > 1 && (
          <span className="gt-bar" aria-hidden="true"><i style={{ transform: `scaleX(${Math.min(1, have / need)})` }} /></span>
        )}
      </span>
      {onPick && <Icon name={target?.open === 'zone' ? 'locate' : 'chevronRight'} size={16} />}
    </>
  );
  const className = `gt-goal gt-goal--${span}${status === 'done' ? ' is-done' : status === 'missed' ? ' is-missed' : danger ? ' is-danger' : ''}${lined && !danger ? ' is-line' : ''}${lined ? ' is-folded' : ''}`;
  return (
    <li className={paid.length > 0 ? 'is-paid' : undefined}>
      {paid.length > 0 && <Paid paid={paid} />}
      <div className="gt-entry">
        {onPick && target
          ? <button type="button" className={className} onClick={onPick} title={hintOf(target)}>{body}</button>
          : <div className={className}>{body}</div>}
        <MoreButton about={title} open={open} onToggle={() => setOpenOn(open ? 0 : turn)} controls={id} small />
        {open && (
          <div id={id} className="gt-text">
            {insteadOf && <p><b>{insteadOf.title}</b> is out of reach.</p>}
            <p>{storyOf(goal)}</p>
          </div>
        )}
      </div>
    </li>
  );
};

/**
 * How far the rewards have been told. It lives outside the tray, because a phone takes the tray off the screen
 * while the turn plays, and it would otherwise come back thinking that it had seen everything.
 */
const heard = { match: '', turn: 0 };
const NONE_PAID: Milestone[] = [];

/** Plays when the turn that paid a goal is over and the tray is in view again. */
const usePaid = ({ game }: GameSession, hold: boolean): Milestone[] => {
  // A match that has just been opened tells no old news.
  const match = `${game.playerFaction}:${game.rng?.seed ?? 0}`;
  const seen = useRef(heard.match === match && heard.turn <= game.turn ? heard.turn : game.turn);
  useEffect(() => { Object.assign(heard, { match, turn: seen.current }); }, [match]);
  const [shown, setShown] = useState(NONE_PAID);
  useEffect(() => {
    if (hold || game.turn <= seen.current) return;
    const from = seen.current;
    seen.current = game.turn;
    heard.turn = game.turn;
    const paid = (game.log ?? []).filter((e): e is Milestone => e.kind === 'milestone' && e.turn >= from);
    if (paid.length === 0) return;
    playSound('achievement');
    setShown(paid);
  }, [game, hold]);
  useEffect(() => {
    if (shown.length === 0) return;
    const timer = window.setTimeout(() => setShown(NONE_PAID), REWARD_MS);
    return () => window.clearTimeout(timer);
  }, [shown]);
  return shown;
};

/** By now the player has seen every kind of goal, and only the first keeps its place. The others are a number. */
const FOLD_FROM = 4;

/** The closed strip says this much and no more. */
const STRIP_WORDS = 8;

/** Two lines for the strip: what it is about goes first when both do not fit. */
const strip = (small: string, strong: string): { small: string; strong: string } => {
  // "Answer the campaign in Kara Sea" and "Score in the contest for Kara Sea" have a short way of saying it.
  const brief = wordsIn(strong) <= STRIP_WORDS ? strong
    : strong.replace(/^(\w+) (?:the|in the) \w+ (?:in|for) /, '$1: ').replace(/^Sign what (.+) ha(?:s|ve) put on your desk$/, 'Sign the treaty from $1').replace(/ about your .+$/, ' about your contract');
  return { small: wordsIn(`${small} ${brief}`) <= STRIP_WORDS ? small : '', strong: brief };
};

/** In one line on a phone: who is winning which zone comes first, because the end may be cut off. */
const headline = (game: GameSession['game'], { vote, zoneId, title }: HudAlert): string =>
  (vote && zoneId ? `${FACTIONS[vote.by].shortName} ${vote.support}% in ${game.zones[zoneId].name}` : title);

/** Three goals, always: one for this turn, one for the next few, one for the match. */
export const GoalTray: React.FC<GoalTrayProps> = ({ session, compact = false, hold = false, onShowZone, onOpenRace, onOpenPlace }) => {
  const { game } = session;
  const goals = useMemo(() => trayGoals(session), [session]);
  const paid = usePaid(session, hold);
  // Whoever is about to win early matters more than the plan for the evening.
  const near = finishLinesOf(session).length > 0;
  const { kit, step } = useStep(session);
  const ahead = game.turn >= STEP_AHEAD;
  useEffect(() => {
    // Only a head start: if this fails, the real request reports the problem.
    if (ahead) importBanner().catch(() => undefined);
  }, [ahead]);
  const [open, setOpen] = useState(false);
  /** The turn on which the other goals were unfolded. The next one begins with one again. */
  const [allOn, setAllOn] = useState(0);
  // `kit` as well: the line decides which offers still need an alert, and a match that is opened late starts without it.
  const alerts = useMemo(() => alertsFor(session, goals[0], goals[1], kit?.nextStepOf(session)?.order), [session, goals, kit]);
  const root = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!compact || !open) return;
    const away = (event: Event): void => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    const escape = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', away);
      document.removeEventListener('keydown', escape);
    };
  }, [compact, open]);

  if (game.outcome) return null;

  const openFor: FinishBannerProps['onOpen'] = panel => {
    setOpen(false);
    if (panel === 'actions') onOpenPlace?.('actions');
    else openPanel(panel);
  };
  const pick = (target: GoalTarget | null, { task }: TrayGoal): (() => void) | null => target && (() => {
    setOpen(false);
    if (target.open === 'race') onOpenRace();
    else if (target.open === 'zone') onShowZone(target.zoneId);
    else {
      onOpenPlace?.(target.place);
      // The goal names one offer of several.
      if (task.kind === 'offer') openOffer(task.offerId);
    }
  });
  // Opened in the middle of a match, before the file of the line is here: the goal already stands where the line will be.
  const coming = !kit && !near && game.turn >= AMBITIONS.fromTurn;
  /** The question what to win by. While it is open it has the place of the line, and no order stands under it. */
  const choosing = choiceIsOpen(session);
  const lined = choosing || !!step || coming || near;
  /** The last two evenings: what they decide stands over everything else. */
  const night = game.turn > RULES.maxTurns - 2;
  const shown = choosing ? goals.filter(goal => goal.span !== 'match') : goals;
  // An order that the alert at the top asks for is not repeated by the line, and what the line asks for not by a goal.
  const { lineWaits, byAlert, byLine, goals: own } = sayOnce(shown, choosing ? null : step, alerts);
  // Under a countdown the goal of the player is one folded line, so that nobody takes it for lost.
  const rest = lined && !near ? own.filter(goal => goal.span !== 'match') : own;
  /** Each reward lies over the goal of its own kind. */
  const paidFor = ({ span }: TrayGoal, i: number): Milestone[] =>
    paid.length === 0 || compact ? NONE_PAID : paid.filter(p => p.data.span === span || (i === 0 && !rest.some(g => g.span === p.data.span) && !(lined && p.data.span === 'match')));
  const told = (
    <p className="gt-sr" role="status" key="told">
      {paid.map(p => `Goal reached: ${nameOfGoal(p.title)}. ${p.text}`).join(' ')}
    </p>
  );
  const last = goals[2];
  const openers = { onShowZone: (zoneId: string) => { setOpen(false); onShowZone(zoneId); }, onOpen: openFor };
  const choose = (): void => {
    setOpen(false);
    if (onOpenPlace) onOpenPlace('ambition');
    else openPanel('ambition');
  };
  /** The goal for the match, in the first place, until the file of the line is here. */
  const plain = (): JSX.Element => {
    const target = targetOf(last, !!onOpenPlace);
    return <Goal key="lead" goal={last} turn={game.turn} old={false} target={target} paid={paidFor(last, 2)} onPick={pick(target, last)} />;
  };
  const also = (goal: TrayGoal | null, text: string): JSX.Element | false => !!goal?.reward && (
    <p className="gt-also"><span className="gt-sr">{text}</span><Icon name="objectives" size={14} /><Reward goal={goal} /></p>
  );
  const leadPaid = paidFor(last, rest.length > 0 ? 2 : 0);
  const button = kit && step && (
    <kit.StepButton
      session={session} step={step} waits={lineWaits} {...openers}
      extra={lineWaits ? also(byAlert, 'Also your goal for today:') : also(byLine, 'Your other goal, too:')}
    />
  );
  const lead = choosing ? <li key="choice" className="gt-lead"><ChoiceRow onChoose={choose} /></li> : !kit || !step ? coming && plain() : (
    <li key="lead" className={`gt-lead${leadPaid.length > 0 ? ' is-paid' : ''}`}>
      {leadPaid.length > 0 && <Paid paid={leadPaid} />}
      <kit.StepHead step={step} onOpenRace={() => { setOpen(false); onOpenRace(); }} />
      {button}
    </li>
  );
  // One goal at a time. Danger is never folded away, and neither is a goal that has just paid.
  const fold = !compact && game.turn >= FOLD_FROM && paid.length === 0;
  const front = (goal: TrayGoal, i: number): boolean => goal.task.kind === 'survive' || (i === 0 && !lead && !near);
  const waiting = fold ? rest.filter((goal, i) => !front(goal, i)).length : 0;
  const unfolded = !fold || allOn === game.turn;
  const list = (
    <ul className="gt-list">
      {night && kit && <li><kit.LastNight session={session} onShowZone={openers.onShowZone} /></li>}
      {lead}
      {!lineWaits && byAlert?.reward && <li>{also(byAlert, "The vote above is today's goal:")}</li>}
      {rest.map((goal, i) => {
        if (!unfolded && !front(goal, i)) return null;
        const target = targetOf(goal, !!onOpenPlace);
        return (
          <Goal
            key={goal.task.kind === 'survive' ? 'survive' : goal.id} line={lined} goal={goal} turn={game.turn} old={!compact && !isNewWarning(game, goal)}
            target={target} paid={paidFor(goal, i)} onPick={pick(target, goal)}
          />
        );
      })}
      {waiting > 0 && (
        <li>
          <button type="button" className="gt-others" aria-expanded={unfolded} onClick={() => setAllOn(unfolded ? 0 : game.turn)}>
            {unfolded ? 'Fewer goals' : `${waiting} more ${waiting === 1 ? 'goal' : 'goals'}`}<Icon name={unfolded ? 'chevronUp' : 'chevronDown'} size={16} />
          </button>
        </li>
      )}
    </ul>
  );
  const banner = (small: boolean): JSX.Element | false => near && (
    <div className="gt-finish">
      <Suspense fallback={null}><FinishBanner session={session} compact={small} dispatch={dispatch} {...openers} /></Suspense>
    </div>
  );
  const style = { '--you': factionColor(game.playerFaction) } as CSSProperties;

  if (!compact) return (
    <section ref={root} className="gt" aria-label="Your goals" data-guide="goals" style={style}>
      <h2><Icon name="objectives" size={16} />Your goals</h2>
      {told}
      {banner(false)}
      {list}
    </section>
  );

  // The first that still needs doing. Before it goes only what is lost tonight unless somebody does something about it.
  const next = goals.find(g => g.status === 'open') ?? goals[2];
  const urgent = stripAlert(alerts, step?.state === 'order' ? step.order : null);
  const alarm = urgent && (next.task.kind !== 'survive' || urgent.kind === 'vote') ? urgent : null;
  const danger = !!alarm || next.task.kind === 'survive';
  // The choice has the strip, unless something worse is going on. Then it has a row of its own under it, with the same button.
  const choice = choosing && !open && !alarm && !danger;
  const lost = step?.lost;
  // Danger keeps the strip. Whatever else is urgent has the badge, and the line to win by is what is read.
  const line = !open && !danger && !choosing && kit && step ? { kit, step } : null;
  const follow = line?.step.order ? { ...line, order: line.step.order } : null;
  const by = follow?.step.state === 'answer' ? follow.kit.counterOf(game)?.by : undefined;
  const rival = by && FACTIONS[by].shortName;
  // Nothing is left to order, so there is no button, and the strip says how it stands.
  const settled = line && !line.step.order ? line.kit.stripOf(line.step) : null;
  // What tonight is worth stands in the strip, over the order that is best tonight.
  const tonight = !open && !alarm && !danger && kit ? kit.lastNightOf(session)?.line : undefined;
  // Everything that is not the first thing is a number.
  const count = alerts.length + Number(near) + Number(choosing && !choice);
  const words = open ? { small: 'Your goals', strong: '' }
    : choice ? strip('', CHOICE_TITLE)
    : lost && line ? strip('', lost.title)
    : settled && step ? strip(`${step.title}: ${progressOf(step)}`, settled.text)
    : follow ? strip(rival ? `${rival} is at your goal` : progressOf(follow.step), `${follow.order.ok ? '' : `${whenOf(follow.order)}: `}${follow.order.label}`)
    : alarm ? strip(alarm.vote ? 'Votes tonight' : alarm.text, headline(game, alarm))
    : strip(timeOf(next, game.turn), next.title);
  return (
    <section ref={root} className={`gt gt--compact${open ? ' is-open' : ''}${danger && !near ? ' is-danger' : ''}${choice ? ' is-new' : ''}${settled ? (lost ? ' is-lost' : ' is-settled') : ''}`} aria-label="Your goals" data-guide="goals" style={style}>
      {/* A countdown comes before everything else, and nothing beside it raises its voice. */}
      <div className={near && !open ? 'gt-one' : undefined}>
      {!open && banner(true)}
      <div className={follow || choice ? `gt-row${follow?.step.state === 'answer' ? ' is-answer' : ''}` : undefined}>
        <button type="button" className="gt-strip" onClick={() => setOpen(!open)} aria-expanded={open} aria-label="More about your goals" aria-description={[words.small, words.strong].filter(Boolean).join(': ')}>
          <Icon name={danger ? 'warning' : alarm ? 'clock' : choice ? 'crown' : lost && line ? 'close' : settled ? settled.icon : ICONS[next.span]} size={18} />
          <span>{(tonight ?? words.small) && <small className={tonight ? 'gt-tonight' : undefined}>{tonight ?? words.small}</small>}{words.strong && <strong>{words.strong}</strong>}</span>
          {count > 0
            ? <span className={`gt-alerts${alerts[0]?.last ? ' is-last' : ''}`}><Icon name="warning" size={14} />{count}<span className="gt-sr"> {count === 1 ? 'alert' : 'alerts'}</span></span>
            : <span className="gt-ticks" aria-hidden="true">{goals.slice(0, 2).map(g => <i key={g.id} className={g.status === 'done' ? 'on' : ''} />)}</span>}
          <Icon name={open ? 'chevronUp' : 'chevronDown'} size={18} />
        </button>
        {choice && <button type="button" className="gt-choose" onClick={choose} aria-description="Three goals, one speech, no action point.">Choose</button>}
        {follow && <follow.kit.StepGo session={session} step={follow.step} {...openers} onWhy={() => setOpen(true)} />}
      </div>
      </div>
      {told}
      {paid.length > 0 && <Paid paid={paid} />}
      {open && (
        <div className="gt-drop">
          <AlertSlot alerts={alerts} turn={game.turn} onShowZone={openers.onShowZone} onOpenOffers={() => openFor('actions')} />
          {banner(false)}
          {list}
        </div>
      )}
    </section>
  );
};
