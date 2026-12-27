// Goals, defeats and the one function that decides how a match ends.

import type { FactionId, GameState, MapZone } from '../types/game';
import type { EndType, MatchOutcome } from './events';
import { emit } from './events';
import { FACTIONS } from '../data/factions';
import { ZONES } from '../data/zones';
import { UNIT_SPECS, generateStartingUnits } from './military';
import { TREATIES, policyById } from './actions';
import { READINESS_NAMES } from './drama';
import { flashpointPoints } from './flashpoints';
import { projectPoints } from './grandProjects';
import { trackOf } from './history';
import { landmarkPoints } from './landmarks';
import { actionsPerTurn, treatyWorth } from './modifiers';
import { buildPrice } from './operations';
import { spacePoints } from './orbit';
import { treatyOdds } from './reputation';
import { AMBITIONS, RULES, ambitionOf, needOf, ownGoalOf, peaceTalksOf } from './rules';
import type { AmbitionId, EndNeeds, EndNumbers, NeedView, OwnGoal } from './rules';
import type { GameSession } from './session';
import { STARTING_TREATIES, startingFriends, newTreaties } from './state';
import type { TechState } from './technology';
import { TECH_TREE, closedBy, knows, rivalTechOf, turnsLeft, turnsToResearch } from './technology';

/** The powers competing to win. Regional states and organisations take part but cannot win the match. */
export const MAJOR_POWERS: readonly FactionId[] = ['usa', 'russia', 'china', 'eu'];

export type VictoryType = Extract<
  EndType,
  'hegemonic' | 'economic' | 'diplomatic' | 'military' | 'scientific' | 'nobel_peace' | 'points'
>;
export type DefeatType = Exclude<EndType, VictoryType>;
type StreakGoal = Exclude<VictoryType, 'points'>;

export interface GoalInfo {
  type: VictoryType;
  name: string;
  /** What has to be true, with the real numbers. */
  howToWin: string;
  /** How a rival pursuing this goal can be stopped. */
  counter: string;
  /** Only on the goal that is nearer for this power than for the others: why it is. */
  own?: string;
}

const END = RULES.end;

const asShare = (share: number): string => `${Math.round(share * 100)}%`;

/** When the clock of an early victory starts, as it ends a sentence. */
const COUNTED = `counted from turn ${END.fromTurn}`;

/** Each number as it stands in a sentence. */
type Words = Record<Exclude<keyof EndNeeds, 'turns'>, string> & { turns: EndNeeds['turns'] };

/** The words of a goal for the power that needs these numbers. */
const goalWords = (type: VictoryType, need: Words): GoalInfo => {
  switch (type) {
    case 'hegemonic': return {
      type, name: 'Arctic Hegemony',
      howToWin: `Control ${need.hegemonicZones} zones for ${need.turns.hegemonic} turns in a row, ${COUNTED}.`,
      counter: `Take or contest one of its zones. It has to hold ${need.hegemonicZones} at once.`,
    };
    case 'economic': return {
      type, name: 'Economic Leadership',
      howToWin: `Earn at least ${need.economicIncome} economy a turn, more than any other major power, for ${need.turns.economic} turns in a row, ${COUNTED}.`,
      counter: `Sanctions, blockades and lost zones all cut its income. Below ${need.economicIncome} it has to start again.`,
    };
    case 'diplomatic': return {
      type, name: 'Grand Alliance',
      howToWin: `Sign ${need.diplomaticTreaties} treaties during the match and hold them for ${need.turns.diplomatic} turns, ${COUNTED}. Treaties from before the match do not count.`,
      counter: `It needs ${need.diplomaticTreaties} treaties, and one stops counting with any partner it falls into crisis with.`,
    };
    case 'military': return {
      type, name: 'Military Supremacy',
      howToWin: `Keep the forces of both your strongest rivals below ${need.militaryRivalShare} of yours for ${need.turns.military} turns, ${COUNTED}.`,
      counter: `Build or repair until your forces reach ${need.militaryRivalShare} of its own.`,
    };
    case 'scientific': return {
      type, name: 'Climate Science Leadership',
      howToWin: `Complete ${need.scientificTechs} with legitimacy at ${need.scientificLegitimacy} or more${need.scientificTurns}, ${COUNTED}.`,
      counter: `Lower its legitimacy below ${need.scientificLegitimacy}.`,
    };
    case 'nobel_peace': return {
      type, name: 'Arctic Peace',
      howToWin: `Stay at cooperation with every major power for ${need.turns.nobel_peace} turns, ${COUNTED}.`,
      counter: 'Any relation worse than cooperation breaks the streak.',
    };
    case 'points': return {
      type, name: 'Arctic Leadership',
      howToWin: `Have the most points of the major powers after turn ${RULES.maxTurns}.`,
      counter: 'Zones and chokepoints are worth the most points.',
    };
  }
};

