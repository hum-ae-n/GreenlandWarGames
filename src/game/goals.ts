// The three goals on show: one for this turn, one for the next few, one for the match.
// Everything is read from the match as it stands, and only orders the player gives can complete a goal.
import type { FactionId, GameState, Resources, TradeDealType } from '../types/game';
import { AMBITIONS, ambitionSteps, mayChoose } from './ambitions';
import type { AmbitionId } from './ambitions';
import { COUNCIL_TENSION, STANDING, TREATY_TENSION, checkPolicy, nextTreaty, policyBill, policyById, policyCost } from './actions';
import { checkDeal, checkLiftSanction, dealOdds } from './commands/deals';
import { deltaParts, garrisonOf, joinList, refuse, relationOf } from './commands/effects';
import { nuclearToll } from './commands/nuclear';
import { READINESS_NAMES, nuclearHeat } from './drama';
import { TRADE_DEAL_TEMPLATES } from './economics';
import { emit } from './events';
import type { EndType, GameEvt } from './events';
import { canContest, flashpointTurnsLeft, openFlashpoints } from './flashpoints';
import type { Flashpoint } from './flashpoints';
import { legitimacyForecast } from './forecast';
import { isLockedFor } from './ice';
import { GRAND_PROJECTS, checkFunding, grandProjectCost, grandProjectViews } from './grandProjects';
import { UNIT_SPECS } from './military';
import { banned, movePrice, treatyWorth } from './modifiers';
import { buildPrice, checkBuild, checkMove, checkOperation, previewOperation, suggestForce, unitsOf } from './operations';
import { checkOpportunity, dropOvertaken, openOpportunities } from './opportunities';
import { treatyOdds } from './reputation';
import { RULES, ambitionOf, apOf, billOf, canPay, needOf, onceKey } from './rules';
import type { ActionCost } from './rules';
import type { CommandPreview, GameSession } from './session';
import { createSession } from './session';
import { addResources, newTreaties } from './state';
import { SUPPORT, campaignOf, campaignOptions, campaignsAgainst, checkAnswer, checkCampaign, earliestVote, paidFor } from './support';
import { TECH_TREE, getAvailableTechs, turnsLeft, turnsToResearch } from './technology';
import type { Technology } from './technology';
import { claimableZones, threatsTo } from './threats';
import { MAJOR_POWERS, dangerLevels, endName, goalProgress, leadingGoal, placeOf, pointParts, progressTo, standings } from './victory';
import type { DefeatType, GoalProgress, PointSource, VictoryType } from './victory';
import { canSee } from './visibility';
import { checkZoneAction, zoneYield } from './zoneActions';

export type GoalSpan = 'turn' | 'soon' | 'match';

/** What has to be done, as data. Progress is always counted from this and the match log. */
export type GoalTask =
  | { kind: 'claim'; zoneId: string }
  | { kind: 'guard'; zoneId: string; by: FactionId }
  | { kind: 'fortify'; zoneId: string }
  | { kind: 'offer'; offerId: string }
  | { kind: 'fund'; projectId: string }
  | { kind: 'show'; zoneId: string }
  | { kind: 'research' }
  | { kind: 'treaty'; target: FactionId }
  | { kind: 'calm'; target: FactionId }
  | { kind: 'deal'; dealType: TradeDealType; partner: FactionId }
  | { kind: 'port' }
  | { kind: 'yield'; zoneId: string }
  | { kind: 'intel'; zoneId: string }
  | { kind: 'order' }
  | { kind: 'contest'; flashpointId: string }
  | { kind: 'finish'; projectId: string }
  | { kind: 'expand' }
  | { kind: 'treaties' }
  | { kind: 'overtake'; rival: FactionId }
  | { kind: 'capture'; zoneId: string; from: FactionId }
  | { kind: 'learn'; techId: string }
  | { kind: 'harvest' }
  | { kind: 'reports' }
  | { kind: 'campaign'; zoneId: string }
  | { kind: 'vote'; zoneId: string; against: FactionId }
  | { kind: 'answer'; zoneId: string; by: FactionId }
  /** Stands in for the goal of this turn while the match is about to be lost. */
  | { kind: 'survive'; threat: DefeatType }
  | { kind: 'match'; goal: VictoryType };

export interface TrayGoal {
  id: string;
  span: GoalSpan;
  /** An order the player can carry out, e.g. "Claim Fram Strait". */
  title: string;
  /** Why it is worth it, or how to do it, in one sentence. */
  text: string;
  have: number;
  need: number;
  reward?: Partial<Resources>;
  /** Last turn on which it counts. Missing for the match goal. */
  dueTurn?: number;
  zoneId?: string;
  task: GoalTask;
  /** The first turn whose orders count. */
  fromTurn: number;
  /** The panel where it is done, when the task alone does not say. */
  place?: 'actions' | 'economy' | 'ambition';
  /** Set by trayGoals on a goal that is out of reach: what made it so, in a sentence about the player's own orders. */
  reason?: string;
  /** Set by trayGoals on a goal that is out of reach with nothing to take its place: when a new one comes. */
  next?: string;
  /** On a warning: what it is about. While this stays the same, nothing has changed since it was first shown. */
  mark?: string;
  /** Set by trayGoals when this one stands in for a goal that went out of reach this turn. It pays no reward. */
  insteadOf?: { title: string; reason: string };
  /**
   * 'done': reached, the reward comes when the turn ends. 'missed': it can no longer be done in time.
   * Worked out by trayGoals, never stored.
   */
  status?: 'open' | 'done' | 'missed';
}

declare module '../types/game' {
  interface GameState {
    trayGoals?: TrayGoal[];
    /** The next best goals for this turn, for when the first one goes out of reach. */
    spareGoals?: TrayGoal[];
    /** The declared goal that has gone out of reach, and the first turn on which the player finds it so. */
    lostGoal?: { id: AmbitionId; turn: number };
    /** Goals that have left the tray lately, so that they do not come straight back. */
    pastGoals?: { key: string; kind: GoalTask['kind']; turn: number }[];
  }
}

/** Where one power stands. Points decide a match that nobody wins early, so they are the race. */
export interface RaceLine {
  faction: FactionId;
  /** Points as counted at the end of the last turn, and one turn before that. */
  points: number;
  before: number | null;
  /** What the orders of this turn have added so far. It is counted when the turn ends. */
  pending: number;
  /** Where the points come from as things stand, largest first. Rounded, without empty ones. */
  parts: { source: PointSource; points: number }[];
  /** 0-100: how far along the track it stands, pending points included. */
  percent: number;
  /** The victory it has declared, or else the one it is closest to and can still reach, how far it is (0-100), and where it stands with numbers. */
  goal: EndType;
  goalPercent: number;
  detail: string;
}

// --- Small helpers ---

const me = (state: GameState): FactionId => state.playerFaction;
const resOf = (state: GameState): Resources => state.factions[me(state)].resources;
const nameOf = (state: GameState, faction: FactionId): string => state.factions[faction].shortName;
const zoneName = (state: GameState, zoneId: string): string => state.zones[zoneId].name;
const count = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;
const lower = (text: string): string => text.charAt(0).toLowerCase() + text.slice(1);

/** A project's name as it reads inside a sentence: "polar research city". Proper names keep their capital. */
export const grandProjectName = (id: string): string => {
  const name = GRAND_PROJECTS.find(p => p.id === id)?.name ?? 'grand project';
  return name.startsWith('Arctic') ? name : lower(name);
};

/** What a goal is about. Two goals with the same key are the same goal. */
const keyOf = (task: GoalTask): string => {
  switch (task.kind) {
    case 'claim': case 'guard': case 'fortify': case 'yield': case 'intel': case 'capture': case 'show': case 'campaign': case 'vote': case 'answer': return `${task.kind}:${task.zoneId}`;
    case 'offer': return `offer:${task.offerId}`;
    case 'fund': case 'finish': return `${task.kind}:${task.projectId}`;
    case 'treaty': case 'calm': return `${task.kind}:${task.target}`;
    case 'deal': return `deal:${task.dealType}:${task.partner}`;
    case 'contest': return `contest:${task.flashpointId}`;
    case 'overtake': return `overtake:${task.rival}`;
    case 'learn': return `learn:${task.techId}`;
    case 'match': return `match:${task.goal}`;
    case 'survive': return `survive:${task.threat}`;
    default: return task.kind;
  }
};

/** The place, project or power it turns on. The two short goals never share one. */
const subjectOf = (task: GoalTask): string => {
  switch (task.kind) {
    case 'claim': case 'guard': case 'fortify': case 'yield': case 'intel': case 'capture': case 'show': case 'campaign': case 'answer': return task.zoneId;
    case 'fund': case 'finish': return task.projectId;
    case 'research': case 'learn': return 'laboratory';
    case 'treaty': case 'treaties': return 'treaty';
    case 'harvest': return 'yield';
    case 'reports': return 'intel';
    default: return keyOf(task);
  }
};

/** What a zone adds, for choosing between them. Never shown. */
const zoneWorth = (state: GameState, zoneId: string): number => {
  const { resources: r, type } = state.zones[zoneId];
  return r.shipping * 2 + (r.oil + r.gas) * 1.5 + (type === 'chokepoint' ? 20 : 0);
};

const ownZones = (state: GameState): string[] =>
  Object.values(state.zones).filter(z => z.controller === me(state)).map(z => z.id);

/** The player's own deeds since a turn, in order. */
const deedsSince = (state: GameState, turn: number): GameEvt[] =>
  [...(state.log ?? []), ...(state.eventQueue ?? [])].filter(e => e.turn >= turn && e.actor === me(state));

const zonesWon = (deeds: GameEvt[]): number => deeds.filter(e => e.kind === 'claim' || e.kind === 'capture').length;

const treatiesSigned = (deeds: GameEvt[]): number =>
  deeds.filter(e => e.kind === 'policy' && e.data.actionId === 'propose_treaty' && e.data.accepted).length;

const usedZoneAction = (deeds: GameEvt[], actions: string[], zoneId?: string): number =>
  deeds.filter(e => e.kind === 'zone_action' && actions.includes(e.data.actionId) && (!zoneId || e.zoneId === zoneId)).length;

