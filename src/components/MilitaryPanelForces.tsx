import { checkMove, checkOperation, moveTargets, unitsOf } from '../game/operations';
import type { MilitaryUnitState } from '../types/game';
import { Empty, UnitRow, paint } from './MilitaryPanelParts';
import type { SectionProps } from './MilitaryPanelParts';

const unitState = (unit: MilitaryUnitState): string => {
  if (unit.status === 'damaged') return unit.acted ? 'Damaged, acted' : 'Damaged';
  if (unit.acted) return unit.entrenched ? 'Dug in' : 'Acted';
  return unit.entrenched ? 'Ready, dug in' : 'Ready';
};

/** The player's units, where they stand and the orders that need no enemy. */
export const Forces = ({ game, me, send, selected, onSelect, destination, onDestination, onBuild }: SectionProps & {
  selected: string[]; onSelect: (ids: string[]) => void;
  destination: string | null; onDestination: (zoneId: string | null) => void;
  onBuild: () => void;
}) => {
  const units = unitsOf(game, me);
  const chosen = selected.filter(id => units.some(u => u.id === id));
  const groups = [...new Set(units.map(u => u.location))]
    .map(zoneId => ({ zoneId, units: units.filter(u => u.location === zoneId) }))
    .sort((a, b) => b.units.length - a.units.length || a.zoneId.localeCompare(b.zoneId));
  const goals = moveTargets(game, me, chosen);
  const goal = destination && goals.includes(destination) ? destination : '';
  const digIn = { operation: 'defense' as const, unitIds: chosen, zoneId: units.find(u => u.id === chosen[0])?.location ?? '' };
  const digCheck = chosen.length > 0 ? checkOperation(game, me, digIn) : null;

  // The nearest home that takes all chosen units back.
  const homes = chosen.length > 0
    ? Object.values(game.zones).filter(z => z.controller === me)
      .filter(z => checkOperation(game, me, { operation: 'evacuation', unitIds: chosen, zoneId: z.id }).ok)
    : [];
  const home = homes.find(z => z.id === destination) ?? homes[0];

  if (units.length === 0) {
    return (
      <div className="mil-section">
        <Empty>You have no units left.</Empty>
        <button className="mil-go" onClick={onBuild}>Build a unit</button>
      </div>
    );
  }

  const stuck = chosen.length > 0 && goals.length === 0
    ? checkMove(game, me, chosen, Object.keys(game.zones).find(id => id !== units.find(u => u.id === chosen[0])!.location)!).reason
    : undefined;

  return (
    <div className="mil-section">
      <p className="mil-lead">Choose units to give them an order. One action point moves a whole group.</p>
      {groups.map(({ zoneId, units: here }) => {
        const ids = here.map(u => u.id);
        const all = ids.every(id => chosen.includes(id));
        return (
          <section key={zoneId} className="mil-group" style={paint(game.zones[zoneId].controller)}>
            <header>
              <h4>{game.zones[zoneId].name}</h4>
              {here.length > 1 && (
                <button
                  className="mil-link"
                  onClick={() => onSelect(all ? chosen.filter(id => !ids.includes(id)) : [...new Set([...chosen, ...ids])])}
                >
                  {all ? 'Clear' : 'Choose all'}
                </button>
              )}
            </header>
            {here.map(u => (
              <UnitRow
                key={u.id} unit={u} checked={chosen.includes(u.id)}
                note={`${unitState(u)}. Morale ${Math.round(u.morale)}, experience ${Math.round(u.experience)}`}
                onToggle={() => onSelect(chosen.includes(u.id) ? chosen.filter(id => id !== u.id) : [...chosen, u.id])}
              />
            ))}
          </section>
        );
      })}

      {chosen.length > 0 && (
        <div className="mil-orders" aria-label="Orders">
          <strong>{chosen.length} {chosen.length === 1 ? 'unit' : 'units'} chosen</strong>
          {goals.length > 0 ? (
            <div className="mil-move">
              <label>
                <span className="mil-sr">Destination</span>
                <select value={goal} onChange={e => onDestination(e.target.value || null)}>
                  <option value="">Move to… (or tap the map)</option>
                  {goals.map(id => <option key={id} value={id}>{game.zones[id].name}</option>)}
                </select>
              </label>
              <button
                className="mil-go" disabled={!goal}
                onClick={() => {
                  if (send({ type: 'move_units', unitIds: chosen, toZoneId: goal })) {
                    onSelect([]);
                    onDestination(null);
                  }
                }}
              >
                Move
              </button>
            </div>
          ) : <p className="mil-why">{stuck ?? 'There is nowhere they can all go this turn.'}</p>}
          <div className="mil-side-orders">
            <button
              disabled={!digCheck?.ok} title={digCheck?.reason}
              onClick={() => { if (send({ type: 'operation', ...digIn })) onSelect([]); }}
            >
              Dig in here
            </button>
            {home && (
              <button
                onClick={() => {
                  if (send({ type: 'operation', operation: 'evacuation', unitIds: chosen, zoneId: home.id })) onSelect([]);
                }}
              >
                Withdraw to {home.name}
              </button>
            )}
            <button onClick={() => onSelect([])}>Cancel</button>
          </div>
        </div>
      )}
    </div>
  );
};