/** ", for 3 turns in a row", or nothing where once is enough. */
const turnsInARow = (n: number): string => (n > 1 ? `, for ${n} turns in a row` : '');

const finalTechsInWords = (n: number): string => `${n} final-tier ${n === 1 ? 'technology' : 'technologies'}`;

const inWords = (n: EndNeeds): Words => ({
  hegemonicZones: `${n.hegemonicZones}`, economicIncome: `${n.economicIncome}`,
  diplomaticTreaties: `${n.diplomaticTreaties}`, scientificTechs: finalTechsInWords(n.scientificTechs),
  scientificTurns: turnsInARow(n.scientificTurns), militaryRivalShare: asShare(n.militaryRivalShare),
  scientificLegitimacy: `${n.scientificLegitimacy}`, turns: n.turns,
});

/** Before anybody has declared anything. */
const NOTHING = {};

/** What a power without a goal of its own needs. Norway will do: it is not even in the race. */
const usualWords = (): Words => inWords(needOf(NOTHING, 'norway'));

const GOAL_ORDER: readonly VictoryType[] = ['hegemonic', 'economic', 'diplomatic', 'military', 'scientific', 'nobel_peace', 'points'];

const OWN_NUMBERS: Record<OwnGoal, Exclude<keyof EndNumbers, 'scientificTurns'>> = {
  military: 'militaryRivalShare', hegemonic: 'hegemonicZones', economic: 'economicIncome', diplomatic: 'diplomaticTreaties',
  scientific: 'scientificTechs',
};

/** For the list of goals before a power is chosen: the usual number, and who gets away with another one. */
const everybodys = (): Words => {
  const usual = usualWords();
  MAJOR_POWERS.forEach(f => {
    const own = inWords(needOf(NOTHING, f));
    (Object.keys(OWN_NUMBERS) as OwnGoal[]).map(goal => OWN_NUMBERS[goal]).filter(key => own[key] !== usualWords()[key])
      .forEach(key => { usual[key] += ` (${FACTIONS[f].shortName}: ${own[key]}${key === 'scientificTechs' ? own.scientificTurns : ''})`; });
  });
  return usual;
};

/** Every goal in its usual order, for whoever reads the rules in general. For one power ask goalInfo. */
export const VICTORY_GOALS: readonly GoalInfo[] = GOAL_ORDER.map(type => goalWords(type, everybodys()));

/** Why one goal is nearer for this power, with the numbers and without mercy. */
const OWN_LINES: Record<OwnGoal, (own: string, usual: string, need: EndNumbers) => string> = {
  military: (own, usual) => `${own} will do for you, others need ${usual}. The ships are late, but the budget for them never is.`,
  hegemonic: (own, usual) => `${own} zones will do for you, others need ${usual}. You arrived with most of the coast and have always rounded up.`,
  economic: (own, usual) => `${own} will do for you, others need ${usual}. Nobody lends money to its rivals with a warmer handshake.`,
  scientific: (own, usual, need) => `${own} will do for you, others need ${parseInt(usual, 10)}. The hard part is ${need.scientificTurns} turns without a press conference that costs you legitimacy.`,
  diplomatic: (own, usual) => `${own} treaties will do for you, others need ${usual}. The next one is ready, but it is still being translated.`,
};

/** A goal as it stands for one power, with the numbers that power needs. With the match, its declared ambition counts too. */
export const goalInfo = (type: VictoryType, faction: FactionId, state: NeedView = NOTHING): GoalInfo => {
  const need = inWords(needOf(state, faction));
  const info = goalWords(type, need);
  const own = ownGoalOf(faction);
  if (own !== type) return info;
  const key = OWN_NUMBERS[own];
  return { ...info, own: OWN_LINES[own](need[key], usualWords()[key], needOf(state, faction)) };
};

export interface DefeatInfo {
  type: DefeatType;
  name: string;
  description: string;
}

export const DEFEATS: readonly DefeatInfo[] = [
  { type: 'nuclear_apocalypse', name: 'Nuclear War', description: 'A first strike, or standing at DEFCON 1 for too long.' },
  { type: 'regime_collapse', name: 'Regime Collapse', description: 'Your legitimacy falls to 0.' },
  { type: 'total_defeat', name: 'Total Defeat', description: 'You lose every zone and every unit.' },
  { type: 'climate_catastrophe', name: 'Climate Catastrophe', description: 'Arctic ice falls to 0%.' },
];

export const endName = (type: EndType): string =>
  VICTORY_GOALS.find(g => g.type === type)?.name ?? DEFEATS.find(d => d.type === type)?.name ?? type;

// --- What each goal measures ---

const zoneCount = (state: GameState, faction: FactionId): number =>
  Object.values(state.zones).filter(z => z.controller === faction).length;

