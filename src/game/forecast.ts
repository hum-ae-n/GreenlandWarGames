// Everything a turn pays or takes. The End Turn pipeline and the forecast run the same code.
import type { FactionId, GameState, Resources } from '../types/game';
import { readinessCost } from './commands/nuclear';
import { nextReadiness, nuclearHeat } from './drama';
import { applyEconomicEffects } from './economics';
import { projectIncome } from './grandProjects';
import { trackOf } from './history';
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
    updateTension(state, r.factions[0], r.factions[1], -RULES.tensionCooling[r.tensionLevel]);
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

  baseIncome(state);
  applyEconomicEffects(state, economy);
  applyTechEffects(state, tech);
  factionIds(state).forEach(id => {
    const { economicOutput = 0, influencePoints = 0 } = projectIncome(state, id);
    state.factions[id].resources.economicOutput += economicOutput;
    state.factions[id].resources.influencePoints += influencePoints;
  });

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
export const incomeForecast = (session: GameSession): Partial<Resources> => {
  const { game, economy, tech } = session;
  const copy = structuredClone({ game: { ...game, log: [], eventQueue: [], turnHistory: [] }, economy, tech });
  const state = copy.game;
  meltIce(state, summerMelt(state));
  coolTensions(state);
  const readiness = nextReadiness(state.nuclearReadiness, nuclearHeat(state).heat);
  addResources(state, state.playerFaction, { legitimacy: -readinessCost(readiness) });
  return collectIncome(copy).delta;
};
