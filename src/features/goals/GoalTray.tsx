import { useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { playSound } from '../../audio/eventSounds';
import type { GameEvt } from '../../game/events';
import { trayGoals } from '../../game/goals';
import type { GoalTask, TrayGoal } from '../../game/goals';
import type { GameSession } from '../../game/session';
import { FACTIONS } from '../../data/factions';
import type { Resources } from '../../types/game';
import { factionColor } from '../../ui/factionVisuals';
import { Icon } from '../../ui/Icon';
import type { IconName } from '../../ui/Icon';
import { Burst, CountUp } from '../juice';
import { AlertSlot } from './AlertSlot';
import { alertsFor } from './alerts';
import type { HudAlert } from './alerts';
import { isNewWarning } from './firstSeen';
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

export type GoalPlace = 'actions' | 'tech' | 'economy';

const PLACES: Partial<Record<GoalTask['kind'], GoalPlace>> = {
  offer: 'actions', fund: 'actions', finish: 'actions', treaty: 'actions', treaties: 'actions', calm: 'actions', port: 'actions',
  research: 'tech', learn: 'tech', deal: 'economy',
};

const placeFor = (goal: TrayGoal): GoalPlace | undefined => goal.place ?? PLACES[goal.task.kind];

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

const Goal: React.FC<{ goal: TrayGoal; turn: number; old: boolean; places: boolean; onPick: (() => void) | null }> = ({ goal, turn, old, places, onPick }) => {
  const { span, title, text, have, need, status, reason, next, insteadOf } = goal;
  const danger = goal.task.kind === 'survive';
  // A warning that says the same as last turn is one line until it is asked for.
  const [openOn, setOpenOn] = useState(0);
  const folded = danger && old && openOn !== turn;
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
          <span className="gt-time">{status === 'done' ? 'Done' : status === 'missed' ? 'Out of reach now' : timeOf(goal, turn)}</span>
          {need > 1 && status === 'open' && <b>{have} of {need}</b>}
          {status !== 'missed' && <Reward goal={goal} />}
        </span>
        <strong title={title}>{title}</strong>
        {need > 1 && (
          <span className="gt-bar" aria-hidden="true"><i style={{ transform: `scaleX(${Math.min(1, have / need)})` }} /></span>
        )}
        <span className="gt-text">
          {status === 'done' ? (goal.reward ? 'The reward comes when you end the turn.' : 'Well done. The reward went with the first goal.') : status === 'missed' ? `${reason ?? ''} ${next ?? ''}`.trim() : text}
        </span>
      </span>
      {(folded || onPick) && <Icon name={folded ? 'chevronDown' : places ? 'chevronRight' : 'locate'} size={16} />}
    </>
  );
  const className = `gt-goal gt-goal--${span}${status === 'done' ? ' is-done' : status === 'missed' ? ' is-missed' : danger ? ' is-danger' : ''}${folded ? ' is-folded' : danger && old ? ' is-opened' : ''}`;
  return (
    <li>
      {insteadOf && (
        <p className="gt-lost" role="status">
          <Icon name="close" size={14} />
          <span><b>{insteadOf.title}</b> is out of reach. {insteadOf.reason}{status === 'open' && ' Try this instead, without a reward:'}</span>
        </p>
      )}
      {folded
        ? <button type="button" className={className} onClick={() => setOpenOn(turn)} aria-expanded="false" title={text}>{body}</button>
        : onPick
        ? <button type="button" className={className} onClick={onPick} title={span === 'match' ? 'See the race' : places ? 'Open the place where you do it' : 'Show it on the map'}>{body}</button>
        : <div className={className}>{body}</div>}
    </li>
  );
};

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

/**
 * How far the rewards have been told. It lives outside the tray, because a phone takes the tray off the screen
 * while the turn plays, and it would otherwise come back thinking that it had seen everything.
 */
const heard = { match: '', turn: 0 };

/** Plays when the turn that paid a goal is over and the tray is in view again. */
const usePaid = ({ game }: GameSession, hold: boolean): { paid: Milestone[]; run: number } => {
  // A match that has just been opened tells no old news.
  const match = `${game.playerFaction}:${game.rng?.seed ?? 0}`;
  const seen = useRef(heard.match === match && heard.turn <= game.turn ? heard.turn : game.turn);
  useEffect(() => { Object.assign(heard, { match, turn: seen.current }); }, [match]);
  const [shown, setShown] = useState<{ paid: Milestone[]; run: number }>({ paid: [], run: 0 });
  useEffect(() => {
    if (hold || game.turn <= seen.current) return;
    const from = seen.current;
    seen.current = game.turn;
    heard.turn = game.turn;
    const paid = (game.log ?? []).filter((e): e is Milestone => e.kind === 'milestone' && e.turn >= from);
    if (paid.length === 0) return;
    playSound('achievement');
    setShown(last => ({ paid, run: last.run + 1 }));
  }, [game, hold]);
  useEffect(() => {
    if (shown.paid.length === 0) return;
    const timer = window.setTimeout(() => setShown(last => ({ ...last, paid: [] })), REWARD_MS);
    return () => window.clearTimeout(timer);
  }, [shown]);
  return shown;
};