/** Combined strength of a faction's surviving units. */
export const forceStrength = (state: GameState, faction: FactionId): number =>
  state.militaryUnits
    .filter(u => u.owner === faction && u.status !== 'destroyed')
    .reduce((sum, u) => sum + u.strength, 0);

const finalTechs = (tech: TechState): number => tech.researched.filter(id => TECH_TREE[id]?.tier === 3).length;

interface Measure {
  met: boolean;
  /** 0-1: how far the faction has come from where it started. 0 when it has achieved nothing yet. */
  share: number;
  detail: string;
  needed: number;
  /** Why the goal cannot be counted yet, or the one thing holding it back. */
  note?: string;
  /** The goal cannot be counted yet, whatever anyone does. */
  waiting?: boolean;
}

const clamp01 = (n: number): number => Math.max(0, Math.min(1, n));

/** 0 at the start, 1 at the target. Works for targets above and below the start. */
const between = (start: number, target: number, now: number): number =>
  start === target ? (now === target ? 1 : 0) : clamp01((now - start) / (target - start));

const startingZones = (faction: FactionId): number =>
  Object.values(ZONES).filter(z => z.controller === faction).length;

/** How many units each power began with. They all start at full strength, whatever the seed. */
const startingForces = (() => {
  const cache = new Map<FactionId, number>();
  return (faction: FactionId): number => {
    if (!cache.has(faction)) {
      const units = generateStartingUnits({ rng: { seed: 1, cursor: 1, nextId: 1 } } as GameState, faction);
      cache.set(faction, units.reduce((sum, u) => sum + u.strength, 0));
    }
    return cache.get(faction)!;
  };
})();

const strongestRivals = (faction: FactionId, forceOf: (f: FactionId) => number): { f: FactionId; force: number }[] =>
  MAJOR_POWERS.filter(f => f !== faction).map(f => ({ f, force: forceOf(f) })).sort((a, b) => b.force - a.force).slice(0, 2);

/** Goals that everybody seems close to while the first zones are free. They show no progress before Act II. */
const FLATTERS: readonly StreakGoal[] = ['hegemonic', 'military', 'nobel_peace'];

/** How a goal stands on this turn. Before the clocks may start, nothing is met, however good it looks. */
const measure = (game: GameState, tech: TechState | null, faction: FactionId, goal: StreakGoal): Measure => {
  const m = condition(game, tech, faction, goal);
  if (game.turn >= END.fromTurn) return m;
  const hidden = m.waiting || (game.turn < AMBITIONS.fromTurn && FLATTERS.includes(goal));
  return { ...m, met: false, note: m.waiting ? m.note : `Counts from turn ${END.fromTurn}`, ...(hidden ? { share: 0, waiting: true } : {}) };
};