/** Anything that makes a zone harder to take, or its attacker less keen. */
const guards = (deeds: GameEvt[], zoneId: string, by: FactionId): boolean => deeds.some(e => {
  if (e.zoneId === zoneId && (e.kind === 'move' || e.kind === 'build')) return true;
  if (e.zoneId === zoneId && e.kind === 'zone_action') return ['fortify', 'defense', 'patrol', 'evacuation'].includes(e.data.actionId);
  if (e.zoneId === zoneId && e.kind === 'policy') return e.data.actionId === 'base_expansion';
  if (e.target !== by) return false;
  if (e.kind === 'policy') return ['propose_treaty', 'arctic_council_motion'].includes(e.data.actionId) && e.data.accepted;
  return e.kind === 'battle' || (e.kind === 'zone_action' && ['negotiate', 'invest'].includes(e.data.actionId));
});

/** Deeds that move the points table. */
const scoring = (deeds: GameEvt[]): boolean =>
  zonesWon(deeds) > 0 || treatiesSigned(deeds) > 0
  || deeds.some(e => e.kind === 'opportunity' || e.kind === 'flashpoint' || (e.kind === 'project' && e.data.status !== 'lost'));

const pointsOf = (state: GameState, faction: FactionId): number => state.factions[faction].victoryPoints;

const contestOf = (state: GameState, id: string): Flashpoint | undefined => state.flashpoints?.find(f => f.id === id);

const rivalBest = (state: GameState, contest: Flashpoint): { faction: FactionId | null; score: number } =>
  (Object.entries(contest.score) as [FactionId, number][])
    .filter(([faction]) => faction !== me(state))
    .reduce<{ faction: FactionId | null; score: number }>(
      (best, [faction, score]) => (score > best.score ? { faction, score } : best), { faction: null, score: 0 });

const projectView = (state: GameState, id: string) => grandProjectViews(state).find(v => v.info.id === id);

/** Everything that brings points in a contested zone. */
const SHOWS: readonly GameEvt['kind'][] = ['claim', 'capture', 'move', 'build', 'zone_action'];

/** What one power can score in a contest each turn: holding the zone, units, and a patrol or fortress. */
const contestReach = (state: GameState, contest: Flashpoint): number => {
  const { control, maxUnits, presence } = RULES.flashpoints.score;
  const zone = state.zones[contest.zoneId];
  const holds = zone.controller === me(state) || claimableZones(state, me(state)).includes(zone.id);
  return maxUnits + presence + (holds ? control : 0);
};

const contestOpen = (state: GameState, contest: Flashpoint): boolean =>
  contest.winner === undefined && canContest(state, me(state), contest.zoneId) && unitsOf(state, me(state)).length > 0
  && (contest.score[me(state)] ?? 0) + contestReach(state, contest) * flashpointTurnsLeft(state, contest) > rivalBest(state, contest).score;

/** The orders that would score in a contested zone this turn, in words. */
const waysToShow = (state: GameState, zoneId: string): string[] => {
  const units = unitsOf(state, me(state));
  return [
    checkZoneAction(state, me(state), 'claim', zoneId).ok ? 'claim it' : '',
    checkZoneAction(state, me(state), 'fortify', zoneId).ok ? 'fortify it' : '',
    units.some(u => u.location !== zoneId && checkMove(state, me(state), [u.id], zoneId).ok) ? 'move units in' : '',
    units.some(u => checkOperation(state, me(state), { operation: 'patrol', zoneId, unitIds: [u.id] }).ok) ? 'send a patrol' : '',
  ].filter(Boolean);
};

const either = (ways: string[]): string => (ways.length === 1 ? ways[0] : `${ways.slice(0, -1).join(', ')} or ${ways[ways.length - 1]}`);

// --- Progress ---

interface Progress { have: number; need: number; done: boolean }

const upTo = (have: number, need: number): Progress => ({ have: Math.min(have, need), need, done: have >= need });

const progressOf = (session: GameSession, goal: TrayGoal): Progress => {
  const { game } = session;
  const { task, need } = goal;
  const deeds = deedsSince(game, goal.fromTurn);
  const once = (done: boolean): Progress => upTo(done ? 1 : 0, 1);
  switch (task.kind) {
    case 'claim': return once(deeds.some(e => e.kind === 'claim' && e.zoneId === task.zoneId));
    case 'capture': return once(deeds.some(e => e.kind === 'capture' && e.zoneId === task.zoneId));
    case 'guard': return once(guards(deeds, task.zoneId, task.by));
    case 'fortify': return once(usedZoneAction(deeds, ['fortify'], task.zoneId) > 0);
    case 'offer': return once(deeds.some(e => e.kind === 'opportunity' && e.data.status === 'taken' && e.data.opportunityId === task.offerId));
    case 'fund': return once(deeds.some(e => e.kind === 'project' && e.data.projectId === task.projectId && e.data.status !== 'lost'));
    case 'show': return once(deeds.some(e => e.zoneId === task.zoneId && SHOWS.includes(e.kind)
      && (e.kind !== 'zone_action' || ['fortify', 'patrol', 'defense', 'invest'].includes(e.data.actionId))));
    case 'research': return once(deeds.some(e => e.kind === 'research' && e.data.status === 'started'));
    case 'treaty': return once(deeds.some(e => e.kind === 'policy' && e.data.actionId === 'propose_treaty' && e.target === task.target));
    case 'calm': return once(deeds.some(e =>
      e.kind === 'policy' && e.target === task.target && ['propose_treaty', 'arctic_council_motion'].includes(e.data.actionId)));
    case 'deal': return once(deeds.some(e => e.kind === 'deal' && e.target === task.partner && ['signed', 'refused'].includes(e.data.status)));
    case 'port': return once(deeds.some(e => e.kind === 'policy' && e.data.actionId === 'shipping_investment'));
    case 'yield': return once(usedZoneAction(deeds, ['extract', 'toll'], task.zoneId) > 0);
    case 'intel': return once(deeds.some(e => e.kind === 'intel' && e.zoneId === task.zoneId));
    case 'campaign': return once(deeds.some(e => e.kind === 'support' && e.zoneId === task.zoneId && ['started', 'grew'].includes(e.data.status)));
    case 'answer': return once(deeds.some(e => e.kind === 'support' && e.zoneId === task.zoneId && e.data.status === 'answered'));
    case 'vote': {
      const won = deeds.some(e => e.kind === 'support' && e.zoneId === task.zoneId && e.data.status === 'won');
      return { have: won ? need : Math.min(need, Math.round(campaignOf(game, me(game), task.zoneId)?.support ?? 0)), need, done: won };
    }
    case 'order': return once(deeds.some(e => ['zone_action', 'policy', 'intel', 'deal', 'build', 'move', 'battle', 'claim'].includes(e.kind)));
    case 'expand': return upTo(zonesWon(deeds), need);
    case 'treaties': return upTo(treatiesSigned(deeds), need);
    case 'harvest': return upTo(usedZoneAction(deeds, ['extract', 'toll']), need);
    case 'reports': return upTo(deeds.filter(e => e.kind === 'intel').length, need);
    case 'learn': return {
      have: session.tech.researched.includes(task.techId) ? need : session.tech.currentResearch === task.techId ? need - turnsLeft(session.tech) : 0,
      need,
      done: deeds.some(e => e.kind === 'research' && e.data.status === 'completed' && e.data.techId === task.techId),
    };
    case 'finish': {
      const view = projectView(game, task.projectId);
      const paid = view?.yours ?? game.grandProjects?.find(p => p.id === task.projectId)?.paid[me(game)] ?? 0;
      return {
        have: Math.min(paid, need), need,
        done: deeds.some(e => e.kind === 'project' && e.data.projectId === task.projectId && e.data.status === 'finished'),
      };
    }
    case 'contest': {
      const contest = contestOf(game, task.flashpointId);
      const own = Math.round(contest?.score[me(game)] ?? 0);
      const won = contest?.winner === me(game);
      const target = Math.max(1, Math.round(contest ? rivalBest(game, contest).score : 0) + 1);
      return { have: won ? target : Math.min(own, target), need: target, done: won };
    }
    case 'overtake': {
      const own = pointsOf(game, me(game));
      const other = pointsOf(game, task.rival);
      return { have: Math.max(0, Math.min(own, other + 1)), need: other + 1, done: own > other && scoring(deeds) };
    }
    case 'match': case 'survive': return { have: goal.have, need, done: false };
  }
};

/** Could good play still complete it by its last turn? Asked with a fresh set of action points. */
const possible = (session: GameSession, goal: TrayGoal): boolean => {
  const { game, tech } = session;
  const { task, need } = goal;
  const due = goal.dueTurn ?? RULES.maxTurns;
  const turns = due - game.turn + 1;
  const { have } = progressOf(session, goal);
  switch (task.kind) {
    case 'claim': return checkZoneAction(game, me(game), 'claim', task.zoneId).ok;
    case 'fortify': return checkZoneAction(game, me(game), 'fortify', task.zoneId).ok;
    case 'intel': return checkZoneAction(game, me(game), 'intel', task.zoneId).ok;
    case 'yield': return ['extract', 'toll'].some(id => checkZoneAction(game, me(game), id as 'extract' | 'toll', task.zoneId).ok);
    case 'guard': return waysToGuard(game, task.zoneId, task.by).length > 0;
    case 'offer': return openOpportunities(game).some(o => o.id === task.offerId && o.options.some(p => checkOpportunity(game, o.id, p.id).ok));
    case 'fund': return checkFunding(game, me(game), task.projectId).ok;
    case 'show': return waysToShow(game, task.zoneId).length > 0;
    case 'research': return !tech.currentResearch && affordableTechs(session).length > 0;
    case 'treaty': return checkPolicy(game, me(game), 'propose_treaty', task.target).ok;
    case 'calm': return calmers(game, task.target).length > 0;
    case 'deal': return checkDeal(game, session.economy, me(game), task.dealType, task.partner).ok;
    case 'port': return checkPolicy(game, me(game), 'shipping_investment').ok;
    case 'order': return apOf(game, me(game)) > 0;
    case 'expand': return claimableAllYear(game).length >= need - have && canSave(game, 'influencePoints', (need - have) * RULES.zoneActionCosts.claim.ip, turns);
    case 'treaties': return treatyPartners(game).length * turns >= need - have;
    case 'harvest': return ownZones(game).length > 0;
    case 'reports': return !banned(game, me(game), 'intel');
    case 'campaign': return checkCampaign(game, me(game), task.zoneId).ok;
    case 'answer': return checkAnswer(game, me(game), task.zoneId).ok;
    case 'vote': {
      const option = campaignOptions(game, me(game)).find(o => o.zoneId === task.zoneId);
      return !!option && option.against === task.against && option.voteTurn <= due
        && (option.orders === 0 || canCampaign(game, option.orders, turns));
    }
    case 'learn':
      return tech.currentResearch === task.techId
        ? turns >= turnsLeft(tech)
        : !tech.currentResearch && !tech.researched.includes(task.techId) && turns >= need && affordableTechs(session).some(t => t.id === task.techId);
    case 'finish': {
      const view = projectView(game, task.projectId);
      return !!view && !view.state.owner && view.yours > 0 && turns >= need - have;
    }
    case 'contest': {
      const contest = contestOf(game, task.flashpointId);
      return !!contest && contestOpen(game, contest);
    }
    case 'overtake': return pointsOf(game, task.rival) - pointsOf(game, me(game)) <= CATCHABLE;
    case 'capture': return game.zones[task.zoneId].controller === task.from;
    case 'match': case 'survive': return true;
  }
};

