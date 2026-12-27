import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { victoryRace } from '../../game/goals';
import type { RaceLine } from '../../game/goals';
import { RULES, ambitionOf } from '../../game/rules';
import type { AmbitionId } from '../../game/rules';
import type { GameSession } from '../../game/session';
import { endName, pointParts, progressTo } from '../../game/victory';
import type { PointSource } from '../../game/victory';
import { factionColor } from '../../ui/factionVisuals';
import { FactionIcon } from '../../components/PixelArt';
import type { FactionIconId } from '../../components/PixelArt';
import type { FactionId } from '../../types/game';
import { More } from '../feedback/More';
import { CountUp } from '../juice';
import './race.css';

/** From here on a rival is close enough to an early victory that the player should know what stops it. */
const CLOSE = 60;
const MOVE_MS = 700;

/** Shades of the power's colour, so that the bar and the words under it belong together. */
const SOURCES: Record<PointSource, { name: string; said: string; strength: string }> = {
  zones: { name: 'Zones', said: 'zones', strength: '95%' },
  standing: { name: 'Influence and legitimacy', said: 'influence and legitimacy', strength: '55%' },
  treaties: { name: 'Treaties', said: 'treaties', strength: '75%' },
  projects: { name: 'Projects', said: 'grand projects', strength: '40%' },
  landmarks: { name: 'Landmarks', said: 'landmarks', strength: '85%' },
  contests: { name: 'Contests', said: 'contested zones', strength: '65%' },
  space: { name: 'Space', said: 'satellites', strength: '30%' },
};

const isCalm = (): boolean =>
  document.documentElement.classList.contains('calm') || window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Rows glide to their new place when the order changes. */
const useGlide = (order: string): React.RefObject<HTMLOListElement> => {
  const list = useRef<HTMLOListElement>(null);
  const tops = useRef(new Map<string, number>());
  useLayoutEffect(() => {
    const rows = [...(list.current?.children ?? [])] as HTMLElement[];
    const before = tops.current;
    tops.current = new Map(rows.map(row => [row.dataset.power!, row.offsetTop]));
    if (isCalm()) return;
    rows.forEach(row => {
      const from = before.get(row.dataset.power!);
      const by = from === undefined ? 0 : from - row.offsetTop;
      if (by) row.animate([{ transform: `translateY(${by}px)` }, { transform: 'none' }], { duration: MOVE_MS, easing: 'cubic-bezier(.2,.8,.2,1)' });
    });
  }, [order]);
  return list;
};

const signed = (n: number): string => (n > 0 ? `+${n}` : String(n));

const ORDINALS = ['1st', '2nd', '3rd', '4th'];

/** Rounds the parts so that they add up to the total: what rounding leaves over goes to those that lost most by it. */
const shares = (raw: [PointSource, number][], total: number): RaceLine['parts'] => {
  const parts = raw.map(([source, n]) => ({ source, points: Math.floor(n), rest: n - Math.floor(n) }));
  let over = total - parts.reduce((sum, p) => sum + p.points, 0);
  [...parts].sort((a, b) => b.rest - a.rest).forEach(p => {
    if (over > 0) {
      p.points += 1;
      over -= 1;
    }
  });
  return parts.filter(p => p.points > 0).sort((a, b) => b.points - a.points).map(({ source, points }) => ({ source, points }));
};

export interface RaceRow extends RaceLine {
  /** Points as counted when the last turn ended: what the table beside the map shows. */
  now: number;
  place: string;
}

/** Who leads, by how much and why, told from the same rounded numbers as the bars. */
const summaryOf = (game: GameSession['game'], rows: RaceRow[]): { title: string; text: string } => {
  const [first, second] = rows;
  const leading = first.faction === game.playerFaction;
  const other = leading ? second : rows.find(row => row.faction === game.playerFaction)!;
  const gap = first.points - other.points;
  const nameOf = (row: RaceRow): string => game.factions[row.faction].shortName;
  const partOf = (row: RaceRow, source: PointSource): number => row.parts.find(p => p.source === source)?.points ?? 0;
  const [why] = (Object.keys(SOURCES) as PointSource[])
    .map(source => ({ source, own: partOf(first, source), theirs: partOf(other, source) }))
    .sort((a, b) => (b.own - b.theirs) - (a.own - a.theirs));
  return {
    title: gap === 0 ? `You and ${nameOf(leading ? other : first)} are level on points`
      : `${leading ? 'You lead' : `${nameOf(first)} leads you`} by ${gap} ${gap === 1 ? 'point' : 'points'}`,
    text: why.own > why.theirs
      ? `${leading ? 'Your' : 'Its'} ${SOURCES[why.source].said} make the difference: ${why.own} points against ${leading ? `the ${why.theirs} of ${nameOf(other)}` : `your ${why.theirs}`}.`
      : 'Nothing sets the two of you apart.',
  };
};

/**
 * The race as the turn would end if it ended now. In every row `points` is `now` plus `pending`, the parts add up to it,
 * and the places, the bars and the headline all follow it.
 */
