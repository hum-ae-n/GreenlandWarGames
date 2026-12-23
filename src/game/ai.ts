// Rival powers. They see the same board, pay the same prices and use the same functions as the player.
import type { FactionId, GameState, MapZone, MilitaryUnitState } from '../types/game';
import { GAME_ACTIONS, checkPolicy, performPolicy } from './actions';
import { ZONES } from '../data/zones';
import { areAdjacent, neighborsOf, zoneDistance } from './adjacency';
import { DAMAGED_BELOW, OPERATION_SPECS, UNIT_SPECS, UNIT_TYPES, garrisonOf, unitSpec } from './military';
import type { OperationType, UnitType } from './military';
import {
  blockadeAt, blockadeDrain, checkBuild, checkMove, checkOperation, hasTreaty, performBuild, performMove,
  performOperation, rangeFor, suggestForce, targetsIn, unitsAt, unitsOf,
} from './operations';
import type { OperationOrder } from './operations';
import { treatyOdds } from './reputation';
import { chance, random, randomInt } from './rng';
import { RULES, apOf, isBlocked } from './rules';
import type { ZoneActionId } from './rules';
import { getTensionBetween } from './state';
import { activePlans, announceAttack, callOff, heatBetween, mayPlan, planOf } from './threats';
import type { AttackPlan } from './threats';
import { checkZoneAction, performZoneAction, relevantZoneActions, zoneYield } from './zoneActions';

export type AIPersonality = 'aggressive' | 'diplomatic' | 'economic' | 'expansionist' | 'defensive';

type Focus = 'military' | 'economic' | 'diplomatic' | 'territorial';

export interface AIProfile {
  personality: AIPersonality;
  /** 0-100 weights. */
  priorities: Record<Focus, number>;
  riskTolerance: number;       // 0-100 (higher = more aggressive)
  expansionTargets: string[];  // Preferred zones, all real zone ids
  rivals: FactionId[];
  allies: FactionId[];
  /** Units it likes to build, best first. */
  arsenal: UnitType[];
}

export const AI_PROFILES: Record<FactionId, AIProfile> = {
  usa: {
    personality: 'diplomatic',
    priorities: { military: 70, economic: 60, diplomatic: 80, territorial: 55 },
    riskTolerance: 55,
    expansionTargets: ['high_arctic_west', 'north_pole', 'giuk_gap', 'fram_strait'],
    rivals: ['russia', 'china'],
    allies: ['canada', 'norway', 'denmark', 'nato', 'eu'],
    arsenal: ['aircraft', 'surface_fleet', 'ground_forces', 'submarine'],
  },
  russia: {
    personality: 'aggressive',
    priorities: { military: 90, economic: 50, diplomatic: 30, territorial: 85 },
    riskTolerance: 75,
    expansionTargets: ['lomonosov_ridge', 'high_arctic_east', 'north_pole', 'high_arctic_west'],
    rivals: ['usa', 'eu', 'norway', 'nato'],
    allies: ['china'],
    arsenal: ['ground_forces', 'submarine', 'surface_fleet', 'missile_battery'],
  },
  china: {
    personality: 'economic',
    priorities: { military: 55, economic: 90, diplomatic: 60, territorial: 80 },
    riskTolerance: 45,
    expansionTargets: ['lomonosov_ridge', 'high_arctic_east', 'north_pole', 'fram_strait'],
    rivals: ['usa', 'canada'],
    allies: ['russia'],
    arsenal: ['icebreaker_combat', 'surface_fleet', 'ground_forces', 'aircraft'],
  },
  eu: {
    personality: 'diplomatic',
    priorities: { military: 40, economic: 75, diplomatic: 90, territorial: 55 },
    riskTolerance: 30,
    expansionTargets: ['giuk_gap', 'fram_strait', 'high_arctic_west'],
    rivals: ['russia'],
    allies: ['usa', 'canada', 'norway', 'denmark', 'nato'],
    arsenal: ['aircraft', 'ground_forces', 'surface_fleet', 'icebreaker_combat'],
  },
  canada: {
    personality: 'defensive',
    priorities: { military: 50, economic: 60, diplomatic: 70, territorial: 50 },
    riskTolerance: 35,
    expansionTargets: ['high_arctic_west'],
    rivals: [],
    allies: ['usa', 'nato', 'eu'],
    arsenal: ['ground_forces', 'icebreaker_combat', 'aircraft'],
  },
  denmark: {
    personality: 'diplomatic',
    priorities: { military: 30, economic: 60, diplomatic: 80, territorial: 45 },
    riskTolerance: 25,
    expansionTargets: ['fram_strait', 'giuk_gap'],
    rivals: [],
    allies: ['usa', 'nato', 'eu', 'norway'],
    arsenal: ['ground_forces', 'aircraft'],
  },
  norway: {
    personality: 'defensive',
    priorities: { military: 55, economic: 70, diplomatic: 75, territorial: 45 },
    riskTolerance: 40,
    expansionTargets: ['giuk_gap', 'fram_strait'],
    rivals: ['russia'],
    allies: ['usa', 'nato', 'eu', 'denmark'],
    arsenal: ['ground_forces', 'aircraft', 'submarine'],
  },
  nato: {
    personality: 'defensive',
    priorities: { military: 80, economic: 40, diplomatic: 70, territorial: 30 },
    riskTolerance: 50,
    expansionTargets: [],
    rivals: ['russia', 'china'],
    allies: ['usa', 'canada', 'norway', 'denmark', 'eu'],
    arsenal: ['aircraft'],
  },
  indigenous: {
    personality: 'diplomatic',
    priorities: { military: 10, economic: 40, diplomatic: 90, territorial: 20 },
    riskTolerance: 10,
    expansionTargets: [],
    rivals: [],
    allies: ['canada', 'norway', 'denmark'],
    arsenal: ['icebreaker_combat'],
  },
};

