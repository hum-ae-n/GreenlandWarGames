// What can be ordered in a zone, and which one or two orders come first on its card.
import { SUPPORT, campaignProblem, campaignsIn } from '../../game/support';
import { VENTURE } from '../../game/commands/projects';
import { isHostile, relationOf } from '../../game/commands/effects';
import type { NextStep } from '../../game/nextStep';
import { ventureIn } from '../../game/commands/projects';
import { landmarkSites, landmarkWorth } from '../../game/landmarks';
import type { ZoneActionId } from '../../game/rules';
import type { GameCommand, GameSession } from '../../game/session';
import { activePlans } from '../../game/threats';
import { ZONE_ACTION_NAMES, relevantZoneActions, zoneYield } from '../../game/zoneActions';
import type { OrderIconName } from '../zone/OrderIcon';
import { misfit, supportOutlook, zoneOutlook } from '../zone/outlook';
import type { OrderOutlook } from '../zone/outlook';
import { threatOf } from './threat';

export type PlaceOrderId = ZoneActionId | 'campaign' | 'answer_campaign' | 'operation';

export interface PlaceOrder {
  id: PlaceOrderId;
  name: string;
  icon: OrderIconName;
  /** Null for an operation: that opens the planner. */
  command: GameCommand | null;
  outlook: OrderOutlook;
}

export interface ZoneOrders {
  orders: PlaceOrder[];
  /** What makes no sense here at all, by reason. */
  pointless: { reason: string; names: string[] }[];
}

const ICONS: Record<PlaceOrderId, OrderIconName> = {
  claim: 'claim', explore: 'explore', fortify: 'garrison', extract: 'extract', toll: 'toll',
  negotiate: 'negotiate', invest: 'invest', pressure: 'pressure', patrol: 'patrol', intel: 'intel', landmark: 'landmark',
  campaign: 'support', answer_campaign: 'answer', operation: 'operation',
};

const NAMES: Record<PlaceOrderId, string> = {
  ...ZONE_ACTION_NAMES, campaign: 'Win support', answer_campaign: 'Answer the campaign', operation: 'Plan operation',
};

/** Every order for this zone in the order of the full list: support first, then the zone actions, the planner last. */
export const zoneOrders = (session: GameSession, zoneId: string): ZoneOrders => {
  const { game } = session;
  const me = game.playerFaction;
  const owner = game.zones[zoneId].controller;
  const orders: PlaceOrder[] = [];
  const reasons = new Map<string, string[]>();
  const add = (id: PlaceOrderId, command: GameCommand | null, outlook: OrderOutlook): void => {
    orders.push({ id, name: NAMES[id], icon: ICONS[id], command, outlook });
  };
  const useless = (id: PlaceOrderId, reason: string): void => {
    reasons.set(reason, [...(reasons.get(reason) ?? []), NAMES[id]]);
  };

  let cannotWin: string | null = null;
  if (owner && (owner !== me || campaignsIn(game, zoneId).length > 0)) {
    cannotWin = owner === me ? null : campaignProblem(game, me, zoneId);
    if (!cannotWin) {
      const command = { type: owner === me ? 'answer_campaign' : 'campaign', zoneId } as const;
      add(command.type, command, supportOutlook(session, command));
    }
  }
  relevantZoneActions(game, me, zoneId).forEach(actionId => {
    const reason = misfit(game, actionId, zoneId);
    if (reason) return useless(actionId, reason);
    const command = { type: 'zone_action', actionId, zoneId } as const;
    add(actionId, command, zoneOutlook(session, command));
  });
  if (cannotWin) useless('campaign', cannotWin);
  if (owner && owner !== me)
    add('operation', null, { ok: true, cost: { ap: 0 }, text: 'Strike, blockade or invade', chips: [], relations: [], chance: null });
  return { orders, pointless: [...reasons].map(([reason, names]) => ({ reason, names })) };
};

/** The order of the player's next step, when it is one for this zone. */
const stepFor = (step: NextStep | null | undefined, zoneId: string): PlaceOrderId | null => {
  const command = step?.order?.command;
  if (!step || !command) return null;
  const here = step.order?.zoneId === zoneId || step.zones.includes(zoneId) || ('zoneId' in command && command.zoneId === zoneId);
  if (!here) return null;
  if (command.type === 'zone_action') return command.actionId;
  return command.type === 'campaign' || command.type === 'answer_campaign' || command.type === 'operation' ? command.type : null;
};

