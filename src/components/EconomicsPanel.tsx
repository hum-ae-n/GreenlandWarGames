import { useState } from 'react';
import type { FactionId, SanctionType, TradeDealType } from '../types/game';
import {
  chainLoss, dealCalm, dealIncome, getEconomicSummary, SANCTION_TEMPLATES, TRADE_DEAL_TEMPLATES,
} from '../game/economics';
import { tensionStep } from '../game/drama';
import type { EconomicState, SupplyChainDependency, TradeDeal } from '../game/economics';
import { previewCommand } from '../game/commands';
import {
  cancelTension, DEAL_TYPES, dealOdds, LIFT_TENSION, SANCTION_TYPES, TRADERS,
} from '../game/commands/deals';
import { calculateDealEffects } from '../game/commands/economyData';
import { describeDelta, mergeDelta, signed } from '../game/commands/effects';
import { ICEBREAKER, PORT, projectsOf, VENTURE, venturePause } from '../game/commands/projects';
import type { Project } from '../game/commands/projects';
import type { GameSession, PanelProps } from '../game/session';
import { ActionPips, CostTags, FactionPicker, OrderNoteBox } from '../features/zone/OrderBits';
import { OrderIcon } from '../features/zone/OrderIcon';
import { useOrder } from '../features/zone/useOrder';
import './EconomicsPanel.css';

type Tab = 'overview' | 'deals' | 'sanctions' | 'supply';

const TABS: { id: Tab; name: string }[] = [
  { id: 'overview', name: 'Overview' },
  { id: 'deals', name: 'Deals' },
  { id: 'sanctions', name: 'Sanctions' },
  { id: 'supply', name: 'Supply' },
];

const CHAIN_NAMES: Record<SupplyChainDependency['type'], string> = {
  energy_import: 'Energy imports',
  rare_earth_minerals: 'Rare earth minerals',
  food_supplies: 'Food supplies',
  shipping_services: 'Shipping services',
  military_equipment: 'Military equipment',
};

const durationText = (turns: number): string => (turns > 0 ? `${turns} turns` : 'Until cancelled');

const perTurn = (deal: Pick<TradeDeal, 'effects' | 'factions'>, faction: FactionId): string => {
  const calm = dealCalm(deal as TradeDeal);
  const parts = [describeDelta(dealIncome(deal as TradeDeal, faction)), calm ? `${signed(-calm)} tension` : ''];
  return parts.filter(Boolean).join(', ') || 'nothing';
};

const projectPays = (project: Project): string =>
  project.kind === 'venture' ? `+${VENTURE.perTurn} economy a turn`
    : project.kind === 'port' ? `+${PORT.perTurn} economy a turn`
    : `+${ICEBREAKER.capacity} icebreakers on delivery`;

const contractIncome = ({ game, economy }: GameSession) => {
  const player = game.playerFaction;
  const deals = economy.tradeDeals.filter(d => d.isActive && d.factions.includes(player)).map(d => dealIncome(d, player));
  const projects = projectsOf(game, player).map(p => ({
    economicOutput: p.kind === 'port' ? PORT.perTurn
      : p.kind === 'venture' && !venturePause(game, p) ? VENTURE.perTurn : 0,
  }));
  return mergeDelta(...deals, ...projects);
};

const PRICES: { key: keyof EconomicState['marketPrices']; name: string; icon: 'oil' | 'gas' | 'minerals' | 'shipping' }[] = [
  { key: 'oil', name: 'Oil', icon: 'oil' },
  { key: 'gas', name: 'Gas', icon: 'gas' },
  { key: 'minerals', name: 'Minerals', icon: 'minerals' },
  { key: 'shipping', name: 'Shipping', icon: 'shipping' },
];