// --- What there is to do ---

interface Idea {
  task: GoalTask;
  /** 0-120. The highest is chosen. */
  value: number;
  title: string;
  text: string;
  need?: number;
  zoneId?: string;
  dueTurn?: number;
}

/** Points that a few good turns can make up. */
const CATCHABLE = 45;
/** What a government in the middle of a crisis keeps back at least when a goal costs something. */
const CRISIS_RESERVE = 30;

/** Free zones that stay in reach when the season turns. A goal for the next turns must not freeze over halfway. */
const claimableAllYear = (state: GameState): string[] =>
  claimableZones(state, me(state)).filter(id => !isLockedFor(state, me(state), id, 'winter'));

const canSave = (state: GameState, key: 'influencePoints' | 'economicOutput', price: number, turns: number): boolean => {
  const perTurn = key === 'influencePoints' ? RULES.baseIncome.influence : RULES.baseIncome.economy;
  return resOf(state)[key] + perTurn * (turns - 1) >= price;
};

/** Economy pays for the influence that a campaign lacks, so both purses count. */
const canCampaign = (state: GameState, orders: number, turns: number): boolean => {
  const { influencePoints, economicOutput } = resOf(state);
  const { influence, economy } = RULES.baseIncome;
  const rate = SUPPORT.economyPerInfluence;
  return influencePoints + influence * (turns - 1) + (economicOutput + economy * (turns - 1)) / rate >= orders * (SUPPORT.cost.ip ?? 0);
};

const affordableTechs = ({ game, tech }: GameSession): Technology[] =>
  getAvailableTechs(tech).filter(t =>
    canPay(game, me(game), { ap: 0, ip: t.cost.influencePoints, eo: t.cost.economicOutput }).ok);

const treatyPartners = (state: GameState): { target: FactionId; chance: number; treaty: string }[] =>
  state.relations
    .filter(r => r.factions.includes(me(state)))
    .map(r => r.factions.find(f => f !== me(state))!)
    .flatMap(target => {
      const treaty = nextTreaty(state, me(state), target);
      const { chance } = treatyOdds(state, me(state), target);
      return treaty && chance >= 55 && checkPolicy(state, me(state), 'propose_treaty', target).ok ? [{ target, chance, treaty }] : [];
    })
    .sort((a, b) => b.chance - a.chance);

const calmers = (state: GameState, target: FactionId): string[] =>
  ['arctic_council_motion', 'propose_treaty'].filter(id => checkPolicy(state, me(state), id, target).ok);

/** The ways to answer an announced attack that are open now, in words. */
const waysToGuard = (state: GameState, zoneId: string, by: FactionId): string[] => {
  const movable = unitsOf(state, me(state)).filter(u => u.location !== zoneId);
  return [
    checkZoneAction(state, me(state), 'fortify', zoneId).ok ? 'fortify it' : '',
    movable.some(u => checkMove(state, me(state), [u.id], zoneId).ok) ? 'move units in' : '',
    calmers(state, by).length > 0 ? `talk to ${nameOf(state, by)}` : '',
  ].filter(Boolean);
};

const turnIdeas = (session: GameSession): Idea[] => {
  const { game, economy, tech } = session;
  const player = me(game);
  const ideas: Idea[] = [];
  const left = RULES.maxTurns - game.turn;

  for (const threat of threatsTo(game, player)) {
    const { zoneId, by } = threat;
    const name = zoneName(game, zoneId);
    if (threat.level === 'danger') {
      const ways = waysToGuard(game, zoneId, by);
      if (ways.length > 0) ideas.push({
        task: { kind: 'guard', zoneId, by }, value: 110, zoneId,
        title: `Protect ${name}`,
        text: `${nameOf(game, by)} may attack when this turn ends. You can ${either(ways)}.`,
      });
    } else if (garrisonOf(game.zones[zoneId], player) < 14 && checkZoneAction(game, player, 'fortify', zoneId).ok) {
      ideas.push({
        task: { kind: 'fortify', zoneId }, value: 48 + Math.min(10, zoneWorth(game, zoneId) / 5), zoneId,
        title: `Fortify ${name}`,
        text: `${nameOf(game, by)} has forces in reach, and the garrison is only ${garrisonOf(game.zones[zoneId], player)}.`,
      });
    }
  }

  for (const campaign of campaignsAgainst(game, player)) {
    const { zoneId, by } = campaign;
    const vote = earliestVote(game, campaign);
    if (vote > RULES.maxTurns || !checkAnswer(game, player, zoneId).ok || ideas.some(i => i.task.kind === 'answer' && i.zoneId === zoneId)) continue;
    const near = vote - game.turn;
    ideas.push({
      task: { kind: 'answer', zoneId, by }, value: near <= 0 ? 112 : near === 1 ? 96 : 76, zoneId,
      title: `Answer the campaign in ${zoneName(game, zoneId)}`,
      text: `${nameOf(game, by)} has ${Math.round(campaign.support)}% support, and at ${SUPPORT.needed} the zone is lost. It ${
        near <= 0 ? 'votes when this turn ends' : `votes on turn ${vote} at the earliest`}.`,
    });
  }

  for (const offer of openOpportunities(game)) {
    const options = offer.options.filter(o => checkOpportunity(game, offer.id, o.id).ok);
    if (options.length === 0) continue;
    const last = offer.expiresTurn === game.turn;
    ideas.push({
      task: { kind: 'offer', offerId: offer.id }, value: last ? 88 : 54, zoneId: offer.zoneId,
      title: offer.zoneId ? `Take the offer in ${zoneName(game, offer.zoneId)}` : 'Take the offer on your desk',
      text: `${offer.title}. ${last ? 'It is gone when this turn ends.' : 'You will find it under Actions.'}`,
    });
  }

  for (const view of grandProjectViews(game)) {
    if (view.state.owner || !view.check.ok) continue;
    const { info, yours, rival } = view;
    ideas.push({
      task: { kind: 'fund', projectId: info.id },
      value: (yours > 0 ? 82 : 52) + yours * 3 + (rival && rival.paid >= info.stages - 1 ? 10 : 0),
      zoneId: view.state.zoneId,
      title: `Pay stage ${yours + 1} of the ${grandProjectName(info.id)}`,
      text: rival ? `${nameOf(game, rival.faction)} has paid ${rival.paid} of ${info.stages}. The first to finish keeps it.`
        : `${count(info.stages - yours, 'stage')} to go, and the first to finish keeps it.`,
    });
  }

  for (const contest of openFlashpoints(game)) {
    const ways = contestOpen(game, contest) ? waysToShow(game, contest.zoneId) : [];
    if (ways.length === 0) continue;
    const left = flashpointTurnsLeft(game, contest);
    ideas.push({
      task: { kind: 'show', zoneId: contest.zoneId }, value: left === 1 ? 92 : 72, zoneId: contest.zoneId,
      title: `Score in the contest for ${zoneName(game, contest.zoneId)}`,
      text: `${left === 1 ? 'The contest there is settled when this turn ends' : `The contest there is settled in ${count(left, 'turn')}`}. You can ${either(ways)}.`,
    });
  }

  const claims = claimableZones(game, player)
    .filter(id => checkZoneAction(game, player, 'claim', id).ok)
    .sort((a, b) => zoneWorth(game, b) - zoneWorth(game, a) || a.localeCompare(b));
  if (claims[0]) ideas.push({
    task: { kind: 'claim', zoneId: claims[0] }, value: game.turn === 1 ? 105 : 80, zoneId: claims[0],
    title: `Claim ${zoneName(game, claims[0])}`,
    text: `Nobody holds it${claims.length > 1 ? ', and you are not the only one looking' : ' yet'}. It costs ${RULES.zoneActionCosts.claim.ip} influence.`,
  });

  if (!tech.currentResearch && left >= 3 && affordableTechs(session).length > 0) ideas.push({
    task: { kind: 'research' }, value: 62,
    title: 'Start a research project',
    text: 'Your laboratories are idle. Research costs no action points.',
  });

  for (const relation of game.relations.filter(r => r.factions.includes(player))) {
    const other = relation.factions.find(f => f !== player)!;
    const hot = relation.tensionLevel === 'crisis' || relation.tensionLevel === 'conflict';
    if ((!hot && relation.tensionLevel !== 'confrontation') || calmers(game, other).length === 0) continue;
    ideas.push({
      task: { kind: 'calm', target: other }, value: (hot ? 74 : 40) + relation.tensionValue / 20,
      title: `Calm things down with ${nameOf(game, other)}`,
      text: `Relations are at ${relation.tensionLevel}. ${
        calmers(game, other).includes('arctic_council_motion') ? 'An Arctic Council motion' : 'A treaty proposal'} is under Actions.`,
    });
  }

  const [campaign] = campaignOptions(game, player).filter(o => o.check.ok && o.voteTurn <= RULES.maxTurns);
  if (campaign) ideas.push({
    task: { kind: 'campaign', zoneId: campaign.zoneId }, value: campaign.support > 0 ? 79 + campaign.support / 20 : 56, zoneId: campaign.zoneId,
    title: `Campaign for ${zoneName(game, campaign.zoneId)}`,
    text: `${campaign.support > 0 ? `Support is ${Math.round(campaign.support)} of ${SUPPORT.needed}, and an order adds ${campaign.gain}`
      : `Win over its people and the zone leaves ${nameOf(game, campaign.against)} by a vote`}. It could vote at the end of turn ${campaign.voteTurn}.`,
  });

  const partner = treatyPartners(game)[0];
  if (partner) ideas.push({
    task: { kind: 'treaty', target: partner.target }, value: 50 + partner.chance / 20,
    title: `Propose a treaty to ${nameOf(game, partner.target)}`,
    text: `The odds are ${partner.chance}%. Signed, it is worth ${treatyWorth(game, RULES.treatyPoints)} points.`,
  });

  const deals = (Object.keys(TRADE_DEAL_TEMPLATES) as TradeDealType[]).flatMap(dealType =>
    (Object.keys(game.factions) as FactionId[])
      .filter(f => f !== player && checkDeal(game, economy, player, dealType, f).ok)
      .map(f => ({ dealType, partner: f, chance: dealOdds(game, player, dealType, f).chance })))
    .filter(d => d.chance >= 55)
    .sort((a, b) => b.chance - a.chance || a.partner.localeCompare(b.partner));
  if (deals[0]) ideas.push({
    task: { kind: 'deal', dealType: deals[0].dealType, partner: deals[0].partner }, value: 49 + Math.min(4, left / 4),
    title: `Offer ${nameOf(game, deals[0].partner)} a trade deal`,
    text: `Try the ${TRADE_DEAL_TEMPLATES[deals[0].dealType].name} in Economy: the odds are ${deals[0].chance}%.`,
  });

  if (left >= 4 && checkPolicy(game, player, 'shipping_investment').ok) ideas.push({
    task: { kind: 'port' }, value: 47,
    title: 'Build port facilities',
    text: 'It is under Actions and pays for itself within a few turns. The ribbon-cutting takes longer.',
  });

  const full = ownZones(game).flatMap(zoneId => (['extract', 'toll'] as const)
    .filter(id => checkZoneAction(game, player, id, zoneId).ok)
    .map(id => ({ zoneId, id, ...zoneYield(game, player, id, zoneId) })))
    .filter(y => y.share === 1 && y.amount >= 6)
    .sort((a, b) => b.amount - a.amount);
  if (full[0]) ideas.push({
    task: { kind: 'yield', zoneId: full[0].zoneId }, value: 42 + Math.min(12, full[0].amount / 3), zoneId: full[0].zoneId,
    title: `${full[0].id === 'toll' ? 'Collect tolls' : 'Extract resources'} in ${zoneName(game, full[0].zoneId)}`,
    text: `It is fully rested and pays ${full[0].amount} economy at once.`,
  });

  const unknown = banned(game, player, 'intel') ? [] : Object.values(game.zones)
    .filter(z => z.controller && z.controller !== player && MAJOR_POWERS.includes(z.controller) && checkZoneAction(game, player, 'intel', z.id).ok)
    .sort((a, b) => Number(canSee(game, player, a.id)) - Number(canSee(game, player, b.id)) || zoneWorth(game, b.id) - zoneWorth(game, a.id));
  unknown.slice(0, 2).forEach((zone, i) => ideas.push({
    task: { kind: 'intel', zoneId: zone.id }, value: 28 - i, zoneId: zone.id,
    title: `Find out what is in ${zone.name}`,
    text: `An intelligence report shows ${nameOf(game, zone.controller!)}'s forces there and its likely next step.`,
  }));

  ideas.push({
    task: { kind: 'order' }, value: 1,
    title: 'Give at least one order',
    text: 'Unused action points are lost when the turn ends.',
  });
  return ideas;
};

