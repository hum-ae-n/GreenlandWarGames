// The scripted players of tests/engine/bots.ts, started from a scenario, and one that has read its orders.
import { runCommand } from '../../src/game/commands';
import { scenarioOrders } from '../../src/game/scenarios';
import type { ScenarioInfo } from '../../src/game/scenarios';
import { createSession } from '../../src/game/session';
import type { GameCommand, GameSession } from '../../src/game/session';
import { TECH_TREE } from '../../src/game/technology';
import type { FactionId } from '../../src/types/game';
import { playMatch } from '../engine/bots';
import type { BotName, MatchRun } from '../engine/bots';

export const startOf = (info: ScenarioInfo, seed: number): GameSession =>
  createSession(info.faction, seed, { difficulty: info.difficulty, scenario: info.id });

export const playScenario = (info: ScenarioInfo, seed: number, bot: BotName): MatchRun =>
  playMatch(info.faction, seed, bot, { from: startOf(info, seed) });

const policy = (actionId: string, target?: FactionId): GameCommand => ({ type: 'policy', actionId, target });

/** What a person would do first after reading the three orders. */
const dutyOf = (session: GameSession): GameCommand[] => {
  const { game, tech } = session;
  const open = scenarioOrders(session).map(o => o.state === 'open' && (o.atMost ? o.have > o.need : o.have < o.need));
  switch (game.scenario) {
    case 'january_2026': return [
      ...(open[0] ? [policy('arctic_council_motion', 'denmark'), { type: 'zone_action', actionId: 'negotiate', zoneId: 'greenland_south' } as const] : []),
      ...(open[1] ? (['canada', 'nato'] as const).map(f => policy('propose_treaty', f)) : []),
    ];
    case 'winter_convoy': return [
      ...((game.projects ?? []).filter(p => p.owner === 'russia' && p.kind === 'icebreaker').length * 3 < 8 - game.factions.russia.resources.icebreakerCapacity
        ? [policy('icebreaker_construction')] : []),
      ...['east_siberian', 'nsr_east'].map((zoneId): GameCommand => ({ type: 'answer_campaign', zoneId })),
    ];
    case 'purely_scientific': return open[0] && !tech.currentResearch
      ? Object.values(TECH_TREE).filter(t => t.cost.turnsToResearch <= 2).map((t): GameCommand => ({ type: 'start_research', techId: t.id })) : [];
    case 'twenty_seven_jumpers': return [
      // Three orders about friends and money: whoever has read them does not declare for an army.
      { type: 'declare_ambition', ambition: 'diplomatic' },
      ...(open[0] && game.turn >= 14 ? (['canada', 'norway', 'denmark', 'nato'] as const).map(f => policy('propose_treaty', f)) : []),
      policy('shipping_investment'),
    ];
    default: return [];
  }
};

/** Plays its duty first, and everything else like the competent one. */
export const playDutiful = (info: ScenarioInfo, seed: number): GameSession => {
  let session = startOf(info, seed);
  for (let i = 0; i < 20 && !session.game.outcome; i++) {
    for (const command of dutyOf(session)) {
      const result = runCommand(session, command);
      if (result.ok) session = result.session;
      if (session.game.outcome) return session;
    }
    session = playMatch(info.faction, seed, 'competent', { from: session, untilTurn: session.game.turn + 1 }).session;
  }
  return session;
};