export const raceTable = (session: GameSession): { rows: RaceRow[]; title: string; text: string } => {
  const { game } = session;
  const counted = new Map(victoryRace(session).map(line => [line.faction, line]));
  const factions = { ...game.factions };
  counted.forEach(({ faction, points, pending }) => {
    factions[faction] = { ...factions[faction], victoryPoints: points + pending };
  });
  const ahead: GameSession = { ...session, game: { ...game, factions } };
  const rows = victoryRace(ahead).map((line, i): RaceRow => {
    const { points: now, pending } = counted.get(line.faction)!;
    return {
      ...line, now, pending, place: ORDINALS[i],
      parts: shares(Object.entries(pointParts(game, line.faction)) as [PointSource, number][], line.points),
    };
  });
  return { rows, ...summaryOf(game, rows) };
};

const Lane: React.FC<{ line: RaceRow; session: GameSession; arrived: boolean }> = ({ line, session, arrived }) => {
  const { game } = session;
  const { faction, points, now, before, pending, parts, place, percent, goal, goalPercent, detail } = line;
  const me = faction === game.playerFaction;
  const name = me ? 'You' : game.factions[faction].shortName;
  const said = ambitionOf(game, faction)?.id;
  const early = useMemo(() => (goal === 'points' ? null : progressTo(session, faction, goal as AmbitionId)), [session, faction, goal]);
  const held = !!early && early.held > 0;
  const close = goal !== 'points' && (held || goalPercent >= CLOSE);
  const leadIn = said === goal
    ? (me ? (close ? 'Close to what you declared.' : 'Your declared ambition.') : close ? 'Close to what it declared.' : 'Its declared ambition.')
    : close ? 'Close to an early win.' : 'Could win early.';
  const gained = before === null ? 0 : now - before;
  const at = arrived ? percent : percent * (before === null ? 0 : Math.min(1, before / Math.max(1, points)));
  return (
    <li
      data-power={faction}
      className={`${me ? 'is-me' : ''}${!me && close ? ' is-close' : ''}`}
      style={{ '--power': factionColor(faction), '--at': at / 100 } as CSSProperties}
    >
      <span className="race__who"><strong>{name}</strong><small>{place}</small></span>
      <span className="race__track" role="img" aria-label={`${name}: ${points} points`}>
        <span className="race__lane">
          <span className="race__bar">
            {parts.map(({ source, points: n }) => (
              <i key={source} style={{ '--share': n, '--strength': SOURCES[source].strength } as CSSProperties} />
            ))}
          </span>
          <span className="race__flag"><FactionIcon faction={faction as FactionIconId} size={26} /></span>
        </span>
      </span>
      <span className="race__points">
        <strong><CountUp value={points} silent /></strong>
        {pending !== 0
          ? <small>at turn end</small>
          : gained !== 0
            ? <small className={gained > 0 ? 'is-up' : 'is-down'}>{signed(gained)} last turn</small>
            : <small>points</small>}
      </span>
      {pending !== 0 && (
        <span className="race__now">{now} now, <b className={pending > 0 ? 'is-up' : 'is-down'}>{signed(pending)}</b> from this turn's orders</span>
      )}
      <More about={me ? 'your points' : `the points of ${name}`} small className="race__more">
      <span className="race__why">
        {parts.map(({ source, points: n }) => (
          <span key={source}><i style={{ '--strength': SOURCES[source].strength } as CSSProperties} />{SOURCES[source].name} {n}</span>
        ))}
      </span>
      {early && (
        <span className="race__goal">
          {leadIn} <strong>{endName(goal)}:</strong> {detail}.
          {held && ` Held ${early.held} of ${early.needed} turns.`}
          {!me && close && <em> {early.counter}</em>}
        </span>
      )}
      </More>
    </li>
  );
};

/** The order at the end of the turn before the last. */
const orderBefore = (race: RaceRow[]): FactionId[] =>
  [...race].sort((a, b) => (b.before ?? b.points) - (a.before ?? a.points)).map(line => line.faction);

/** The four great powers on one track, each as far along as its points carry it. */
export const VictoryRace: React.FC<{ session: GameSession }> = ({ session }) => {
  const { rows: race, title, text } = useMemo(() => raceTable(session), [session]);
  // It opens with the standing of a turn ago and moves to where things are now.
  const [arrived, setArrived] = useState(isCalm);
  useEffect(() => {
    if (arrived) return;
    const timer = window.setTimeout(() => setArrived(true), 250);
    return () => window.clearTimeout(timer);
  }, [arrived]);
  const earlier = orderBefore(race);
  const rows = arrived ? race : earlier.map(faction => race.find(line => line.faction === faction)!);
  const list = useGlide(rows.map(row => row.faction).join());
  return (
    <section className="race" aria-label="The race to win">
      <p className="race__head"><strong>{title}</strong></p>
      <ol ref={list}>
        {rows.map(line => <Lane key={line.faction} line={line} session={session} arrived={arrived} />)}
      </ol>
      <More about="the race"><p className="race__note">{text} The most points after turn {RULES.maxTurns} win, unless someone completes one of the goals below first.</p></More>
    </section>
  );
};