/** What an order is worth when nothing presses. Only for comparing them. */
const worthOf = ({ game }: GameSession, id: PlaceOrderId, zoneId: string): number => {
  const me = game.playerFaction;
  const owner = game.zones[zoneId].controller;
  const hostile = !!owner && owner !== me && isHostile(relationOf(game, me, owner));
  switch (id) {
    case 'extract':
    case 'toll': return zoneYield(game, me, id, zoneId).amount;
    case 'campaign': return 15;
    case 'invest': return 12;
    case 'negotiate': return 10;
    case 'pressure': return 9;
    case 'patrol': return 8;
    case 'operation': return hostile ? 7 : 1;
    case 'landmark':
    case 'fortify': return 6;
    case 'explore': return 5;
    case 'intel': return 4;
    default: return 0;
  }
};

/**
 * The one or two orders that come first: what answers a danger, then the order of the next step, then a claim, or a landmark where
 * nobody is after the zone, then whatever pays best. An order that cannot be given never stands there while another one can.
 */
export const bestOrders = (session: GameSession, zoneId: string, orders: readonly PlaceOrder[], step?: NextStep | null): PlaceOrder[] => {
  const { game } = session;
  const mine = game.zones[zoneId].controller === game.playerFaction;
  const attacked = mine && activePlans(game).some(p => p.zoneId === zoneId);
  const next = stepFor(step, zoneId);
  // Nobody builds an opera house in front of a landing party: its points go with the zone. The best site there is may have neighbours.
  const { tone } = threatOf(game, zoneId);
  const quiet = mine && (tone === 'calm' || (tone === 'warn' && landmarkSites(game, game.playerFaction)[0] === zoneId));
  const rank = ({ id }: PlaceOrder): number =>
    id === 'answer_campaign' || (id === 'fortify' && attacked) ? 0 : id === next ? 1 : id === 'claim' || (id === 'landmark' && quiet) ? 2 : 3;
  const sorted = [...orders].sort((a, b) =>
    Number(b.outlook.ok) - Number(a.outlook.ok) || rank(a) - rank(b) || worthOf(session, b.id, zoneId) - worthOf(session, a.id, zoneId));
  const able = sorted.filter(o => o.outlook.ok);
  return (able.length > 0 ? able : sorted).slice(0, 2);
};

const signed = (n: number): string => (n > 0 ? `+${n}` : `\u2212${Math.abs(n)}`);

/** What an order brings, as a number and a word or two. */
export const effectOf = ({ game }: GameSession, { id, outlook }: PlaceOrder, zoneId: string): string => {
  const me = game.playerFaction;
  const support = /(\d+) to (\d+)/.exec(outlook.text);
  switch (id) {
    case 'claim': return '+1 zone';
    case 'extract':
    case 'toll': return `${signed(zoneYield(game, me, id, zoneId).amount)} economy`;
    case 'explore': return `${outlook.chance?.percent ?? 60}% oil or gas`;
    case 'invest': return `+${VENTURE.perTurn} economy a turn`;
    case 'campaign': return support ? `${support[2]} of ${SUPPORT.needed} support` : 'One vote closer';
    case 'answer_campaign': return support ? `${signed(Number(support[2]) - Number(support[1]))} for them` : 'Fewer fans for them';
    case 'negotiate': {
      const [shift] = outlook.relations;
      return shift?.level ? `Tension: ${shift.level}` : shift?.amount ? `${signed(shift.amount)} tension` : 'Coffee, +1 legitimacy';
    }
    case 'pressure': return '\u221212 influence for them';
    case 'patrol': return '+4 readiness';
    case 'fortify': return outlook.chips.find(c => /garrison/.test(c.text))?.text ?? '+4 garrison';
    case 'intel': return 'Read their mail';
    case 'landmark': return `+${landmarkWorth(game, zoneId)} points`;
    case 'operation': return 'Odds first, boom later';
  }
};

/** The line of the full list, without what its numbers say anyway. */
export const listLine = ({ game }: GameSession, { id, outlook }: PlaceOrder, zoneId: string): string => {
  switch (id) {
    case 'claim': {
      const run = /costs (\d+) economy a turn/.exec(outlook.text);
      const dear = /(\d+) influence dearer.*hold (\d+)/.exec(outlook.text);
      return [
        'Yours at once',
        ...(run ? [`runs at ${run[1]} economy a turn`] : []),
        ...(dear ? [`+${dear[1]} influence for each zone too many (you hold ${dear[2]}; the flag shop has noticed)`] : []),
      ].join(', ');
    }
    case 'invest': return ventureIn(game, game.playerFaction, zoneId) ? outlook.text : `+${VENTURE.perTurn} economy for ${VENTURE.turns} turns, while you stay friends. The next costs ${VENTURE.dearer} more`;
    case 'operation': return 'Strike, blockade or invade. Odds come first';
    case 'intel': return 'Units, resources, next move';
    default: return outlook.text;
  }
};
