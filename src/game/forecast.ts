// Everything a turn pays or takes. The End Turn pipeline and the forecast run the same code.
import type { FactionId, GameState, Resources } from '../types/game';
import { nuclearToll } from './commands/nuclear';
import { nextTreaty } from './actions';
import { adjust } from './commands/effects';
import { tensionStep } from './drama';
import { applyEconomicEffects, chainLoss, zoneBaseIncome, zoneIncome } from './economics';
import { projectIncome } from './grandProjects';
import { eventsThisTurn, trackOf } from './history';
import { breakersNeeded, icebreakersOf, stepIce } from './ice';
import { coolingOf, leakOf, silencePrice, upkeepOf } from './modifiers';
import { OPERATION_SPECS, UNIT_SPECS, evenOdds, garrisonOf } from './military';
import { INTELLIGENCE_MOST, buildPrice, garrisonGoal, tickMilitary } from './operations';
import { signalStanding } from './orbit';
import { orderTension, treatyOdds } from './reputation';
import { RULES } from './rules';
import type { GameSession } from './session';
import { addResources, capResources, meltIce, updateTension } from './state';
import { TECH_TREE, applyTechEffects, sumBonuses } from './technology';
import { treatyIncome } from './treaties';
import type { TechBonuses, TechEffects } from './technology';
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
    res.economicOutput += zoneBaseIncome(state, id);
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

/** Mutates. Zones, deals, sanctions, technology, projects, treaties, limits, then recovery and blockades. */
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
    const paper = treatyIncome(state, id);
    // No treaty raises a government that has already fallen.
    if (state.factions[id].resources.legitimacy <= 0) delete paper.legitimacy;
    adjust(state, id, paper);
    if (state.factions[id].resources.legitimacy > 0) state.factions[id].resources.legitimacy += signalStanding(state, id);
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
  // The ice counts back over the last year of orders.
  const copy = structuredClone({ game: { ...game, log: (game.log ?? []).filter(e => e.turn >= game.turn - 2), turnHistory: [] }, economy, tech });
  const state = copy.game;
  meltIce(state, summerMelt(state));
  stepIce(state);
  coolTensions(state);
  addResources(state, state.playerFaction, { legitimacy: -nuclearToll(state) });
  const { delta } = collectIncome(copy);
  return { delta, legitimacy: state.factions[state.playerFaction].resources.legitimacy };
};

// --- What a technology is worth now ---

export interface TechGain {
  effect: keyof TechEffects;
  /** The effect as a rule, "+10% from oil, gas and minerals". */
  text: string;
  /** What it changes in this match today, "+6 economy a turn with your 4 zones". Null when `text` says it all. */
  now: string | null;
  /** True when it would change nothing today. */
  idle: boolean;
}

/** Icebreakers beyond this add nothing more to extraction and tolls (zoneActions.ts). */
const ICEBREAKERS_COUNTED = 10;

const amount = (n: number): string => (n > 0 && n < 0.95 ? 'Less than +1' : `+${Math.round(n)}`);

/**
 * Every effect of a technology with its worth in this match, worked out by the functions that apply it.
 * For a finished one the comparison is with the same match without it.
 */