const condition = (game: GameState, tech: TechState | null, faction: FactionId, goal: StreakGoal): Measure => {
  const need = needOf(game, faction);
  const name = game.factions[faction].shortName;
  switch (goal) {
    case 'hegemonic': {
      const zones = zoneCount(game, faction);
      return {
        met: zones >= need.hegemonicZones,
        share: between(startingZones(faction), need.hegemonicZones, zones),
        detail: `${zones} of ${need.hegemonicZones} zones`,
        needed: need.turns.hegemonic,
      };
    }
    case 'economic': {
      const incomes = trackOf(game).income;
      const own = Math.round(incomes[faction] ?? 0);
      const rivals = MAJOR_POWERS.filter(f => f !== faction)
        .map(f => ({ f, income: Math.round(incomes[f] ?? 0) }))
        .sort((a, b) => b.income - a.income);
      const best = rivals[0];
      const bar = Math.max(need.economicIncome, best.income + 1);
      const uncounted = incomes[faction] === undefined;
      return {
        met: own >= bar,
        share: own >= bar ? 1 : between(Math.min(trackOf(game).firstIncome?.[faction] ?? 0, bar - 1), bar, own),
        waiting: uncounted,
        note: uncounted ? 'Counts from the end of this turn'
          : own >= need.economicIncome && own < bar ? `${game.factions[best.f].shortName} earns ${best.income - own} more a turn` : undefined,
        detail: incomes[faction] === undefined
          ? `Needs ${need.economicIncome} income a turn. Yours is counted when the turn ends`
          : best.income >= own
          ? `Income ${own} a turn, ${game.factions[best.f].shortName} earns ${best.income}`
          : `Income ${own} of ${need.economicIncome} a turn`,
        needed: need.turns.economic,
      };
    }
    case 'diplomatic': {
      const signed = newTreaties(game, faction);
      return {
        met: signed >= need.diplomaticTreaties,
        share: clamp01(signed / need.diplomaticTreaties),
        detail: `${signed} of ${need.diplomaticTreaties} treaties signed this match`,
        needed: need.turns.diplomatic,
      };
    }
    case 'military': {
      const own = forceStrength(game, faction);
      const rivals = strongestRivals(faction, f => forceStrength(game, f));
      const top = rivals[0];
      const ratio = own > 0 ? top.force / own : Infinity;
      const startRatio = strongestRivals(faction, startingForces)[0].force / Math.max(1, startingForces(faction));
      const limit = own * need.militaryRivalShare;
      const percent = (force: number): string => (own > 0 ? `${Math.round((force / own) * 100)}%` : 'far above');
      return {
        met: own > 0 && rivals.every(r => r.force < limit),
        // Nothing counts until the faction is the strongest of all.
        share: own <= 0 ? 0 : between(Math.min(1, startRatio), need.militaryRivalShare, ratio),
        note: own <= 0 ? `${faction === game.playerFaction ? 'You have' : `${name} has`} no forces`
          : ratio > 1 ? `${game.factions[top.f].shortName}'s forces are ${ratio.toFixed(1)} times ${faction === game.playerFaction ? 'yours' : `those of ${name}`}`
            : top.force >= limit ? `${game.factions[top.f].shortName} still has ${Math.round(ratio * 100)}% of ${faction === game.playerFaction ? 'your' : `${name}'s`} strength` : undefined,
        detail: `${rivals.map(r => `${game.factions[r.f].shortName} at ${percent(r.force)}`).join(', ')} of ${name}'s forces`,
        needed: need.turns.military,
      };
    }
    case 'scientific': {
      if (faction !== game.playerFaction || !tech)
        return { met: false, share: 0, detail: 'No research programme', needed: 1, note: 'No research programme', waiting: true };
      const done = finalTechs(tech);
      const legitimacy = Math.floor(game.factions[faction].resources.legitimacy);
      const prep = Math.min(tech.researched.length, 6) / 6;
      return {
        met: done >= need.scientificTechs && legitimacy >= need.scientificLegitimacy,
        share: 0.35 * prep + 0.5 * clamp01(done / need.scientificTechs)
          + 0.15 * clamp01(legitimacy / need.scientificLegitimacy) * (tech.researched.length > 0 ? 1 : 0),
        note: done >= need.scientificTechs && legitimacy < need.scientificLegitimacy
          ? `Held back by legitimacy ${legitimacy}, needs ${need.scientificLegitimacy}` : undefined,
        detail: `${done} of ${finalTechsInWords(need.scientificTechs)}, legitimacy ${legitimacy} of ${need.scientificLegitimacy}`,
        needed: need.turns.scientific,
      };
    }
    case 'nobel_peace': {
      const powers = MAJOR_POWERS.filter(f => f !== faction);
      const cool = powers.filter(f =>
        !game.relations.some(r => r.factions.includes(f) && r.factions.includes(faction) && r.tensionLevel === 'cooperation'));
      const friendly = powers.length - cool.length;
      return {
        met: friendly === powers.length,
        share: between(startingFriends(faction, powers), powers.length, friendly),
        note: cool.length === 1 ? `Only ${game.factions[cool[0]].shortName} is missing` : undefined,
        detail: `Cooperation with ${friendly} of ${powers.length} major powers`,
        needed: need.turns.nobel_peace,
      };
    }
  }
};

// --- Can it still be won? ---

/** How fast a well-played power gets things done. Deliberately on the generous side: a goal is only ruled out when it is out. */
const PACE = {
  /** Influence and economy that come in each turn when nothing better is known. */
  influence: 18,
  economy: 30,
  /** Economy a turn that a power can add to its income with one turn of work. */
  incomeGrowth: 22,
  /** Raw tension that one turn of talks takes out of relations. */
  talks: 32,
  legitimacy: 6,
  /** Treaty talks held in a turn: three of its own, and as many that others ask for. */
  treatyTalks: 6,
  /** Share of its treaties that a power pays for itself. The partner pays for those it proposes. */
  ownTreaties: 0.4,
} as const;

const finalTechIds = (): string[] => Object.values(TECH_TREE).filter(t => t.tier === 3).map(t => t.id);

/** Turns until a price is saved up, the coming one included. */
const turnsToSave = (have: number, price: number, perTurn: number): number =>
  price <= have ? 1 : 1 + Math.ceil((price - have) / Math.max(1, perTurn));

/** A technology and everything it still needs. */
const missingTechs = (tech: TechState, id: string, found = new Set<string>()): Set<string> => {
  const other = rivalTechOf(id);
  // Either half of a pair will do as a base, so the one in the laboratory is counted and the other one is closed.
  const at = other && tech.currentResearch === other ? other : id;
  if (!knows(tech, id) && !found.has(at)) {
    found.add(at);
    TECH_TREE[at].prerequisites.forEach(p => missingTechs(tech, p, found));
  }
  return found;
};

