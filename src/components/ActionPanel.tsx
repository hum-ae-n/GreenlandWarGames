import { useMemo, useState } from 'react';
import type { ActionCategory, FactionId } from '../types/game';
import { GAME_ACTIONS, nextTreaty } from '../game/actions';
import type { PolicyAction } from '../game/actions';
import { relationOf } from '../game/commands/effects';
import type { PanelProps } from '../game/session';
import { ProjectCards } from '../features/projects';
import { ActionPips, CostTags, FactionPicker, OrderNoteBox } from '../features/zone/OrderBits';
import { OrderIcon } from '../features/zone/OrderIcon';
import { OutlookRow } from '../features/zone/OutlookBits';
import { policyOutlook } from '../features/zone/outlook';
import { useOrder } from '../features/zone/useOrder';
import './ActionPanel.css';

export interface ActionPanelProps extends PanelProps {
  selectedZone: string | null;
  /** Brings a zone into view on the map. */
  onShowZone?: (zoneId: string) => void;
}

const CATEGORIES: { id: ActionCategory; name: string }[] = [
  { id: 'diplomatic', name: 'Diplomacy' },
  { id: 'economic', name: 'Economy' },
  { id: 'military', name: 'Military' },
  { id: 'covert', name: 'Covert' },
];

export const ActionPanel: React.FC<ActionPanelProps> = ({ session, dispatch, onClose, selectedZone, onShowZone }) => {
  const { game } = session;
  const player = game.playerFaction;
  const [category, setCategory] = useState<ActionCategory>('diplomatic');
  const [target, setTarget] = useState<FactionId | null>(null);
  const { note, send, clear } = useOrder(dispatch);

  const factions = (Object.keys(game.factions) as FactionId[]).filter(id => id !== player && relationOf(game, player, id));
  const actions = GAME_ACTIONS.filter(action => action.category === category);
  const zone = selectedZone ? game.zones[selectedZone] : null;

  const orders = useMemo(
    () => GAME_ACTIONS.filter(action => action.category === category).map(action => {
      const command = {
        type: 'policy', actionId: action.id,
        target: action.needsTarget ? target ?? undefined : undefined,
        zoneId: action.needsOwnZone ? selectedZone ?? undefined : undefined,
      } as const;
      return { action, command, outlook: policyOutlook(session, command) };
    }),
    [session, category, target, selectedZone],
  );

  /** What this order is aimed at. */
  const aim = (action: PolicyAction): string | null => {
    if (action.needsOwnZone) return zone && zone.controller === player ? `In ${zone.name}` : null;
    if (!action.needsTarget || !target) return null;
    const name = game.factions[target].shortName;
    if (action.id !== 'propose_treaty') return `Aimed at ${name}`;
    const treaty = nextTreaty(game, player, target);
    return treaty && `${name}: ${treaty}`;
  };

  return (
    <>
    <ProjectCards session={session} dispatch={dispatch} onShowZone={onShowZone} />
    <section className="act-panel" aria-label="National policy">
      <header className="act-header">
        <h2>National policy</h2>
        <ActionPips game={game} />
        {onClose && (
          <button type="button" className="act-close" onClick={onClose} aria-label="Close policies">
            <OrderIcon name="close" />
          </button>
        )}
      </header>

      <div className="act-tabs" role="group" aria-label="Policy categories">
        {CATEGORIES.map(({ id, name }) => (
          <button
            key={id} type="button" aria-pressed={category === id} onClick={() => setCategory(id)}
            className={`act-tab ${category === id ? 'act-tab-on' : ''}`}
          >
            <OrderIcon name={id} />{name}
          </button>
        ))}
      </div>

      {actions.some(action => action.needsTarget) && (
        <div className="act-block">
          <h3>Who is it about?</h3>
          <FactionPicker game={game} factions={factions} value={target} onChange={setTarget} label="Target faction" />
        </div>
      )}

      <OrderNoteBox note={note} onDismiss={clear} />

      <ul className="act-list" key={category}>
        {orders.map(({ action, command, outlook }) => {
          const subject = aim(action);
          return (
            <li key={action.id}>
              <button type="button" className="act-order" disabled={!outlook.ok} onClick={() => send(command)}>
                <span className="act-name">{action.name}</span>
                <span className="act-effect">{outlook.text}</span>
                {subject && <span className="act-aim">{subject}</span>}
                {!outlook.ok && <span className="act-reason">{outlook.reason}</span>}
                <OutlookRow game={game} outlook={outlook} />
                <CostTags cost={outlook.cost} />
              </button>
            </li>
          );
        })}
      </ul>
    </section>
    </>
  );
};
