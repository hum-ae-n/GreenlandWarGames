import { Suspense, lazy, useId, useMemo, useState } from 'react';
import type { ActionCategory, FactionId } from '../types/game';
import { NO_BENEFIT, describePolicy, nextTreaty, policiesOf, policyInForce } from '../game/actions';
import type { PolicyAction } from '../game/actions';
import { describeCost, relationOf, signed } from '../game/commands/effects';
import { ICEBREAKER, PORT } from '../game/commands/projects';
import { diplomacyPrice, tensionReasons, treatyOdds } from '../game/reputation';
import { repeatNote } from '../game/rules';
import type { GameSession, PanelProps } from '../game/session';
import { treatyTerms } from '../game/treaties';
import { isGuideOn } from '../features/guide/progress';
import { More, MoreButton } from '../features/feedback/More';
import { Price, Sign, effectOf } from '../features/feedback/Signs';
import { ProjectCards } from '../features/projects';
import { ActionPips, FactionPicker, OrderNoteBox, isSpent } from '../features/zone/OrderBits';
import { OrderIcon } from '../features/zone/OrderIcon';
import { OutlookRow } from '../features/zone/OutlookBits';
import { policyOutlook } from '../features/zone/outlook';
import type { OrderOutlook } from '../features/zone/outlook';
import { useOrder } from '../features/zone/useOrder';
import { Icon } from '../ui/Icon';
import type { IconName } from '../ui/Icon';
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

const ICONS: Record<string, IconName> = {
  propose_treaty: 'handshake', arctic_council_motion: 'legitimacy', diplomatic_protest: 'warning', resource_extraction: 'oil', shipping_investment: 'anchor',
  icebreaker_construction: 'icebreaker', naval_patrol: 'sonar', military_exercise: 'military', base_expansion: 'shield', show_of_force: 'threat',
  intelligence_gathering: 'eye', influence_campaign: 'influence', carrier_group: 'military', ice_convoy: 'ice', silk_loan: 'coins', green_standard: 'seed',
};

/** What an order brings later, where trying it out shows nothing yet. */
const PROMISES: Record<string, { value: string; what: string }> = {
  shipping_investment: { value: `+${PORT.perTurn}`, what: 'economy' },
  icebreaker_construction: { value: `+${ICEBREAKER.capacity}`, what: 'icebreakers' },
};

/** So many numbers fit beside the price. The rest is behind "More". */
const MOST_SIGNS = 3;

/** The numbers an order changes, as pictures. */
const Effects: React.FC<{ session: GameSession; actionId: string; outlook: OrderOutlook }> = ({ session: { game }, actionId, outlook }) => {
  const { chance, chips, relations } = outlook;
  const signs = [
    ...chips.flatMap(({ text, good }) => { const sign = effectOf(text); return sign ? [<Sign key={text} {...sign} good={good} />] : []; }),
    ...relations.flatMap(({ faction, amount, level, worse }) => (amount === null && !level ? [] : [
      <Sign key={faction} value={amount === null ? (worse ? '+' : '−') : signed(amount)} what="tension" with={faction} name={game.factions[faction].shortName} good={!worse} />,
    ])),
  ].slice(0, MOST_SIGNS);
  const promise = PROMISES[actionId];
  return (
    <span className="signs act-signs">
      {chance && <span className={`sign act-chance${chance.risk ? ' is-bad' : ''}`}><Icon name="dice" size={15} />{chance.percent}%<span className="sign__sr"> {chance.risk ? 'risk of exposure' : 'chance'}</span></span>}
      {promise && signs.length === 0 && <Sign {...promise} good />}
      {signs}
    </span>
  );
};

/** "Seen as warlike +8%. Technology -12%." */
const listed = (reasons: { label: string; percent: number }[]): string =>
  reasons.map(({ label, percent }) => `${label} ${signed(percent)}%`).join('. ');

/** In the first turns the panel opens where something can be ordered at once, and later where most of it is decided. */
const EARLY = 3;

/** An order for a first lesson: nobody to aim it at, no zone to pick, and nothing that alarms anybody. */
const isHarmless = ({ category, needsTarget, needsOwnZone }: PolicyAction): boolean =>
  !needsTarget && !needsOwnZone && (category === 'economic' || category === 'diplomatic');

/** Money before talk. Never the military, which a new player would meet just before being told what it does to the alert. */
const openingCategory = (session: GameSession): ActionCategory => {
  const { game } = session;
  if (game.turn > EARLY && !(game.guided && isGuideOn(session))) return 'diplomatic';
  const ready = policiesOf(game.playerFaction)
    .filter(action => isHarmless(action) && policyOutlook(session, { type: 'policy', actionId: action.id }).ok);
  return (ready.find(action => action.category === 'economic') ?? ready[0])?.category ?? 'diplomatic';
};