const MAJORS: FactionId[] = ['usa', 'russia', 'china', 'eu'];
const MINORS: FactionId[] = ['canada', 'norway', 'denmark'];

/** No rival opens fire before this turn. */
export const FIRST_WAR_TURN = 3;
/** An idea has to be at least this good to be worth an action point. */
const GOOD_ENOUGH = 11;
const NOISE = 14;
/** How often a rival with a full appetite for war is ready to attack. */
const WARLIKE = 0.2;
/**
 * Rivals plan against the player more often than they march, since a warned attack comes late and may come to nothing.
 * A few zones added to the starting ones pass without comment. Each one after that gives them more reason to.
 */
const PLOTTING = { base: 1.2, tolerated: 2, perZone: 0.5, most: 3.7 };
/** Every similar order in the last two turns makes another one this much less attractive. */
const REPEAT_PENALTY = 5;
/** Legitimacy a rival keeps in hand after an attack. The bolder it is, the less it keeps. */
const legitimacyReserve = (profile: AIProfile): number => 30 - profile.riskTolerance * 0.25;
/** The win chance a rival wants before it attacks. */
const oddsWanted = (profile: AIProfile): number => 78 - profile.riskTolerance * 0.3;

/** One order a rival could give now. `run` is only called on orders whose check passed. */
interface Idea {
  /** Names the kind of order, so the same thing is not done over and over. */
  key: string;
  score: number;
  focus: Focus;
  run: () => void;
}

interface Mood {
  me: FactionId;
  profile: AIProfile;
  /** This turn's emphasis, different from seed to seed. */
  focus: Focus;
  /** Whether it is ready to attack at all this turn. */
  belligerent: boolean;
  /** Whether it is ready to plan an attack on the player. True whenever it is belligerent. */
  plotting: boolean;
  /** Powers that attacked it in the last two turns. */
  grudges: FactionId[];
  /** Claims made this turn. Grabbing one zone after another looks bad and leaves nothing for anyone else. */
  claims: number;
  /** Battles started this turn. */
  attacks: number;
}

const areWithin = (from: string, to: string, steps: number): boolean => zoneDistance(from, to) <= steps;

const heatWith = (state: GameState, a: FactionId, b: FactionId): number => {
  const level = getTensionBetween(state, a, b)?.tensionLevel ?? 'competition';
  return { cooperation: -2, competition: -1, confrontation: 0, crisis: 1, conflict: 2 }[level];
};

const isEnemy = (state: GameState, mood: Mood, other: FactionId): boolean => {
  if (other === mood.me || mood.profile.allies.includes(other)) return mood.grudges.includes(other);
  if (hasTreaty(state, mood.me, other)) return false;
  return mood.grudges.includes(other) || mood.profile.rivals.includes(other) || heatWith(state, mood.me, other) >= 1;
};