const turnsToMasterTechs = (game: GameState, tech: TechState, count: number): number => {
  const open = finalTechIds().filter(id => !tech.researched.includes(id) && !closedBy(tech, id));
  const paths = count === 1 ? open.map(id => [id]) : open.flatMap((a, i) => open.slice(i + 1).map(b => [a, b]));
  const lengthOf = (ids: string[]): number => {
    const needed = new Set<string>();
    ids.forEach(id => missingTechs(tech, id, needed));
    if ([...needed].some(id => closedBy(tech, id) || (rivalTechOf(id) !== undefined && needed.has(rivalTechOf(id)!)))) return Infinity;
    let turns = 0;
    needed.forEach(id => { turns += id === tech.currentResearch ? turnsLeft(tech) : turnsToResearch(game, TECH_TREE[id]); });
    return turns;
  };
  // Two halves of one pair cannot both be had, and a path through a closed door leads nowhere.
  return Math.min(Infinity, ...paths.map(lengthOf));
};

/** Turns of good play until the condition can be true: 0 when it is now, Infinity when it cannot become true. */
const turnsToMeet = (game: GameState, tech: TechState | null, faction: FactionId, goal: StreakGoal): number => {
  const need = needOf(game, faction);
  const res = game.factions[faction].resources;
  const income = Math.max(PACE.economy, trackOf(game).income[faction] ?? 0);
  const actions = Math.max(RULES.actionPoints, actionsPerTurn(game, RULES.actionPoints));
  switch (goal) {
    case 'hegemonic': {
      const missing = need.hegemonicZones - zoneCount(game, faction);
      const free = Object.values(game.zones).filter(z => !z.controller).length;
      const claims = Math.min(missing, free);
      const { ap, ip } = RULES.zoneActionCosts.claim;
      // One invasion a turn is as fast as anyone goes.
      return Math.max(
        Math.ceil((claims * ap) / actions), missing - claims, turnsToSave(res.influencePoints, claims * ip, PACE.influence));
    }
    case 'economic': {
      const incomes = trackOf(game).income;
      const best = Math.max(...MAJOR_POWERS.filter(f => f !== faction).map(f => incomes[f] ?? 0));
      return Math.ceil((Math.max(need.economicIncome, best + 1) - (incomes[faction] ?? 0)) / PACE.incomeGrowth);
    }
    case 'diplomatic': {
      const missing = need.diplomaticTreaties - newTreaties(game, faction);
      if (missing <= 0) return 0;
      const proposal = policyById('propose_treaty');
      const tries = game.relations
        .filter(r => r.factions.includes(faction))
        .flatMap(r => {
          const { chance } = treatyOdds(game, faction, r.factions.find(f => f !== faction)!);
          const signed = r.treaties.filter(name => !(STARTING_TREATIES[r.factions.join('|')] ?? []).includes(name)).length;
          // Treaties with a partner in crisis are on paper already and count again once things calm down.
          const back = r.tensionLevel === 'crisis' || r.tensionLevel === 'conflict' ? signed : 0;
          return [
            ...Array.from({ length: back }, () => 1),
            ...TREATIES.filter(name => !r.treaties.includes(name)).map((_, i) => 100 / Math.max(5, chance - i * 10)),
          ];
        })
        .sort((x, y) => x - y)
        .slice(0, missing);
      if (tries.length < missing) return Infinity;
      return Math.max(
        Math.ceil(tries.reduce((sum, n) => sum + n, 0) / PACE.treatyTalks),
        turnsToSave(res.influencePoints, missing * (proposal?.cost.ip ?? 0) * PACE.ownTreaties, PACE.influence),
      ) + Math.max(0, Math.ceil(((proposal?.minLegitimacy ?? 0) - res.legitimacy) / PACE.legitimacy));
    }
    case 'military': {
      const own = forceStrength(game, faction);
      const top = strongestRivals(faction, f => forceStrength(game, f))[0].force;
      const units = Math.ceil(Math.max(1, top / need.militaryRivalShare - own) / 100);
      const { costIP } = UNIT_SPECS.ground_forces;
      return Math.max(
        Math.ceil((units * RULES.buildAp) / actions),
        turnsToSave(res.economicOutput, units * buildPrice(game, faction, 'ground_forces'), income),
        turnsToSave(res.influencePoints, units * costIP, PACE.influence),
      );
    }
    case 'scientific': {
      if (!tech || faction !== game.playerFaction) return Infinity;
      const left = need.scientificTechs - finalTechs(tech);
      return Math.max(
        left > 0 ? turnsToMasterTechs(game, tech, left) : 0,
        Math.ceil((need.scientificLegitimacy - res.legitimacy) / PACE.legitimacy), 1);
    }
    case 'nobel_peace': {
      const levels = ['cooperation', 'competition', 'confrontation', 'crisis', 'conflict'];
      const tension = game.relations
        .filter(r => r.factions.includes(faction) && r.factions.every(f => MAJOR_POWERS.includes(f)))
        .reduce((sum, r) => {
          const level = levels.indexOf(r.tensionLevel);
          return sum + (level === 0 ? 0 : r.tensionValue + (level - 1) * 50);
        }, 0);
      return Math.ceil(tension / (PACE.talks * (ambitionOf(game, faction)?.id === goal ? peaceTalksOf(faction) : 1)));
    }
  }
};

