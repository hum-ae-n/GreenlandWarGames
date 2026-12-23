import type { FactionId, GameState, MapZone } from '../../types/game';
import type { GameEvt } from '../../game/events';
import type { ZoneActionId } from '../../game/rules';
import { isBlocked } from '../../game/rules';
import { previewCommand } from '../../game/commands';
import { garrisonOf, relationOf } from '../../game/commands/effects';
import { ventureIn, venturePause } from '../../game/commands/projects';
import type { PanelProps } from '../../game/session';
import { describeZoneAction, relevantZoneActions, ZONE_ACTION_NAMES } from '../../game/zoneActions';
import { factionColor } from '../../ui/factionVisuals';
import { ActionPips, CostTags, FactionCode } from './OrderBits';
import { OrderIcon } from './OrderIcon';
import type { OrderIconName } from './OrderIcon';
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

/** Units per faction. A rival's hidden submarines stay hidden: intelligence finds them. */
const visibleUnits = (game: GameState, zoneId: string): [FactionId, number][] => {
  const counts = new Map<FactionId, number>();
  for (const unit of game.militaryUnits) {
    if (unit.location !== zoneId || unit.status === 'destroyed') continue;
    if (unit.stealthed && unit.owner !== game.playerFaction) continue;
    counts.set(unit.owner, (counts.get(unit.owner) ?? 0) + 1);
  }
  return [...counts];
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

/** Results appear as toasts from the shell; only the intelligence report needs a place to be read here. */
export const ZoneActionBar: React.FC<ZoneActionBarProps> = ({ session, dispatch, onClose, zoneId, onPlanOperation }) => {
  const { game } = session;
  const zone = game.zones[zoneId];
  if (!zone) return null;

  const player = game.playerFaction;
  const owner = zone.controller;
  const foreign = !!owner && owner !== player;
  const relation = foreign ? relationOf(game, player, owner) : undefined;
  const units = visibleUnits(game, zoneId);
  const report = latestReport(game, zoneId);
  const venture = ventureIn(game, player, zoneId);
  const paused = venture ? venturePause(game, venture) : null;

  const stats: { icon: OrderIconName; label: string; value: number | string }[] = [
    { icon: 'oil', label: 'Oil', value: zone.resources.oil },
    { icon: 'gas', label: 'Gas', value: zone.resources.gas },
    { icon: 'minerals', label: 'Minerals', value: zone.resources.minerals },
    { icon: 'fish', label: 'Fish', value: zone.resources.fish },
    { icon: 'shipping', label: 'Shipping', value: zone.resources.shipping },
    { icon: 'ice', label: 'Months of ice', value: `${zone.iceMonths} mo` },
    { icon: 'garrison', label: 'Garrison', value: garrisonOf(zone, owner) },
  ];

  return (
    <section
      className="zone-bar" aria-label={`Orders for ${zone.name}`}
      style={{ '--zone-owner': factionColor(owner) } as React.CSSProperties}
    >
      <div className="zone-bar-layout" key={zoneId}>
        <header className="zone-info">
          <div className="zone-title-row">
            <h3 className="zone-name">{zone.name}</h3>
            <ActionPips game={game} />
            {onClose && (
              <button type="button" className="zone-close" onClick={onClose} aria-label="Close zone">
                <OrderIcon name="close" size={16} />
              </button>
            )}
          </div>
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
            {units.length === 0 ? <span>No units seen</span> : units.map(([id, count]) => (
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
          {report && (
            <div className="zone-report" key={report.id} tabIndex={0} role="group" aria-label="Intelligence report">
              <strong>Report, turn {report.turn}</strong>
              <ul>{report.data.lines.map((line, i) => <li key={i}>{line}</li>)}</ul>
            </div>
          )}
          {relevantZoneActions(game, player, zoneId).map(actionId => {
            const command = { type: 'zone_action', actionId, zoneId } as const;
            const { ok, reason, cost } = previewCommand(session, command);
            return (
              <button key={actionId} type="button" className="zone-order" disabled={!ok} onClick={() => dispatch(command)}>
                <span className="zone-order-name"><OrderIcon name={ACTION_ICONS[actionId]} />{ZONE_ACTION_NAMES[actionId]}</span>
                <span className={ok ? 'zone-order-effect' : 'zone-order-reason'}>
                  {ok ? describeZoneAction(game, player, actionId, zoneId) : reason}
                </span>
                <CostTags cost={cost} />
              </button>
            );
          })}
          {foreign && (
            <button type="button" className="zone-order zone-order-plan" onClick={() => onPlanOperation(zoneId)}>
              <span className="zone-order-name"><OrderIcon name="operation" />Plan operation</span>
              <span className="zone-order-effect">Strike, blockade or invade. Shows the odds first</span>
              <span className="zone-costs"><span className="zone-cost">Opens the planner</span></span>
            </button>
          )}
        </div>
      </div>
    </section>
  );
};
