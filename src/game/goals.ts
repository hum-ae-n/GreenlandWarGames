// The three goals on show: one for this turn, one for the next few, one for the match.
// Everything is read from the match as it stands, and only orders the player gives can complete a goal.
import type { FactionId, GameState, Resources, TradeDealType } from '../types/game';
import { checkPolicy, nextTreaty } from './actions';
import { checkDeal, dealOdds } from './commands/deals';
import { deltaParts, garrisonOf, joinList, relationOf } from './commands/effects';
import { TRADE_DEAL_TEMPLATES } from './economics';
import { emit } from './events';
import type { EndType, GameEvt } from './events';
import { canContest, flashpointTurnsLeft, openFlashpoints } from './flashpoints';
import type { Flashpoint } from './flashpoints';
import { GRAND_PROJECTS, checkFunding, grandProjectViews } from './grandProjects';
import { checkMove, checkOperation, previewOperation, suggestForce, unitsOf } from './operations';
import { checkOpportunity, dropOvertaken, openOpportunities } from './opportunities';
import { treatyOdds } from './reputation';
import { RULES, apOf, canPay } from './rules';
import type { GameSession } from './session';
import { createSession } from './session';
import { addResources, newTreaties } from './state';
import { TECH_TREE, getAvailableTechs } from './technology';
import type { Technology } from './technology';
import { claimableZones, threatsTo } from './threats';
import { MAJOR_POWERS, goalProgress, leadingGoal, standings } from './victory';
import type { GoalProgress, VictoryType } from './victory';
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
  /**
   * 'done': reached, the reward comes when the turn ends. 'missed': it can no longer be done in time.
   * Worked out by trayGoals, never stored.
   */
  status?: 'open' | 'done' | 'missed';
}

declare module '../types/game' {
  interface GameState {
    trayGoals?: TrayGoal[];
    /** Goals that have left the tray lately, so that they do not come straight back. */
    pastGoals?: { key: string; kind: GoalTask['kind']; turn: number }[];
  }
}

/** How close a power is to its nearest reachable victory. */
export interface RaceLine {
  faction: FactionId;
  goal: EndType;
  /** 0-100. */
  percent: number;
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
    case 'claim': case 'guard': case 'fortify': case 'yield': case 'intel': case 'capture': case 'show': return `${task.kind}:${task.zoneId}`;
    case 'offer': return `offer:${task.offerId}`;
    case 'fund': case 'finish': return `${task.kind}:${task.projectId}`;
    case 'treaty': case 'calm': return `${task.kind}:${task.target}`;
    case 'deal': return `deal:${task.dealType}:${task.partner}`;
    case 'contest': return `contest:${task.flashpointId}`;
    case 'overtake': return `overtake:${task.rival}`;
    case 'learn': return `learn:${task.techId}`;
    case 'match': return `match:${task.goal}`;
    default: return task.kind;
  }
};

