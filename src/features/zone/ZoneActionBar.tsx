import { useMemo, useState, useSyncExternalStore } from 'react';
import type { FactionId, GameState, MapZone, MilitaryUnitState } from '../../types/game';
import type { GameEvt } from '../../game/events';
import { ZONE_FACTS } from '../../data/zoneFacts';
import { iceView } from '../../game/ice';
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

/** A phone with no height to spare. */
const TIGHT = '(max-width: 767px) and (max-height: 760px), (max-height: 500px)';
const watchTight = (changed: () => void): (() => void) => {
  const query = window.matchMedia?.(TIGHT);
  query?.addEventListener('change', changed);
  return () => query?.removeEventListener('change', changed);
};
const isTight = (): boolean => window.matchMedia?.(TIGHT).matches ?? false;

/**
 * The dry line under the name. A phone shows all of it as long as the first order still has its place;
 * on one with little height it is one line, and the rest comes with a tap.
 */
const ZoneFact: React.FC<{ text: string }> = ({ text }) => {
  const tight = useSyncExternalStore(watchTight, isTight, () => false);
  const [open, setOpen] = useState(false);
  if (!tight) return <p className="zone-fact">{text}</p>;
  return (
    <button type="button" className={`zone-fact is-fold${open ? ' is-open' : ''}`} aria-expanded={open} onClick={() => setOpen(!open)}>
      <span>{text}</span>
      <OrderIcon name="chevron" size={14} />
    </button>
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
          {ice.level === 'locked' && (
            <p className={`zone-ice${ice.shut ? ' is-shut' : ''}`}><OrderIcon name="ice" size={14} />{ice.text}</p>
          )}
          {fact && <ZoneFact key={zoneId} text={fact} />}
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
          {report && (
            <div className="zone-report" key={report.id} tabIndex={0} role="group" aria-label="Intelligence report">
              <strong>Report, turn {report.turn}</strong>
              <ul>{report.data.lines.map((line, i) => <li key={i}>{line}</li>)}</ul>
            </div>
          )}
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