export const EconomicsPanel: React.FC<PanelProps> = ({ session, dispatch, onClose }) => {
  const { game, economy } = session;
  const player = game.playerFaction;
  const [tab, setTab] = useState<Tab>('overview');
  const [faction, setFaction] = useState<FactionId | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const { note, send, clear } = useOrder(dispatch);

  const summary = getEconomicSummary(game, economy, player);
  const projects = projectsOf(game, player);
  const partners = TRADERS.filter(id => id !== player);
  const nameOf = (id: FactionId): string => game.factions[id].shortName;

  const openTab = (next: Tab): void => {
    setTab(next);
    setConfirming(null);
    clear();
  };

  /** Asks once more before an order that hurts relations. */
  const confirmButton = (id: string, label: string, sure: string, run: () => void) =>
    confirming === id ? (
      <div className="eco-confirm">
        <button type="button" className="eco-btn eco-btn-bad" onClick={() => { setConfirming(null); run(); }}>{sure}</button>
        <button type="button" className="eco-btn" onClick={() => setConfirming(null)}>Keep it</button>
      </div>
    ) : (
      <button type="button" className="eco-btn" onClick={() => setConfirming(id)}>{label}</button>
    );

  const meter = (label: string, value: number, tone: 'good' | 'warn', hint: string) => (
    <div className="eco-meter">
      <div className="eco-meter-head"><span>{label}</span><strong>{value.toFixed(0)}</strong></div>
      <div className="eco-track"><div className={`eco-fill eco-fill-${tone}`} style={{ transform: `scaleX(${value / 100})` }} /></div>
      <p>{hint}</p>
    </div>
  );

  const overview = () => (
    <>
      <div className="eco-meters">
        {meter('Economic power', summary.economicPower, 'good', 'Size of your economy plus running deals.')}
        {meter('Vulnerability', summary.vulnerabilityScore, 'warn', 'How much you depend on suppliers.')}
      </div>
      <div className="eco-block">
        <h3>Contracts pay next turn</h3>
        <p className="eco-income">{describeDelta(contractIncome(session)) || 'Nothing yet. Sign a deal or start a venture.'}</p>
      </div>
      <div className="eco-block">
        <h3>Market prices</h3>
        <ul className="eco-prices">
          {PRICES.map(({ key, name, icon }) => {
            const percent = Math.round(economy.marketPrices[key] * 100);
            return (
              <li key={key} className={percent > 105 ? 'eco-up' : percent < 95 ? 'eco-down' : ''}>
                <OrderIcon name={icon} /><span>{name}</span><strong>{percent}%</strong>
              </li>
            );
          })}
        </ul>
      </div>
      <div className="eco-block">
        <h3>Investments</h3>
        {projects.length === 0 && <p className="eco-empty">None. Start a joint venture from a partner's zone, or build a port.</p>}
        {projects.map(project => {
          const paused = venturePause(game, project);
          return (
            <div key={project.id} className="eco-row">
              <strong>{project.name}</strong>
              <span>{paused ?? projectPays(project)}. {project.turnsLeft} {project.turnsLeft === 1 ? 'turn' : 'turns'} left</span>
            </div>
          );
        })}
      </div>
      {summary.supplyChainRisks.some(risk => risk.disrupted) && (
        <p className="eco-alert">A supply chain is broken and costs you income every turn. See Supply.</p>
      )}
    </>
  );

  const dealOffer = (type: TradeDealType, partner: FactionId) => {
    const template = TRADE_DEAL_TEMPLATES[type];
    const command = { type: 'propose_deal', dealType: type, partner } as const;
    const { ok, reason, cost } = previewCommand(session, command);
    const odds = dealOdds(game, player, type, partner);
    const terms = { factions: [player, partner] as [FactionId, FactionId], effects: calculateDealEffects(type, player) };
    return (
      <button key={type} type="button" className="eco-offer" disabled={!ok} onClick={() => send(command)}>
        <span className="eco-offer-head">
          <strong>{template.name}</strong>
          {ok && <span className="eco-odds">{odds.chance}% chance</span>}
        </span>
        <span>You: {perTurn(terms, player)} a turn</span>
        <span>{nameOf(partner)}: {perTurn(terms, partner)} a turn</span>
        <span>{durationText(template.defaultDuration)}</span>
        {ok && odds.parts.length > 0 && (
          <span className="eco-parts">In that chance: {odds.parts.map(p => `${p.label} ${signed(p.points)}`).join('. ')}.</span>
        )}
        {!ok && <span className="eco-reason">{reason}</span>}
        <CostTags cost={cost} />
      </button>
    );
  };

  const deals = () => (
    <>
      <div className="eco-block">
        <h3>Propose a deal to</h3>
        <FactionPicker game={game} factions={partners} value={faction} onChange={setFaction} label="Deal partner" />
      </div>
      <OrderNoteBox note={note} onDismiss={clear} />
      {faction ? (
        <>
          <p className="eco-hint">If they refuse, you lose the action point and keep the influence.</p>
          <div className="eco-offers">{DEAL_TYPES.map(type => dealOffer(type, faction))}</div>
        </>
      ) : <p className="eco-empty">Choose a partner to see terms and odds.</p>}
      <div className="eco-block">
        <h3>Running deals</h3>
        {summary.activeDeals.length === 0 && <p className="eco-empty">No running deals.</p>}
        {summary.activeDeals.map(deal => {
          const partner = deal.factions[0] === player ? deal.factions[1] : deal.factions[0];
          return (
            <div key={deal.id} className="eco-row">
              <strong>{deal.name}</strong>
              <span>With {nameOf(partner)}. You get {perTurn(deal, player)} a turn.</span>
              <span>{deal.turnsRemaining > 0 ? `${deal.turnsRemaining} turns left` : 'Runs until cancelled'}</span>
              {confirmButton(deal.id, 'Cancel deal', `Cancel: +${tensionStep(cancelTension(deal))} tension`,
                () => send({ type: 'cancel_deal', dealId: deal.id }))}
            </div>
          );
        })}
      </div>
    </>
  );

  const sanctionOffer = (type: SanctionType, target: FactionId) => {
    const template = SANCTION_TEMPLATES[type];
    const command = { type: 'impose_sanction', sanctionType: type, target } as const;
    const { ok, reason, cost } = previewCommand(session, command);
    return (
      <button key={type} type="button" className="eco-offer" disabled={!ok} onClick={() => send(command)}>
        <span className="eco-offer-head"><strong>{template.name}</strong></span>
        <span>
          {nameOf(target)} loses {template.effects.economicPenalty}% of its economy
          and {template.effects.influencePenalty} influence a turn
        </span>
        <span className="eco-price-paid">+{tensionStep(template.tensionIncrease)} tension</span>
        {!ok && <span className="eco-reason">{reason}</span>}
        <CostTags cost={cost} />
      </button>
    );
  };

  const sanctions = () => (
    <>
      <div className="eco-block">
        <h3>Impose a sanction on</h3>
        <FactionPicker game={game} factions={partners} value={faction} onChange={setFaction} label="Sanction target" />
      </div>
      <OrderNoteBox note={note} onDismiss={clear} />
      {faction ? (
        <>
          <p className="eco-hint">
            Sanctions on a respected country cost you 2 legitimacy every turn. {nameOf(faction)} has{' '}
            {Math.floor(game.factions[faction].resources.legitimacy)} legitimacy; from 60 the world objects.
          </p>
          <div className="eco-offers">{SANCTION_TYPES.map(type => sanctionOffer(type, faction))}</div>
        </>
      ) : <p className="eco-empty">Choose a target to see effects and costs.</p>}
      <div className="eco-block">
        <h3>Sanctions in force</h3>
        {economy.activeSanctions.length === 0 && <p className="eco-empty">None.</p>}
        {economy.activeSanctions.map(sanction => {
          const lift = previewCommand(session, { type: 'lift_sanction', sanctionId: sanction.id });
          return (
            <div key={sanction.id} className="eco-row">
              <strong>{sanction.name}</strong>
              <span>
                By {sanction.imposedBy.map(nameOf).join(', ')}, {sanction.turnsActive} turns. World reaction: {sanction.worldReaction}.
              </span>
              {sanction.targetFaction === player && <span className="eco-reason">This one hurts you every turn.</span>}
              {sanction.imposedBy.includes(player) && (
                <>
                  <button
                    type="button" className="eco-btn" disabled={!lift.ok}
                    onClick={() => send({ type: 'lift_sanction', sanctionId: sanction.id })}
                  >
                    Lift: {tensionStep(LIFT_TENSION)} tension, {lift.cost.ap} AP
                  </button>
                  {!lift.ok && <span className="eco-reason">{lift.reason}</span>}
                </>
              )}
            </div>
          );
        })}
      </div>
    </>
  );

  const chainRow = (chain: SupplyChainDependency) => (
    <div key={`${chain.faction}-${chain.type}`} className="eco-row">
      <strong>{nameOf(chain.faction)}: {CHAIN_NAMES[chain.type]}</strong>
      <span>From {chain.dependsOn.map(nameOf).join(' and ')}</span>
      <span className={chain.disrupted ? 'eco-reason' : 'eco-ok'}>
        {chain.disrupted ? 'Broken' : 'Flowing'}. {chain.disrupted ? 'Costs' : 'Would cost'}{' '}
        {Math.round(chainLoss(game, chain) * 100)}% of the economy a turn.
      </span>
    </div>
  );

  const supply = () => {
    const own = economy.supplyChains.filter(chain => chain.faction === player);
    return (
      <>
        <p className="eco-hint">A chain breaks when a supplier is in crisis or conflict with the buyer, or under its sanctions.</p>
        <div className="eco-block">
          <h3>Yours</h3>
          {own.length ? own.map(chainRow) : <p className="eco-empty">You do not depend on anyone.</p>}
        </div>
        <div className="eco-block">
          <h3>Rivals</h3>
          {economy.supplyChains.filter(chain => chain.faction !== player).map(chainRow)}
        </div>
      </>
    );
  };

  return (
    <section className="eco-panel" aria-label="Economy">
      <header className="eco-header">
        <h2>Economy</h2>
        <ActionPips game={game} />
        {onClose && (
          <button type="button" className="eco-close" onClick={onClose} aria-label="Close economy">
            <OrderIcon name="close" />
          </button>
        )}
      </header>
      <div className="eco-tabs" role="group" aria-label="Economy sections">
        {TABS.map(({ id, name }) => (
          <button
            key={id} type="button" aria-pressed={tab === id} onClick={() => openTab(id)}
            className={`eco-tab ${tab === id ? 'eco-tab-on' : ''}`}
          >
            {name}
          </button>
        ))}
      </div>
      <div className="eco-content" key={tab}>
        {tab === 'overview' && overview()}
        {tab === 'deals' && deals()}
        {tab === 'sanctions' && sanctions()}
        {tab === 'supply' && supply()}
      </div>
    </section>
  );
};
