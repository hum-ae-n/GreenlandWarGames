// Goals, defeats and the one function that decides how a match ends.

import type { FactionId, GameState } from '../types/game';
import type { EndType, MatchOutcome } from './events';
import { emit } from './events';
import { READINESS_NAMES } from './drama';
import { trackOf } from './history';
import { RULES } from './rules';
import type { GameSession } from './session';
import { newTreaties } from './state';
import type { TechState } from './technology';
import { TECH_TREE } from './technology';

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
}

const END = RULES.end;

export const VICTORY_GOALS: readonly GoalInfo[] = [
  {
    type: 'hegemonic',
    name: 'Arctic Hegemony',
    howToWin: `Control ${END.hegemonicZones} zones for ${END.hegemonicTurns} turns in a row.`,
    counter: 'Take or contest one of its zones to stop it.',
  },
  {
    type: 'economic',
    name: 'Economic Leadership',
    howToWin: `Earn at least ${END.economicIncome} economy a turn, more than any other major power, for ${END.economicTurns} turns in a row.`,
    counter: 'Sanctions, blockades and lost zones all cut its income.',
  },
  {
    type: 'diplomatic',
    name: 'Grand Alliance',
    howToWin: `Sign ${END.diplomaticTreaties} treaties during the match and hold them for ${END.diplomaticTurns} turns. Treaties from before the match do not count.`,
    counter: 'Its treaties stop counting with any partner it falls into crisis with.',
  },
  {
    type: 'military',
    name: 'Military Supremacy',
    howToWin: `Keep the forces of both your strongest rivals below ${Math.round(END.militaryRivalShare * 100)}% of yours for ${END.militaryTurns} turns.`,
    counter: 'Build or repair forces to stay in contention.',
  },
  {
    type: 'scientific',
    name: 'Climate Science Leadership',
    howToWin: `Complete ${END.scientificTechs} final-tier technologies with legitimacy at ${END.scientificLegitimacy} or more.`,
    counter: 'Lower its legitimacy.',
  },
  {
    type: 'nobel_peace',
    name: 'Arctic Peace',
    howToWin: `Stay at cooperation with every major power for ${END.peaceTurns} turns, counted from turn ${END.peaceFromTurn}.`,
    counter: 'Any relation worse than cooperation breaks the streak.',
  },
  {
    type: 'points',
    name: 'Arctic Leadership',
    howToWin: `Have the most points of the major powers after turn ${RULES.maxTurns}.`,
    counter: 'Zones and chokepoints are worth the most points.',
  },
];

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
  /** 0-1: how close the condition itself is. */
  share: number;
  detail: string;
  needed: number;
}

const clamp01 = (n: number): number => Math.max(0, Math.min(1, n));

const measure = (game: GameState, tech: TechState | null, faction: FactionId, goal: StreakGoal): Measure => {
  const name = game.factions[faction].shortName;
  switch (goal) {
    case 'hegemonic': {
      const zones = zoneCount(game, faction);
      return {
        met: zones >= END.hegemonicZones,
        share: clamp01(zones / END.hegemonicZones),
        detail: `${zones} of ${END.hegemonicZones} zones`,
        needed: END.hegemonicTurns,
      };
    }
    case 'economic': {
      const incomes = trackOf(game).income;
      const own = Math.round(incomes[faction] ?? 0);
      const rivals = MAJOR_POWERS.filter(f => f !== faction)
        .map(f => ({ f, income: Math.round(incomes[f] ?? 0) }))
        .sort((a, b) => b.income - a.income);
      const best = rivals[0];
      const bar = Math.max(END.economicIncome, best.income + 1);
      return {
        met: own >= bar,
        share: clamp01(own / bar),
        detail: incomes[faction] === undefined
          ? `Needs ${END.economicIncome} income a turn. Yours is counted when the turn ends`
          : best.income >= own
          ? `Income ${own} a turn, ${game.factions[best.f].shortName} earns ${best.income}`
          : `Income ${own} of ${END.economicIncome} a turn`,
        needed: END.economicTurns,
      };
    }
    case 'diplomatic': {
      const signed = newTreaties(game, faction);
      return {
        met: signed >= END.diplomaticTreaties,
        share: clamp01(signed / END.diplomaticTreaties),
        detail: `${signed} of ${END.diplomaticTreaties} treaties signed this match`,
        needed: END.diplomaticTurns,
      };
    }
    case 'military': {
      const own = forceStrength(game, faction);
      const rivals = MAJOR_POWERS.filter(f => f !== faction)
        .map(f => ({ f, force: forceStrength(game, f) }))
        .sort((a, b) => b.force - a.force)
        .slice(0, 2);
      const limit = own * END.militaryRivalShare;
      const percent = (force: number): string => (own > 0 ? `${Math.round((force / own) * 100)}%` : 'far above');
      return {
        met: own > 0 && rivals.every(r => r.force < limit),
        share: own <= 0 ? 0 : clamp01(limit / Math.max(rivals[0].force, 1)),
        detail: `${rivals.map(r => `${game.factions[r.f].shortName} at ${percent(r.force)}`).join(', ')} of ${name}'s forces`,
        needed: END.militaryTurns,
      };
    }
    case 'scientific': {
      if (faction !== game.playerFaction || !tech)
        return { met: false, share: 0, detail: 'No research programme', needed: 1 };
      const done = finalTechs(tech);
      const legitimacy = Math.floor(game.factions[faction].resources.legitimacy);
      const prep = Math.min(tech.researched.length, 6) / 6;
      return {
        met: done >= END.scientificTechs && legitimacy >= END.scientificLegitimacy,
        share: 0.35 * prep + 0.5 * clamp01(done / END.scientificTechs)
          + 0.15 * clamp01(legitimacy / END.scientificLegitimacy) * (tech.researched.length > 0 ? 1 : 0),
        detail: `${done} of ${END.scientificTechs} final-tier technologies, legitimacy ${legitimacy} of ${END.scientificLegitimacy}`,
        needed: 1,
      };
    }
    case 'nobel_peace': {
      const powers = MAJOR_POWERS.filter(f => f !== faction);
      const friendly = powers.filter(f =>
        game.relations.some(r => r.factions.includes(f) && r.factions.includes(faction) && r.tensionLevel === 'cooperation')
      ).length;
      const waiting = game.turn < END.peaceFromTurn;
      return {
        met: friendly === powers.length && !waiting,
        share: clamp01(friendly / powers.length),
        detail: `Cooperation with ${friendly} of ${powers.length} major powers${waiting ? `, counted from turn ${END.peaceFromTurn}` : ''}`,
        needed: END.peaceTurns,
      };
    }
  }
};

