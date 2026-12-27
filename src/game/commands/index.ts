import { checkPolicy, performPolicy } from '../actions';
import { checkAmbition, declareAmbition } from '../ambitions';
import { drainEvents, emit } from '../events';
import { callSession, checkSession } from '../finishLine';
import type { ActionCost } from '../rules';
import { canPay } from '../rules';
import type { CommandPreview, CommandResult, GameCommand, GameSession } from '../session';
import { checkOpportunity, dropOvertaken, takeOpportunity } from '../opportunities';
import {
  checkBuild, checkMove, checkOperation, performBuild, performMove, performOperation,
} from '../operations';
import { banned } from '../modifiers';
import { cancelResearch, closedBy, knows, startResearch, TECH_TREE, turnsToResearch } from '../technology';
import { checkNotice, checkRenewal, giveNotice, renewTreaty } from '../treaties';
import { resolveTurn } from '../turns';
import { fundProject, grandProjectCost, checkFunding } from '../grandProjects';
import { applyCrisisChoice, checkDeferral, crisisPending, deferCrisis } from './crisis';
import { resolveNuclear } from './nuclear';
import { checkJam, checkLaunch, checkOffer, performJam, performLaunch, performOffer } from '../space';
import { answerCampaigns, checkAnswer, checkCampaign, runCampaign } from '../support';
import { settleMatch } from '../victory';
import { checkZoneAction, performZoneAction } from '../zoneActions';
import {
  checkCancelDeal, checkDeal, checkLiftSanction, checkSanction,
  performCancelDeal, performDeal, performLiftSanction, performSanction,
} from './deals';
import { describeCost, refuse, verdict } from './effects';
import { applyCommandReputation } from './reputation';

type CommandOf<T extends GameCommand['type']> = Extract<GameCommand, { type: T }>;

interface Handler<C> {
  /** Pure: may it happen, and what does it cost? */
  check(session: GameSession, command: C): CommandPreview;
  /** Changes the session it is given, which is already a copy. */
  perform(session: GameSession, command: C): void;
}

const FREE: ActionCost = { ap: 0 };
const allowed: CommandPreview = { cost: FREE, ok: true };

const emitted = (session: GameSession, kind: string): boolean =>
  (session.game.eventQueue ?? []).some(evt => evt.kind === kind);

const checkResearch = ({ game, tech }: GameSession, techId: string): CommandPreview => {
  const item = Object.prototype.hasOwnProperty.call(TECH_TREE, techId) ? TECH_TREE[techId] : undefined;
  if (!item) return refuse(FREE, 'Unknown technology.');
  const cost: ActionCost = { ap: 0, ip: item.cost.influencePoints, eo: item.cost.economicOutput };
  if (tech.researched.includes(techId)) return refuse(cost, 'Already researched.');
  if (tech.currentResearch === techId) return refuse(cost, 'Already in progress.');
  if (tech.currentResearch)
    return refuse(cost, `${TECH_TREE[tech.currentResearch]?.name ?? 'Another project'} is in progress. Cancel it first.`);
  const closed = closedBy(tech, techId);
  if (closed) return refuse(cost, closed);
  const missing = item.prerequisites.filter(id => !knows(tech, id));
  if (missing.length) return refuse(cost, `Needs ${missing.map(id => TECH_TREE[id]?.name ?? id).join(' and ')} first.`);
  return verdict(cost, canPay(game, game.playerFaction, cost));
};