/** The turn whose end can bring the win at the earliest, played well from here. */
const earliestWin = (
  game: GameState, tech: TechState | null, faction: FactionId, goal: StreakGoal, m: Measure, held: number,
): number => {
  if (m.met) return game.turn + Math.max(0, m.needed - held - 1);
  const first = game.turn + Math.max(1, turnsToMeet(game, tech, faction, goal)) - 1;
  return Math.max(first, END.fromTurn) + m.needed - 1;
};

const STREAK_GOALS = GOAL_ORDER.filter((t): t is StreakGoal => t !== 'points');

// --- Progress for the interface ---

export interface GoalProgress extends GoalInfo {
  /** 0-100. Reaches 100 only when the goal is complete. */
  progress: number;
  /** Where the faction stands now, with numbers. */
  detail: string;
  /** The condition is true right now. */
  met: boolean;
  /** Turns in a row it has been held, and how many are needed. */
  held: number;
  needed: number;
  /** Why it cannot be counted yet, or the one thing holding it back, e.g. "Counts from turn 12". */
  note?: string;
  /** True while the goal cannot be counted at all. */
  waiting?: boolean;
  /** False when even good play from here could not finish it in the turns that are left. */
  reachable: boolean;
  /** The turn whose end can bring the win at the earliest. Null when it cannot be won any more. */
  bestTurn: number | null;
}

/** Major powers by points. Ties go to the one with more zones, then more legitimacy. */
export const standings = (state: GameState): { faction: FactionId; points: number; zones: number }[] =>
  MAJOR_POWERS.map(faction => ({ faction, points: state.factions[faction].victoryPoints, zones: zoneCount(state, faction) }))
    .sort((a, b) =>
      b.points - a.points
      || b.zones - a.zones
      || state.factions[b.faction].resources.legitimacy - state.factions[a.faction].resources.legitimacy
    );

export interface FinalRow { faction: FactionId; points: number; zones: number; winner: boolean }

/**
 * The table for the end of a match. The winner stands on top even when someone else has more points, because an
 * early victory does not ask for points. The others follow by points. Nobody is marked when nobody won.
 */
export const finalTable = (state: GameState): FinalRow[] => {
  const winner = state.outcome?.winner ?? null;
  return standings(state)
    .map(row => ({ ...row, winner: row.faction === winner }))
    .sort((a, b) => Number(b.winner) - Number(a.winner));
};

export type PointSource = 'zones' | 'treaties' | 'projects' | 'landmarks' | 'contests' | 'space' | 'standing';

/** What a zone counts for this power. A landmark in it comes on top. */
export const zonePoints = ({ id, type, resources: r }: MapZone, faction: FactionId): number =>
  10 + r.shipping * 2 + (r.oil + r.gas) * 1.5 + (type === 'chokepoint' ? 20 : 0) + (ZONES[id]?.controller !== faction ? RULES.expansionPoints : 0);

/** Where a power's points come from as things stand. Together they are what calculateVictoryPoints counts. */
export const pointParts = (state: GameState, faction: FactionId): Record<PointSource, number> => {
  const { influencePoints, legitimacy } = state.factions[faction].resources;
  const zones = Object.values(state.zones).filter(z => z.controller === faction).reduce((sum, zone) => sum + zonePoints(zone, faction), 0);
  return {
    zones,
    treaties: newTreaties(state, faction) * treatyWorth(state, RULES.treatyPoints),
    projects: projectPoints(state, faction),
    landmarks: landmarkPoints(state, faction),
    contests: flashpointPoints(state, faction),
    space: spacePoints(state, faction),
    standing: influencePoints * 0.5 + legitimacy * 0.3,
  };
};

const ORDINALS = ['1st', '2nd', '3rd', '4th'];

/** Where a major power stands on points, in words: "2nd". */
export const placeOf = (state: GameState, faction: FactionId): string =>
  ORDINALS[standings(state).findIndex(row => row.faction === faction)] ?? 'Not ranked';

