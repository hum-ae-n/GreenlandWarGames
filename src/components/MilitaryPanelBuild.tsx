import { useEffect, useState } from 'react';
import { UNIT_SPECS, UNIT_TYPES } from '../game/military';
import { checkBuild } from '../game/operations';
import { repeatNote } from '../game/rules';
import { unitPriceFactor } from '../game/signatures';
import { Empty, UnitGlyph, paint } from './MilitaryPanelParts';
import type { SectionProps } from './MilitaryPanelParts';

/** New units, built in one of the player's own zones. */
export const Build = ({ game, me, send, selectedZone }: SectionProps & { selectedZone: string | null }) => {
  const homes = Object.values(game.zones).filter(z => z.controller === me);
  const [picked, setPicked] = useState<string | null>(null);
  const onMap = homes.some(z => z.id === selectedZone) ? selectedZone : null;
  const zoneId = (picked && homes.some(z => z.id === picked) ? picked : null) ?? onMap ?? homes[0]?.id;

  // The latest tap on the map wins over an earlier choice in the list.
  useEffect(() => { setPicked(null); }, [selectedZone]);

  if (!zoneId) {
    return (
      <div className="mil-section">
        <Empty>
          Units are built in your own zones and you hold none yet. Claim an unclaimed zone next to your units, then come back.
        </Empty>
      </div>
    );
  }
  const price = unitPriceFactor(me);
  const again = repeatNote(game, me, 'build_unit');
  return (
    <div className="mil-section">
      <label className="mil-field">
        <span>Build in</span>
        <select value={zoneId} onChange={e => setPicked(e.target.value)}>
          {homes.map(z => <option key={z.id} value={z.id}>{z.name}</option>)}
        </select>
      </label>
      {/* The same for every unit, so it stands once, over the prices it explains. */}
      {again && <p className="mil-why">{again}</p>}
      <ul className="mil-builds">
        {UNIT_TYPES.map(type => {
          const spec = UNIT_SPECS[type];
          const check = checkBuild(game, me, type, zoneId);
          return (
            <li key={type} className={check.ok ? '' : 'mil-build-off'} style={paint(me)}>
              <UnitGlyph type={type} owner={me} size={36} />
              <div>
                <strong>{spec.name}</strong>
                <span>{spec.specialAbility}</span>
                <span className="mil-stats">
                  Attack {spec.attack}, defence {spec.defense}, {spec.strikeRange ? `strikes ${spec.strikeRange}` : `range ${spec.mobility}`}
                </span>
                <span className="mil-price">{check.cost.eo} economy, {check.cost.ip} influence</span>
                {!check.ok && <span className="mil-why">{again ? check.reason?.replace(again, '').trim() : check.reason}</span>}
              </div>
              <button disabled={!check.ok} aria-label={`Build ${spec.name}`} onClick={() => send({ type: 'build_unit', unitType: type, zoneId })}>
                Build
              </button>
            </li>
          );
        })}
      </ul>
      {price > 1 && (
        <p className="mil-lead">Far from home: your units cost {Math.round((price - 1) * 100)}% more economy. That is in the prices.</p>
      )}
      <p className="mil-lead">Building takes 1 action point. New units can act from next turn.</p>
    </div>
  );
};
