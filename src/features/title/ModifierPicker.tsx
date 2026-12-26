import { useState } from 'react';
import { MAX_MODIFIERS, MODIFIERS, canCombine } from '../../game/modifiers';
import type { ModifierId, ModifierInfo } from '../../game/modifiers';
import { Icon } from '../../ui/Icon';
import { howToOpen, modifierUnlocks, readProfile } from '../career/profile';
import './ModifierPicker.css';

interface ModifierPickerProps {
  chosen: ModifierId[];
  onChange(chosen: ModifierId[]): void;
}

const FEEL: Record<ModifierInfo['feel'], string> = { easier: 'Easier', harder: 'Harder', different: 'Different' };

const nameOf = (id: ModifierId): string => MODIFIERS.find(m => m.id === id)?.name ?? id;

const clashing = (info: ModifierInfo, chosen: ModifierId[]): ModifierId[] =>
  chosen.filter(id => info.clashes?.includes(id) || MODIFIERS.find(m => m.id === id)?.clashes?.includes(info.id));

/** One to three of the open modifiers that may be played together. */
const roll = (open: ModifierId[]): ModifierId[] => {
  const pool = [...open];
  const picked: ModifierId[] = [];
  const wanted = 1 + Math.floor(Math.random() * MAX_MODIFIERS);
  while (pool.length > 0 && picked.length < wanted) {
    const [id] = pool.splice(Math.floor(Math.random() * pool.length), 1);
    if (canCombine([...picked, id])) picked.push(id);
  }
  return picked;
};

/** Up to three optional twists. Locked ones say how to open them. */
export const ModifierPicker: React.FC<ModifierPickerProps> = ({ chosen, onChange }) => {
  const [{ played }] = useState(readProfile);
  const unlocks = modifierUnlocks();
  const open = unlocks.filter(u => played >= u.needs).map(u => u.info.id);
  const full = chosen.length >= MAX_MODIFIERS;

  return (
    <section className="pick-mods" id="pick-mods" aria-labelledby="pick-mods-title">
      <header>
        <h3 id="pick-mods-title">Modifiers</h3>
        <p role="status">
          {full
            ? `${MAX_MODIFIERS} of ${MAX_MODIFIERS}. Drop one to pick another.`
            : `${chosen.length} of ${MAX_MODIFIERS}`}
        </p>
        <button type="button" onClick={() => onChange(roll(open))}><Icon name="dice" size={18} />Random</button>
        <button type="button" disabled={chosen.length === 0} onClick={() => onChange([])}>Clear</button>
      </header>
      <ul>
        {unlocks.map(({ info, needs }) => {
          const locked = played < needs;
          const on = chosen.includes(info.id);
          const clash = on ? [] : clashing(info, chosen);
          const blocked = !on && (locked || clash.length > 0 || full);
          return (
            <li key={info.id}>
              {/* Stays in the tab order when it cannot be chosen, so that the reason can be read. */}
              <button
                type="button"
                className={`pick-mod pick-mod--${info.feel}${locked ? ' is-locked' : ''}`}
                aria-pressed={on}
                aria-disabled={blocked}
                onClick={() => {
                  if (blocked) return;
                  onChange(on ? chosen.filter(id => id !== info.id) : [...chosen, info.id]);
                }}
              >
                <span className="pick-mod__head">
                  <Icon name={locked ? 'lock' : on ? 'check' : 'dice'} size={16} />
                  <strong>{info.name}</strong>
                  <em>{FEEL[info.feel]}</em>
                </span>
                <span>{info.text}</span>
                {locked && <small>{howToOpen(needs)} ({played} so far)</small>}
                {!locked && clash.length > 0 && <small>Cannot be combined with {clash.map(nameOf).join(' or ')}</small>}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
};