/** How long a goal for the next turns runs, the coming turn included. */
const SOON_TURNS = 3;

const soonIdeas = (session: GameSession): Idea[] => {
  const { game, tech } = session;
  const player = me(game);
  const ideas: Idea[] = [];
  const due = Math.min(RULES.maxTurns, game.turn + SOON_TURNS - 1);
  const turns = due - game.turn + 1;

  for (const contest of openFlashpoints(game).filter(c => contestOpen(game, c))) {
    const best = rivalBest(game, contest);
    const own = contest.score[player] ?? 0;
    const gap = Math.round(best.score - own);
    ideas.push({
      task: { kind: 'contest', flashpointId: contest.id }, value: 95 - Math.min(30, Math.max(0, gap) * 3),
      zoneId: contest.zoneId, dueTurn: contest.endsTurn, need: 1,
      title: `Win the contest for ${zoneName(game, contest.zoneId)}`,
      text: `${gap < 0 ? 'You lead' : best.faction && best.score > 0 ? `${nameOf(game, best.faction)} is ahead` : 'Nobody leads yet'}. The prize: ${contest.prize}.`,
    });
  }

  for (const view of grandProjectViews(game)) {
    const { info, yours, state, rival } = view;
    const toGo = info.stages - yours;
    if (state.owner || yours === 0 || toGo > turns) continue;
    ideas.push({
      task: { kind: 'finish', projectId: info.id }, value: 90 - toGo * 4, need: info.stages,
      zoneId: state.zoneId, dueTurn: Math.min(RULES.maxTurns, game.turn + Math.max(2, toGo) - 1 + (toGo < turns ? 1 : 0)),
      title: `Finish the ${grandProjectName(info.id)}`,
      text: rival && rival.paid >= yours ? `${nameOf(game, rival.faction)} has paid ${rival.paid} of ${info.stages}. Do not let it finish first.` : info.reward,
    });
  }

  const free = claimableAllYear(game);
  const want = Math.min(2, free.length, turns);
  const claimPrice = RULES.zoneActionCosts.claim.ip;
  if (want > 0 && canSave(game, 'influencePoints', want * claimPrice, turns)) ideas.push({
    task: { kind: 'expand' }, value: want === 2 ? 78 : 58, need: want,
    title: `Add ${count(want, 'zone')} to your territory`,
    text: `${free.length === 1 ? 'One free zone is' : `${free.length} free zones are`} in reach. Each is worth at least ${10 + RULES.expansionPoints} points.`,
  });

  const table = standings(game);
  const place = table.findIndex(row => row.faction === player);
  const above = table[place - 1];
  if (above && turns > 1) {
    const gap = above.points - table[place].points;
    if (gap <= CATCHABLE) ideas.push({
      task: { kind: 'overtake', rival: above.faction }, value: 74 - gap / 3, need: above.points + 1,
      title: `Pull ahead of ${nameOf(game, above.faction)}`,
      text: `You are ${gap === 0 ? 'level' : `${count(gap, 'point')} behind`}. A zone, a treaty or a project of yours has to do it.`,
    });
  }

  if (resOf(game).legitimacy > 55 && turns > 1) {
    const targets = Object.values(game.zones)
      .filter(z => z.controller && z.controller !== player && canSee(game, player, z.id)
        && ['confrontation', 'crisis', 'conflict'].includes(relationOf(game, player, z.controller)?.tensionLevel ?? ''))
      .sort((a, b) => zoneWorth(game, b.id) - zoneWorth(game, a.id));
    for (const zone of targets) {
      const order = { operation: 'invasion' as const, zoneId: zone.id, unitIds: suggestForce(game, player, 'invasion', zone.id) };
      if (order.unitIds.length === 0 || !checkOperation(game, player, order).ok) continue;
      const { odds } = previewOperation(game, player, order);
      if (odds < 70) continue;
      ideas.push({
        task: { kind: 'capture', zoneId: zone.id, from: zone.controller! }, value: 54 + (odds - 70) / 3, zoneId: zone.id,
        title: `Take ${zone.name} from ${nameOf(game, zone.controller!)}`,
        text: `An invasion now has ${odds}% odds. It costs legitimacy, and everyone will remember it.`,
      });
      break;
    }
  }

  const [vote] = campaignOptions(game, player).filter(o => o.voteTurn > game.turn && o.voteTurn <= RULES.maxTurns
    && canCampaign(game, o.orders, o.voteTurn - game.turn + 1));
  if (vote) ideas.push({
    task: { kind: 'vote', zoneId: vote.zoneId, against: vote.against }, value: vote.support > 0 ? 88 : 66, need: SUPPORT.needed, zoneId: vote.zoneId,
    // One turn to spare, so that a single answer does not end it.
    dueTurn: Math.min(RULES.maxTurns, vote.voteTurn + 1),
    title: `Win the vote in ${zoneName(game, vote.zoneId)}`,
    text: `${vote.orders === 0 ? 'Support is complete' : `${count(vote.orders, 'more campaign order')} can do it`}. The zone leaves ${nameOf(game, vote.against)} without a shot.`,
  });

  const partners = treatyPartners(game);
  const sign = Math.min(2, turns, partners.length);
  if (sign > 0 && canSave(game, 'influencePoints', sign * 30, turns)) ideas.push({
    task: { kind: 'treaties' }, value: 50 + newTreaties(game, player), need: sign,
    title: `Sign ${count(sign, 'treaty', 'treaties')}`,
    text: `${nameOf(game, partners[0].target)}${partners[1] ? ` and ${nameOf(game, partners[1].target)} are` : ' is'} open to one. A refusal costs only the action.`,
  });

  if (!tech.currentResearch) {
    const quick = affordableTechs(session).filter(t => turnsToResearch(game, t) <= turns)
      .sort((a, b) => b.tier - a.tier || a.id.localeCompare(b.id))[0];
    if (quick) ideas.push({
      task: { kind: 'learn', techId: quick.id }, value: 55, need: turnsToResearch(game, quick),
      dueTurn: Math.min(RULES.maxTurns, game.turn + Math.max(2, turnsToResearch(game, quick)) - 1),
      title: `Develop ${quick.name}`,
      text: `Start it this turn. ${quick.description.replace(/\.$/, '')}.`,
    });
  }

  if (ownZones(game).length > 0) {
    const times = Math.min(3, turns + 1, ownZones(game).length + 1);
    ideas.push({
      task: { kind: 'harvest' }, value: 34, need: times,
      title: `Extract or collect tolls ${times === 1 ? 'once' : times === 2 ? 'twice' : `${times} times`}`,
      text: 'Rested zones pay double. Spread it over the map.',
    });
  }
  // It stands at the end of the list even where reports are banned: then `possible` passes it over.
  ideas.push({
    task: { kind: 'reports' }, value: 10, need: Math.min(2, turns),
    title: `Gather ${count(Math.min(2, turns), 'intelligence report')}`,
    text: 'Use Intelligence on any zone that is not yours. It shows forces and plans.',
  });
  return ideas;
};