/** How far a power has come with one early victory. The points have a row of their own in goalProgress. */
export const progressTo = ({ game, tech }: GameSession, faction: FactionId, type: AmbitionId): GoalProgress => {
  const m = measure(game, tech, faction, type);
  const held = Math.min(m.needed, trackOf(game).streaks[faction]?.[type] ?? 0);
  const done = held >= m.needed;
  const best = done ? game.turn : earliestWin(game, tech, faction, type, m, held);
  const reachable = done || (!game.outcome && best <= RULES.maxTurns);
  return {
    ...goalInfo(type, faction, game),
    progress: done ? 100 : Math.min(99, Math.round((m.share * 0.7 + (held / m.needed) * 0.3) * 100)),
    detail: m.detail,
    met: m.met,
    held,
    needed: m.needed,
    ...(m.note && !done && !m.met ? { note: m.note } : {}),
    ...(m.waiting ? { waiting: true } : {}),
    reachable,
    bestTurn: reachable ? best : null,
  };
};

export const goalProgress = (session: GameSession, faction: FactionId = session.game.playerFaction): GoalProgress[] => {
  const { game } = session;
  return GOAL_ORDER.map((type): GoalProgress => {
    const info = goalInfo(type, faction, game);
    if (info.type === 'points') {
      const table = standings(game);
      const place = table.findIndex(row => row.faction === faction);
      const own = table[place]?.points ?? 0;
      const other = place === 0 ? table[1] : table[0];
      const gap = Math.abs(own - other.points);
      const turnsDone = Math.min(game.turn - 1, RULES.maxTurns);
      const won = game.outcome?.type === 'points' && game.outcome.winner === faction;
      return {
        ...info,
        // The clock only counts for someone in contention: half the leader's points or less is nowhere.
        progress: won ? 100 : Math.min(99, Math.round((turnsDone / RULES.maxTurns) * 100
          * (place === 0 ? 1 : clamp01(1 - (2 * gap) / Math.max(1, other.points))))),
        note: place === 0 ? undefined : `${game.factions[other.faction].shortName} leads by ${gap}`,
        detail: `${placeOf(game, faction)} with ${own} points, ${gap} ${place === 0 ? 'ahead of' : 'behind'} ${game.factions[other.faction].shortName}`,
        met: place === 0,
        held: turnsDone,
        needed: RULES.maxTurns,
        reachable: true,
        bestTurn: RULES.maxTurns,
      };
    }
    return progressTo(session, faction, info.type);
  });
};

// --- Turn bookkeeping ---

/** Advances or resets every streak and announces each one that starts or grows. Once per turn. */
export const updateStreaks = (session: GameSession): void => {
  const { game, tech } = session;
  const track = trackOf(game);
  for (const faction of MAJOR_POWERS) {
    const streaks = (track.streaks[faction] ??= {});
    for (const goal of STREAK_GOALS) {
      const m = measure(game, tech, faction, goal);
      if (!m.met) {
        delete streaks[goal];
        continue;
      }
      const held = (streaks[goal] ?? 0) + 1;
      streaks[goal] = held;
      if (held >= m.needed) continue;
      const you = faction === game.playerFaction;
      const name = game.factions[faction].shortName;
      const info = goalInfo(goal, faction, game);
      const left = m.needed - held;
      emit(game, {
        kind: 'goal',
        actor: faction,
        importance: !you && left === 1 ? 3 : 2,
        title: you ? `${info.name}: ${held} of ${m.needed} turns` : `${name} is close to winning: ${info.name}`,
        text: you
          ? `${m.detail}. Hold it for ${left} more ${left === 1 ? 'turn' : 'turns'} to win the match.`
          : `${name}: ${m.detail}. It wins in ${left} ${left === 1 ? 'turn' : 'turns'} unless stopped. ${info.counter}`,
        data: { endType: goal, held, needed: m.needed },
      });
    }
  }
};

// --- The judge ---

const outcome = (game: GameState, type: EndType, winner: FactionId | null): MatchOutcome => {
  const table = standings(game);
  const runnerUp = winner ? table.find(row => row.faction !== winner)?.faction ?? null : null;
  const points = (f: FactionId | null): number => (f ? game.factions[f].victoryPoints : 0);
  return {
    result: winner === game.playerFaction ? 'victory' : 'defeat',
    type,
    winner,
    runnerUp,
    margin: winner ? Math.max(0, points(winner) - points(runnerUp)) : 0,
    turn: game.turn,
  };
};

const judge = (game: GameState): MatchOutcome | null => {
  if (game.outcome) return game.outcome;
  const player = game.playerFaction;
  const track = trackOf(game);
  const leadingRival = (): FactionId => standings(game).find(row => row.faction !== player)!.faction;

  if (track.nuclearWar) return outcome(game, 'nuclear_apocalypse', null);
  if (game.globalIceExtent <= 0) return outcome(game, 'climate_catastrophe', null);
  if (game.factions[player].resources.legitimacy <= 0) return outcome(game, 'regime_collapse', leadingRival());
  if (track.heldZone.includes(player) && zoneCount(game, player) === 0 && forceStrength(game, player) <= 0)
    return outcome(game, 'total_defeat', leadingRival());

  for (const faction of [player, ...MAJOR_POWERS.filter(f => f !== player)])
    for (const goal of STREAK_GOALS)
      if ((track.streaks[faction]?.[goal] ?? 0) >= needOf(game, faction).turns[goal]) return outcome(game, goal, faction);

  // Points are only counted while a turn is being resolved, so turn 20 can be played in full.
  if (game.phase === 'assessment' && game.turn >= RULES.maxTurns)
    return outcome(game, 'points', standings(game)[0].faction);
  return null;
};