/** The place, project or power it turns on. The two short goals never share one. */
const subjectOf = (task: GoalTask): string => {
  switch (task.kind) {
    case 'claim': case 'guard': case 'fortify': case 'yield': case 'intel': case 'capture': case 'show': return task.zoneId;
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
    case 'order': return once(deeds.some(e => ['zone_action', 'policy', 'intel', 'deal', 'build', 'move', 'battle', 'claim'].includes(e.kind)));
    case 'expand': return upTo(zonesWon(deeds), need);
    case 'treaties': return upTo(treatiesSigned(deeds), need);
    case 'harvest': return upTo(usedZoneAction(deeds, ['extract', 'toll']), need);
    case 'reports': return upTo(deeds.filter(e => e.kind === 'intel').length, need);
    case 'learn': return {
      have: session.tech.researched.includes(task.techId) ? need : session.tech.currentResearch === task.techId ? session.tech.researchProgress : 0,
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
    case 'match': return { have: goal.have, need, done: false };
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
    case 'expand': return claimableZones(game, me(game)).length >= need - have && canSave(game, 'influencePoints', (need - have) * RULES.zoneActionCosts.claim.ip, turns);
    case 'treaties': return treatyPartners(game).length * turns >= need - have;
    case 'harvest': return ownZones(game).length > 0;
    case 'reports': return true;
    case 'learn':
      return tech.currentResearch === task.techId
        ? turns >= need - tech.researchProgress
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
    case 'match': return true;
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

const canSave = (state: GameState, key: 'influencePoints' | 'economicOutput', price: number, turns: number): boolean => {
  const perTurn = key === 'influencePoints' ? RULES.baseIncome.influence : RULES.baseIncome.economy;
  return resOf(state)[key] + perTurn * (turns - 1) >= price;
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

  const partner = treatyPartners(game)[0];
  if (partner) ideas.push({
    task: { kind: 'treaty', target: partner.target }, value: 50 + partner.chance / 20,
    title: `Propose a treaty to ${nameOf(game, partner.target)}`,
    text: `The odds are ${partner.chance}%. Signed, it is worth ${RULES.treatyPoints} points.`,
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
    text: 'It is under Actions and pays for itself within a few turns.',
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

  const unknown = Object.values(game.zones)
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

  const free = claimableZones(game, player);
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

  const partners = treatyPartners(game);
  const sign = Math.min(2, turns, partners.length);
  if (sign > 0 && canSave(game, 'influencePoints', sign * 30, turns)) ideas.push({
    task: { kind: 'treaties' }, value: 50 + newTreaties(game, player), need: sign,
    title: `Sign ${count(sign, 'treaty', 'treaties')}`,
    text: `${nameOf(game, partners[0].target)}${partners[1] ? ` and ${nameOf(game, partners[1].target)} are` : ' is'} open to one. A refusal costs only the action.`,
  });

  if (!tech.currentResearch) {
    const quick = affordableTechs(session).filter(t => t.cost.turnsToResearch <= turns)
      .sort((a, b) => b.tier - a.tier || a.id.localeCompare(b.id))[0];
    if (quick) ideas.push({
      task: { kind: 'learn', techId: quick.id }, value: 55, need: quick.cost.turnsToResearch,
      dueTurn: Math.min(RULES.maxTurns, game.turn + Math.max(2, quick.cost.turnsToResearch) - 1),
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
  ideas.push({
    task: { kind: 'reports' }, value: 10, need: Math.min(2, turns),
    title: `Gather ${count(Math.min(2, turns), 'intelligence report')}`,
    text: 'Use Intelligence on any zone that is not yours. It shows forces and plans.',
  });
  return ideas;
};

// --- The match goal ---

const matchGoal = (session: GameSession): TrayGoal => {
  const { game } = session;
  const player = me(game);
  const goal = leadingGoal(goalProgress(session));
  const base = { id: `match:${goal.type}`, span: 'match' as const, task: { kind: 'match' as const, goal: goal.type }, fromTurn: 1, status: 'open' as const };
  const held = goal.met && goal.type !== 'points' && goal.needed > 1;
  if (held) {
    const more = goal.needed - goal.held;
    return {
      ...base, have: goal.held, need: goal.needed, title: `Hold on for ${count(more, 'more turn')}`,
      text: `${goal.name}: ${lower(goal.detail)}. Keep it up and you win.`,
    };
  }
  const { have, need, title } = matchTarget(session, goal);
  if (goal.type !== 'points') return { ...base, have, need, title, text: `${goal.name}. ${goal.note ? `${goal.note}.` : goal.howToWin}` };
  const table = standings(game);
  const leading = table[0].faction === player;
  const other = leading ? table[1] : table[0];
  const own = pointsOf(game, player);
  return leading
    ? {
      ...base, have: game.turn - 1, need: RULES.maxTurns, title: 'Stay first on points',
      text: `You are ${count(own - other.points, 'point')} ahead of ${nameOf(game, other.faction)}. The most points after turn ${RULES.maxTurns} wins.`,
    }
    : {
      ...base, have: Math.max(0, own), need: other.points + 1, title: `Overtake ${nameOf(game, other.faction)} on points`,
      text: `You are ${count(other.points - own, 'point')} short of the lead. The most points after turn ${RULES.maxTurns} wins.`,
    };
};

const matchTarget = ({ game, tech }: GameSession, goal: GoalProgress): { have: number; need: number; title: string } => {
  const player = me(game);
  const { end } = RULES;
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

const choose = (session: GameSession, span: 'turn' | 'soon', other: TrayGoal | undefined): TrayGoal => {
  const { game } = session;
  const past = game.pastGoals ?? [];
  const price = (idea: Idea): number => {
    const key = keyOf(idea.task);
    const rest = REST[idea.task.kind] ?? REST_TURNS;
    if (past.some(p => p.key === key && game.turn - p.turn <= rest)) return -1000;
    if (other && subjectOf(other.task) === subjectOf(idea.task)) return -500;
    // The same sort of goal again is less fun than something new.
    if (idea.task.kind === 'guard') return idea.value;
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
  return (ranked.find(r => possible(session, r.goal)) ?? ranked[ranked.length - 1]).goal;
};

const pick = (session: GameSession, kept: TrayGoal[] = []): TrayGoal[] => {
  const keptSoon = kept.find(g => g.span === 'soon');
  const turn = choose(session, 'turn', keptSoon);
  return [turn, keptSoon ?? choose(session, 'soon', turn)];
};

/** Nothing is stored before the first End Turn, and a match keeps the seed that made its opening. */
let opening: { key: string; goals: TrayGoal[] } | null = null;

const openingGoals = ({ game }: GameSession): TrayGoal[] => {
  const seed = game.rng?.seed ?? 1;
  const key = `${game.playerFaction}:${seed}:${game.difficulty ?? ''}:${game.guided ?? ''}`;
  if (opening?.key !== key)
    opening = { key, goals: pick(createSession(game.playerFaction, seed, { difficulty: game.difficulty, guided: game.guided })) };
  return opening.goals;
};

/** The two short goals. Matches saved before there were any get theirs from the match as it stands. */
const shortGoals = (session: GameSession): TrayGoal[] => {
  const stored = session.game.trayGoals?.filter(g => g.span !== 'match' && g.task);
  if (stored?.length === 2) return stored;
  return session.game.turn === 1 ? openingGoals(session) : pick(session);
};

/** Situations change while a goal runs on, so its sentence is written again from the match as it stands. */
const texts = new WeakMap<GameState, Map<string, string>>();

const textNow = (session: GameSession, goal: TrayGoal): string => {
  if (goal.task.kind === 'learn' && session.tech.currentResearch === goal.task.techId) {
    const left = goal.need - session.tech.researchProgress;
    return `The work is under way: ${count(left, 'more turn')}. Cancelling it would lose the goal.`;
  }
  if (goal.span !== 'soon' || goal.fromTurn === session.game.turn) return goal.text;
  let known = texts.get(session.game);
  if (!known) texts.set(session.game, (known = new Map(soonIdeas(session).map(idea => [keyOf(idea.task), idea.text]))));
  return known.get(keyOf(goal.task)) ?? goal.text;
};

/** The three goals on show, with progress as of now. */
export const trayGoals = (session: GameSession): TrayGoal[] => [
  ...shortGoals(session).map((goal): TrayGoal => {
    const { have, need, done } = progressOf(session, goal);
    const waiting = !!session.game.activeCrisis || !!session.game.nuclearPrompt;
    return { ...goal, text: textNow(session, goal), have, need, status: done ? 'done' : waiting || !tooLate(session, goal) ? 'open' : 'missed' };
  }),
  matchGoal(session),
];

/** Orders of this turn may have used up what the goal needs. Goals that run on have next turn as well. */
const tooLate = (session: GameSession, goal: TrayGoal): boolean =>
  goal.dueTurn === session.game.turn && !['contest', 'finish', 'learn', 'overtake'].includes(goal.task.kind)
  && (apOf(session.game, me(session.game)) <= 0 ? goal.task.kind !== 'research' || !possible(session, goal)
    : goal.span === 'turn' && !possible(session, goal));

// --- The end of a turn ---

/** The match as the player will find it when the new turn begins. Shares everything that nobody writes to here. */
const nextTurnOf = (session: GameSession): GameSession => {
  const { game } = session;
  const next: GameState = {
    ...game,
    turn: game.turn + 1,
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
  const current = shortGoals(session);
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
  game.trayGoals = pick({ ...next, game: { ...next.game, pastGoals: past.map(p => ({ ...p })) } }, kept);
};

// --- The race ---

/** The four major powers, closest to winning first. */
export const victoryRace = (session: GameSession): RaceLine[] => {
  const table = standings(session.game).map(row => row.faction);
  return MAJOR_POWERS
    .map((faction): RaceLine => {
      const goal = leadingGoal(goalProgress(session, faction));
      return { faction, goal: goal.type, percent: goal.progress, detail: goal.detail };
    })
    .sort((a, b) => b.percent - a.percent || table.indexOf(a.faction) - table.indexOf(b.faction));
};
