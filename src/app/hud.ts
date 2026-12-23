import type { FactionId, GameState, NuclearReadinessLevel } from '../types/game';
import { FACTIONS } from '../data/factions';
import type { GameEvt } from '../game/events';
import type { GameSession } from '../game/session';
import { getResearchSummary } from '../game/technology';
import { MAJOR_POWERS, dangerLevels, goalProgress, leadingGoal, placeOf } from '../game/victory';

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

export interface Standing {
  faction: FactionId;
  name: string;
  points: number;
  rank: number;
}

/** Every power by points, small ones included. */
export const standings = (game: GameState): Standing[] =>
  Object.values(game.factions)
    .sort((a, b) => b.victoryPoints - a.victoryPoints || b.controlledZones.length - a.controlledZones.length)
    .map((faction, index) => ({
      faction: faction.id,
      name: FACTIONS[faction.id].shortName,
      points: Math.round(faction.victoryPoints),
      rank: index + 1,
    }));

/** The one-line state shown under each panel button. */
export const panelStatus = (session: GameSession): Record<'economy' | 'tech' | 'reputation' | 'objectives', string> => {
  const { game, economy, tech } = session;
  const deals = economy.tradeDeals.filter(d => d.isActive && d.factions.includes(game.playerFaction)).length;
  const research = getResearchSummary(tech);
  const goal = leadingGoal(goalProgress(session));
  const aim = goal.type === 'points'
    ? `${placeOf(game, game.playerFaction)} of ${MAJOR_POWERS.length} on points`
    : `${goal.name} ${goal.progress}%`;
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