const HANDLERS: { [T in GameCommand['type']]: Handler<CommandOf<T>> } = {
  zone_action: {
    check: ({ game }, c) => checkZoneAction(game, game.playerFaction, c.actionId, c.zoneId),
    perform: ({ game }, c) => performZoneAction(game, game.playerFaction, c.actionId, c.zoneId),
  },
  policy: {
    check: ({ game }, c) => checkPolicy(game, game.playerFaction, c.actionId, c.target, c.zoneId),
    perform: ({ game }, c) => performPolicy(game, game.playerFaction, c.actionId, c.target, c.zoneId),
  },
  operation: {
    check: ({ game }, c) => {
      const { cost, ok, reason } = checkOperation(game, game.playerFaction, c);
      return { cost, ok, reason };
    },
    perform: ({ game }, c) => performOperation(game, game.playerFaction, c),
  },
  move_units: {
    check: ({ game }, c) => checkMove(game, game.playerFaction, c.unitIds, c.toZoneId),
    perform: ({ game }, c) => performMove(game, game.playerFaction, c.unitIds, c.toZoneId),
  },
  build_unit: {
    check: ({ game }, c) => checkBuild(game, game.playerFaction, c.unitType, c.zoneId),
    perform: ({ game }, c) => performBuild(game, game.playerFaction, c.unitType, c.zoneId),
  },
  propose_deal: {
    check: ({ game, economy }, c) => checkDeal(game, economy, game.playerFaction, c.dealType, c.partner),
    perform: ({ game, economy }, c) => performDeal(game, economy, game.playerFaction, c.dealType, c.partner),
  },
  cancel_deal: {
    check: ({ game, economy }, c) => checkCancelDeal(economy, game.playerFaction, c.dealId),
    perform: ({ game, economy }, c) => performCancelDeal(game, economy, game.playerFaction, c.dealId),
  },
  impose_sanction: {
    check: ({ game, economy }, c) => checkSanction(game, economy, game.playerFaction, c.sanctionType, c.target),
    perform: ({ game, economy }, c) => performSanction(game, economy, game.playerFaction, c.sanctionType, c.target),
  },
  lift_sanction: {
    check: ({ game, economy }, c) => checkLiftSanction(game, economy, game.playerFaction, c.sanctionId),
    perform: ({ game, economy }, c) => performLiftSanction(game, economy, game.playerFaction, c.sanctionId),
  },
  start_research: {
    check: (session, c) => checkResearch(session, c.techId),
    perform: (session, c) => {
      const item = TECH_TREE[c.techId];
      const turns = turnsToResearch(session.game, item);
      startResearch(session.game, session.tech, c.techId);
      if (emitted(session, 'research')) return;
      emit(session.game, {
        kind: 'research', actor: session.game.playerFaction, importance: 2,
        title: `Research begins: ${item.name}`,
        text: `Ready in ${turns} ${turns === 1 ? 'turn' : 'turns'}. Paid ${
          describeCost({ ap: 0, ip: item.cost.influencePoints, eo: item.cost.economicOutput })}.`,
        data: { techId: c.techId, status: 'started' },
      });
    },
  },
  cancel_research: {
    check: ({ tech }) => (tech.currentResearch ? allowed : refuse(FREE, 'Nothing is being researched.')),
    perform: session => {
      const techId = session.tech.currentResearch!;
      const { refund } = cancelResearch(session.game, session.tech);
      if (emitted(session, 'research')) return;
      emit(session.game, {
        kind: 'research', actor: session.game.playerFaction, importance: 2,
        title: `Research cancelled: ${TECH_TREE[techId]?.name ?? techId}`,
        text: refund ? `${describeCost({ ap: 0, ip: refund.ip, eo: refund.eo }) || 'Nothing'} returned.` : 'Nothing returned.',
        data: { techId, status: 'cancelled' },
      });
    },
  },
  resolve_crisis: {
    check: ({ game }, c) => {
      if (!game.activeCrisis) return refuse(FREE, 'There is no crisis to answer.');
      return game.activeCrisis.choices.some(choice => choice.id === c.choiceId)
        ? allowed : refuse(FREE, 'That is not one of the choices.');
    },
    perform: (session, c) => {
      applyCrisisChoice(session.game, c.choiceId);
    },
  },
  resolve_nuclear: {
    check: ({ game }) => (game.nuclearPrompt ? allowed : refuse(FREE, 'There is no nuclear decision to make.')),
    perform: ({ game }, c) => {
      resolveNuclear(game, c.choice);
    },
  },
  take_opportunity: {
    check: ({ game }, c) => checkOpportunity(game, c.opportunityId, c.optionId),
    perform: ({ game }, c) => takeOpportunity(game, c.opportunityId, c.optionId),
  },
  fund_project: {
    check: ({ game }, c) => ({
      cost: grandProjectCost(game, game.playerFaction, c.projectId),
      ...checkFunding(game, game.playerFaction, c.projectId),
    }),
    perform: ({ game }, c) => {
      fundProject(game, game.playerFaction, c.projectId);
    },
  },
  defer_crisis: {
    check: ({ game }) => checkDeferral(game),
    perform: ({ game }) => deferCrisis(game),
  },
  campaign: {
    check: ({ game }, c) => checkCampaign(game, game.playerFaction, c.zoneId),
    perform: ({ game }, c) => runCampaign(game, game.playerFaction, c.zoneId),
  },
  answer_campaign: {
    check: ({ game }, c) => checkAnswer(game, game.playerFaction, c.zoneId),
    perform: ({ game }, c) => answerCampaigns(game, game.playerFaction, c.zoneId),
  },
  declare_ambition: {
    check: (session, c) => checkAmbition(session, c.ambition),
    perform: (session, c) => declareAmbition(session, session.game.playerFaction, c.ambition),
  },
  call_session: {
    check: ({ game }, c) => checkSession(game, game.playerFaction, c.target),
    perform: ({ game }, c) => callSession(game, game.playerFaction, c.target),
  },
  renew_treaty: {
    check: ({ game }, c) => checkRenewal(game, game.playerFaction, c.partner, c.name, c.forever),
    perform: ({ game }, c) => renewTreaty(game, game.playerFaction, c.partner, c.name, c.forever),
  },
  give_notice: {
    check: ({ game }, c) => checkNotice(game, game.playerFaction, c.partner, c.name),
    perform: ({ game }, c) => giveNotice(game, game.playerFaction, c.partner, c.name),
  },
  space_launch: {
    check: ({ game }) => checkLaunch(game, game.playerFaction),
    perform: ({ game }) => performLaunch(game, game.playerFaction),
  },
  space_jam: {
    check: ({ game }, c) => checkJam(game, game.playerFaction, c.target, c.zoneId),
    perform: ({ game }, c) => performJam(game, game.playerFaction, c.target, c.zoneId),
  },
  space_offer: {
    check: ({ game }, c) => checkOffer(game, game.playerFaction, c.partner),
    perform: ({ game }, c) => performOffer(game, game.playerFaction, c.partner),
  },
  end_turn: {
    check: ({ game }) => {
      if (game.nuclearPrompt) return refuse(FREE, 'Decide on the nuclear alert first.');
      if (crisisPending(game)) return refuse(FREE, `Answer the crisis first: ${game.activeCrisis!.title}.`);
      return allowed;
    },
    perform: session => resolveTurn(session),
  },
};