// --- The match goal ---

/**
 * The gap that good play can still close: this many points for each turn left, and what one lucky vote or prize brings on top.
 * Measured in simulated matches: beyond it about one match in five was still won on points.
 */
const CATCH_UP = { perTurn: 20, luck: 100 } as const;

/** The largest gap to the leader that is still worth naming as a goal. */
export const catchable = (state: GameState): number => CATCH_UP.luck + CATCH_UP.perTurn * turnsToGo(state);

/** "6 turns left", this one included. */
const turnsToGo = (state: GameState): number => RULES.maxTurns - state.turn + 1;

const holdOn = (goal: GoalProgress): Omit<TrayGoal, 'id' | 'span' | 'task' | 'fromTurn'> => ({
  have: goal.held, need: goal.needed, title: `Hold on for ${count(goal.needed - goal.held, 'more turn')}`,
  text: `${goal.name}: ${lower(goal.detail)}. Keep it up and you win.`,
});

/** The goal for the match. Without `choosing` it is the one behind the question what to win by, for as long as that is open. */
export const matchGoal = (session: GameSession, choosing = true): TrayGoal => {
  const { game } = session;
  const player = me(game);
  const goals = goalProgress(session);
  const lead = leadingGoal(goals);
  const goalOf = (type: VictoryType, rest: Omit<TrayGoal, 'id' | 'span' | 'task' | 'fromTurn'>): TrayGoal =>
    ({ id: `match:${type}`, span: 'match', task: { kind: 'match', goal: type }, fromTurn: 1, status: 'open', ...rest });

  // A clock that runs comes first, whether anybody gave a speech about it or not.
  const [running] = goals.filter(g => g.type !== 'points' && g.met && g.held > 0 && g.reachable).sort((a, b) => (a.needed - a.held) - (b.needed - b.held));
  if (running) return goalOf(running.type, holdOn(running));

  const said = ambitionOf(game, player);
  const mine = said && progressTo(session, player, said.id);
  if (said && mine?.reachable) {
    const steps = ambitionSteps(session, player);
    const next = steps.findIndex(step => !step.done);
    // All three are paid when the clock has run once and was stopped. Then the goal itself is what is left.
    const step = steps[next < 0 ? steps.length - 1 : next];
    return goalOf(said.id, {
      have: step.have, need: step.need, title: step.text,
      text: `${mine.name}${next < 0 ? ', once more with feeling' : `, step ${next + 1} of ${steps.length}: ${step.pays}`}. ${mine.met ? 'Met now: the clock starts when you end the turn.'
        : `Possible by turn ${mine.bestTurn}, if everybody else reads the speech instead of answering it.`}`,
    });
  }

  // From the turn it opens until it is made: a question that goes away by itself was never one.
  if (choosing && mayChoose(session)) return {
    ...goalOf(lead.type, {
      have: 0, need: 1, title: 'Choose what you want to win by', place: 'ambition',
      text: `${AMBITIONS.choices} goals, one speech, no action point. It makes one of them easier, and it cannot be taken back, only regretted.`,
    }), id: 'match:choose',
  };

  if (lead.type !== 'points') {
    const { have, need, title } = matchTarget(session, lead);
    return goalOf(lead.type, { have, need, title, text: `${lead.name}. ${lead.note ? `${lead.note}.` : lead.howToWin}` });
  }

  const table = standings(game);
  const own = pointsOf(game, player);
  if (table[0].faction === player) return goalOf('points', {
    have: game.turn - 1, need: RULES.maxTurns, title: 'Stay first on points',
    text: `You are ${count(own - table[1].points, 'point')} ahead of ${nameOf(game, table[1].faction)}. The most points after turn ${RULES.maxTurns} wins.`,
  });
  const [first] = table;
  const gap = first.points - own;
  const left = turnsToGo(game);
  if (gap <= catchable(game)) return goalOf('points', {
    have: Math.max(0, own), need: first.points + 1, title: `Overtake ${nameOf(game, first.faction)} on points`,
    text: `You are ${count(gap, 'point')} short of the lead. The most points after turn ${RULES.maxTurns} wins.`,
  });

  // Too far behind. That is said first and plainly, and only then what is left.
  const lost = `Points are as good as lost: ${gap} behind ${nameOf(game, first.faction)} with ${count(left, 'turn')} left, and a good turn makes up ${CATCH_UP.perTurn}.`;
  const [open] = goals.filter(g => g.type !== 'points' && g.reachable).sort((a, b) => b.progress - a.progress || (a.bestTurn ?? 0) - (b.bestTurn ?? 0));
  if (open) {
    const { have, need, title } = matchTarget(session, open);
    return goalOf(open.type, {
      have, need, title,
      text: `${lost} Still open: ${open.name}, by turn ${open.bestTurn}. It does not ask for points, or for dignity.`,
    });
  }
  return goalOf('points', {
    have: Math.max(0, own), need: first.points + 1, title: 'Decide who wins instead of you',
    text: `${lost} No other way to win is open either. You are ${placeOf(game, player)}, with ${count(left, 'turn')} to make somebody else's victory speech shorter.`,
  });
};

const matchTarget = ({ game, tech }: GameSession, goal: GoalProgress): { have: number; need: number; title: string } => {
  const player = me(game);
  const end = needOf(game, player);
  switch (goal.type) {
    case 'hegemonic':
      return { have: Math.min(ownZones(game).length, end.hegemonicZones), need: end.hegemonicZones, title: `Hold ${end.hegemonicZones} zones` };
    case 'diplomatic':
      return { have: newTreaties(game, player), need: end.diplomaticTreaties, title: `Sign ${end.diplomaticTreaties} treaties` };
    case 'economic':
      return { have: Math.max(0, Math.round(game.track?.income[player] ?? 0)), need: end.economicIncome, title: `Earn ${end.economicIncome} economy a turn` };
    case 'scientific':
      return {
        have: tech.researched.filter(id => TECH_TREE[id]?.tier === 3).length, need: end.scientificTechs,
        title: `Master ${count(end.scientificTechs, 'final technology', 'final technologies')}`,
      };
    case 'nobel_peace': {
      const powers = MAJOR_POWERS.filter(f => f !== player);
      return {
        have: powers.filter(f => relationOf(game, player, f)?.tensionLevel === 'cooperation').length,
        need: powers.length, title: 'Win the trust of every great power',
      };
    }
    default: return { have: goal.progress, need: 100, title: 'Outgun both of your strongest rivals' };
  }
};

/** One dry line for the end of each dream. Nobody is blamed, and everybody is meant. */
const FAREWELLS: Record<AmbitionId, string> = {
  hegemonic: 'The flags go back to the printer, who still does not take returns.',
  economic: 'The forecast was right about everything except the money.',
  diplomatic: 'The pens are going back in the drawer, with the friends.',
  military: 'The parade will be held anyway. It is already late.',
  scientific: 'The scientists are not surprised. They had written a paper on it.',
  nobel_peace: 'The dove has asked for its deposit.',
};

/** The declared goal on the turn it is found to be out of reach: said once, by its name, with one line. Null on every other turn. */
export const lostGoalNews = (state: GameState): { id: AmbitionId; title: string; text: string } | null => {
  const { lostGoal, turn } = state;
  return lostGoal?.turn === turn ? { id: lostGoal.id, title: `${endName(lostGoal.id)} is out of reach`, text: FAREWELLS[lostGoal.id] } : null;
};

/** Writes down that the declared goal is gone. `next` is the match as the player will find it. */
const noteLostGoal = (game: GameState, next: GameSession): void => {
  const said = ambitionOf(game, me(game));
  if (!said || game.lostGoal?.id === said.id || progressTo(next, me(game), said.id).reachable) return;
  game.lostGoal = { id: said.id, turn: game.turn + 1 };
};

// --- Picking ---

/** Turns for which a goal that has left the tray stays out of it. */
const REST: Partial<Record<GoalTask['kind'], number>> = { guard: 1, offer: 0, show: 1 };
const REST_TURNS = 2;

const REWARDS: Record<'turn' | 'soon', { influencePoints: number; economicOutput: number }> = {
  turn: { influencePoints: 5, economicOutput: 8 },
  soon: { influencePoints: 10, economicOutput: 16 },
};

/** Whatever the player is shorter of, and has room for. */
const rewardFor = (state: GameState, span: 'turn' | 'soon'): Partial<Resources> => {
  const { influencePoints, economicOutput } = resOf(state);
  const influence = influencePoints / RULES.influenceCap <= economicOutput / RULES.economyCap;
  const { influencePoints: ip, economicOutput: eo } = REWARDS[span];
  return influence ? { influencePoints: ip } : { economicOutput: eo };
};

/** How many goals wait in reserve for the turn. */
const SPARES = 6;

