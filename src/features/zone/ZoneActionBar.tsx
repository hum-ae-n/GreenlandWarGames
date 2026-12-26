import { useId, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { FactionId, GameState, MapZone, MilitaryUnitState } from '../../types/game';
import type { GameEvt } from '../../game/events';
import { ZONE_FACTS } from '../../data/zoneFacts';
import { closedSeasonLine, iceView } from '../../game/ice';
import { apOf, isBlocked } from '../../game/rules';
import { relationOf } from '../../game/commands/effects';
import { ventureIn, venturePause } from '../../game/commands/projects';
import type { PanelProps } from '../../game/session';
import { knownForces } from '../../game/visibility';
import { factionColor } from '../../ui/factionVisuals';
import { useStep } from '../goals/step';
import { Burst } from '../juice';
import { PlaceCard, listLine, placeNews, zoneOrders } from '../place';
import type { PlaceOrder } from '../place';
import { CostLine, FactionCode, NoActionsNote, SupportMeters, isSpent } from './OrderBits';
import { OrderIcon } from './OrderIcon';
import type { OrderIconName } from './OrderIcon';
import { OutlookRow } from './OutlookBits';
import './ZoneActionBar.css';

export interface ZoneActionBarProps extends PanelProps {
  zoneId: string;
  onPlanOperation: (zoneId: string) => void;
  /** The full list is open. Left out, the bar keeps that to itself. */
  full?: boolean;
  onFull?: (full: boolean) => void;
  /** Makes the head of the card a handle for a finger. */
  handle?: React.HTMLAttributes<HTMLElement>;
}

const ZONE_TYPES: Record<MapZone['type'], string> = {
  territorial: 'Territorial waters',
  eez: 'Economic zone',
  continental_shelf: 'Continental shelf',
  international: 'International waters',
  chokepoint: 'Chokepoint',
};

const countByOwner = (units: MilitaryUnitState[]): [FactionId, number][] => {
  const counts = new Map<FactionId, number>();
  units.forEach(unit => counts.set(unit.owner, (counts.get(unit.owner) ?? 0) + 1));
  return [...counts];
};

const list = (names: string[]): string => {
  const told = names.map((name, i) => (i === 0 ? name : name.toLowerCase()));
  return told.length < 2 ? told.join('') : `${told.slice(0, -1).join(', ')} and ${told[told.length - 1]}`;
};

/** The report the player bought for this zone this turn or last turn, kept across panel closes and saves. */
const latestReport = (game: GameState, zoneId: string): GameEvt<'intel'> | null => {
  const log = game.log ?? [];
  for (let i = log.length - 1; i >= 0 && log[i].turn >= game.turn - 1; i--) {
    const evt = log[i];
    if (evt.kind === 'intel' && evt.zoneId === zoneId && evt.scope === 'you') return evt;
  }
  return null;
};

/** Why an order cannot be given, unless the note at the top says it for all of them. */
const Reason: React.FC<{ game: GameState; text?: string }> = ({ game, text }) =>
  isSpent(game, text) ? null : <span className="zone-order-reason">{text}</span>;

/** A phone, upright or on its side: the orders matter more than the reading. */
const PHONE = '(max-width: 767px), (max-height: 500px)';
const watchPhone = (changed: () => void): (() => void) => {
  const query = window.matchMedia?.(PHONE);
  query?.addEventListener('change', changed);
  return () => query?.removeEventListener('change', changed);
};
const isPhone = (): boolean => window.matchMedia?.(PHONE).matches ?? false;
const usePhone = (): boolean => useSyncExternalStore(watchPhone, isPhone, () => false);

/** A line that fits a phone's width stays as it is. */
const FITS = 44;

/** One line, and the rest comes with a tap. */
const Fold: React.FC<{ className: string; line: React.ReactNode; startOpen?: boolean; children?: React.ReactNode }> = ({ className, line, startOpen = false, children }) => {
  const [open, setOpen] = useState(startOpen);
  return (
    <button type="button" className={`${className} is-fold${open ? ' is-open' : ''}`} aria-expanded={open} onClick={() => setOpen(!open)}>
      <span>{line}{open && children}</span>
      <OrderIcon name="chevron" size={14} />
    </button>
  );
};

/** The dry line under the name. On a phone a long one is folded to one line. */
const ZoneFact: React.FC<{ text: string }> = ({ text }) =>
  usePhone() && text.length > FITS ? <Fold className="zone-fact" line={text} /> : <p className="zone-fact">{text}</p>;

/** What the ice does here. A phone folds the news that nothing is closed; a closed zone is told in full. */
const ZoneIceLine: React.FC<{ text: string; shut: boolean }> = ({ text, shut }) => {
  const phone = usePhone();
  const flake = <OrderIcon name="ice" size={14} />;
  return phone && !shut && text.length > FITS
    ? <Fold className="zone-ice" line={<>{flake} {text}</>} />
    : <p className={`zone-ice${shut ? ' is-shut' : ''}`}>{flake}{text}</p>;
};

/** What the player paid to learn. A phone folds it to its first line once it is old news. */
const ZoneReport: React.FC<{ turn: number; lines: readonly string[]; fresh: boolean }> = ({ turn, lines, fresh }) => {
  const title = <strong>Report, turn {turn}</strong>;
  if (usePhone()) {
    // Wrapped, so that the first button among the orders is always an order.
    return (
      <div className="zone-report-slot">
        <Fold className="zone-report" startOpen={fresh} line={<>{title} {lines[0]}</>}>
          {lines.slice(1).map((line, i) => <span key={i} className="zone-report-more">{line}</span>)}
        </Fold>
      </div>
    );
  }
  return (
    <div className="zone-report" tabIndex={0} role="group" aria-label="Intelligence report">
      {title}
      <ul>{lines.map((line, i) => <li key={i}>{line}</li>)}</ul>
    </div>
  );
};

/** One order of the full list. Its name is its accessible name, everything else describes it. */
const ListOrder: React.FC<{ session: PanelProps['session']; zoneId: string; order: PlaceOrder; onGive: (order: PlaceOrder) => void }> = ({ session, zoneId, order, onGive }) => {
  const id = useId();
  const { game } = session;
  const { ok, reason, cost } = order.outlook;
  const line = ok ? listLine(session, order, zoneId) : '';
  const kind = order.id === 'operation' ? ' zone-order-plan' : order.id === 'campaign' ? ' zone-order-support' : order.id === 'answer_campaign' ? ' zone-order-support is-answer' : '';
  return (
    <button
      type="button" className={`zone-order${kind}`} data-guide={order.id === 'claim' && ok ? 'claim' : undefined} disabled={!ok}
      aria-labelledby={`${id}n`} aria-describedby={`${id}d`} onClick={() => onGive(order)}
    >
      <span id={`${id}n`} className="zone-order-name"><OrderIcon name={order.icon} />{order.name}</span>
      <span id={`${id}d`} className="zone-order-terms">
        {ok ? line && <span className="zone-order-effect">{line}</span> : <Reason game={game} text={reason} />}
        {ok && <OutlookRow game={game} outlook={order.outlook} />}
        {order.command && <CostLine cost={cost} />}
      </span>
    </button>
  );
};

/** The card of a zone, and behind "More orders" everything there is to know and to do. Results appear as toasts from the shell. */
export const ZoneActionBar: React.FC<ZoneActionBarProps> = ({ session, dispatch, onClose, zoneId, onPlanOperation, full: asked, onFull, handle }) => {
  const { game } = session;
  const zone = game.zones[zoneId];
  const { step } = useStep(session);
  const [own, setOwn] = useState(false);
  const full = asked ?? own;
  const section = useRef<HTMLElement>(null);
  const known = useMemo(() => (zone ? zoneOrders(session, zoneId) : null), [session, zone, zoneId]);
  if (!zone || !known) return null;

  const show = (next: boolean): void => {
    setOwn(next);
    onFull?.(next);
    // The button that was pressed is gone, so the keyboard goes on from the top of what took its place.
    section.current?.focus({ preventScroll: true });
  };
  const give = ({ command }: PlaceOrder): void => {
    if (command) dispatch(command);
    else onPlanOperation(zoneId);
  };

  const player = game.playerFaction;
  const owner = zone.controller;
  const spent = apOf(game, player) <= 0;
  const found = latestReport(game, zoneId);
  const report = found && <ZoneReport key={found.id} turn={found.turn} lines={found.data.lines} fresh={found.turn === game.turn} />;
  const frame = (children: React.ReactNode): React.ReactElement => (
    <section
      ref={section} tabIndex={-1} data-guide="zone-card"
      className={`zone-bar${full ? ' is-full' : ' is-card'}${spent ? ' is-spent' : ''}`} aria-label={`Orders for ${zone.name}`}
      style={{ '--zone-owner': factionColor(owner) } as React.CSSProperties}
    >
      {children}
    </section>
  );
  if (!full) {
    return frame(
      <PlaceCard
        session={session} dispatch={dispatch} zoneId={zoneId} zoneOrders={known} step={step} handle={handle}
        // Old news waits with the other orders.
        report={found?.turn === game.turn ? report : null}
        onGive={give} onMore={() => show(true)} onClose={onClose}
      />,
    );
  }

  const foreign = !!owner && owner !== player;
  const relation = foreign ? relationOf(game, player, owner) : undefined;
  const forces = knownForces(game, player, zoneId);
  const mine = game.militaryUnits.filter(u => u.location === zoneId && u.owner === player && u.status !== 'destroyed');
  const units = countByOwner([...mine, ...forces.seen]);
  const range = ([low, high]: [number, number]): string => (low === high ? `${low}` : `${low} to ${high}`);
  const venture = ventureIn(game, player, zoneId);
  const paused = venture ? venturePause(game, venture) : null;
  const ice = iceView(game, player, zoneId);
  const fact = ZONE_FACTS[zoneId];
  const news = placeNews(game, zoneId);

  const stats: { icon: OrderIconName; label: string; value: number | string }[] = [
    { icon: 'oil', label: 'Oil', value: zone.resources.oil },
    { icon: 'gas', label: 'Gas', value: zone.resources.gas },
    { icon: 'minerals', label: 'Minerals', value: zone.resources.minerals },
    { icon: 'fish', label: 'Fish', value: zone.resources.fish },
    { icon: 'shipping', label: 'Shipping', value: zone.resources.shipping },
    { icon: 'ice', label: 'Months of ice', value: `${zone.iceMonths} mo` },
  ];

  return frame(
    <div className="zone-bar-layout" key={zoneId}>
      <header className="zone-info">
        <div className="zone-title-row" {...handle}>
          <h3 className="zone-name juice-host">
            {zone.name}
            <Burst run={owner === player ? 1 : 0} tone="good" size="small" />
          </h3>
          <button type="button" className="zone-close" onClick={() => show(false)} aria-label="Fewer orders">
            <OrderIcon name="chevron" size={18} />
          </button>
          {onClose && (
            <button type="button" className="zone-close" onClick={onClose} aria-label="Close zone">
              <OrderIcon name="close" size={16} />
            </button>
          )}
        </div>
        {ice.level === 'locked' && <ZoneIceLine key={zoneId} text={ice.text} shut={ice.shut} />}
        {fact && <ZoneFact key={zoneId} text={fact} />}
        {zone.resources.shipping >= 5 && closedSeasonLine(game) && <p className="zone-closed">{closedSeasonLine(game)}</p>}
        <div className="zone-owner-row">
          <span className="zone-owner">{owner ? game.factions[owner].shortName : 'Unclaimed'}</span>
          {relation && <span className={`zone-level zone-level-${relation.tensionLevel}`}>{relation.tensionLevel}</span>}
          <span className="zone-type">{ZONE_TYPES[zone.type]}</span>
        </div>
        <ul className="zone-stats">
          {stats.map(stat => (
            <li key={stat.label} title={stat.label} aria-label={`${stat.label}: ${stat.value}`}>
              <OrderIcon name={stat.icon} size={14} />{stat.value}
            </li>
          ))}
        </ul>
        <div className="zone-units">
          {owner && <span>Garrison {forces.exact ? '' : 'about '}{range(forces.garrison)}</span>}
          {!forces.exact && <span>{range(forces.units)} units, unidentified</span>}
          {forces.exact && units.length === 0 && <span>No units</span>}
          {units.map(([id, count]) => (
            <span key={id} className="zone-unit-count">
              <FactionCode faction={id} /> {count} {count === 1 ? 'unit' : 'units'}
            </span>
          ))}
          {isBlocked(game, zoneId) && <span className="zone-warn">Closed by weather</span>}
          {venture && (
            <span className={paused ? 'zone-warn' : 'zone-good'}>
              {paused ?? `Your venture pays for ${venture.turnsLeft} more turns`}
            </span>
          )}
        </div>
        {news.length > 0 && <ul className="zone-news">{news.map(line => <li key={line}>{line}</li>)}</ul>}
      </header>

      <div className="zone-orders">
        {spent && <NoActionsNote game={game} dispatch={dispatch} />}
        {report}
        <SupportMeters game={game} zoneId={zoneId} />
        {known.orders.map(order => <ListOrder key={order.id} session={session} zoneId={zoneId} order={order} onGive={give} />)}
        {known.pointless.map(({ names, reason }) => (
          <p key={reason} className="zone-pointless"><b>{list(names)}:</b> {reason}</p>
        ))}
      </div>
    </div>,
  );
};