// One cast: TypeScript cannot follow that the handler and the command share a type.
const handlerFor = (command: GameCommand): Handler<GameCommand> =>
  HANDLERS[command.type] as unknown as Handler<GameCommand>;

/** The id a match modifier or ladder rule knows this order by, or null when no rule can forbid it. */
const ruleId = (command: GameCommand): string | null => {
  switch (command.type) {
    case 'zone_action':
    case 'policy': return command.actionId;
    case 'operation': return command.operation;
    case 'build_unit': return command.unitType;
    case 'start_research': return 'research';
    case 'campaign': return 'campaign';
    case 'answer_campaign': return 'answer_campaign';
    case 'call_session': return 'call_session';
    default: return null;
  }
};

const forbidden = ({ game }: GameSession, command: GameCommand): string | null => {
  const player = game.playerFaction;
  // Only the step up is a nuclear order. Backing down is never forbidden.
  if (command.type === 'resolve_nuclear') return command.choice === 'escalate' ? banned(game, player, 'nuclear') : null;
  const id = ruleId(command);
  return id && banned(game, player, id);
};

/** Cost, and whether it is allowed and why not. Changes nothing. */
export const previewCommand = (session: GameSession, command: GameCommand): CommandPreview => {
  const preview = handlerFor(command).check(session, command);
  if (session.game.outcome) return refuse(preview.cost, 'The match is over.');
  const rule = forbidden(session, command);
  return rule ? refuse(preview.cost, rule) : preview;
};

/** Runs one order. The input session is never changed. */
export const runCommand = (session: GameSession, command: GameCommand): CommandResult => {
  const preview = previewCommand(session, command);
  if (!preview.ok) return { session, ok: false, reason: preview.reason ?? 'That is not possible now.', events: [] };

  const next = structuredClone(session);
  handlerFor(command).perform(next, command);
  if (command.type !== 'end_turn') {
    applyCommandReputation(next.game, next.game.eventQueue ?? []);
    // A government that spends its last support falls now, not when the turn ends.
    settleMatch(next.game);
    dropOvertaken(next.game);
  }
  return { session: next, ok: true, events: drainEvents(next.game) };
};