const choose = (session: GameSession, span: 'turn' | 'soon', other: TrayGoal | undefined): [TrayGoal, ...TrayGoal[]] => {
  const { game } = session;
  const past = game.pastGoals ?? [];
  const price = (idea: Idea): number => {
    const key = keyOf(idea.task);
    const rest = REST[idea.task.kind] ?? REST_TURNS;
    if (past.some(p => p.key === key && game.turn - p.turn <= rest)) return -1000;
    if (other && subjectOf(other.task) === subjectOf(idea.task)) return -500;
    // The same sort of goal again is less fun than something new.
    if (idea.task.kind === 'guard' || idea.task.kind === 'answer') return idea.value;
    const { task } = idea;
    const same = task.kind === 'show' && other?.task.kind === 'contest' && other.zoneId === task.zoneId && idea.value < 90 ? 12 : 0;
    const last = past.filter(p => p.kind === idea.task.kind).map(p => game.turn - p.turn);
    return idea.value - same - (last.includes(1) ? 26 : last.includes(2) ? 14 : 0);
  };
  const dueTurn = span === 'turn' ? game.turn : Math.min(RULES.maxTurns, game.turn + SOON_TURNS - 1);
  const make = (idea: Idea): TrayGoal => ({
    id: `t${game.turn}:${keyOf(idea.task)}`, span, title: idea.title, text: idea.text,
    have: 0, need: idea.need ?? 1, reward: rewardFor(game, span), dueTurn: idea.dueTurn ?? dueTurn,
    ...(idea.zoneId ? { zoneId: idea.zoneId } : {}), task: idea.task, fromTurn: game.turn,
  });
  const ranked = (span === 'turn' ? turnIdeas(session) : soonIdeas(session))
    .map(idea => ({ goal: make(idea), value: price(idea) }))
    .sort((a, b) => b.value - a.value);
  const best = ranked.find(r => possible(session, r.goal)) ?? ranked[ranked.length - 1];
  return [best.goal, ...ranked.filter(r => r !== best && r.value > 0).slice(0, SPARES).map(r => r.goal)];
};

interface Picked { goals: TrayGoal[]; spares: TrayGoal[] }

const pick = (session: GameSession, kept: TrayGoal[] = []): Picked => {
  const keptSoon = kept.find(g => g.span === 'soon');
  const [turn, ...others] = choose(session, 'turn', keptSoon);
  const goals = [turn, keptSoon ?? choose(session, 'soon', turn)[0]];
  const spares = others.filter(g => subjectOf(g.task) !== subjectOf(goals[1].task)).map(goal => {
    const spare = { ...goal };
    delete spare.reward;
    return spare;
  });
  return { goals, spares };
};

/** Nothing is stored before the first End Turn, and a match keeps the seed that made its opening. */
let opening: ({ key: string } & Picked) | null = null;

const openingGoals = ({ game }: GameSession): Picked => {
  const seed = game.rng?.seed ?? 1;
  const { difficulty, guided, modifiers, ladderRank, ally } = game;
  const key = [game.playerFaction, seed, difficulty, guided, modifiers, ladderRank, ally].join(':');
  if (opening?.key !== key)
    opening = { key, ...pick(createSession(game.playerFaction, seed, { difficulty, guided, modifiers, ladderRank, ally })) };
  return opening;
};

/** The two short goals. Matches saved before there were any get theirs from the match as it stands. */
const shortGoals = (session: GameSession): Picked => {
  const goals = session.game.trayGoals?.filter(g => g.span !== 'match' && g.task);
  if (goals?.length === 2) return { goals, spares: session.game.spareGoals ?? [] };
  return session.game.turn === 1 ? openingGoals(session) : pick(session);
};

/** Picks and stores the two short goals of a match that begins later than turn 1. Without it they would be picked anew on every look. */
export const firstGoals = (session: GameSession): void => {
  const { goals, spares } = pick(session);
  session.game.trayGoals = goals;
  session.game.spareGoals = spares;
};

/** Situations change while a goal runs on, so its sentence is written again from the match as it stands. */
const texts = new WeakMap<GameState, Map<string, string>>();

const textNow = (session: GameSession, goal: TrayGoal): string => {
  if (goal.task.kind === 'learn' && session.tech.currentResearch === goal.task.techId) {
    const left = turnsLeft(session.tech);
    return `The work is under way: ${count(left, 'more turn')}. Cancelling it would lose the goal.`;
  }
  if (goal.span !== 'soon' || goal.fromTurn === session.game.turn) return goal.text;
  let known = texts.get(session.game);
  if (!known) texts.set(session.game, (known = new Map(soonIdeas(session).map(idea => [keyOf(idea.task), idea.text]))));
  return known.get(keyOf(goal.task)) ?? goal.text;
};

/** The three goals on show, with progress as of now. Staying in the match comes before anything else. */
export const trayGoals = (session: GameSession): TrayGoal[] => {
  const { goals: [turn, soon], spares } = shortGoals(session);
  const now = shown(session, turn, spares);
  // With actions left there is still something to aim at. What the other goal has taken is not offered twice.
  const free = apOf(session.game, me(session.game)) > 0
    ? spares.filter(s => s.id !== now.id && subjectOf(s.task) !== subjectOf(now.task)) : [];
  return [survivalGoal(session) ?? now, shown(session, soon, free), matchGoal(session)];
};

/**
 * What follows a goal that nothing can replace, and nothing else: whyMissed stands right before it and has said what went wrong,
 * the missing action points included. updateGoals picks new ones when a turn ends, and not on the last one.
 */
const whatNext = (state: GameState): string =>
  state.turn >= RULES.maxTurns ? 'This is the last turn, so no new goal comes.' : 'End the turn for a new one. There is never a shortage.';

const shown = (session: GameSession, goal: TrayGoal, spares: TrayGoal[]): TrayGoal => {
  const { have, need, done } = progressOf(session, goal);
  const waiting = !!session.game.activeCrisis || !!session.game.nuclearPrompt;
  const now: TrayGoal = { ...goal, text: textNow(session, goal), have, need, status: done ? 'done' : 'open' };
  if (done || waiting || !tooLate(session, goal)) return now;
  const reason = whyMissed(session, goal);
  // One that is still open, or else one that has been done in the meantime.
  const rows = spares.map(spare => ({ spare, ...progressOf(session, spare) }));
  const next = rows.find(r => !r.done && possible(session, r.spare)) ?? rows.find(r => r.done);
  if (!next) return { ...now, status: 'missed', reason, next: whatNext(session.game) };
  return { ...next.spare, span: goal.span, have: next.have, need: next.need, status: next.done ? 'done' : 'open', insteadOf: { title: goal.title, reason } };
};

/** Orders of this turn may have used up what the goal needs. Goals that run on have next turn as well. */
const tooLate = (session: GameSession, goal: TrayGoal): boolean => {
  if (goal.dueTurn !== session.game.turn) return false;
  if (goal.span === 'turn') return !possible(session, goal);
  if (goal.task.kind === 'vote') return !possible(session, goal) && (campaignOf(session.game, me(session.game), goal.task.zoneId)?.support ?? 0) < SUPPORT.needed;
  return !['contest', 'finish', 'learn', 'overtake'].includes(goal.task.kind) && apOf(session.game, me(session.game)) <= 0;
};

// --- Why a goal went out of reach ---

/** One of the player's orders, as it reads after "on", and what it cost. */
const orderOf = (state: GameState, e: GameEvt): { name: string; cost: ActionCost } | null => {
  const place = e.zoneId ? zoneName(state, e.zoneId) : '';
  const rival = e.target ? nameOf(state, e.target) : '';
  switch (e.kind) {
    case 'claim': return { name: `the claim to ${place}`, cost: RULES.zoneActionCosts.claim };
    case 'project': return {
      name: `the ${grandProjectName(e.data.projectId)}`, cost: grandProjectCost(state, me(state), e.data.projectId),
    };
    case 'build': {
      const { costIP, name } = UNIT_SPECS[e.data.unitType];
      return { name: `new ${lower(name)} in ${place}`, cost: billOf(state, onceKey(me(state), 'build_unit', e.data.unitId)) ?? { ap: RULES.buildAp, eo: buildPrice(state, me(state), e.data.unitType), ip: costIP } };
    }
    case 'move': return { name: `the move to ${place}`, cost: { ap: movePrice(state, RULES.moveAp) } };
    case 'battle': return { name: `the attack on ${place}`, cost: { ap: RULES.operationAp, legitimacy: e.data.legitimacyCost } };
    case 'support': return ['started', 'grew'].includes(e.data.status) ? { name: `the campaign in ${place}`, cost: paidFor(state, me(state), 'campaign', e.zoneId!) ?? SUPPORT.cost }
      : e.data.status === 'answered' ? { name: `the answer in ${place}`, cost: paidFor(state, me(state), 'answer', e.zoneId!) ?? SUPPORT.answerCost } : null;
    case 'policy': {
      const policy = policyById(e.data.actionId);
      return policy ? {
        name: policy.id === 'propose_treaty' ? `the treaty proposal to ${rival}` : `the order "${policy.name}"${rival ? ` on ${rival}` : ''}`,
        cost: policyBill(state, me(state), policy, e.target, e.zoneId) ?? (e.data.accepted ? policyCost(policy) : { ap: RULES.policyAp }),
      } : null;
    }
    case 'zone_action': {
      const id = e.data.actionId;
      const cost = billOf(state, onceKey(me(state), `zone_${id}`, e.zoneId ?? '')) ?? (RULES.zoneActionCosts as Record<string, ActionCost>)[id] ?? { ap: RULES.operationAp };
      return { name: `${ZONE_ORDERS[id] ?? 'the order'} in ${place}`, cost };
    }
    case 'intel': return { name: place ? `the report on ${place}` : `the report on ${rival}`, cost: RULES.zoneActionCosts.intel };
    case 'deal': return { name: `the ${e.data.dealName}`, cost: { ap: RULES.dealAp } };
    case 'sanction': return { name: `the ${e.data.sanctionName}`, cost: { ap: RULES.sanctionAp } };
    case 'research': {
      const tech = TECH_TREE[e.data.techId];
      return e.data.status === 'started' ? { name: `the research into ${tech.name}`, cost: { ap: 0, ip: tech.cost.influencePoints, eo: tech.cost.economicOutput } } : null;
    }
    case 'opportunity': return {
      name: `the offer "${e.title.split(': ')[0]}"`,
      cost: { ap: 1, ip: costIn(e.text, 'influence'), eo: costIn(e.text, 'economy') },
    };
    default: return null;
  }
};

