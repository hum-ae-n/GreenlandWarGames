// Everything a turn pays or takes. The End Turn pipeline and the forecast run the same code.
import type { FactionId, GameState, Resources } from '../types/game';
import { readinessCost } from './commands/nuclear';
import { nextReadiness, nuclearHeat } from './drama';
import { applyEconomicEffects } from './economics';
import { projectIncome } from './grandProjects';
import { eventsThisTurn, trackOf } from './history';
import { coolingOf, leakOf, silencePrice, upkeepOf } from './modifiers';
import { tickMilitary } from './operations';
import { RULES } from './rules';
import type { GameSession } from './session';
import { addResources, capResources, meltIce, updateTension } from './state';
import { applyTechEffects } from './technology';
import { summerMelt } from './worldEvents';

const factionIds = (state: GameState): FactionId[] => Object.keys(state.factions) as FactionId[];

/** Without fresh incidents, hot relations cool a little each turn. */
export const coolTensions = (state: GameState): void => {
  state.relations.forEach(r => {
    updateTension(state, r.factions[0], r.factions[1], -coolingOf(state, RULES.tensionCooling[r.tensionLevel]));
  });
};

const baseIncome = (state: GameState): void => {
  factionIds(state).forEach(id => {
    const res = state.factions[id].resources;
    res.influencePoints += RULES.baseIncome.influence;
    res.economicOutput += RULES.baseIncome.economy;
    // A government at 0 has already fallen, so nothing recovers from there.
    if (res.legitimacy > 0 && res.legitimacy < RULES.legitimacyRecovery.below)
      res.legitimacy += RULES.legitimacyRecovery.perTurn;
    Object.values(state.zones).forEach(zone => {
      if (zone.controller !== id) return;
      res.economicOutput += (zone.resources.oil + zone.resources.gas) * 0.5 + zone.resources.shipping * 0.3;
    });
  });
};

/** The ladder's running costs for the player: the leak before income, units after it, and the price of silence. */
const ladderCosts = (state: GameState): { leak: ReturnType<typeof leakOf>; due: ReturnType<typeof upkeepOf>; legitimacy: number } => ({
  leak: leakOf(state),
  due: upkeepOf(state),
  legitimacy: silencePrice(state, eventsThisTurn(state).flatMap(e =>
    e.actor === state.playerFaction && (e.kind === 'policy' || e.kind === 'zone_action') ? [e.data.actionId] : [])),
});

export interface IncomeResult {
  /** What really changed for the player, after limits and blockades, in whole numbers. */
  delta: Partial<Resources>;
  /** Economy lost because the treasury was full. */
  wasted: number;
}

/** Mutates. Zones, deals, sanctions, technology, limits, then recovery and blockades. */
export const collectIncome = ({ game: state, economy, tech }: GameSession): IncomeResult => {
  const player = state.factions[state.playerFaction].resources;
  const before = { ...player };
  const economyBefore = Object.fromEntries(factionIds(state).map(id => [id, state.factions[id].resources.economicOutput]));

  const costs = ladderCosts(state);
  player.economicOutput -= costs.leak.economy;
  player.influencePoints -= costs.leak.influence;
  baseIncome(state);
  applyEconomicEffects(state, economy);
  applyTechEffects(state, tech);
  factionIds(state).forEach(id => {
    const { economicOutput = 0, influencePoints = 0 } = projectIncome(state, id);
    state.factions[id].resources.economicOutput += economicOutput;
    state.factions[id].resources.influencePoints += influencePoints;
  });

  player.economicOutput = Math.max(0, player.economicOutput - costs.due.economy);
  player.influencePoints = Math.max(0, player.influencePoints - costs.due.influence);
  player.legitimacy = Math.max(0, player.legitimacy - costs.legitimacy);

  const track = trackOf(state);
  factionIds(state).forEach(id => {
    const income = state.factions[id].resources.economicOutput - economyBefore[id];
    track.income[id] = income;
    (track.firstIncome ??= {})[id] ??= income;
  });
  const wasted = Math.max(0, player.economicOutput - RULES.economyCap);
  factionIds(state).forEach(id => capResources(state, id));

  tickMilitary(state);

  return {
    delta: {
      economicOutput: Math.round(player.economicOutput - before.economicOutput),
      influencePoints: Math.round(player.influencePoints - before.influencePoints),
      legitimacy: Math.round(player.legitimacy - before.legitimacy),
    },
    wasted,
  };
};

/**
 * What the next End Turn will add or take if nobody interferes. Pure: it plays the quiet part of the turn on a copy.
 * Equal to the player's `income` event on such a turn. The price of high readiness is announced apart from income.
 */
export const incomeForecast = (session: GameSession): Partial<Resources> => quietTurn(session).delta;

/** The player's legitimacy after the next End Turn if nobody interferes, the price of high readiness included. */
export const legitimacyForecast = (session: GameSession): number => quietTurn(session).legitimacy;

const quietTurn = (session: GameSession): { delta: Partial<Resources>; legitimacy: number } => {
  const { game, economy, tech } = session;
  const copy = structuredClone({ game: { ...game, log: (game.log ?? []).filter(e => e.turn === game.turn), turnHistory: [] }, economy, tech });
  const state = copy.game;
  meltIce(state, summerMelt(state));
  coolTensions(state);
  const readiness = nextReadiness(state.nuclearReadiness, nuclearHeat(state).heat);
  addResources(state, state.playerFaction, { legitimacy: -readinessCost(readiness) });
  const { delta } = collectIncome(copy);
  return { delta, legitimacy: state.factions[state.playerFaction].resources.legitimacy };
};