interface RowProps {
  session: GameSession;
  action: PolicyAction;
  outlook: OrderOutlook;
  /** What it is aimed at. */
  subject: string | null;
  /** The mark the walkthrough looks for. */
  marked: boolean;
  onGive(): void;
  /** What only this order has to say. */
  children?: React.ReactNode;
}

/** One order on one line: a picture, a name, a price, the numbers it changes. A lock when it cannot be given. The rest is behind "More". */
const PolicyRow: React.FC<RowProps> = ({ session: { game }, session, action, outlook, subject, marked, onGive, children }) => {
  const [open, setOpen] = useState(false);
  const id = useId();
  const player = game.playerFaction;
  const until = policyInForce(game, player, action);
  // Why the same order costs more than it did an hour ago. One that is used up has no price at all.
  const again = outlook.ok ? repeatNote(game, player, action.id) : null;
  const usedUp = !outlook.ok && /^Already done/.test(outlook.reason ?? '');
  /** It would burn money and do nothing, which is said in place of the price. */
  const idle = !outlook.ok && !!outlook.reason?.startsWith(NO_BENEFIT);
  const price = [outlook.cost.ap > 0 && `${outlook.cost.ap} AP`, describeCost(outlook.cost)].filter(Boolean).join(', ');
  return (
    <li className={`act-row${action.only ? ' act-own' : ''}${outlook.ok ? '' : ' is-off'}`}>
      <button
        type="button" className="act-order" disabled={!outlook.ok} onClick={onGive} aria-label={action.name} data-guide={marked ? 'policy' : undefined}
        aria-description={outlook.ok ? `${price}${subject ? `. ${subject}` : ''}` : outlook.reason}
      >
        <span className="act-icon"><Icon name={ICONS[action.id] ?? 'actions'} size={22} /></span>
        <span className="act-name">{action.name}</span>
        <span className="act-numbers">
          {usedUp ? <span className="act-used"><Icon name="check" size={15} />Done</span> : idle ? <span className="act-used is-idle">{NO_BENEFIT}</span> : <Price cost={outlook.cost} />}
          {again && <span className="act-again" role="img" aria-label="Dearer than the first one today"><Icon name="chevronUp" size={14} /></span>}
          {!usedUp && !idle && <Effects session={session} actionId={action.id} outlook={outlook} />}
        </span>
        {!outlook.ok && !usedUp && <Icon name="lock" size={16} className="act-lock" />}
      </button>
      <MoreButton about={action.name} open={open} onToggle={() => setOpen(!open)} controls={id} small />
      {open && (
        <div id={id} className="act-told">
          {!outlook.ok && !isSpent(game, outlook.reason) && <p className="act-reason">{outlook.reason}</p>}
          {action.only && <p className="act-only">Only {game.factions[player].shortName} has this order</p>}
          {subject && <p className="act-aim">{subject}</p>}
          <p>{describePolicy(game, player, action)}</p>
          <OutlookRow game={game} outlook={outlook} />
          {again && <p className="act-reason">{again}</p>}
          {children}
          {until !== null && <p className="act-force">In force until the end of turn {until}.</p>}
        </div>
      )}
    </li>
  );
};

export const ActionPanel: React.FC<ActionPanelProps> = ({ session, dispatch, onClose, selectedZone, onShowZone }) => {
  const { game } = session;
  const player = game.playerFaction;
  const [category, setCategory] = useState<ActionCategory>(() => openingCategory(session));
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

  /** The walkthrough points here: a trade that can be made now. In any other list it points at the Economy tab instead. */
  const marked = orders.find(({ action, outlook }) => outlook.ok && category === 'economic' && isHarmless(action))?.action.id;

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
        <h2>Policy</h2>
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
            {own?.category === id && <i className="act-star"><span>Your own order is here</span></i>}
          </button>
        ))}
      </div>

      {actions.some(action => action.needsTarget) && (
        <div className="act-block">
          <h3>With whom?</h3>
          <FactionPicker game={game} factions={factions} value={target} onChange={setTarget} label="With whom?" />
        </div>
      )}

      <OrderNoteBox note={note} onDismiss={clear} />
      {category === 'diplomatic' && game.turn > 1 && <Suspense fallback={null}><EndingTreaties session={session} send={send} /></Suspense>}

      <ul className="act-list" key={category}>
        {orders.map(({ action, command, outlook }) => (
          <PolicyRow
            key={action.id} session={session} action={action} outlook={outlook} subject={aim(action)}
            marked={action.id === marked} onGive={() => send(command)}
          >
            {action.id === 'propose_treaty' && outlook.ok && treatyParts.length > 0 && (
              <p>In that chance: {treatyParts.map(({ label, points }) => `${label} ${signed(Math.round(points))}`).join('. ')}.</p>
            )}
            {action.id === 'propose_treaty' && next && <p className="act-terms">{treatyTerms(game, next)}</p>}
          </PolicyRow>
        ))}
      </ul>
      {why.length > 0 && <More about="these prices">{why.map(line => <p key={line} className="act-why">{line}</p>)}</More>}
    </section>
    </>
  );
};