export const techGains = ({ game: state, economy, tech }: GameSession, techId: string): TechGain[] => {
  const me = state.playerFaction;
  const effects = TECH_TREE[techId].effects;
  const others = tech.researched.filter(id => id !== techId);
  const withIt = [...others, techId];
  const before = sumBonuses(others);
  const after = sumBonuses(withIt);
  const without: GameState = { ...state, techs: others };
  const finished: GameState = { ...state, techs: withIt };
  const { resources } = state.factions[me];
  const zones = Object.values(state.zones).filter(z => z.controller === me);
  const noZones = 'Nothing yet: you hold no zone';

  // One key at a time, so the lines of a technology with two of them add up.
  const zoneGain = (key: 'extraction' | 'shipping'): Pick<TechGain, 'now' | 'idle'> => {
    const pays = (bonuses: TechBonuses): number => zoneIncome(state, economy.marketPrices, me, bonuses);
    const gain = pays({ ...after, [key]: after[key] }) - pays({ ...after, [key]: before[key] });
    if (zones.length === 0) return { now: noZones, idle: true };
    return gain > 0
      ? { now: `${amount(gain)} economy a turn with your ${zones.length === 1 ? 'zone' : `${zones.length} zones`}`, idle: false }
      : { now: 'Nothing yet: your zones have none', idle: true };
  };

  const lines: { [K in keyof TechEffects]-?: (n: number) => Omit<TechGain, 'effect'> } = {
    attack: n => ({
      text: `+${n}% power in every battle you start`, idle: false,
      now: `An even attack wins ${evenOdds(after.attack)}%, not ${evenOdds(before.attack)}%`,
    }),
    defence: n => ({
      text: `+${n}% power when you are attacked`, idle: false,
      now: `An equal attacker wins ${evenOdds(0, after.defence)}%, not ${evenOdds(0, before.defence)}%`,
    }),
    garrison: () => {
      const goal = garrisonGoal(state, me, after);
      const growing = zones.filter(z => garrisonOf(z, me) < goal).length;
      return {
        text: `Garrisons grow back to ${goal}, not ${garrisonGoal(state, me, before)}`, idle: growing === 0,
        now: zones.length === 0 ? noZones : growing === 0 ? 'All your garrisons are that strong already'
          : `${growing} of your ${zones.length} ${zones.length === 1 ? 'zone' : 'zones'} still growing`,
      };
    },
    intelligence: n => {
      const [was, all] = [before, after].map(b => Math.min(INTELLIGENCE_MOST, b.intelligence));
      return {
        text: `Odds against hidden forces come in a ${n}% narrower range`, idle: all <= was,
        now: all <= was ? `It is ${was}% narrower already, and that is the most` : was > 0 ? `In all ${all}% narrower, not ${was}%` : null,
      };
    },
    readiness: n => {
      const full = resources.militaryReadiness >= 100;
      return { text: `+${n} readiness a turn`, now: full ? 'Your readiness is full now' : null, idle: full };
    },
    unitDiscount: n => {
      const name = UNIT_SPECS.surface_fleet.name;
      return {
        text: `New units cost ${n}% less economy`, idle: false,
        now: `${name}: ${buildPrice(state, me, 'surface_fleet', after)}, not ${buildPrice(state, me, 'surface_fleet', before)}`,
      };
    },
    economy: n => ({ text: `+${n} economy a turn`, now: null, idle: false }),
    extraction: n => ({ text: `+${n}% from the oil, gas and minerals of your zones`, ...zoneGain('extraction') }),
    shipping: n => ({ text: `+${n}% from the shipping of your zones`, ...zoneGain('shipping') }),
    resilience: n => {
      const saved = economy.supplyChains.filter(c => c.faction === me && c.disrupted)
        .reduce((sum, c) => sum + (chainLoss(state, c, before) - chainLoss(state, c, after)) * resources.economicOutput, 0);
      return {
        text: `${n}% less lost to broken supply chains`, idle: saved <= 0,
        now: saved > 0 ? `Saves about ${Math.max(1, Math.round(saved))} economy a turn now` : 'None of your supply chains is broken now',
      };
    },
    icebreakers: n => {
      const had = resources.icebreakerCapacity - (state.techs?.includes(techId) ? n : 0);
      const counted = Math.min(ICEBREAKERS_COUNTED, had + n) - Math.min(ICEBREAKERS_COUNTED, had);
      // Winter is when it counts, and half of every match is winter.
      const locked = (have: number): number => Object.keys(state.zones).filter(id => breakersNeeded(state, id, 'winter') > have).length;
      const base = icebreakersOf(state, me) - (state.techs?.includes(techId) ? n : 0);
      const opened = locked(base) - locked(base + n);
      const ways = opened > 0 ? `Opens ${opened} more frozen ${opened === 1 ? 'zone' : 'zones'} in winter` : null;
      const pays = counted > 0 ? `extraction orders and tolls pay ${counted * 2}% more` : null;
      return {
        text: `+${n} ${n === 1 ? 'icebreaker' : 'icebreakers'}, once`, idle: !ways && !pays,
        now: ways && pays ? `${ways}, and ${pays}` : ways ?? (pays ? `E${pays.slice(1)}` : 'You already have the full 20% on extraction and tolls'),
      };
    },
    influence: n => ({ text: `+${n} influence a turn`, now: null, idle: false }),
    legitimacy: n => {
      const full = resources.legitimacy >= 100;
      return { text: `+${n} legitimacy a turn`, now: full ? 'Your legitimacy is full now' : null, idle: full };
    },
    treaties: n => {
      const best = (Object.keys(state.factions) as FactionId[])
        .filter(id => id !== me && nextTreaty(state, me, id))
        .map(id => ({ id, from: treatyOdds(without, me, id).chance, to: treatyOdds(finished, me, id).chance }))
        .filter(({ from, to }) => to > from)
        .sort((a, b) => b.to - a.to)[0];
      return {
        text: `+${n} points on the odds of treaties and trade deals`, idle: !best,
        now: best ? `Treaty with ${state.factions[best.id].shortName}: ${best.to}%, not ${best.from}%` : 'Your odds are as good as they get',
      };
    },
    calm: n => {
      const adds = (s: GameState): number => tensionStep(orderTension(s, me, OPERATION_SPECS.invasion.tensionCost, true));
      return {
        text: `${n}% less tension from your policies and military operations`, idle: false,
        now: `An invasion adds ${adds(finished)} tension, not ${adds(without)}`,
      };
    },
  };
  return (Object.keys(effects) as (keyof TechEffects)[]).map(effect => ({ effect, ...lines[effect](effects[effect]!) }));
};
