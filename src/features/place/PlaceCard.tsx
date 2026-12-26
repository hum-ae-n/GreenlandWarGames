import { useId, useMemo } from 'react';
import type { CSSProperties, HTMLAttributes, ReactNode } from 'react';
import { PixelPortrait } from '../../components/PixelArt';
import { ZONE_LINES } from '../../data/zoneFacts';
import { landmarkIn, landmarkInfo, landmarkWorth } from '../../game/landmarks';
import type { NextStep } from '../../game/nextStep';
import type { ActionCost } from '../../game/rules';
import { apOf } from '../../game/rules';
import type { Dispatch, GameSession } from '../../game/session';
import type { FactionId, GameState } from '../../types/game';
import { FACTION_VISUALS, factionColor } from '../../ui/factionVisuals';
import { Burst } from '../juice';
import { emblemUrl } from '../map/emblems';
import { useSettings } from '../settings/settingsStore';
import { NoActionsNote, isSpent } from '../zone/OrderBits';
import { OrderIcon } from '../zone/OrderIcon';
import type { OrderIconName } from '../zone/OrderIcon';
import { bestOrders, effectOf } from './orders';
import type { PlaceOrder, ZoneOrders } from './orders';
import { PLACE_SCENES, momentOf } from './scenes';
import { threatOf } from './threat';
import type { PlaceThreat, ThreatKind } from './threat';
import { Vignette } from './Vignette';
import './PlaceCard.css';

/** The richest three of what a zone gives, nothing that is not there. */
export const bestYields = (game: GameState, zoneId: string): { icon: OrderIconName & keyof GameState['zones'][string]['resources']; label: string; word: string; value: number }[] => {
  const { resources } = game.zones[zoneId];
  return ([['oil', 'Oil', 'oil'], ['gas', 'Gas', 'gas'], ['minerals', 'Minerals', 'ore'], ['fish', 'Fish', 'fish'], ['shipping', 'Shipping', 'sea']] as const)
    .map(([icon, label, word]) => ({ icon, label, word, value: resources[icon] })).filter(y => y.value > 0)
    .sort((a, b) => b.value - a.value).slice(0, 3);
};

/** Why the obvious order is missing, for a zone that nobody holds. Weather and ice have the line above. */
export const missingClaim = (game: GameState, zoneId: string, { orders, pointless }: ZoneOrders, threat: PlaceThreat): string | null => {
  if (game.zones[zoneId].controller || orders.some(o => o.id === 'claim') || threat.kind === 'storm' || threat.kind === 'ice') return null;
  const why = pointless.find(p => p.names.includes('Claim territory'))?.reason ?? '';
  return /neighbouring zone/.test(why) ? 'Too far to claim. Start next door.' : why || null;
};

const SIGNS: Partial<Record<ThreatKind, OrderIconName>> = { storm: 'ice', ice: 'ice', contest: 'operation', none: 'intel' };

const ThreatLine: React.FC<{ threat: PlaceThreat }> = ({ threat: { kind, by, text, tone, support } }) => {
  const face = by && FACTION_VISUALS[by].leader;
  return (
    <p className={`place__threat is-${tone}`} style={{ '--place-by': factionColor(by) } as CSSProperties}>
      {face ? <PixelPortrait leader={face} size={28} mood={tone === 'bad' ? 'angry' : 'neutral'} /> : <OrderIcon name={SIGNS[kind] ?? 'intel'} size={18} />}
      <span>{text}</span>
      {support !== undefined && (
        <span className="place__meter" role="img" aria-label={`${support} of 100 support`}><b>{support}</b><i><i style={{ width: `${support}%` }} /></i></span>
      )}
    </p>
  );
};

const Coin: React.FC<{ icon: OrderIconName; amount?: number; label: string }> = ({ icon, amount, label }) =>
  amount ? <span className="place__coin" role="img" aria-label={`${amount} ${label}`}><OrderIcon name={icon} size={13} />{amount}</span> : null;

const Price: React.FC<{ cost: ActionCost }> = ({ cost }) => (
  <span className="place__price">
    {cost.ap > 0 && <b>{cost.ap} AP</b>}
    <Coin icon="influence" amount={cost.ip} label="influence" />
    <Coin icon="economy" amount={cost.eo} label="economy" />
    <Coin icon="legitimacy" amount={cost.legitimacy} label="legitimacy" />
    {!cost.ap && !cost.ip && !cost.eo && !cost.legitimacy && <b>Free</b>}
  </span>
);

/** Who will mind, as dots in their colours. The full list has the numbers. */
const Upset: React.FC<{ game: GameState; powers: FactionId[] }> = ({ game, powers }) => powers.length === 0 ? null : (
  <span className="place__upset" role="img" aria-label={`Tension rises with ${powers.map(p => game.factions[p].shortName).join(', ')}`}>
    <svg width="8" height="8" viewBox="0 0 8 8" aria-hidden="true"><path d="M4 0 8 7H0z" fill="currentColor" /></svg>
    {powers.map(p => <i key={p} style={{ background: factionColor(p) }} />)}
  </span>
);