/** In one line on a phone: who is winning which zone comes first, because the end may be cut off. */
const headline = (game: GameSession['game'], { vote, zoneId, title }: HudAlert): string =>
  (vote && zoneId ? `${FACTIONS[vote.by].shortName} ${vote.support}% in ${game.zones[zoneId].name}` : title);

/** Three goals, always: one for this turn, one for the next few, one for the match. */
export const GoalTray: React.FC<GoalTrayProps> = ({ session, compact = false, hold = false, onShowZone, onOpenRace, onOpenPlace }) => {
  const { game } = session;
  const goals = useMemo(() => trayGoals(session), [session]);
  const { paid, run } = usePaid(session, hold);
  const [open, setOpen] = useState(false);
  const alerts = useMemo(() => (compact ? alertsFor(session, goals[0], goals[1]) : []), [compact, session, goals]);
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

  const pick = (goal: TrayGoal): (() => void) | null => {
    const { span, zoneId } = goal;
    const place = onOpenPlace && placeFor(goal);
    if (span !== 'match' && !place && !zoneId) return null;
    return () => {
      setOpen(false);
      if (span === 'match') onOpenRace();
      else if (place) onOpenPlace(place);
      else onShowZone(zoneId!);
    };
  };
  const total = gains(paid.reduce<Partial<Resources>>((sum, { data: { delta } }) => ({
    influencePoints: (sum.influencePoints ?? 0) + (delta?.influencePoints ?? 0),
    economicOutput: (sum.economicOutput ?? 0) + (delta?.economicOutput ?? 0),
  }), {}));
  const reward = (
    <div className={`gt-paid${paid.length > 0 ? ' is-on' : ''}`} role="status" key="paid">
      {paid.length > 0 && (
        <>
          <Icon name="trophy" size={20} />
          <div>
            <small>{paid.length === 1 ? 'Goal reached' : `${paid.length} goals reached`}</small>
            {paid.map(p => <strong key={p.data.goalId} title={nameOfGoal(p.title)}>{nameOfGoal(p.title)}</strong>)}
            <span className="gt-gains">
              {total.map(({ key, value, label }) => (
                <span key={key} className="gt-gain">+<Counting value={value} /> {label}</span>
              ))}
            </span>
          </div>
        </>
      )}
      <Burst run={run} tone="gold" size="medium" />
    </div>
  );
  const list = (
    <ul className="gt-list">
      {goals.map(goal => <Goal key={goal.task.kind === 'survive' ? 'survive' : goal.id} goal={goal} turn={game.turn} old={!compact && !isNewWarning(game, goal)} places={goal.span === 'match' || !!(onOpenPlace && placeFor(goal))} onPick={pick(goal)} />)}
    </ul>
  );
  const style = { '--you': factionColor(game.playerFaction) } as CSSProperties;

  if (!compact) return (
    <section ref={root} className="gt" aria-label="Your goals" data-guide="goals" style={style}>
      <h2><Icon name="objectives" size={16} />Your goals</h2>
      {reward}
      {list}
    </section>
  );

  // The first that still needs doing. What this turn decides goes before it, and says what is lost.
  const next = goals.find(g => g.status === 'open') ?? goals[2];
  const alarm = alerts[0]?.last && (next.task.kind !== 'survive' || alerts[0].kind === 'vote') ? alerts[0] : null;
  const danger = alarm ? ['vote', 'attack', 'crisis'].includes(alarm.kind) : next.task.kind === 'survive';
  return (
    <section ref={root} className={`gt gt--compact${open ? ' is-open' : ''}${danger ? ' is-danger' : ''}`} aria-label="Your goals" data-guide="goals" style={style}>
      <button type="button" className="gt-strip" onClick={() => setOpen(!open)} aria-expanded={open}>
        <Icon name={danger ? 'warning' : alarm ? 'clock' : ICONS[next.span]} size={18} />
        <span><small>{open ? 'Your goals' : alarm ? (alarm.vote ? 'Votes when this turn ends' : alarm.text) : timeOf(next, game.turn)}</small>{!open && <strong>{alarm ? headline(game, alarm) : next.title}</strong>}</span>
        {alerts.length > 0
          ? <span className={`gt-alerts${alerts[0].last ? ' is-last' : ''}`} title={`${alerts.length} ${alerts.length === 1 ? 'alert' : 'alerts'}`}><Icon name="warning" size={14} />{alerts.length}<span className="gt-sr"> alerts</span></span>
          : <span className="gt-ticks" aria-hidden="true">{goals.slice(0, 2).map(g => <i key={g.id} className={g.status === 'done' ? 'on' : ''} />)}</span>}
        <Icon name={open ? 'chevronUp' : 'chevronDown'} size={18} />
      </button>
      {reward}
      {open && (
        <div className="gt-drop">
          <AlertSlot alerts={alerts} turn={game.turn} onShowZone={zoneId => { setOpen(false); onShowZone(zoneId); }} onOpenOffers={() => { setOpen(false); onOpenPlace?.('actions'); }} />
          {list}
        </div>
      )}
    </section>
  );
};