const STREAK_GOALS = VICTORY_GOALS.map(g => g.type).filter((t): t is StreakGoal => t !== 'points');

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
}

/** Major powers by points. Ties go to the one with more zones, then more legitimacy. */
export const standings = (state: GameState): { faction: FactionId; points: number; zones: number }[] =>
  MAJOR_POWERS.map(faction => ({ faction, points: state.factions[faction].victoryPoints, zones: zoneCount(state, faction) }))
    .sort((a, b) =>
      b.points - a.points
      || b.zones - a.zones
      || state.factions[b.faction].resources.legitimacy - state.factions[a.faction].resources.legitimacy
    );

const ORDINALS = ['1st', '2nd', '3rd', '4th'];

/** Where a major power stands on points, in words: "2nd". */
export const placeOf = (state: GameState, faction: FactionId): string =>
  ORDINALS[standings(state).findIndex(row => row.faction === faction)] ?? 'Not ranked';

export const goalProgress = (session: GameSession, faction: FactionId = session.game.playerFaction): GoalProgress[] => {
  const { game, tech } = session;
  return VICTORY_GOALS.map((info): GoalProgress => {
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
        progress: won ? 100 : Math.min(99, Math.round((turnsDone / RULES.maxTurns) * 100)),
        detail: `${placeOf(game, faction)} with ${own} points, ${gap} ${place === 0 ? 'ahead of' : 'behind'} ${game.factions[other.faction].shortName}`,
        met: place === 0,
        held: turnsDone,
        needed: RULES.maxTurns,
      };
    }
    const m = measure(game, tech, faction, info.type);
    const held = Math.min(m.needed, trackOf(game).streaks[faction]?.[info.type] ?? 0);
    const done = held >= m.needed;
    return {
      ...info,
      progress: done ? 100 : Math.min(99, Math.round((m.share * 0.7 + (held / m.needed) * 0.3) * 100)),
      detail: m.detail,
      met: m.met,
      held,
      needed: m.needed,
    };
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
      const info = VICTORY_GOALS.find(g => g.type === goal)!;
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
      if ((track.streaks[faction]?.[goal] ?? 0) >= neededTurns(goal)) return outcome(game, goal, faction);

  // Points are only counted while a turn is being resolved, so turn 20 can be played in full.
  if (game.phase === 'assessment' && game.turn >= RULES.maxTurns)
    return outcome(game, 'points', standings(game)[0].faction);
  return null;
};

const neededTurns = (goal: StreakGoal): number => ({
  hegemonic: END.hegemonicTurns,
  economic: END.economicTurns,
  diplomatic: END.diplomaticTurns,
  military: END.militaryTurns,
  scientific: 1,
  nobel_peace: END.peaceTurns,
})[goal];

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

/** The goal the player is closest to. Points only leads when nothing else has got going. */
export const leadingGoal = (goals: GoalProgress[]): GoalProgress => {
  const [best] = goals.filter(g => g.type !== 'points').sort((a, b) => b.held / b.needed - a.held / a.needed || b.progress - a.progress);
  return best.held > 0 || best.progress >= 40 ? best : goals.find(g => g.type === 'points')!;
};
