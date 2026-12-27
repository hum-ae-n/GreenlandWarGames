import { PixelPortrait } from '../../components/PixelArt';
import { FACTIONS, PLAYABLE_FACTIONS } from '../../data/factions';
import type { FactionId } from '../../types/game';
import { FACTION_VISUALS, factionColor } from '../../ui/factionVisuals';
import './AllyPicker.css';

/** What the choice does. The title may not load the rules, so tests/title/ally.test.tsx holds these numbers against them. */
export const ALLY_LINE = '8-turn treaty. Both get 10 points, 5 less tension, +1 influence and +2 economy a turn.';
export const NO_ALLY_LINE = 'Trust nobody. It saves on stamps.';

interface AllyPickerProps {
  power: FactionId;
  ally: FactionId | null;
  onChange(ally: FactionId | null): void;
}

/** One other great power to start the match with a treaty with, or nobody. */
export const AllyPicker: React.FC<AllyPickerProps> = ({ power, ally, onChange }) => {
  const mine = FACTIONS[power].shortName;
  return (
    <fieldset className="ally" aria-describedby={`ally-${power}-line`}>
      <legend>Ally</legend>
      <div className="ally-row">
        {[null, ...PLAYABLE_FACTIONS.filter(id => id !== power)].map(id => {
          const leader = id && FACTION_VISUALS[id].leader;
          return (
            <label key={id ?? 'none'} className={id === ally ? 'is-on' : undefined} style={{ '--power': factionColor(id) } as React.CSSProperties}>
              <input
                type="radio" name={`ally-${power}`} value={id ?? ''} checked={id === ally} onChange={() => onChange(id)}
                aria-label={id ? `${FACTIONS[id].shortName} as ally of ${mine}` : `No ally for ${mine}`}
              />
              {leader && <PixelPortrait leader={leader} size={32} />}
              <span>{id ? FACTIONS[id].shortName : 'No ally'}</span>
            </label>
          );
        })}
      </div>
      <p id={`ally-${power}-line`}>{ally ? ALLY_LINE : NO_ALLY_LINE}</p>
    </fieldset>
  );
};
