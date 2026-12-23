import type { FactionId, GameState, NuclearReadinessLevel, TensionLevel } from '../types/game';
import { FACTIONS } from '../data/factions';
import { tensionPercent } from '../game/drama';
import type { GameEvt } from '../game/events';
import { RULES } from '../game/rules';
import type { GameSession } from '../game/session';
import { getResearchSummary } from '../game/technology';
import { MAJOR_POWERS, dangerLevels, goalProgress, leadingGoal, placeOf } from '../game/victory';
import type { GoalProgress } from '../game/victory';

const ALARM = 75;

export interface NuclearStatus {
  label: string;
  /** 0 calm to 4 at the brink. */
  step: number;
  cause: string;
}

const READINESS: Record<NuclearReadinessLevel, [string, number]> = {
  peacetime: ['Peacetime', 0],
  elevated: ['Elevated', 1],
  defcon3: ['DEFCON 3', 2],
  defcon2: ['DEFCON 2', 3],
  defcon1: ['DEFCON 1', 4],
};

export const nuclearStatus = (game: GameState): NuclearStatus => {
  const [label, step] = READINESS[game.nuclearReadiness];
  if (step === 0) return { label, step, cause: 'No nuclear alert' };
  const last = [...(game.log ?? [])]
    .reverse()
    .find((evt): evt is GameEvt<'nuclear'> => evt.kind === 'nuclear');
  if (last && last.data.to === game.nuclearReadiness) return { label, step, cause: last.data.cause };
  return { label, step, cause: 'Tension between the great powers' };
};

const LEVELS: TensionLevel[] = ['cooperation', 'competition', 'confrontation', 'crisis', 'conflict'];
const LEVEL_NAMES: Record<TensionLevel, string> = {
  cooperation: 'Cooperation',
  competition: 'Competition',
  confrontation: 'Confrontation',
  crisis: 'Crisis',
  conflict: 'Conflict',
};
export const LEVEL_COUNT = LEVELS.length;

export interface RelationView {
  faction: FactionId;
  name: string;
  level: string;
  /** 0 cooperation to 4 conflict. */
  step: number;
  /** 0 calm to 100 war, across all levels. */
  value: number;
  /** How far through that level, 0 to 1. */
  filled: number;
}

/** Tension with every other power, worst first. */
export const relationsOf = (game: GameState): RelationView[] =>
  game.relations
    .filter(r => r.factions.includes(game.playerFaction))
    .map(r => {
      const faction = r.factions[0] === game.playerFaction ? r.factions[1] : r.factions[0];
      return {
        faction,
        name: FACTIONS[faction].shortName,
        level: LEVEL_NAMES[r.tensionLevel],
        step: LEVELS.indexOf(r.tensionLevel),
        value: tensionPercent(r.tensionLevel, r.tensionValue),
        filled: r.tensionValue / 100,
      };
    })
    .sort((a, b) => b.step - a.step || b.value - a.value);

/** The three other powers that can win the match, always in the same order. */
export const rivalsOf = (game: GameState): RelationView[] => {
  const all = relationsOf(game);
  return MAJOR_POWERS.flatMap(id => all.filter(r => r.faction === id));
};

/** Why a goal cannot be counted yet, such as "Counts from turn 8". */
export const waitingFor = (goal: GoalProgress): string | null =>
  goal.waiting ? goal.note ?? 'Not counted yet' : null;

export interface VictoryStatus {
  goal: GoalProgress;
  /** The goal's own progress. Null while it cannot be counted, and for points, where the place says it all. */
  percent: number | null;
  /** "2nd" */
  place: string;
}

/** How the match is going for the player. Every number comes from victory.ts. */
export const victoryStatus = (session: GameSession): VictoryStatus => {
  const goal = leadingGoal(goalProgress(session));
  return {
    goal,
    percent: goal.type === 'points' || waitingFor(goal) ? null : goal.progress,
    place: placeOf(session.game, session.game.playerFaction),
  };
};

const LAST_TURNS = 2;

/** The match may end within a turn or two: the last turn, a goal already being held, or a disaster close by. */
export const endIsNear = (session: GameSession): boolean => {
  const { game } = session;
  return !!game.outcome || game.turn >= RULES.maxTurns - LAST_TURNS
    || dangerLevels(game).some(d => d.danger >= ALARM)
    || MAJOR_POWERS.some(id => goalProgress(session, id).some(g => g.type !== 'points' && g.held > 0));
};

type ZoneListener = (zoneId: string) => void;
let zoneListener: ZoneListener | null = null;

/** Selects a zone and brings it into view, from anywhere: a briefing, a dialog, a news page. */
export const showZone: ZoneListener = zoneId => zoneListener?.(zoneId);

/** The mounted match screen registers how a zone is shown. */
export const onShowZone = (listener: ZoneListener): (() => void) => {
  zoneListener = listener;
  return () => {
    if (zoneListener === listener) zoneListener = null;
  };
};

/** The one-line state shown under each panel button. */
export const panelStatus = (session: GameSession): Record<'economy' | 'tech' | 'reputation' | 'objectives', string> => {
  const { game, economy, tech } = session;
  const deals = economy.tradeDeals.filter(d => d.isActive && d.factions.includes(game.playerFaction)).length;
  const research = getResearchSummary(tech);
  const { goal, percent, place } = victoryStatus(session);
  const aim = percent === null ? `${place} of ${MAJOR_POWERS.length} on points` : `${goal.name} ${percent}%`;
  const danger = dangerLevels(game).reduce((worst, d) => (d.danger > worst.danger ? d : worst));
  return {
    economy: deals === 0 ? 'No trade deals' : `${deals} trade ${deals === 1 ? 'deal' : 'deals'}`,
    tech: research.currentTech
      ? `${research.turnsRemaining} ${research.turnsRemaining === 1 ? 'turn' : 'turns'} left`
      : 'Nothing in progress',
    reputation: game.playerReputation ? `Standing ${game.playerReputation.overallReputation} of 100` : 'Not rated',
    // About to lose matters more than how the winning goes.
    objectives: danger.danger >= ALARM ? `Danger: ${danger.name.toLowerCase()}` : aim,
  };
};
