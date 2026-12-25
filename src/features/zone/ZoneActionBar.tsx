import { useMemo, useState, useSyncExternalStore } from 'react';
import type { FactionId, GameState, MapZone, MilitaryUnitState } from '../../types/game';
import type { GameEvt } from '../../game/events';
import { ZONE_FACTS } from '../../data/zoneFacts';
import { closedSeasonLine, iceView } from '../../game/ice';
import type { ZoneActionId } from '../../game/rules';
import { apOf, isBlocked } from '../../game/rules';
import { relationOf } from '../../game/commands/effects';
import { ventureIn, venturePause } from '../../game/commands/projects';
import type { PanelProps } from '../../game/session';
import { campaignProblem, campaignsIn } from '../../game/support';
import { knownForces } from '../../game/visibility';
import { relevantZoneActions, ZONE_ACTION_NAMES } from '../../game/zoneActions';
import { factionColor } from '../../ui/factionVisuals';
import { Burst } from '../juice';
import { CostLine, FactionCode, NoActionsNote, SupportMeters, isSpent } from './OrderBits';
import { OrderIcon } from './OrderIcon';
import type { OrderIconName } from './OrderIcon';
import { OutlookRow } from './OutlookBits';
import { misfit, supportOutlook, zoneOutlook } from './outlook';
import './ZoneActionBar.css';

export interface ZoneActionBarProps extends PanelProps {
  zoneId: string;
  onPlanOperation: (zoneId: string) => void;
}

const ACTION_ICONS: Record<ZoneActionId, OrderIconName> = {
  claim: 'claim', explore: 'explore', fortify: 'garrison', extract: 'extract', toll: 'toll',
  negotiate: 'negotiate', invest: 'invest', pressure: 'pressure', patrol: 'patrol', intel: 'intel',
};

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

const list = (names: string[]): string =>
  names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;

/** What can be done here now, and in one line per reason what makes no sense here at all. */
const sortActions = (game: GameState, zoneId: string): { offered: ZoneActionId[]; pointless: { reason: string; names: string }[] } => {
  const offered: ZoneActionId[] = [];
  const reasons = new Map<string, string[]>();
  relevantZoneActions(game, game.playerFaction, zoneId).forEach(id => {
    const reason = misfit(game, id, zoneId);
    if (!reason) offered.push(id);
    else reasons.set(reason, [...(reasons.get(reason) ?? []), ZONE_ACTION_NAMES[id]]);
  });
  const pointless = [...reasons].map(([reason, names]) => ({
    reason, names: list(names.map((name, i) => (i === 0 ? name : name.toLowerCase()))),
  }));
  return { offered, pointless };
};

const SUPPORT_NAMES = { campaign: 'Win support', answer_campaign: 'Answer the campaign' } as const;

