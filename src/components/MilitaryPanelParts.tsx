import type { CSSProperties, ReactNode } from 'react';
import { unitSpec } from '../game/military';
import type { OperationType, UnitType } from '../game/military';
import { tensionStep } from '../game/drama';
import { hasTreaty, homeDefence } from '../game/operations';
import type { OperationPreview } from '../game/operations';
import type { ActionCost } from '../game/rules';
import type { GameCommand } from '../game/session';
import { getTensionBetween } from '../game/state';
import type { FactionId, GameState, MilitaryUnitState } from '../types/game';
import { spriteUrl } from '../features/map/sprites';
import { factionColor } from '../ui/factionVisuals';
import './MilitaryPanel.css';

/** Small pieces the sections of the military panel share. */

export interface SectionProps {
  game: GameState;
  me: FactionId;
  send: (command: GameCommand) => boolean;
}

const pictures = new Map<string, string>();

/** A unit's pixel sprite, the same one the map uses, in its owner's colour. */
export const UnitGlyph = ({ type, owner, size = 34 }: { type: UnitType; owner: FactionId; size?: number }) => {
  const key = `${type}|${owner}`;
  let url = pictures.get(key);
  if (!url) {
    url = spriteUrl(type, factionColor(owner));
    pictures.set(key, url);
  }
  return <img className="mil-glyph" src={url} alt="" width={size} draggable={false} />;
};

export const paint = (faction: FactionId | null | undefined): CSSProperties =>
  ({ '--mil-faction': factionColor(faction) }) as CSSProperties;

const strengthTone = (strength: number): string => (strength >= 60 ? 'good' : strength >= 30 ? 'warn' : 'bad');

export const UnitRow = ({ unit, checked, note, onToggle }: {
  unit: MilitaryUnitState; checked: boolean; note: string; onToggle: () => void;
}) => (
  <label className={`mil-unit${checked ? ' mil-unit-on' : ''}`} style={paint(unit.owner)}>
    <input type="checkbox" checked={checked} onChange={onToggle} />
    <UnitGlyph type={unit.type as UnitType} owner={unit.owner} />
    <span className="mil-unit-main">
      <span className="mil-unit-name">{unitSpec(unit).name}</span>
      <span className="mil-unit-note">{note}</span>
    </span>
    <span className={`mil-strength mil-${strengthTone(unit.strength)}`}>
      <b>{unit.strength}</b>
      <i><span style={{ width: `${unit.strength}%` }} /></i>
      <span className="mil-sr">strength</span>
    </span>
  </label>
);

export const costText = (cost: ActionCost): string =>
  [
    `${cost.ap} action ${cost.ap === 1 ? 'point' : 'points'}`,
    cost.eo ? `${cost.eo} economy` : '',
    cost.ip ? `${cost.ip} influence` : '',
    cost.legitimacy ? `${cost.legitimacy} legitimacy` : '',
  ].filter(Boolean).join(', ');

/** What an attack on a treaty partner throws away. */
export interface Breach {
  partner: string;
  treaties: string[];
  losses: string[];
}

const HOSTILE: readonly OperationType[] = ['invasion', 'strike', 'blockade', 'intercept', 'nuclear_alert'];

/** Set when this order would tear up a treaty of the player's. Such an order is asked about once more before it goes out. */
export const breachOf = (
  game: GameState, me: FactionId, operation: OperationType, preview: Pick<OperationPreview, 'target' | 'tension' | 'cost'>,
): Breach | null => {
  const { target } = preview;
  if (!target || !HOSTILE.includes(operation) || !hasTreaty(game, me, target)) return null;
  const partner = game.factions[target].shortName;
  const treaties = getTensionBetween(game, me, target)?.treaties ?? [];
  const helps = Object.values(game.zones).some(z => z.controller === me && homeDefence(game, z.id)?.partners.includes(partner));
  const anger = preview.tension.find(t => t.faction === target)?.amount ?? 0;
  return {
    partner,
    treaties: [...treaties],
    losses: [
      `${treaties.length > 1 ? 'Treaties' : 'Treaty'}: ${treaties.join(', ')}`,
      `Free passage through ${partner}'s zones`,
      ...(helps ? [`${partner}'s help in defending your home`] : []),
      ...(preview.cost.legitimacy ? [`${preview.cost.legitimacy} legitimacy`] : []),
      ...(anger > 0 ? [`Calm: tension rises by ${tensionStep(anger)}`] : []),
      'Trust: new treaties get harder to sign',
    ],
  };
};

export const Empty = ({ children }: { children: ReactNode }) => <p className="mil-empty">{children}</p>;