/**
 * The only judge of a match. Defeats first, then every goal for the player and the major rivals, then points.
 * Changes nothing. Streaks and income come from the last updateStreaks.
 */
export const evaluateEnd = (session: GameSession): MatchOutcome | null => judge(session.game);

const describeOutcome = (game: GameState, o: MatchOutcome): { title: string; text: string } => {
  const you = game.factions[game.playerFaction].shortName;
  const winner = o.winner ? game.factions[o.winner].shortName : '';
  switch (o.type) {
    case 'nuclear_apocalypse':
      return { title: 'Nuclear war', text: `${trackOf(game).nuclearWar?.cause ?? 'The missiles flew.'} Nobody wins.` };
    case 'climate_catastrophe':
      return { title: 'The ice is gone', text: `Arctic ice reached 0% on turn ${o.turn}. There is nothing left to win.` };
    case 'regime_collapse':
      return { title: `${you}'s government falls`, text: `Legitimacy reached 0 on turn ${o.turn}. ${winner} is left leading the Arctic.` };
    case 'total_defeat':
      return { title: `${you} is driven from the Arctic`, text: `No zones and no forces remain on turn ${o.turn}. ${winner} is left leading the Arctic.` };
    case 'points': {
      const second = o.runnerUp ? game.factions[o.runnerUp].shortName : 'the rest';
      return {
        title: `${winner} leads the Arctic`,
        text: `After ${RULES.maxTurns} turns ${winner} has ${game.factions[o.winner!].victoryPoints} points, ${o.margin} more than ${second}.`,
      };
    }
    default:
      return { title: `${winner} wins: ${endName(o.type)}`, text: `${winner} completed ${endName(o.type)} on turn ${o.turn}.` };
  }
};

/** Judges the match and, if it is over, writes the result everywhere once. True when the match has ended. */
export const settleMatch = (game: GameState): boolean => {
  if (game.outcome) return true;
  const result = judge(game);
  if (!result) return false;
  game.outcome = result;
  game.gameOver = true;
  game.winner = result.winner;
  game.nuclearPrompt = null;
  emit(game, {
    kind: 'end',
    actor: result.winner ?? 'world',
    importance: 3,
    ...describeOutcome(game, result),
    data: result,
  });
  return true;
};

// --- Dangers, for the interface ---

export interface DangerLevel extends DefeatInfo {
  /** 0-100. */
  danger: number;
  detail: string;
}

export const dangerLevels = (state: GameState): DangerLevel[] => {
  const player = state.playerFaction;
  const zones = zoneCount(state, player);
  const units = state.militaryUnits.filter(u => u.owner === player && u.status !== 'destroyed').length;
  const legitimacy = Math.floor(state.factions[player].resources.legitimacy);
  const nuclear = { peacetime: 0, elevated: 20, defcon3: 45, defcon2: 75, defcon1: 95 }[state.nuclearReadiness];
  const held = trackOf(state).heldZone.includes(player);
  const values: Record<DefeatType, { danger: number; detail: string }> = {
    nuclear_apocalypse: { danger: nuclear, detail: READINESS_NAMES[state.nuclearReadiness] },
    regime_collapse: { danger: Math.max(0, Math.min(100, Math.round((60 - legitimacy) / 0.6))), detail: `Legitimacy ${legitimacy}` },
    total_defeat: {
      danger: held ? Math.max(0, 100 - zones * 25 - units * 15) : 0,
      detail: `${zones} ${zones === 1 ? 'zone' : 'zones'}, ${units} ${units === 1 ? 'unit' : 'units'}`,
    },
    climate_catastrophe: {
      danger: Math.max(0, Math.min(100, Math.round((60 - state.globalIceExtent) / 0.6))),
      detail: `Ice at ${Math.round(state.globalIceExtent)}%`,
    },
  };
  return DEFEATS.map(d => ({ ...d, ...values[d.type] }));
};

/**
 * The goal to go for: the closest one that can still be finished in time. Points lead until another gets going,
 * and again as soon as nothing else can be done before the match ends.
 */
export const leadingGoal = (goals: GoalProgress[]): GoalProgress => {
  const [best] = goals.filter(g => g.type !== 'points' && !g.waiting && g.reachable)
    .sort((a, b) => b.held / b.needed - a.held / a.needed || b.progress - a.progress);
  return best && (best.held > 0 || best.progress >= 30) ? best : goals.find(g => g.type === 'points')!;
};
