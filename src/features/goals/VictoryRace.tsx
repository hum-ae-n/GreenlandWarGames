import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { raceSummary, victoryRace } from '../../game/goals';
import type { RaceLine } from '../../game/goals';
import { RULES } from '../../game/rules';
import type { GameSession } from '../../game/session';
import { endName, goalProgress, placeOf } from '../../game/victory';
import type { PointSource } from '../../game/victory';
import { factionColor } from '../../ui/factionVisuals';
import { FactionIcon } from '../../components/PixelArt';
import type { FactionIconId } from '../../components/PixelArt';
import type { FactionId } from '../../types/game';
import { CountUp } from '../juice';
import './goals.css';

/** From here on a rival is close enough to an early victory that the player should know what stops it. */
const CLOSE = 60;
const MOVE_MS = 700;

/** Shades of the power's colour, so that the bar and the words under it belong together. */
const SOURCES: Record<PointSource, { name: string; strength: string }> = {
  zones: { name: 'Zones', strength: '95%' },
  standing: { name: 'Influence and legitimacy', strength: '55%' },
  treaties: { name: 'Treaties', strength: '75%' },
  projects: { name: 'Projects', strength: '40%' },
  contests: { name: 'Contests', strength: '65%' },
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

const Lane: React.FC<{ line: RaceLine; session: GameSession; arrived: boolean }> = ({ line, session, arrived }) => {
  const { game } = session;
  const { faction, points, before, pending, parts, percent, goal, goalPercent, detail } = line;
  const me = faction === game.playerFaction;
  const name = me ? 'You' : game.factions[faction].shortName;
  const early = useMemo(() => goalProgress(session, faction).find(g => g.type === goal)!, [session, faction, goal]);
  const held = goal !== 'points' && early.held > 0;
  const close = goal !== 'points' && (held || goalPercent >= CLOSE);
  const gained = before === null ? 0 : points - before;
  const at = arrived ? percent : percent * (before === null ? 0 : Math.min(1, before / Math.max(1, points + pending)));
  return (
    <li
      data-power={faction}
      className={`${me ? 'is-me' : ''}${!me && close ? ' is-close' : ''}`}
      style={{ '--power': factionColor(faction), '--at': at / 100 } as CSSProperties}
    >
      <span className="race__who"><strong>{name}</strong><small>{placeOf(game, faction)}</small></span>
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
          ? <small className={pending > 0 ? 'is-up' : 'is-down'} title="From orders of this turn. It is counted when the turn ends.">{signed(pending)} to come</small>
          : gained !== 0
            ? <small className={gained > 0 ? 'is-up' : 'is-down'}>{signed(gained)} last turn</small>
            : <small>points</small>}
      </span>
      <span className="race__why">
        {parts.map(({ source, points: n }) => (
          <span key={source}><i style={{ '--strength': SOURCES[source].strength } as CSSProperties} />{SOURCES[source].name} {n}</span>
        ))}
      </span>
      {goal !== 'points' && (
        <span className="race__goal">
          {close ? 'Close to an early win. ' : 'Could win early. '}<strong>{endName(goal)}:</strong> {detail}.
          {held && ` Held ${early.held} of ${early.needed} turns.`}
          {!me && close && <em> {early.counter}</em>}
        </span>
      )}
    </li>
  );
};

/** The order at the end of the turn before the last. */
const orderBefore = (race: RaceLine[]): FactionId[] =>
  [...race].sort((a, b) => (b.before ?? b.points) - (a.before ?? a.points)).map(line => line.faction);

/** The four great powers on one track, each as far along as its points carry it. */
export const VictoryRace: React.FC<{ session: GameSession }> = ({ session }) => {
  const race = useMemo(() => victoryRace(session), [session]);
  const { title, text } = useMemo(() => raceSummary(session), [session]);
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
      <p className="race__head"><strong>{title}</strong><span>{text}</span></p>
      <ol ref={list}>
        {rows.map(line => <Lane key={line.faction} line={line} session={session} arrived={arrived} />)}
      </ol>
      <p className="race__note">The most points after turn {RULES.maxTurns} win, unless someone completes one of the goals below first.</p>
    </section>
  );
};