const ZONE_ORDERS: Record<string, string> = {
  explore: 'the survey', fortify: 'the fortress', extract: 'the extraction', toll: 'the tolls', negotiate: 'the talks', invest: 'the joint venture',
  pressure: 'the pressure', patrol: 'the patrol', defense: 'the defence', evacuation: 'the withdrawal', blockade: 'the blockade',
};

/** An offer is gone once it is taken, and its report is what still knows the price. */
const costIn = (text: string, resource: string): number =>
  Number(new RegExp(`(\\d+) ${resource}`).exec(text.split(' It cost ')[1] ?? '')?.[1] ?? 0);

/** What the rules say about the order that the goal asks for. */
const verdictOn = ({ game, economy, tech }: GameSession, task: GoalTask): CommandPreview => {
  const player = me(game);
  switch (task.kind) {
    case 'claim': case 'fortify': case 'intel': return checkZoneAction(game, player, task.kind, task.zoneId);
    case 'yield': return checkZoneAction(game, player, 'extract', task.zoneId);
    case 'guard': return checkZoneAction(game, player, 'fortify', task.zoneId);
    case 'show': return checkZoneAction(game, player, game.zones[task.zoneId].controller === player ? 'fortify' : 'patrol', task.zoneId);
    case 'fund': return { cost: grandProjectCost(game, player, task.projectId), ...checkFunding(game, player, task.projectId) };
    case 'treaty': return checkPolicy(game, player, 'propose_treaty', task.target);
    case 'calm': return checkPolicy(game, player, 'arctic_council_motion', task.target);
    case 'deal': return checkDeal(game, economy, player, task.dealType, task.partner);
    case 'port': return checkPolicy(game, player, 'shipping_investment');
    case 'campaign': return checkCampaign(game, player, task.zoneId);
    case 'answer': return checkAnswer(game, player, task.zoneId);
    case 'offer': {
      const offer = openOpportunities(game).find(o => o.id === task.offerId);
      if (!offer) return refuse({ ap: 0 }, 'The offer no longer stands.');
      const option = offer.options[0];
      return checkOpportunity(game, offer.id, option.id);
    }
    case 'research': {
      const [cheapest] = getAvailableTechs(tech).sort((a, b) =>
        a.cost.influencePoints + a.cost.economicOutput - b.cost.influencePoints - b.cost.economicOutput);
      if (!cheapest) return refuse({ ap: 0 }, 'There is nothing left to research.');
      const cost = { ap: 0, ip: cheapest.cost.influencePoints, eo: cheapest.cost.economicOutput };
      return { cost, ...canPay(game, player, cost) };
    }
    default: return refuse({ ap: 1 }, 'There is no way left to do it this turn.');
  }
};

/** In plain words, what this turn's orders did to a goal: "You spent the influence on the research city." What comes now is for whatNext. */
const whyMissed = (session: GameSession, goal: TrayGoal): string => {
  const { game } = session;
  const orders = deedsSince(game, game.turn).flatMap(e => orderOf(game, e) ?? []);
  const { cost, reason } = verdictOn(session, goal.task);
  const { influencePoints, economicOutput } = resOf(game);
  const short = (cost.ip ?? 0) > influencePoints ? 'ip' : (cost.eo ?? 0) > economicOutput ? 'eo' : null;
  if (short && (goal.task.kind === 'campaign' || goal.task.kind === 'answer')) {
    // Two purses pay for these, so the rule itself says what is missing in which.
    const bill = ({ cost: c }: { cost: ActionCost }): number => (c.ip ?? 0) * SUPPORT.economyPerInfluence + (c.eo ?? 0);
    const [spent] = orders.filter(o => bill(o) > 0).sort((a, b) => bill(b) - bill(a));
    return `${spent ? `You spent the ${(spent.cost.ip ?? 0) > 0 ? 'influence' : 'economy'} on ${spent.name}. ` : ''}${reason}`;
  }
  if (short) {
    const spent = orders.filter(o => (o.cost[short] ?? 0) > 0).sort((a, b) => (b.cost[short] ?? 0) - (a.cost[short] ?? 0))[0];
    const word = short === 'ip' ? 'influence' : 'economy';
    const have = Math.floor(short === 'ip' ? influencePoints : economicOutput);
    if (spent) return `You spent the ${word} on ${spent.name}. It needs ${cost[short]}, and ${have} is left.`;
    return `It needs ${cost[short]} ${word}, and you have ${have}.`;
  }
  if (apOf(game, me(game)) < Math.max(1, cost.ap)) {
    const last = orders.filter(o => o.cost.ap > 0).pop();
    return last ? `Your last action went to ${last.name}.` : 'You have no actions left this turn.';
  }
  return reason ?? 'There is no way left to do it this turn.';
};

// --- Survival ---

/** From here on dangerLevels means that the match may be lost soon. The World column uses the same line. */
const ALARM = 75;
/** The legitimacy at which that alarm goes off. */
const SAFE_LEGITIMACY = 16;

interface Help { value: number; text: string; zoneId?: string; place?: TrayGoal['place'] }

const bestOf = (helps: Help[]): Help | undefined => [...helps].sort((a, b) => b.value - a.value)[0];

const heatOf = (state: GameState, faction: FactionId): number =>
  ['cooperation', 'competition', 'confrontation', 'crisis', 'conflict'].indexOf(relationOf(state, me(state), faction)?.tensionLevel ?? 'cooperation') * 50
  + (relationOf(state, me(state), faction)?.tensionValue ?? 0);

/** Everyone but the player, coolest relations first. */
const others = (state: GameState): FactionId[] =>
  state.relations.filter(r => r.factions.includes(me(state))).map(r => r.factions.find(f => f !== me(state))!)
    .sort((a, b) => heatOf(state, a) - heatOf(state, b));

/** Every order that is open now and brings legitimacy. */
const standingHelps = ({ game, economy }: GameSession): Help[] => {
  const player = me(game);
  const cool = others(game);
  const hot = [...cool].reverse();
  const policy = (id: keyof typeof STANDING, targets: FactionId[]): Help[] => {
    const target = targets.find(f => checkPolicy(game, player, id, f).ok);
    return target ? [{
      value: STANDING[id], place: 'actions',
      text: `${id === 'arctic_council_motion' ? 'an Arctic Council motion on' : 'a diplomatic protest against'} ${nameOf(game, target)} gives +${STANDING[id]}`,
    }] : [];
  };
  const inZones = (id: 'patrol' | 'negotiate', gain: number, owners: FactionId[], words: string): Help[] => {
    const zone = owners.flatMap(f => Object.values(game.zones).filter(z => z.controller === f)).find(z => checkZoneAction(game, player, id, z.id).ok);
    return zone ? [{ value: gain, zoneId: zone.id, text: `${words} ${zone.name} give${id === 'patrol' ? 's' : ''} +${gain}` }] : [];
  };
  const offers = openOpportunities(game).flatMap(offer => offer.options.flatMap((option): Help[] => {
    const gain = option.effects.reduce((sum, e) => sum + (e.kind === 'gain' && !e.who ? e.delta.legitimacy ?? 0 : 0), 0) - (option.cost.legitimacy ?? 0);
    return gain > 0 && checkOpportunity(game, offer.id, option.id).ok
      ? [{ value: gain, place: 'actions', text: `the offer "${offer.title}" gives +${gain}` }] : [];
  }));
  const sanctions = economy.activeSanctions
    .filter(s => s.worldReaction === 'opposed' && checkLiftSanction(game, economy, player, s.id).ok)
    .map((s): Help => ({ value: 3, place: 'economy', text: `lifting the ${s.name} saves you the legitimacy it costs every turn` }));
  return [
    ...offers, ...policy('arctic_council_motion', hot), ...sanctions, ...policy('diplomatic_protest', cool),
    ...inZones('patrol', 2, cool, 'a patrol in'), ...inZones('negotiate', 1, hot, 'talks in'),
  ];
};

/** Every order that is open now and takes tension out of the relation that keeps the missiles ready. */
const calmingHelps = ({ game }: GameSession, rival: FactionId): Help[] => {
  const player = me(game);
  const name = nameOf(game, rival);
  const zone = Object.values(game.zones).find(z => z.controller === rival && checkZoneAction(game, player, 'negotiate', z.id).ok);
  return [
    ...(checkPolicy(game, player, 'propose_treaty', rival).ok ? [{
      value: (-TREATY_TENSION * treatyOdds(game, player, rival).chance) / 100, place: 'actions' as const,
      text: `propose a treaty to ${name}, with ${treatyOdds(game, player, rival).chance}% odds`,
    }] : []),
    // Talks in a zone calm a little more than a motion, and never fail either.
    ...(zone ? [{ value: 10, zoneId: zone.id, text: `negotiate with ${name} in ${zone.name}` }] : []),
    ...(checkPolicy(game, player, 'arctic_council_motion', rival).ok
      ? [{ value: -COUNCIL_TENSION, place: 'actions' as const, text: `take ${name} to the Arctic Council` }] : []),
  ];
};

const footholdHelps = ({ game }: GameSession): Help[] => {
  const player = me(game);
  const claim = claimableZones(game, player).find(id => checkZoneAction(game, player, 'claim', id).ok);
  const [home] = ownZones(game);
  return [
    ...(claim ? [{ value: 3, zoneId: claim, text: `claim ${zoneName(game, claim)}` }] : []),
    ...(home && checkBuild(game, player, 'ground_forces', home).ok
      ? [{ value: 2, zoneId: home, text: `build ground forces in ${zoneName(game, home)}` }] : []),
    ...(home && checkZoneAction(game, player, 'fortify', home).ok ? [{ value: 1, zoneId: home, text: `fortify ${zoneName(game, home)}` }] : []),
  ];
};