/** How much another unit of economy is worth: a lot when poor, almost nothing near the cap. */
const moneyNeed = (economy: number): number => Math.max(0.15, Math.min(1.4, 1.5 - (economy / RULES.economyCap) * 1.4));

/** How often this faction gave the same kind of order in the last two turns, this turn included. */
const habits = (state: GameState, me: FactionId): Map<string, number> => {
  const counts = new Map<string, number>();
  for (const evt of [...(state.log ?? []), ...(state.eventQueue ?? [])]) {
    if (evt.actor !== me || evt.turn < state.turn - 2) continue;
    if (evt.kind !== 'zone_action' && evt.kind !== 'policy' && evt.kind !== 'build') continue;
    const key = evt.kind === 'build' ? 'build' : evt.data.actionId;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
};

const zoneValue = (zone: MapZone): number =>
  (zone.resources.oil + zone.resources.gas) * 0.9 + zone.resources.minerals * 0.3 + zone.resources.shipping
  + (zone.type === 'chokepoint' ? 6 : 0);

const ownZones = (state: GameState, me: FactionId): MapZone[] =>
  Object.values(state.zones).filter(z => z.controller === me);

const recentAttackers = (state: GameState, me: FactionId): FactionId[] => {
  const recent = [...(state.log ?? []), ...(state.eventQueue ?? [])]
    .filter(evt => evt.kind === 'battle' && evt.target === me && evt.turn >= state.turn - 2)
    .map(evt => evt.actor)
    .filter((actor): actor is FactionId => actor !== 'world');
  return [...new Set(recent)];
};

const pickFocus = (state: GameState, profile: AIProfile): Focus => {
  const entries = Object.entries(profile.priorities) as [Focus, number][];
  let roll = random(state) * entries.reduce((sum, [, weight]) => sum + weight, 0);
  for (const [focus, weight] of entries) {
    roll -= weight;
    if (roll < 0) return focus;
  }
  return entries[0][0];
};

const plottingFactor = (state: GameState): number => {
  const player = state.playerFaction;
  const gained = ownZones(state, player).filter(z => ZONES[z.id].controller !== player).length;
  return Math.min(PLOTTING.most, PLOTTING.base + PLOTTING.perZone * Math.max(0, gained - PLOTTING.tolerated));
};

const readMood = (state: GameState, me: FactionId): Mood => {
  const profile = AI_PROFILES[me];
  const grudges = recentAttackers(state, me);
  const temper = (profile.riskTolerance + profile.priorities.military) / 200;
  const roll = random(state);
  const urge = state.turn >= FIRST_WAR_TURN ? temper * WARLIKE + (grudges.length > 0 ? 0.15 : 0) : 0;
  return {
    me, profile, grudges, claims: 0, attacks: 0,
    focus: pickFocus(state, profile),
    belligerent: roll < urge,
    plotting: roll < urge * plottingFactor(state),
  };
};

/** Enemy units able to reach a zone, a measure of how exposed it is. */
const threatTo = (state: GameState, mood: Mood, zoneId: string): number =>
  state.militaryUnits.filter(u =>
    u.status !== 'destroyed' && isEnemy(state, mood, u.owner) && zoneDistance(u.location, zoneId) <= 1).length;

// ---------------------------------------------------------------- where ideas come from

const zoneIdeas = (state: GameState, mood: Mood): Idea[] => {
  const { me, profile } = mood;
  const w = profile.priorities;
  const res = state.factions[me].resources;
  const need = moneyNeed(res.economicOutput);

  const scoreOf = (action: ZoneActionId, zone: MapZone): [number, Focus] => {
    const owner = zone.controller;
    switch (action) {
      case 'claim':
        return [(w.territorial * (18 + zoneValue(zone))) / 100
          + (profile.expansionTargets.includes(zone.id) ? 8 : 0) - mood.claims * 25, 'territorial'];
      case 'extract':
        return [zoneYield(state, me, 'extract', zone.id).amount * (w.economic / 100) * need * 1.6, 'economic'];
      case 'toll':
        return [zoneYield(state, me, 'toll', zone.id).amount * (w.economic / 100) * need * 1.7, 'economic'];
      case 'explore':
        return [w.economic * 0.09, 'economic'];
      case 'fortify': {
        const danger = Math.min(3, threatTo(state, mood, zone.id));
        const garrison = garrisonOf(zone, me);
        return [(danger * 8 + Math.max(0, 12 - garrison)) * (0.4 + w.military / 150) * (1 - garrison / 30), 'military'];
      }
      case 'negotiate':
        return [w.diplomatic * 0.1 + Math.max(0, heatWith(state, me, owner!) + 1) * 8, 'diplomatic'];
      case 'invest':
        return [res.economicOutput > 90 ? w.economic * 0.24 * Math.max(0.5, need) : 0, 'economic'];
      case 'pressure':
        return [isEnemy(state, mood, owner!) && res.influencePoints > 50 ? profile.riskTolerance * 0.17 : 0, 'diplomatic'];
      case 'patrol':
        return [isEnemy(state, mood, owner!) ? w.military * 0.12 + Math.max(0, 45 - res.legitimacy) * 0.25 : 0, 'military'];
      case 'intel':
        return [2, 'military'];
    }
  };

  return Object.keys(state.zones).flatMap(zoneId =>
    relevantZoneActions(state, me, zoneId)
      .filter(action => checkZoneAction(state, me, action, zoneId).ok)
      .map((action): Idea => {
        const [score, focus] = scoreOf(action, state.zones[zoneId]);
        return {
          key: action, score, focus,
          run: () => {
            if (action === 'claim') mood.claims++;
            performZoneAction(state, me, action, zoneId);
          },
        };
      }));
};

const policyIdeas = (state: GameState, mood: Mood): Idea[] => {
  const { me, profile } = mood;
  const w = profile.priorities;
  const res = state.factions[me].resources;
  const homes = ownZones(state, me);
  const everyone = [...MAJORS, ...MINORS].filter(f => f !== me);

  const scoreOf = (id: string, target: FactionId | undefined, zone: MapZone | undefined): [number, Focus] => {
    const heat = target ? heatWith(state, me, target) : 0;
    const enemy = target ? isEnemy(state, mood, target) : false;
    switch (id) {
      case 'propose_treaty': {
        const odds = treatyOdds(state, me, target!).chance / 100;
        return [enemy && profile.personality === 'aggressive' ? 0 : w.diplomatic * odds * (0.3 + Math.max(0, heat + 1) * 0.08), 'diplomatic'];
      }
      case 'arctic_council_motion':
        return [(w.diplomatic / 100) * ((90 - res.legitimacy) * 0.3 + Math.max(0, heat) * 12), 'diplomatic'];
      case 'diplomatic_protest':
        return [enemy ? 4 + (100 - profile.riskTolerance) * 0.08 + Math.max(0, 45 - res.legitimacy) * 0.15 : 0, 'diplomatic'];
      case 'resource_extraction':
        return [res.economicOutput > 80 && res.legitimacy > 30 ? w.economic * 0.22 + (zone ? (20 - zone.resources.oil - zone.resources.gas) * 0.2 : 0) : 0, 'economic'];
      case 'shipping_investment':
        return [res.economicOutput > 60 ? w.economic * 0.28 * moneyNeed(res.economicOutput) : 0, 'economic'];
      case 'icebreaker_construction':
        return [res.economicOutput > 110 && res.icebreakerCapacity < 10 ? w.economic * 0.18 : 0, 'economic'];
      case 'naval_patrol':
        return [enemy && res.militaryReadiness < 90 ? w.military * 0.12 : 0, 'military'];
      case 'military_exercise':
        return [enemy && res.militaryReadiness < 85 ? w.military * 0.17 : 0, 'military'];
      case 'base_expansion':
        return [res.economicOutput > 110 && zone ? (w.military / 100) * (8 + Math.min(3, threatTo(state, mood, zone.id)) * 4) * (1 - garrisonOf(zone, me) / 30) : 0, 'military'];
      case 'show_of_force':
        return [enemy && res.legitimacy > 35 ? (w.military + profile.riskTolerance - 80) * 0.2 : 0, 'military'];
      case 'intelligence_gathering':
        return [enemy ? 4 : 0, 'military'];
      case 'influence_campaign':
        return [enemy && res.influencePoints > 70 ? profile.riskTolerance * 0.2 : 0, 'diplomatic'];
      default:
        return [0, 'economic'];
    }
  };

  return GAME_ACTIONS.flatMap(action => {
    const targets: (FactionId | undefined)[] = action.needsTarget ? everyone : [undefined];
    const zones: (MapZone | undefined)[] = action.needsOwnZone ? homes : [undefined];
    return targets.flatMap(target => zones
      .filter(zone => checkPolicy(state, me, action.id, target, zone?.id).ok)
      .map((zone): Idea => {
        const [score, focus] = scoreOf(action.id, target, zone);
        return { key: action.id, score, focus, run: () => performPolicy(state, me, action.id, target, zone?.id) };
      }));
  });
};

/** The own zone where a new unit does most good: exposed first, then closest to a rival. */
const bestBase = (state: GameState, mood: Mood): string | null => {
  const front = (zone: MapZone): number =>
    threatTo(state, mood, zone.id) * 3
    + neighborsOf(zone.id).filter(id => {
      const owner = state.zones[id].controller;
      return owner !== null && isEnemy(state, mood, owner);
    }).length;
  const homes = ownZones(state, mood.me).filter(z => !blockadeAt(state, z.id));
  return homes.sort((a, b) => front(b) - front(a) || zoneValue(b) - zoneValue(a))[0]?.id ?? null;
};

const buildIdeas = (state: GameState, mood: Mood): Idea[] => {
  const { me, profile } = mood;
  const base = bestBase(state, mood);
  if (!base) return [];
  const mine = unitsOf(state, me);
  const { economicOutput } = state.factions[me].resources;
  const wanted = Math.ceil(profile.priorities.military / 12) + mood.grudges.length * 2 + (economicOutput > 200 ? 2 : 0);
  const gap = wanted - mine.length;
  return UNIT_TYPES.filter(type => checkBuild(state, me, type, base).ok).map((type): Idea => {
    const spec = UNIT_SPECS[type];
    const liking = profile.arsenal.indexOf(type);
    const owned = mine.filter(u => u.type === type).length;
    const spare = economicOutput - spec.costEO;
    const score = gap <= 0 ? 0
      : 12 + Math.min(4, gap) * 3
        + (liking >= 0 ? 8 - liking * 2 : -4)
        - owned * 3
        + (type === 'ground_forces' && owned === 0 ? 10 : 0)
        - (spare < 30 ? 8 : 0);
    return { key: 'build', score, focus: 'military', run: () => performBuild(state, me, type, base) };
  });
};

const warIdeas = (state: GameState, mood: Mood): Idea[] => {
  const { me, profile } = mood;
  if (!mood.plotting) return [];
  const legitimacy = state.factions[me].resources.legitimacy;
  const aggression = (profile.priorities.military + profile.riskTolerance) / 200;
  const lowestOdds = oddsWanted(profile);
  const operations: OperationType[] = ['invasion', 'strike', 'blockade', 'intercept'];

  return Object.keys(state.zones).flatMap(zoneId => {
    const zone = state.zones[zoneId];
    const target = targetsIn(state, me, zoneId).find(f => isEnemy(state, mood, f));
    if (!target) return [];
    return operations.flatMap((operation): Idea[] => {
      // Small powers defend; they only march to win back what was theirs.
      if (operation === 'invasion' && MINORS.includes(me) && ZONES[zoneId].controller !== me) return [];
      // The player is warned a turn ahead, so an invasion of their zone starts as a plan.
      const warned = operation === 'invasion' && zone.controller === state.playerFaction;
      if (warned ? !mayPlan(state, me, zoneId) : !mood.belligerent) return [];
      // Hunting ships in someone else's waters is for open crises; at home it is always fair.
      const atHome = zone.controller === me || blockadeAt(state, zoneId)?.target === me;
      if (operation === 'intercept' && !atHome && heatWith(state, me, target) < 1) return [];
      const unitIds = suggestForce(state, me, operation, zoneId, target, lowestOdds + 6);
      if (unitIds.length === 0) return [];
      const order: OperationOrder = { operation, unitIds, zoneId, target };
      const preview = checkOperation(state, me, order);
      if (!preview.ok || preview.odds < lowestOdds) return [];
      if (legitimacy - OPERATION_SPECS[operation].legitimacyCost < legitimacyReserve(profile)) return [];
      const worth = {
        invasion: 30 + zoneValue(zone) * (profile.priorities.territorial / 100),
        strike: 10 + unitsAt(state, zoneId, target).length * 5 + garrisonOf(zone, target) * 0.4,
        blockade: 3 + blockadeDrain(zone) * 0.8,
        intercept: 4 + unitsAt(state, zoneId, target).length * 2
          + (atHome ? 7 : 0) + (blockadeAt(state, zoneId)?.target === me ? 20 : 0),
      }[operation as 'invasion' | 'strike' | 'blockade' | 'intercept'];
      const score = worth * (0.2 + aggression)
        + (preview.odds - lowestOdds) * 0.3
        + heatWith(state, me, target) * 7
        + (mood.grudges.includes(target) ? 10 : 0)
        // Diplomats rather let the other side fire first.
        - (profile.personality === 'diplomatic' && !mood.grudges.includes(target) ? 10 : 0)
        - mood.attacks * 14;
      return [{
        key: `war_${operation}`, score, focus: 'military',
        run: () => {
          mood.attacks++;
          // The point is paid when the attack comes. Planning it still takes up one of the rival's orders this turn.
          if (warned) announceAttack(state, me, zoneId);
          else performOperation(state, me, order);
        },
      }];
    });
  });
};

const unitIdeas = (state: GameState, mood: Mood): Idea[] => {
  const { me, profile } = mood;
  const military = profile.priorities.military / 100;
  // Forces gathered for an announced attack stay where they are.
  const plan = planOf(state, me);
  const reserved = (u: MilitaryUnitState): boolean =>
    !!plan && areWithin(u.location, plan.zoneId, rangeFor(u, 'invasion'));
  const idle = unitsOf(state, me).filter(u => !u.acted && !reserved(u));
  const ideas: Idea[] = [];

  const order = (operation: OperationType, units: MilitaryUnitState[], zoneId: string, score: number): void => {
    const it: OperationOrder = { operation, unitIds: units.map(u => u.id), zoneId };
    if (score > 0 && checkOperation(state, me, it).ok) {
      ideas.push({ key: operation, score, focus: 'military', run: () => performOperation(state, me, it) });
    }
  };

  const homes = ownZones(state, me);
  // Bring damaged units home, dig in where an attack is likely, and patrol now and then.
  const hurt = idle.filter(u => u.strength < DAMAGED_BELOW && state.zones[u.location].controller !== me);
  if (hurt.length > 0 && homes.length > 0) order('evacuation', hurt, homes[0].id, 16 + hurt.length * 4);
  homes.forEach(zone => {
    const garrison = idle.filter(u => u.location === zone.id && !u.entrenched);
    if (garrison.length > 0) order('defense', garrison, zone.id, threatTo(state, mood, zone.id) * 6 * military);
  });

  // Reposition: be where a claim opens up, or next to a rival's zone.
  idle.filter(u => unitSpec(u).mobility > 0 && u.status !== 'damaged').forEach(unit => {
    const usefulness = (zoneId: string): number => {
      const zone = state.zones[zoneId];
      const claim = zone.controller === null && !unitsAt(state, zoneId, me).length
        && !neighborsOf(zoneId).some(id => state.zones[id].controller === me)
        ? 8 + (profile.expansionTargets.includes(zoneId) ? 8 : 0) : 0;
      const front = unit.type === 'ground_forces' && neighborsOf(zoneId).some(id => {
        const owner = state.zones[id].controller;
        return owner !== null && isEnemy(state, mood, owner);
      }) ? 12 * military : 0;
      return claim + front;
    };
    const here = usefulness(unit.location);
    let best: { zoneId: string; gain: number } | null = null;
    for (const zoneId of Object.keys(state.zones)) {
      if (zoneId === unit.location || !(areAdjacent(zoneId, unit.location) || unitSpec(unit).mobility > 1)) continue;
      const gain = usefulness(zoneId) - here;
      if (gain > 0 && (!best || gain > best.gain) && checkMove(state, me, [unit.id], zoneId).ok) best = { zoneId, gain };
    }
    if (best) {
      const { zoneId, gain } = best;
      ideas.push({ key: 'move', score: gain + 4, focus: 'territorial', run: () => performMove(state, me, [unit.id], zoneId) });
    }
  });
  return ideas;
};

// ---------------------------------------------------------------- announced attacks

/** Why the attack no longer makes sense for the rival, in words for the player, or null when it goes ahead. */
const secondThoughts = (state: GameState, me: FactionId, plan: AttackPlan, order: OperationOrder): string | null => {
  const profile = AI_PROFILES[me];
  const player = state.playerFaction;
  const name = state.factions[me].shortName;
  const zone = state.zones[plan.zoneId];
  if (hasTreaty(state, me, player) || heatBetween(state, me, player) <= plan.calmBelow)
    return `Relations have calmed enough for ${name} to send its forces home.`;
  const preview = checkOperation(state, me, order);
  if (isBlocked(state, zone.id)) return `The weather over ${zone.name} makes an attack impossible.`;
  if (!preview.ok) return `${name} no longer has the forces in place to attack ${zone.name}.`;
  if (preview.odds < oddsWanted(profile) - RULES.threats.oddsSlack)
    return `${zone.name} is defended too well now for ${name} to risk it.`;
  const { legitimacy } = state.factions[me].resources;
  // Backing down in public costs standing too, so half the usual reserve is enough.
  if (legitimacy - OPERATION_SPECS.invasion.legitimacyCost < legitimacyReserve(profile) / 2)
    return `${name} cannot afford the outcry an attack on ${zone.name} would bring.`;
  return chance(state, RULES.threats.bluffChance) ? `It was a show of strength. ${name} had other plans all along.` : null;
};

/** Carries out or drops what this rival announced last turn. Runs before it thinks of anything new. */
const settlePlan = (state: GameState, me: FactionId): void => {
  const plan = activePlans(state).find(p => p.by === me && p.turn === state.turn);
  if (!plan) return;
  const player = state.playerFaction;
  if (state.zones[plan.zoneId].controller !== player) {
    // Somebody else took the zone in the meantime, so there is nothing left to tell the player.
    plan.calledOff = true;
    return;
  }
  const unitIds = suggestForce(state, me, 'invasion', plan.zoneId, player, oddsWanted(AI_PROFILES[me]) + 6);
  const order: OperationOrder = { operation: 'invasion', unitIds, zoneId: plan.zoneId, target: player };
  const why = secondThoughts(state, me, plan, order);
  if (why) callOff(state, plan, why);
  else performOperation(state, me, order);
};

// ---------------------------------------------------------------- the turn

const runFaction = (state: GameState, me: FactionId, maxActions: number): void => {
  settlePlan(state, me);
  const mood = readMood(state, me);
  for (let acts = 0; acts < maxActions && apOf(state, me) > 0; acts++) {
    const ideas = [
      ...zoneIdeas(state, mood), ...policyIdeas(state, mood), ...buildIdeas(state, mood),
      ...warIdeas(state, mood), ...unitIdeas(state, mood),
    ];
    const done = habits(state, me);
    let best: Idea | null = null;
    let bestScore = GOOD_ENOUGH;
    for (const idea of ideas) {
      if (idea.score <= 0) continue;
      const score = idea.score * (idea.focus === mood.focus ? 1.35 : 1)
        - (done.get(idea.key) ?? 0) * REPEAT_PENALTY + random(state) * NOISE;
      if (score > bestScore) {
        best = idea;
        bestScore = score;
      }
    }
    if (!best) return;
    best.run();
  }
};

/** A new order every turn, so nobody always has first pick of the empty zones. */
const shuffled = (state: GameState, factions: FactionId[]): FactionId[] => {
  const order = factions.filter(f => f !== state.playerFaction);
  for (let i = order.length - 1; i > 0; i--) {
    const j = randomInt(state, 0, i);
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
};

/**
 * Mutates. Every rival plans and acts under the player's rules: majors every turn, minor powers on alternate turns.
 * Each act emits its own event, so several battles in one turn are all reported.
 */
export const runRivals = (state: GameState): void => {
  shuffled(state, MAJORS).forEach(f => runFaction(state, f, RULES.actionPoints));
  if (state.turn % 2 === 0) shuffled(state, MINORS).forEach(f => runFaction(state, f, 2));
  else MINORS.filter(f => f !== state.playerFaction).forEach(f => settlePlan(state, f));
};