interface CardOrderProps {
  session: GameSession;
  zoneId: string;
  order: PlaceOrder;
  onGive(order: PlaceOrder): void;
}

const CardOrder: React.FC<CardOrderProps> = ({ session, zoneId, order, onGive }) => {
  const id = useId();
  const { game } = session;
  const { ok, reason, cost, relations } = order.outlook;
  const kind = order.id === 'operation' ? ' zone-order-plan' : order.id === 'campaign' ? ' zone-order-support' : order.id === 'answer_campaign' ? ' zone-order-support is-answer' : '';
  return (
    <button
      type="button" className={`zone-order place__order${kind}`} disabled={!ok} data-guide={order.id === 'claim' && ok ? 'claim' : undefined}
      aria-labelledby={`${id}n`} aria-describedby={`${id}d`} onClick={() => onGive(order)}
    >
      <span id={`${id}n`} className="zone-order-name"><OrderIcon name={order.icon} />{order.name}</span>
      <span id={`${id}d`} className="place__terms">
        {ok ? <span className="place__effect">{effectOf(session, order, zoneId)}</span> : !isSpent(game, reason) && <span className="zone-order-reason">{reason}</span>}
        {ok && <Upset game={game} powers={relations.filter(r => r.worse).map(r => r.faction)} />}
        <Price cost={cost} />
      </span>
    </button>
  );
};

export interface PlaceCardProps {
  session: GameSession;
  dispatch: Dispatch;
  zoneId: string;
  zoneOrders: ZoneOrders;
  step: NextStep | null;
  /** What the player has just paid to learn. */
  report?: ReactNode;
  /** Makes the head of the card a handle for a finger. */
  handle?: HTMLAttributes<HTMLElement>;
  onGive(order: PlaceOrder): void;
  onMore(): void;
  onClose?: () => void;
}

/** A place at a glance: what it is, whose, what it gives, who is after it, and what to do about that. */
export const PlaceCard: React.FC<PlaceCardProps> = ({ session, dispatch, zoneId, zoneOrders, step, report, handle, onGive, onMore, onClose }) => {
  const { reducedMotion } = useSettings();
  const { game } = session;
  const zone = game.zones[zoneId];
  const owner = zone.controller;
  const landmark = landmarkIn(game, zoneId);
  const moment = useMemo(() => momentOf(game, zoneId), [game, zoneId]);
  const threat = useMemo(() => threatOf(game, zoneId), [game, zoneId]);
  const orders = bestOrders(session, zoneId, zoneOrders.orders, step);
  const missing = missingClaim(game, zoneId, zoneOrders, threat);
  const spent = apOf(game, game.playerFaction) <= 0;
  return (
    <div className="place" key={zoneId}>
      <header className="place__top" {...handle}>
        <Vignette scene={PLACE_SCENES[zoneId] ?? PLACE_SCENES.laptev} moment={moment} still={reducedMotion} />
        <div className="place__what">
          <h3 className="zone-name juice-host">
            {zone.name}
            <Burst run={owner === game.playerFaction ? 1 : 0} tone="good" size="small" />
          </h3>
          {landmark ? (
            <p className="place__landmark"><OrderIcon name="landmark" size={15} /><span>{landmarkInfo(landmark.id).name} <b>+{landmarkWorth(game, zoneId)}<i className="place__sr"> points</i></b></span></p>
          ) : <p className="place__line">{ZONE_LINES[zoneId]}</p>}
          <div className="place__facts">
            <span className="zone-owner place__owner">
              {owner && <img src={emblemUrl(owner)} alt="" width={18} height={18} />}
              {owner ? game.factions[owner].shortName : 'Unclaimed'}
            </span>
            <ul className="zone-stats">
              {bestYields(game, zoneId).map(({ icon, label, word, value }) => (
                <li key={icon} role="img" aria-label={`${label}: ${value}`}><OrderIcon name={icon} size={14} />{word} <b>{value}</b></li>
              ))}
            </ul>
          </div>
        </div>
        {onClose && (
          <button type="button" className="zone-close" onClick={onClose} aria-label="Close zone"><OrderIcon name="close" size={16} /></button>
        )}
      </header>
      <ThreatLine threat={threat} />
      {report}
      {spent && <NoActionsNote game={game} dispatch={dispatch} />}
      <div className="place__orders">
        {orders.map(order => <CardOrder key={order.id} session={session} zoneId={zoneId} order={order} onGive={onGive} />)}
        {missing && orders.length < 2 && <p className="place__missing">{missing}</p>}
        <button type="button" className="place__more" onClick={onMore}>More orders<OrderIcon name="chevron" size={14} /></button>
      </div>
    </div>
  );
};
