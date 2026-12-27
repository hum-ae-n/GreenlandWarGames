import { useLayoutEffect, useMemo, useRef } from 'react';
import type { FactionId } from '../types/game';
import { LEVEL_COUNT, nuclearStatus, pactLine, powerTable, relationsOf } from '../app/hud';
import type { PowerRow, RelationView } from '../app/hud';
import type { GameSession } from '../game/session';
import { trayGoals } from '../game/goals';
import { finishLinesOf } from '../game/finishLine';
import { MAJOR_POWERS } from '../game/victory';
import { FACTIONS } from '../data/factions';
import { More } from '../features/feedback/More';
import { AlertSlot, GoalTray, alertsFor, useStep } from '../features/goals';
import type { GoalPlace } from '../features/goals';
import { openPanel, useApp } from '../app/store';
import { factionColor } from '../ui/factionVisuals';
import { useCompact } from '../ui/useMediaQuery';
import { Icon } from '../ui/Icon';
import '../app/Dashboard.css';

interface DashboardProps {
  session: GameSession;
  /** Opens that power's file: what it wants, remembers and does next. */
  onRival: (faction: FactionId) => void;
  onShowZone: (zoneId: string) => void;
  onOpenOffers: () => void;
}

/** From here on the alert, the ice and the smaller powers share one line. */
const FOLD_FROM = 4;

const openRace = (): void => openPanel('objectives');

/** Five steps from calm to war, the current one filled as far as it has got. */
const TensionMeter: React.FC<{ relation: RelationView }> = ({ relation: { step, filled } }) => (
  <span className={`world__steps level-${step}`} aria-hidden="true">
    {Array.from({ length: LEVEL_COUNT }, (_, i) => (
      <i key={i}>
        <b style={{ transform: `scaleX(${i < step ? 1 : i === step ? Math.max(0.12, filled) : 0})` }} />
      </i>
    ))}
  </span>
);

const rivalTitle = (name: string): string => `${name}: what they want, remember and do next`;

const spoken = ({ name, level, value }: RelationView): string =>
  `${name}: ${level}, ${value} of 100. Open their file.`;

const signed = (n: number): string => (n > 0 ? `+${n}` : n < 0 ? String(n) : '±0');

/**
 * How much is put away before the column has to scroll, in fine steps, so that little room is given away for
 * nothing. Each entry lists every step taken so far. Dashboard.css says what each one does.
 */
const STEPS = Array.from({ length: 9 }, (_, taken) => Array.from({ length: taken }, (_, i) => i + 1).join(' '));

/** Puts one thing away at a time until the rest of the column fits under the table. */
const useFit = (root: React.RefObject<HTMLElement>, rest: React.RefObject<HTMLElement>): void => {
  // After every render, because every order may change what there is to say.
  useLayoutEffect(() => {
    const [frame, body] = [root.current, rest.current];
    if (!frame || !body) return;
    const fit = (): void => {
      const fits = (step: string): boolean => {
        frame.dataset.fit = step;
        return body.scrollHeight <= body.clientHeight + 1;
      };
      const step = STEPS.find(fits);
      // On the fullest of evenings the last step stands, and the edge that fades out says that there is more below.
      if (step === undefined) frame.dataset.fit = STEPS[STEPS.length - 1];
      else {
        // The smaller powers are one short row: what the later steps freed may be enough to have them back.
        const withThem = step.replace(' 3', '');
        if (withThem !== step && !fits(withThem)) frame.dataset.fit = step;
      }
      // What fits needs no bar. Otherwise one would flash up with every shower of sparks.
      body.style.overflowY = step === undefined ? '' : 'hidden';
    };
    fit();
    let waiting = 0;
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(waiting);
      waiting = requestAnimationFrame(fit);
    });
    // The body too: an alert above it that grows takes its height, and nothing else would tell.
    [frame, body, ...body.children].forEach(element => observer.observe(element));
    return () => {
      cancelAnimationFrame(waiting);
      observer.disconnect();
    };
  });
};

const Power: React.FC<{ row: PowerRow; relation?: RelationView; onRival: (faction: FactionId) => void }> = ({ row, relation, onRival }) => {
  const { faction, place, points, zones, trend } = row;
  const facts = `Place ${place}, ${points} points, ${trend === null ? '' : `${signed(trend)} last turn, `}${zones} ${zones === 1 ? 'zone' : 'zones'}`;
  return (
    <li>
      <button
        className={`world__power${relation ? '' : ' is-me'}`}
        onClick={() => (relation ? onRival(faction) : openRace())}
        title={relation ? rivalTitle(relation.name) : 'See the race'}
        aria-label={relation ? `${facts}. ${spoken(relation)}` : `You. ${facts}. See the race.`}
      >
        <span className="world__rank">{place}</span>
        <strong style={{ color: factionColor(faction) }}>
          {FACTIONS[faction].shortName}
          {relation && <i className={`world__mood level-${relation.step}`} aria-hidden="true" />}
        </strong>
        <b className="world__points">{points}</b>
        <span className={`world__trend${trend ? (trend > 0 ? ' is-up' : ' is-down') : ''}`}>{trend === null ? '' : signed(trend)}</span>
        <span className="world__zones">{zones}</span>
        {relation && (
          <>
            <TensionMeter relation={relation} />
            <span className={`world__level level-${relation.step}`}>{relation.level}</span>
          </>
        )}
      </button>
    </li>
  );
};

