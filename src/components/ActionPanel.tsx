import { Suspense, lazy, useMemo, useState } from 'react';
import type { ActionCategory, FactionId } from '../types/game';
import { describePolicy, nextTreaty, policiesOf, policyInForce } from '../game/actions';
import type { PolicyAction } from '../game/actions';
import { relationOf, signed } from '../game/commands/effects';
import { diplomacyPrice, tensionReasons, treatyOdds } from '../game/reputation';
import { repeatNote } from '../game/rules';
import type { PanelProps } from '../game/session';
import { treatyTerms } from '../game/treaties';
import { ProjectCards } from '../features/projects';
import { ActionPips, CostTags, FactionPicker, OrderNoteBox, isSpent } from '../features/zone/OrderBits';
import { OrderIcon } from '../features/zone/OrderIcon';
import { OutlookRow } from '../features/zone/OutlookBits';
import { policyOutlook } from '../features/zone/outlook';
import { useOrder } from '../features/zone/useOrder';
import './ActionPanel.css';

// No paper runs out on the first turn.
const EndingTreaties = lazy(() => import('../features/contracts/EndingTreaties').then(m => ({ default: m.EndingTreaties })));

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

/** "Seen as warlike +8%. Technology -12%." */
const listed = (reasons: { label: string; percent: number }[]): string =>
  reasons.map(({ label, percent }) => `${label} ${signed(percent)}%`).join('. ');

export const ActionPanel: React.FC<ActionPanelProps> = ({ session, dispatch, onClose, selectedZone, onShowZone }) => {
  const { game } = session;
  const player = game.playerFaction;
  const [category, setCategory] = useState<ActionCategory>('diplomatic');
  const [target, setTarget] = useState<FactionId | null>(null);
  const { note, send, clear } = useOrder(dispatch, game.turn);

  const factions = (Object.keys(game.factions) as FactionId[]).filter(id => id !== player && relationOf(game, player, id));
  const all = policiesOf(player);
  const own = all.find(action => action.only);
  const actions = all.filter(action => action.category === category);
  const zone = selectedZone ? game.zones[selectedZone] : null;

  const orders = useMemo(
    () => policiesOf(player).filter(action => action.category === category).map(action => {
      const command = {
        type: 'policy', actionId: action.id,
        target: action.needsTarget ? target ?? undefined : undefined,
        zoneId: action.needsOwnZone ? selectedZone ?? undefined : undefined,
      } as const;
      return { action, command, outlook: policyOutlook(session, command) };
    }),
    [session, player, category, target, selectedZone],
  );

  /** Orders that wait for a partner all say the same thing. It is said once, by the question. */
  const waiting = target ? [] : orders.flatMap(({ action, outlook }) =>
    action.needsTarget && !outlook.ok && outlook.reason && !isSpent(game, outlook.reason) ? [outlook.reason] : []);
  const ask = waiting.sort((a, b) => waiting.filter(r => r === b).length - waiting.filter(r => r === a).length)[0];

  /** The treaty they would sign next. */
  const next = target ? nextTreaty(game, player, target) : null;

  /** What this order is aimed at. */
  const aim = (action: PolicyAction): string | null => {
    if (action.needsOwnZone) return zone && zone.controller === player ? `In ${zone.name}` : null;
    if (!action.needsTarget || !target) return null;
    const name = game.factions[target].shortName;
    if (action.id !== 'propose_treaty') return `Aimed at ${name}`;
    return next && `${name}: ${next}`;
  };

  /** Why the numbers below are not the usual ones. */
  const price = category === 'diplomatic' ? diplomacyPrice(game, player) : 0;
  const tense = category === 'economic' ? [] : tensionReasons(game, player, category === 'military');
  const why = [
    price ? `Your name for diplomacy changes the influence price of orders to others by ${signed(price)}%.` : '',
    tense.length > 0 ? `Tension from these orders: ${listed(tense)}.` : '',
  ].filter(Boolean);

  /** What moves the chance of a treaty besides relations. */
  const treatyParts = target && category === 'diplomatic' ? treatyOdds(game, player, target).parts : [];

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
            {own?.category === id && <i className="act-star" title={`Only you: ${own.name}`}><span>Your own order is here</span></i>}
          </button>
        ))}
      </div>

      {actions.some(action => action.needsTarget) && (
        <div className="act-block">
          <h3>Who is it about?</h3>
          {ask && <p className="act-ask" id="act-ask">{ask}</p>}
          <FactionPicker game={game} factions={factions} value={target} onChange={setTarget} label="Target faction" />
        </div>
      )}

      <OrderNoteBox note={note} onDismiss={clear} />
      {category === 'diplomatic' && game.turn > 1 && <Suspense fallback={null}><EndingTreaties session={session} send={send} /></Suspense>}
      {why.map(line => <p key={line} className="act-why">{line}</p>)}

      <ul className="act-list" key={category}>
        {orders.map(({ action, command, outlook }) => {
          const subject = aim(action);
          const until = policyInForce(game, player, action);
          // Why the same order costs more than it did an hour ago. A refusal says it already.
          const again = repeatNote(game, player, action.id);
          return (
            <li key={action.id}>
              <button
                type="button" className={`act-order ${action.only ? 'act-own' : ''}`} disabled={!outlook.ok} onClick={() => send(command)}
                aria-describedby={ask && outlook.reason === ask ? 'act-ask' : undefined}
              >
                {action.only && <span className="act-only">Only {game.factions[player].shortName} has this order</span>}
                <span className="act-name">{action.name}</span>
                <CostTags cost={outlook.cost} />
                {again && !outlook.reason?.includes(again) && <span className="act-again">{again}</span>}
                {subject && <span className="act-aim">{subject}</span>}
                <OutlookRow game={game} outlook={outlook} />
                {action.id === 'propose_treaty' && outlook.ok && treatyParts.length > 0 && (
                  <span className="act-parts">
                    In that chance: {treatyParts.map(({ label, points }) => `${label} ${signed(Math.round(points))}`).join('. ')}.
                  </span>
                )}
                {action.id === 'propose_treaty' && next && <span className="act-terms">{treatyTerms(game, next)}</span>}
                <span className="act-effect">{describePolicy(game, player, action)}</span>
                {until !== null && <span className="act-force">In force until the end of turn {until}.</span>}
                {!outlook.ok && outlook.reason !== ask && !isSpent(game, outlook.reason) && <span className="act-reason">{outlook.reason}</span>}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
    </>
  );
};
