// The alert, the line to win by and the goals often want the same order. It is said once, in the highest place that has it.
import type { TrayGoal } from '../../game/goals';
import type { NextStep, StepOrder } from '../../game/nextStep';
import type { HudAlert } from './alerts';

export interface SaidOnce {
  /** The alert above already asks for what the line wants, so the line lets it go first. */
  lineWaits: boolean;
  /** The goals that still have something of their own to say. */
  goals: TrayGoal[];
  /** The goal that the alert speaks for, and the one that the line speaks for. Their rewards are named there. */
  byAlert: TrayGoal | null;
  byLine: TrayGoal | null;
}

/** The zone whose vote stands in full at the top. The ones folded away behind it do not count as said. */
const voteOf = (alerts: HudAlert[]): string | undefined => (alerts[0]?.kind === 'vote' ? alerts[0].zoneId : undefined);

const answersIn = (zoneId: string | undefined, { command }: StepOrder): boolean =>
  command?.type === 'answer_campaign' && command.zoneId === zoneId;

/** True when carrying out the order is what the goal asks for. */
export const sameOrder = ({ task }: TrayGoal, { command }: StepOrder): boolean => {
  if (!command) return false;
  switch (task.kind) {
    case 'answer': return command.type === 'answer_campaign' && command.zoneId === task.zoneId;
    case 'campaign': return command.type === 'campaign' && command.zoneId === task.zoneId;
    case 'claim': return command.type === 'zone_action' && command.actionId === 'claim' && command.zoneId === task.zoneId;
    case 'offer': return command.type === 'take_opportunity' && command.opportunityId === task.offerId;
    case 'fund': return command.type === 'fund_project' && command.projectId === task.projectId;
    case 'treaty': return command.type === 'policy' && command.actionId === 'propose_treaty' && command.target === task.target;
    case 'deal': return command.type === 'propose_deal' && command.dealType === task.dealType && command.partner === task.partner;
    case 'port': return command.type === 'policy' && command.actionId === 'shipping_investment';
    default: return false;
  }
};

export const sayOnce = (goals: TrayGoal[], step: NextStep | null, alerts: HudAlert[]): SaidOnce => {
  const vote = voteOf(alerts);
  const order = step?.order ?? null;
  const lineWaits = vote !== undefined && !!order && answersIn(vote, order);
  // What is done or lost is news of its own.
  const open = goals.filter(goal => goal.status === 'open');
  const byAlert = open.find(({ task }) => vote !== undefined && task.kind === 'answer' && task.zoneId === vote) ?? null;
  const byLine = (order && !lineWaits && open.find(goal => goal !== byAlert && sameOrder(goal, order))) || null;
  return { lineWaits, byAlert, byLine, goals: goals.filter(goal => goal !== byAlert && goal !== byLine) };
};