/** How the match stands. The four great powers and what is urgent never move; only what lies below them scrolls. */
export const Dashboard: React.FC<DashboardProps> = ({ session, onRival, onShowZone, onOpenOffers }) => {
  const { game } = session;
  const root = useRef<HTMLDivElement>(null);
  const rest = useRef<HTMLDivElement>(null);
  useFit(root, rest);
  const openPlace = (place: GoalPlace): void => (place === 'actions' ? onOpenOffers() : openPanel(place));
  // A reward should land where it can be seen, not behind the briefing.
  const covered = useApp(app => app.presenting !== null || app.moment !== null || app.panel !== null);
  const [now, soon] = useMemo(() => trayGoals(session), [session]);
  // The offer that the line leads to needs no alert as well.
  const order = useStep(session).step?.order;
  const alerts = useMemo(() => alertsFor(session, now, soon, order), [session, now, soon, order]);
  // A countdown is the one thing that may shout.
  const near = finishLinesOf(session).length > 0;
  const relations = relationsOf(game);
  const smaller = relations.filter(r => !MAJOR_POWERS.includes(r.faction));
  const worst = smaller[0];
  const nuclear = nuclearStatus(game);
  // The goal at the top of the list says it already.
  const nuclearGoal = now.task.kind === 'survive' && now.task.threat === 'nuclear_apocalypse';
  const pact = pactLine(game);

  // On the first evenings all of this is new. Later it is one line, and a phone has a page of its own for it.
  const folded = useCompact() ? false : game.turn >= FOLD_FROM;
  const others = (
    <>
      {nuclear.step > 0 && !nuclearGoal && (
        <details className={`world__fold world__nuclear level-${Math.min(4, nuclear.step + 1)}`} key={game.nuclearReadiness}>
          <summary>
            <Icon name="nuclear" size={16} />
            <strong>{nuclear.label}</strong>
            <span>{nuclear.short}</span>
          </summary>
          <p>{nuclear.cause}</p>
        </details>
      )}

      <section className="world__climate">
        <h2><Icon name="ice" size={16} />Sea ice</h2>
        <div className="world__ice-bar">
          <i style={{ transform: `scaleX(${game.globalIceExtent / 100})` }} />
        </div>
        <span>{Math.round(game.globalIceExtent)}%</span>
        <More about="the sea ice" small><p>Less ice opens more water, and too little ends the match for everyone.</p></More>
      </section>

      {worst && (
        <details className="world__fold world__smaller">
          <summary>
            <Icon name="chevronRight" size={16} />
            Smaller powers
            <span className={`level-${worst.step}`} title={`Worst: ${worst.name}`}>{worst.step === 0 ? 'All calm' : worst.level}</span>
          </summary>
          <ul>
            {smaller.map(relation => (
              <li key={relation.faction}>
                <button
                  className="world__relation"
                  onClick={() => onRival(relation.faction)}
                  title={rivalTitle(relation.name)}
                  aria-label={spoken(relation)}
                >
                  <strong style={{ color: factionColor(relation.faction) }}>{relation.name}</strong>
                  <TensionMeter relation={relation} />
                  <span className={`world__level level-${relation.step}`}>{relation.level}</span>
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}
    </>
  );

  return (
    <div className="world" ref={root}>
      <section className="world__table" aria-label="Great powers">
        <div className="world__heads" aria-hidden="true">
          <h2><Icon name="crown" size={16} />Great powers</h2>
          <span>Points</span><span>Trend</span><span>Zones</span>
        </div>
        <ol className="world__powers">
          {powerTable(game).map(row => (
            <Power key={row.faction} row={row} relation={relations.find(r => r.faction === row.faction)} onRival={onRival} />
          ))}
        </ol>
        {pact && (
          <details className={`world__pact${pact.onYou ? ' is-on-you' : ''}`}>
            <summary><Icon name="handshake" size={16} /><span>{pact.text}</span><Icon name="chevronDown" size={14} /></summary>
            <p>{pact.full}</p>
          </details>
        )}
      </section>

      <AlertSlot alerts={alerts} turn={game.turn} quiet={near} onShowZone={onShowZone} onOpenOffers={onOpenOffers} />

      <div className="world__rest" ref={rest}>
        <GoalTray session={session} hold={covered} onShowZone={onShowZone} onOpenRace={openRace} onOpenPlace={openPlace} />

        {folded ? (
          <details className="world__fold world__others">
            <summary>
              <Icon name="chevronRight" size={16} />
              World
              {nuclear.step > 0 && <span className={`level-${Math.min(4, nuclear.step + 1)}`}>{nuclear.label}</span>}
              <span><Icon name="ice" size={14} />{Math.round(game.globalIceExtent)}%</span>
            </summary>
            {others}
          </details>
        ) : others}
      </div>
    </div>
  );
};