/** Winning over somebody else's zone, or answering in one of the player's own. A reason instead when this zone can never be won over. */
const supportOrder = (session: PanelProps['session'], zoneId: string) => {
  const { game } = session;
  const me = game.playerFaction;
  const owner = game.zones[zoneId].controller;
  const own = owner === me;
  if (!owner || (own && campaignsIn(game, zoneId).length === 0)) return { support: null, problem: null };
  const problem = own ? null : campaignProblem(game, me, zoneId);
  if (problem) return { support: null, problem };
  const command = { type: own ? 'answer_campaign' : 'campaign', zoneId } as const;
  return { support: { command, outlook: supportOutlook(session, command) }, problem: null };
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
const Fold: React.FC<{ className: string; line: React.ReactNode; children?: React.ReactNode }> = ({ className, line, children }) => {
  const [open, setOpen] = useState(false);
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

/** What the player paid to learn. A phone shows the first line of it. */
const ZoneReport: React.FC<{ turn: number; lines: readonly string[] }> = ({ turn, lines }) => {
  const title = <strong>Report, turn {turn}</strong>;
  if (usePhone()) {
    // Wrapped, so that the first button among the orders is always an order.
    return (
      <div className="zone-report-slot">
        <Fold className="zone-report" line={<>{title} {lines[0]}</>}>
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

/** Results appear as toasts from the shell; only the intelligence report needs a place to be read here. */
export const ZoneActionBar: React.FC<ZoneActionBarProps> = ({ session, dispatch, onClose, zoneId, onPlanOperation }) => {
  const { game } = session;
  const zone = game.zones[zoneId];
  const { offered, pointless, support } = useMemo(() => {
    if (!zone) return { offered: [], pointless: [], support: null };
    const sorted = sortActions(game, zoneId);
    const { support, problem } = supportOrder(session, zoneId);
    return {
      support,
      pointless: problem ? [...sorted.pointless, { reason: problem, names: SUPPORT_NAMES.campaign }] : sorted.pointless,
      offered: sorted.offered.map(actionId => {
        const command = { type: 'zone_action', actionId, zoneId } as const;
        return { actionId, command, outlook: zoneOutlook(session, command) };
      }),
    };
  }, [session, game, zone, zoneId]);
  if (!zone) return null;

  const player = game.playerFaction;
  const owner = zone.controller;
  const foreign = !!owner && owner !== player;
  const relation = foreign ? relationOf(game, player, owner) : undefined;
  const forces = knownForces(game, player, zoneId);
  const mine = game.militaryUnits.filter(u => u.location === zoneId && u.owner === player && u.status !== 'destroyed');
  const units = countByOwner([...mine, ...forces.seen]);
  const range = ([low, high]: [number, number]): string => (low === high ? `${low}` : `${low} to ${high}`);
  const report = latestReport(game, zoneId);
  const venture = ventureIn(game, player, zoneId);
  const paused = venture ? venturePause(game, venture) : null;

  const spent = apOf(game, player) <= 0;
  const ice = iceView(game, player, zoneId);
  const fact = ZONE_FACTS[zoneId];

  const stats: { icon: OrderIconName; label: string; value: number | string }[] = [
    { icon: 'oil', label: 'Oil', value: zone.resources.oil },
    { icon: 'gas', label: 'Gas', value: zone.resources.gas },
    { icon: 'minerals', label: 'Minerals', value: zone.resources.minerals },
    { icon: 'fish', label: 'Fish', value: zone.resources.fish },
    { icon: 'shipping', label: 'Shipping', value: zone.resources.shipping },
    { icon: 'ice', label: 'Months of ice', value: `${zone.iceMonths} mo` },
  ];

  return (
    <section
      className={`zone-bar${spent ? ' is-spent' : ''}`} aria-label={`Orders for ${zone.name}`}
      style={{ '--zone-owner': factionColor(owner) } as React.CSSProperties}
    >
      <div className="zone-bar-layout" key={zoneId}>
        <header className="zone-info">
          <div className="zone-title-row">
            <h3 className="zone-name juice-host">
              {zone.name}
              <Burst run={owner === player ? 1 : 0} tone="good" size="small" />
            </h3>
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
        </header>

        <div className="zone-orders">
          {spent && <NoActionsNote game={game} dispatch={dispatch} />}
          {report && <ZoneReport key={report.id} turn={report.turn} lines={report.data.lines} />}
          <SupportMeters game={game} zoneId={zoneId} />
          {support && (
            <button
              type="button" className={`zone-order zone-order-support ${support.command.type === 'answer_campaign' ? 'is-answer' : ''}`}
              disabled={!support.outlook.ok} onClick={() => dispatch(support.command)}
            >
              <span className="zone-order-name">
                <OrderIcon name={support.command.type === 'campaign' ? 'support' : 'answer'} />{SUPPORT_NAMES[support.command.type]}
              </span>
              {support.outlook.ok
                ? <span className="zone-order-effect">{support.outlook.text}</span>
                : <Reason game={game} text={support.outlook.reason} />}
              {support.outlook.ok && <OutlookRow game={game} outlook={support.outlook} />}
              <CostLine cost={support.outlook.cost} />
            </button>
          )}
          {offered.map(({ actionId, command, outlook }) => (
            <button key={actionId} type="button" className="zone-order" data-guide={actionId === 'claim' && outlook.ok ? 'claim' : undefined} disabled={!outlook.ok} onClick={() => dispatch(command)}>
              <span className="zone-order-name"><OrderIcon name={ACTION_ICONS[actionId]} />{ZONE_ACTION_NAMES[actionId]}</span>
              {outlook.ok
                ? outlook.text && <span className="zone-order-effect">{outlook.text}</span>
                : <Reason game={game} text={outlook.reason} />}
              {outlook.ok && <OutlookRow game={game} outlook={outlook} />}
              <CostLine cost={outlook.cost} />
            </button>
          ))}
          {foreign && (
            <button type="button" className="zone-order zone-order-plan" onClick={() => onPlanOperation(zoneId)}>
              <span className="zone-order-name"><OrderIcon name="operation" />Plan operation</span>
              <span className="zone-order-effect">
                Strike, blockade or invade. {forces.exact ? 'Shows the odds first' : 'The odds are an estimate'}
              </span>
            </button>
          )}
          {pointless.map(({ names, reason }) => (
            <p key={reason} className="zone-pointless"><b>{names}:</b> {reason}</p>
          ))}
        </div>
      </div>
    </section>
  );
};