/** What has to be done before anything else, when the match could be lost within a turn or two. */
const survivalGoal = (session: GameSession): TrayGoal | null => {
  const { game } = session;
  const { legitimacy } = resOf(game);
  // Far from the line a single quiet turn cannot bring a government down.
  const after = legitimacy <= 40 ? legitimacyForecast(session) : legitimacy;
  const [worst] = dangerLevels(game)
    .map(d => (d.type === 'regime_collapse' && after <= 0 ? { ...d, danger: 100 } : d))
    .filter(d => d.danger >= ALARM).sort((a, b) => b.danger - a.danger);
  if (!worst || game.outcome) return null;

  const noActions = apOf(game, me(game)) <= 0;
  const advise = (help: Help | undefined, none: string): string =>
    help ? `Best now: ${help.text}.` : noActions ? 'You have no actions left this turn.' : none;
  const { rival } = nuclearHeat(game);
  const mark = [worst.type, worst.type === 'nuclear_apocalypse' ? `${game.nuclearReadiness}:${rival}` : '', after <= 0 ? 'last' : ''].join(':');
  const goal = (title: string, text: string, help?: Help, have = 0, need = 1): TrayGoal => ({
    id: `t${game.turn}:survive:${worst.type}`, span: 'turn', title, text, have, need, dueTurn: game.turn, fromTurn: game.turn, mark,
    task: { kind: 'survive', threat: worst.type }, status: 'open',
    ...(help?.zoneId ? { zoneId: help.zoneId } : {}), ...(help?.place ? { place: help.place } : {}),
  });

  switch (worst.type) {
    case 'regime_collapse': {
      const help = bestOf(standingHelps(session));
      const now = Math.floor(legitimacy);
      const outlook = after <= 0 ? `Legitimacy is ${now}%. It reaches 0 when this turn ends, and your government falls.`
        : `Legitimacy is ${now}%, and at 0 your government falls.`;
      const upkeep = nuclearToll(game);
      return goal('Save your government', [
        outlook,
        upkeep > 0 ? `${READINESS_NAMES[game.nuclearReadiness]} takes ${upkeep} when this turn ends.` : '',
        advise(help, after > legitimacy ? 'No order raises it now, but it recovers a little by itself. Avoid anything that costs legitimacy.'
          : 'No order you can pay for raises it now. Avoid anything that costs legitimacy.'),
      ].filter(Boolean).join(' '), help, now, Math.max(now + 1, SAFE_LEGITIMACY));
    }
    case 'nuclear_apocalypse': {
      const help = rival ? bestOf(calmingHelps(session, rival)) : undefined;
      return goal('Step back from nuclear war', `${READINESS_NAMES[game.nuclearReadiness]}${rival ? `, because of ${nameOf(game, rival)}` : ''}. ${
        game.nuclearReadiness === 'defcon1' ? 'Waiting here can end the match for everyone.' : 'One step more and any turn can end the match for everyone.'} ${
        advise(help, 'No order calms things now. Give none that adds tension.')}`, help);
    }
    case 'total_defeat': {
      const help = bestOf(footholdHelps(session));
      return goal('Keep your foothold in the Arctic', `You have ${worst.detail}. Without either the match is lost. ${
        advise(help, 'You can afford nothing that helps. Keep what you have out of battle.')}`, help);
    }
    case 'climate_catastrophe': {
      const match = matchGoal(session);
      return goal('Win before the ice is gone', `${worst.detail}. At 0% nobody wins, and no order stops the melt. Your quickest way: ${lower(match.title)}.`);
    }
  }
};

// --- The end of a turn ---

/** The match as the player will find it when the new turn begins. Shares everything that nobody writes to here. */
const nextTurnOf = (session: GameSession): GameSession => {
  const { game } = session;
  const next: GameState = {
    ...game,
    turn: game.turn + 1,
    // The ice goes by the season, and what is open now may be frozen by then.
    season: game.season === 'summer' ? 'winter' : 'summer',
    phase: 'planning',
    actionPoints: {},
    usedThisTurn: [],
    blockedZones: Object.fromEntries(Object.entries(game.blockedZones ?? {}).map(([id, n]) => [id, n - 1] as const).filter(([, n]) => n > 0)),
    opportunities: (game.opportunities ?? []).filter(o => o.expiresTurn > game.turn),
    militaryUnits: game.militaryUnits.map(u => ({ ...u, acted: false })),
  };
  // Offers the turn has overtaken are gone by then. What that announces belongs to the turn itself, not to this view.
  next.eventQueue = [];
  next.rng = game.rng && { ...game.rng };
  dropOvertaken(next);
  if (!game.activeCrisis) return { ...session, game: next };
  // The answer to a crisis comes before any order and may cost something.
  const { resources } = game.factions[me(game)];
  const worst = (key: 'influenceChange' | 'economicChange'): number => Math.max(CRISIS_RESERVE,
    ...game.activeCrisis!.choices.flatMap(c => [c.consequences, c.failureConsequences]).map(c => -(c?.[key] ?? 0)));
  const cautious = {
    ...game.factions[me(game)],
    resources: {
      ...resources,
      influencePoints: Math.max(0, resources.influencePoints - worst('influenceChange')),
      economicOutput: Math.max(0, resources.economicOutput - worst('economicChange')),
    },
  };
  return { ...session, game: { ...next, factions: { ...game.factions, [me(game)]: cautious } } };
};

/** Pays rewards, emits `milestone`, and picks new goals. Called by resolveTurn once victory points are counted. */
export const updateGoals = (session: GameSession): void => {
  const { game } = session;
  if (game.outcome) return;
  const current = shortGoals(session).goals;
  const next = nextTurnOf(session);
  const past = (game.pastGoals ?? []).filter(p => game.turn - p.turn < REST_TURNS);
  const kept: TrayGoal[] = [];

  for (const goal of current) {
    const done = progressOf(session, goal).done;
    if (!done && goal.span === 'soon' && (goal.dueTurn ?? 0) > game.turn && possible(next, goal)) {
      kept.push(goal);
      continue;
    }
    past.push({ key: keyOf(goal.task), kind: goal.task.kind, turn: game.turn });
    if (!done) continue;
    const before = { ...resOf(game) };
    addResources(game, me(game), goal.reward ?? {});
    const after = resOf(game);
    const delta: Partial<Resources> = {};
    (Object.keys(goal.reward ?? {}) as (keyof Resources)[]).forEach(key => {
      const gained = Math.round(after[key] - before[key]);
      if (gained > 0) delta[key] = gained;
    });
    const parts = deltaParts(delta);
    emit(game, {
      kind: 'milestone', actor: me(game), importance: 2, zoneId: goal.zoneId,
      title: `Goal reached: ${lower(goal.title)}`,
      text: parts.length > 0 ? `You gain ${joinList(parts.map(p => p.replace('+', '')))}.` : 'Your stores are full, so there is nothing to add.',
      data: { goalId: goal.id, span: goal.span, delta },
    });
  }
  game.pastGoals = past;
  // The match ends here on the last turn, and nothing can be aimed at any more.
  if (game.turn >= RULES.maxTurns) return;
  noteLostGoal(game, next);
  const { goals, spares } = pick({ ...next, game: { ...next.game, pastGoals: past.map(p => ({ ...p })) } }, kept);
  game.trayGoals = goals;
  game.spareGoals = spares;
};

// --- The race ---

/** Points that usually win a match. The track is at least this long, so that nobody starts at the finish. */
const USUAL_WIN = 600;

const live = (state: GameState, faction: FactionId): number =>
  Math.round(Object.values(pointParts(state, faction)).reduce((sum, n) => sum + n, 0));

/** The four great powers in the order of the points table. */
export const victoryRace = (session: GameSession): RaceLine[] => {
  const { game } = session;
  const table = standings(game);
  const track = Math.max(USUAL_WIN, ...table.map(row => Math.max(row.points, live(game, row.faction)) / 0.94));
  const last = game.turnHistory?.[game.turnHistory.length - 2];
  return table.map(({ faction, points }): RaceLine => {
    // What a power has said comes before what it might do, for as long as it can still do it.
    const said = ambitionOf(game, faction);
    const declared = said && progressTo(session, faction, said.id);
    const goal = declared?.reachable ? declared : leadingGoal(goalProgress(session, faction));
    const now = live(game, faction);
    return {
      faction, points, before: last?.points[faction] ?? null, pending: now - points,
      parts: (Object.entries(pointParts(game, faction)) as [PointSource, number][])
        .map(([source, n]) => ({ source, points: Math.round(n) })).filter(p => p.points > 0).sort((a, b) => b.points - a.points),
      percent: Math.max(0, Math.min(100, Math.round((now / track) * 1000) / 10)),
      goal: goal.type, goalPercent: goal.progress, detail: goal.detail,
    };
  });
};

const SOURCES: Record<PointSource, string> = {
  zones: 'zones', treaties: 'treaties', projects: 'grand projects', landmarks: 'landmarks', contests: 'contested zones', space: 'satellites', standing: 'influence and legitimacy',
};

/** Who leads, by how much, and what makes the difference. For the player's eyes: the other side is always "you" when it can be. */
export const raceSummary = (session: GameSession): { title: string; text: string } => {
  const { game } = session;
  const race = victoryRace(session);
  const player = me(game);
  const [first, second] = race;
  const leading = first.faction === player;
  const other = leading ? second : race.find(row => row.faction === player)!;
  const gap = first.points - other.points;
  const name = nameOf(game, first.faction);
  const partOf = (row: RaceLine, source: PointSource): number => row.parts.find(p => p.source === source)?.points ?? 0;
  const [why] = (Object.keys(SOURCES) as PointSource[])
    .map(source => ({ source, own: partOf(first, source), theirs: partOf(other, source) }))
    .sort((a, b) => (b.own - b.theirs) - (a.own - a.theirs));
  return {
    title: gap === 0 ? `${leading ? `You and ${nameOf(game, other.faction)}` : `You and ${name}`} are level on points`
      : leading ? `You lead by ${count(gap, 'point')}` : `${name} leads you by ${count(gap, 'point')}`,
    text: why.own > why.theirs
      ? `${leading ? 'Your' : 'Its'} ${SOURCES[why.source]} make the difference: ${why.own} points against ${leading ? `the ${why.theirs} of ${nameOf(game, other.faction)}` : `your ${why.theirs}`}.`
      : 'Nothing sets the two of you apart.',
  };
};
