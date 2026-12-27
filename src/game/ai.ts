// Rival powers. They see the same board, pay the same prices and use the same functions as the player.
import type { FactionId, GameState, MapZone, MilitaryUnitState } from '../types/game';
import { stageIsFree } from './acts';
import { GAME_ACTIONS, checkPolicy, performPolicy } from './actions';
import { ZONES } from '../data/zones';
import { ambitionLeans } from './ambitions';
import { areAdjacent, neighborsOf, zoneDistance } from './adjacency';
import { planningOf } from './difficulty';
import { objectiveValue, openFlashpoints } from './flashpoints';
import { GRAND_PROJECTS, fundProject, fundingIdeas } from './grandProjects';
import { DAMAGED_BELOW, UNIT_SPECS, UNIT_TYPES, garrisonOf, unitSpec } from './military';
import type { OperationType, UnitType } from './military';
import {
  blockadeAt, blockadeDrain, checkBuild, checkMove, checkOperation, hasTreaty, performBuild, performMove,
  homeDefence, performOperation, rangeFor, suggestForce, targetsIn, unitsAt, unitsOf,
} from './operations';
import type { OperationOrder } from './operations';
import { treatyOdds } from './reputation';
import { askPlayer } from './stories';
import {
  agendaLean, agendaWarlike, seeksPeace, announceChange, announceReaction, ensureMinds, grievance, grudgeTarget, leaderOf, owesFavour, takeNotice,
  wantsBack, worstSlight,
} from './rivalMind';
import type { ChangeOfMind, Intent, IntentKind, Memory, Reaction, Temper } from './rivalMind';
import { breakersNeeded, icebreakersOf, isLockedFor } from './ice';
import { landmarkSites, landmarkStake, nextLandmark } from './landmarks';
import { banned } from './modifiers';
import { chance, random, randomInt } from './rng';
import { RULES, apOf, isBlocked, needOf } from './rules';
import type { ActionCost, ZoneActionId } from './rules';
import { spaceIdeas } from './space';
import { getTensionBetween, newTreaties } from './state';
import {
  SUPPORT, answerCampaigns, answerCost, campaignOf, campaignOptions, campaignsAgainst, campaignsIn, checkAnswer, earliestVote, isRestless, mayStart, openCampaigns, runCampaign,
} from './support';
import { activePlans, callOff, closeUltimatum, countFate, heatBetween, mayPlan, planOf } from './threats';
import type { AttackFate, AttackPlan } from './threats';
import { bluffText, isBoughtOff, threaten } from './ultimatum';
import { canSee } from './visibility';
import { checkZoneAction, performZoneAction, relevantZoneActions, zoneActionCost, zoneYield } from './zoneActions';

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
    priorities: { military: 40, economic: 75, diplomatic: 90, territorial: 78 },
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
/** The luck in a score on the middle level, which GOOD_ENOUGH is set for. */
const USUAL_NOISE = 14;
/** How often a rival with a full appetite for war is ready to attack. */
const WARLIKE = 0.2;
/**
 * Rivals plan against the player more often than they march, since a warned attack comes late and may come to nothing.
 * A few zones added to the starting ones pass without comment. Each one after that gives them more reason to, and so does each landmark.
 */
const PLOTTING = { base: 4.1, tolerated: 2, perZone: 0.5, perLandmark: 0.5, most: 7 };
/** What the ground next to one of the player's zones is worth on top to a rival that is planning something. Plans need somebody standing there. */
const GATHERING = 26;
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
  kind: IntentKind;
  zoneId?: string;
  target?: FactionId;
  /** Tells apart orders of one kind in one zone: a unit type, for instance. */
  detail?: string;
  /** What it is about to do, for the player, after "Russia is about to". Missing when it stays private. */
  words?: string;
  /** Takes no action point. */
  free?: boolean;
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
  /** Powers that attacked it in the last two turns, or did it a harm it has not got over. */
  grudges: FactionId[];
  /** Everyone it treats as an enemy. Looked at afresh before every order. */
  enemies: FactionId[];
  /** Rivals plan a turn further ahead on the hardest level. */
  looksAhead: boolean;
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

const findEnemies = (state: GameState, mood: Mood): FactionId[] =>
  (Object.keys(state.factions) as FactionId[]).filter(other => isHostileTo(state, mood, other));

const isEnemy = (mood: Mood, other: FactionId): boolean => mood.enemies.includes(other);

const isHostileTo = (state: GameState, mood: Mood, other: FactionId): boolean => {
  if (other !== mood.me && !hasTreaty(state, mood.me, other) && other === grudgeTarget(state.rivalMinds?.[mood.me])) return true;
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
    if (evt.kind !== 'zone_action' && evt.kind !== 'policy' && evt.kind !== 'build' && evt.kind !== 'space') continue;
    const key = evt.kind === 'build' ? 'build' : evt.kind === 'space' ? `space_${evt.data.act}` : evt.data.actionId;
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
  return Math.min(PLOTTING.most, PLOTTING.base + PLOTTING.perZone * Math.max(0, gained - PLOTTING.tolerated)
    + PLOTTING.perLandmark * ownZones(state, player).filter(z => landmarkStake(state, z.id) > 0).length);
};

const grudgesOf = (state: GameState, me: FactionId): FactionId[] => [...new Set([
  ...recentAttackers(state, me),
  ...(Object.keys(state.factions) as FactionId[]).filter(f => f !== me && worstSlight(state, me, f) >= 2),
])];

/** How it feels about war and what it puts first. Settled once per turn, together with its intent. */
const rollTemper = (state: GameState, me: FactionId): Temper => {
  const profile = AI_PROFILES[me];
  const nerve = (profile.riskTolerance + profile.priorities.military) / 200;
  const roll = random(state);
  const attacked = recentAttackers(state, me).length > 0;
  const urge = state.turn >= FIRST_WAR_TURN ? (nerve * WARLIKE + (attacked ? 0.15 : 0)) * agendaWarlike(state, me) : 0;
  // A homeland lost to the player is what it plans for first.
  const revenge = worstSlight(state, me, state.playerFaction) >= 3 ? 1.6 : 1;
  return {
    turn: state.turn,
    focus: pickFocus(state, profile),
    belligerent: roll < urge,
    plotting: roll < urge * plottingFactor(state) * revenge * planningOf(state).boldness,
  };
};

const readMood = (state: GameState, me: FactionId, temper: Temper): Mood => ({
  me,
  enemies: [],
  profile: AI_PROFILES[me],
  grudges: grudgesOf(state, me),
  looksAhead: planningOf(state).looksAhead,
  claims: 0,
  attacks: 0,
  focus: temper.focus as Focus,
  belligerent: temper.belligerent,
  plotting: temper.plotting,
});

/** Enemy units able to reach a zone, a measure of how exposed it is. */
const threatTo = (state: GameState, mood: Mood, zoneId: string): number =>
  state.militaryUnits.filter(u =>
    u.status !== 'destroyed' && isEnemy(mood, u.owner) && zoneDistance(u.location, zoneId) <= 1).length;

/** Names as they stand inside a sentence the player reads. */
const nameFor = (state: GameState, faction: FactionId): string =>
  faction === state.playerFaction ? 'you' : faction === 'usa' || faction === 'eu' ? `the ${state.factions[faction].shortName}` : state.factions[faction].shortName;
const ownerFor = (state: GameState, faction: FactionId): string =>
  faction === state.playerFaction ? 'your' : `${nameFor(state, faction)}'s`;

/** What a contested objective here is worth, on the scale of an idea. */
const prizeIn = (state: GameState, me: FactionId, zoneId: string): number => objectiveValue(state, me, zoneId) * 0.22;
/** In a contested zone a move is about the prize and not about the zone. */
const kindIn = (state: GameState, me: FactionId, zoneId: string, kind: IntentKind): IntentKind =>
  openFlashpoints(state).some(f => f.zoneId === zoneId) && objectiveValue(state, me, zoneId) > 0 ? 'contest' : kind;

// ---------------------------------------------------------------- where ideas come from

const ZONE_KINDS: Record<ZoneActionId, IntentKind> = {
  claim: 'expand', explore: 'invest', extract: 'consolidate', toll: 'consolidate', fortify: 'fortify', negotiate: 'court',
  invest: 'invest', pressure: 'pressure', patrol: 'pressure', intel: 'consolidate', landmark: 'invest',
};

/** Orders that count towards winning a contested zone. */
const PRESENCE: readonly ZoneActionId[] = ['claim', 'fortify', 'patrol', 'invest'];

const zoneWords = (state: GameState, me: FactionId, action: ZoneActionId, zone: MapZone): string => {
  const owner = zone.controller ? nameFor(state, zone.controller) : '';
  switch (action) {
    case 'claim': return `claim ${zone.name}`;
    case 'explore': return `survey ${zone.name}`;
    case 'extract': return `extract oil and gas from ${zone.name}`;
    case 'toll': return `collect tolls at ${zone.name}`;
    case 'fortify': return `reinforce the garrison of ${zone.name}`;
    case 'negotiate': return `open talks with ${owner} over ${zone.name}`;
    case 'invest': return `start a joint venture in ${zone.name}`;
    case 'pressure': return `put pressure on ${owner} over ${zone.name}`;
    case 'patrol': return `send patrol ships through ${zone.name}`;
    case 'intel': return '';
    case 'landmark': return `build the ${nextLandmark(state, me).name} in ${zone.name}`;
  }
};

/** How much a bad memory, or a rival that leads, adds to an unfriendly order against this power. */
const spite = (state: GameState, mood: Mood, target: FactionId): number =>
  grievance(state, mood.me, target) + (mood.looksAhead && leaderOf(state) === target ? 5 : 0);

/** Empty zones go to whoever asks first, so in the first turns everybody would rather plant a flag than write a speech. */
export const FLAGS = { untilTurn: 3, score: 20 };

/** Building something large and useless: only with money to spare, and the more of it there is, the better the drawings look. */
const VANITY = { base: 19, perEconomy: 0.12, kept: 30 } as const;

/** What the points of a landmark add to the wish for the zone it stands in, for each kind of order. */
const TROPHY = { war: 1.3, campaign: 1.3, answer: 0.5 } as const;

const zoneIdeas = (state: GameState, mood: Mood): Idea[] => {
  const { me, profile } = mood;
  const w = profile.priorities;
  const res = state.factions[me].resources;
  const need = moneyNeed(res.economicOutput);

  const scoreOf = (action: ZoneActionId, zone: MapZone): [number, Focus] => {
    const owner = zone.controller;
    switch (action) {
      case 'claim':
        return [(w.territorial * (18 + zoneValue(zone))) / 100 + (state.turn <= FLAGS.untilTurn ? FLAGS.score : 0)
          + (profile.expansionTargets.includes(zone.id) ? 8 : 0) - mood.claims * 25 + prizeIn(state, me, zone.id)
          // One zone opens the way to the next.
          + (mood.looksAhead ? 0.25 * Math.max(0, ...neighborsOf(zone.id)
            .filter(id => state.zones[id].controller === null).map(id => zoneValue(state.zones[id]))) : 0), 'territorial'];
      case 'extract':
        return [zoneYield(state, me, 'extract', zone.id).amount * (w.economic / 100) * need * 1.6, 'economic'];
      case 'toll':
        return [zoneYield(state, me, 'toll', zone.id).amount * (w.economic / 100) * need * 1.7, 'economic'];
      case 'explore':
        return [w.economic * 0.09, 'economic'];
      case 'fortify': {
        const danger = Math.min(3, threatTo(state, mood, zone.id));
        const garrison = garrisonOf(zone, me);
        // Looking ahead means seeing who could be here a turn later.
        const later = mood.looksAhead && state.militaryUnits.some(u =>
          u.owner === state.playerFaction && u.type === 'ground_forces' && u.status !== 'destroyed' && areWithin(u.location, zone.id, 2)) ? 6 : 0;
        return [(danger * 8 + Math.max(0, 12 - garrison) + later) * (0.4 + w.military / 150) * (1 - garrison / 30)
          + prizeIn(state, me, zone.id) * 0.5, 'military'];
      }
      case 'negotiate':
        return [w.diplomatic * 0.12 + Math.max(0, heatWith(state, me, owner!) + 1) * 8 - grievance(state, me, owner!) * 0.4, 'diplomatic'];
      case 'invest':
        // The price rises with every venture already running.
        return [res.economicOutput > 50 + zoneActionCost(state, me, 'invest').eo!
          ? w.economic * 0.24 * (RULES.zoneActionCosts.invest.eo / zoneActionCost(state, me, 'invest').eo!) * Math.max(0.5, need) + prizeIn(state, me, zone.id) * 0.5 : 0, 'economic'];
      case 'pressure':
        return [isEnemy(mood, owner!) && res.influencePoints > 50
          ? profile.riskTolerance * 0.17 + spite(state, mood, owner!) : 0, 'diplomatic'];
      case 'patrol':
        return [isEnemy(mood, owner!) ? w.military * 0.12 + Math.max(0, 45 - res.legitimacy) * 0.25
          + spite(state, mood, owner!) + prizeIn(state, me, zone.id) * 0.7 : 0, 'military'];
      case 'intel':
        return [2, 'military'];
      case 'landmark': {
        // One place is enough to think about, and the one it has told the world about is where it stays.
        const sites = landmarkSites(state, me);
        const shown = state.rivalMinds?.[me]?.intent;
        const site = shown?.move?.startsWith('landmark|') && sites.includes(shown.zoneId!) ? shown.zoneId : sites[0];
        const left = res.economicOutput - zoneActionCost(state, me, 'landmark').eo!;
        return [zone.id === site && left >= VANITY.kept && MAJORS.includes(me) ? VANITY.base + left * VANITY.perEconomy : 0, 'economic'];
      }
    }
  };

  return Object.keys(state.zones).flatMap(zoneId =>
    relevantZoneActions(state, me, zoneId)
      .filter(action => checkZoneAction(state, me, action, zoneId).ok)
      .map((action): Idea => {
        const zone = state.zones[zoneId];
        const [score, focus] = scoreOf(action, zone);
        return {
          key: action, score, focus, zoneId,
          kind: PRESENCE.includes(action) ? kindIn(state, me, zoneId, ZONE_KINDS[action]) : ZONE_KINDS[action],
          ...(zone.controller && zone.controller !== me ? { target: zone.controller } : {}),
          ...(action === 'intel' ? {} : { words: zoneWords(state, me, action, zone) }),
          run: () => {
            if (action === 'claim') mood.claims++;
            performZoneAction(state, me, action, zoneId);
          },
        };
      }));
};

const POLICY_KINDS: Record<string, IntentKind> = {
  propose_treaty: 'court', arctic_council_motion: 'court', diplomatic_protest: 'pressure', naval_patrol: 'pressure',
  military_exercise: 'pressure', show_of_force: 'pressure', influence_campaign: 'pressure', resource_extraction: 'invest',
  shipping_investment: 'invest', icebreaker_construction: 'invest', base_expansion: 'fortify', intelligence_gathering: 'pressure',
  carrier_group: 'pressure', ice_convoy: 'fortify', silk_loan: 'invest', green_standard: 'pressure',
};

/**
 * What makes a power give the one order that only it has. The order rests for some turns after each use, so a rival waits until it
 * helps instead of giving it whenever it can.
 */
const OWN_ORDER = {
  /** USA: worth it with a contest or a target in sight, and units that can use the reach. */
  carrier: { contest: 15, war: 12, perUnit: 2, mostUnits: 4 },
  /** Russia: counts the support that campaigns against it have gathered. */
  convoy: { perSupport: 0.22, from: 60 },
  /** China: economy it does not need, influence it lacks, and a campaign that waits for money. */
  loan: { economyFrom: 150, influenceBelow: 90, base: 9, perEconomy: 0.06, perInfluence: 0.12, campaign: 6 },
  /** EU: for each zone that the strongest rival holds more than the EU. */
  standard: { base: 32, perZone: 3.2, leader: 6 },
} as const;

const policyWords = (state: GameState, id: string, target: FactionId | undefined, zone: MapZone | undefined): string => {
  const them = target ? nameFor(state, target) : '';
  switch (id) {
    case 'propose_treaty': return `offer ${them} a treaty`;
    case 'arctic_council_motion': return `take ${them} to the Arctic Council`;
    case 'diplomatic_protest': return `protest against ${them}`;
    case 'naval_patrol': return `shadow ${target ? ownerFor(state, target) : ''} fleet`;
    case 'military_exercise': return `hold an exercise aimed at ${them}`;
    case 'show_of_force': return `make a show of force against ${them}`;
    case 'resource_extraction': return `develop the fields in ${zone?.name}`;
    case 'shipping_investment': return 'build new ports';
    case 'icebreaker_construction': return 'order new icebreakers';
    case 'carrier_group': return 'send out a carrier group';
    case 'ice_convoy': return 'send an ice convoy to its troubled zones';
    case 'silk_loan': return 'hand out cheap loans along the coast';
    case 'green_standard': return 'set a green standard for everyone';
    default: return `expand its base in ${zone?.name}`;
  }
};

/** What new icebreakers are worth more to a power that finds a wanted zone, or a toll of its own, under ice it cannot break. */
const FROZEN_OUT = 9;

/** Winter is the test: whoever waits for it to order ships gets them in summer. */
const frozenOut = (state: GameState, { me, profile }: Mood): boolean =>
  Object.values(state.zones).some(zone => isLockedFor(state, me, zone.id, 'winter')
    && (zone.controller === me ? zone.type === 'chokepoint' : zone.controller === null && profile.expansionTargets.includes(zone.id)));

/** An armed icebreaker worth its fuel: what holding a channel open scores, and what building the ship for it adds. */
const CHANNEL = { hold: 34, perValue: 0.4, build: 26, onTheWay: 0.7 } as const;

const armedIn = (state: GameState, me: FactionId, zoneId: string): MilitaryUnitState | undefined =>
  unitsAt(state, zoneId, me).find(u => u.type === 'icebreaker_combat');

/** Frozen shut for this power's own icebreakers, now or in the coming winter, whether an armed one stands there or not. */
const freezesOut = (state: GameState, me: FactionId, zoneId: string): boolean =>
  (['winter', state.season] as const).some(season => breakersNeeded(state, zoneId, season) > icebreakersOf(state, me));

/**
 * Zones that a rival wants and its icebreakers cannot keep open: a toll of its own, or free ground it has had its eye on.
 * The best first. One armed icebreaker on the spot opens each of them.
 */
export const frozenWishes = (state: GameState, me: FactionId): string[] =>
  Object.values(state.zones)
    .filter(z => (z.controller === me ? z.type === 'chokepoint' : z.controller === null && AI_PROFILES[me].expansionTargets.includes(z.id))
      && freezesOut(state, me, z.id))
    .sort((a, b) => zoneValue(b) - zoneValue(a) || a.id.localeCompare(b.id)).map(z => z.id);

const policyIdeas = (state: GameState, mood: Mood): Idea[] => {
  const { me, profile } = mood;
  const w = profile.priorities;
  const res = state.factions[me].resources;
  const homes = ownZones(state, me);
  const everyone = [...MAJORS, ...MINORS].filter(f => f !== me);

  const scoreOf = (id: string, target: FactionId | undefined, zone: MapZone | undefined): [number, Focus] => {
    const heat = target ? heatWith(state, me, target) : 0;
    const enemy = target ? isEnemy(mood, target) : false;
    switch (id) {
      case 'propose_treaty': {
        const odds = treatyOdds(state, me, target!).chance / 100;
        if ((enemy && profile.personality === 'aggressive' && !seeksPeace(state, me)) || worstSlight(state, me, target!) >= 2
          || crownsAnother(state, target!)) return [0, 'diplomatic'];
        return [w.diplomatic * odds * (0.3 + Math.max(0, heat + 1) * 0.08) + (owesFavour(state, me, target!) ? 8 : 0), 'diplomatic'];
      }
      case 'arctic_council_motion':
        return [(w.diplomatic / 100) * ((90 - res.legitimacy) * 0.3 + Math.max(0, heat) * 12)
          - grievance(state, me, target!) * 0.3, 'diplomatic'];
      case 'diplomatic_protest':
        return [enemy ? 4 + (100 - profile.riskTolerance) * 0.08 + Math.max(0, 45 - res.legitimacy) * 0.15
          + spite(state, mood, target!) : 0, 'diplomatic'];
      case 'resource_extraction':
        return [res.economicOutput > 80 && res.legitimacy > 30 ? w.economic * 0.22 + (zone ? (20 - zone.resources.oil - zone.resources.gas) * 0.2 : 0) : 0, 'economic'];
      case 'shipping_investment':
        return [res.economicOutput > 60 ? w.economic * 0.28 * moneyNeed(res.economicOutput) : 0, 'economic'];
      case 'icebreaker_construction':
        return [res.economicOutput > 110 && (res.icebreakerCapacity < 10 || frozenOut(state, mood)) ? w.economic * 0.18 + (frozenOut(state, mood) ? FROZEN_OUT : 0) : 0, 'economic'];
      case 'naval_patrol':
        return [enemy && res.militaryReadiness < 90 ? w.military * 0.12 : 0, 'military'];
      case 'military_exercise':
        return [enemy && res.militaryReadiness < 85 ? w.military * 0.17 : 0, 'military'];
      case 'base_expansion':
        return [res.economicOutput > 110 && zone ? (w.military / 100) * (8 + Math.min(3, threatTo(state, mood, zone.id)) * 4) * (1 - garrisonOf(zone, me) / 30) : 0, 'military'];
      case 'show_of_force':
        return [enemy && res.legitimacy > 35 ? (w.military + profile.riskTolerance - 80) * 0.2
          + spite(state, mood, target!) * 0.6 : 0, 'military'];
      case 'intelligence_gathering':
        return [enemy ? 4 : 0, 'military'];
      case 'influence_campaign':
        return [enemy && res.influencePoints > 70 ? profile.riskTolerance * 0.2 : 0, 'diplomatic'];
      case 'carrier_group': {
        const { contest, war, perUnit, mostUnits } = OWN_ORDER.carrier;
        const reason = (openFlashpoints(state).some(f => objectiveValue(state, me, f.zoneId) > 0) ? contest : 0) + (mood.belligerent ? war : 0);
        const units = unitsOf(state, me).filter(u => !u.acted && !['ground_forces', 'missile_battery'].includes(u.type)).length;
        return [reason > 0 && units > 0 ? reason + Math.min(mostUnits, units) * perUnit : 0, 'military'];
      }
      case 'ice_convoy': {
        const support = campaignsAgainst(state, me).reduce((sum, c) => sum + c.support, 0);
        return [support >= OWN_ORDER.convoy.from ? support * OWN_ORDER.convoy.perSupport : 0, 'military'];
      }
      case 'silk_loan': {
        const { economyFrom, influenceBelow, base, perEconomy, perInfluence, campaign } = OWN_ORDER.loan;
        if (res.economicOutput < economyFrom || res.influencePoints >= influenceBelow) return [0, 'economic'];
        return [base + (res.economicOutput - economyFrom) * perEconomy + (influenceBelow - res.influencePoints) * perInfluence
          + (openCampaigns(state).some(c => c.by === me) ? campaign : 0), 'economic'];
      }
      case 'green_standard': {
        const { base, perZone, leader } = OWN_ORDER.standard;
        const most = Math.max(...MAJORS.filter(f => f !== me).map(f => ownZones(state, f).length));
        const ahead = most - homes.length;
        return [ahead > 0 ? base + ahead * perZone + (leaderOf(state) !== me ? leader : 0) : 0, 'diplomatic'];
      }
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
        const covert = action.category === 'covert';
        return {
          key: action.id, score, focus, kind: POLICY_KINDS[action.id] ?? 'consolidate',
          ...(target ? { target } : {}), ...(zone ? { zoneId: zone.id } : {}),
          ...(covert ? {} : { words: policyWords(state, action.id, target, zone) }),
          run: () => {
            if (action.id === 'propose_treaty' && target === state.playerFaction && askPlayer(state, me)) return;
            performPolicy(state, me, action.id, target, zone?.id);
          },
        };
      }));
  });
};

/**
 * What another unit adds for everyone who is not the strongest while that power closes in on Military Supremacy: nobody watches a rival win
 * by counting its tanks. Counts from a little above the line, so that the last turn is not the first anybody hears of it.
 */
const ARMS_RACE = { above: 0.12, fromTurn: 6, score: 24 } as const;

const armsRace = (state: GameState, me: FactionId): number => {
  if (state.turn < ARMS_RACE.fromTurn || !MAJORS.includes(me)) return 0;
  const force = (f: FactionId): number => unitsOf(state, f).reduce((sum, u) => sum + u.strength, 0);
  const [first, second] = MAJORS.map(f => ({ f, force: force(f) })).sort((a, b) => b.force - a.force);
  // The second strongest is the one that keeps the first from its goal, and the only one that can do it cheaply.
  return first.f !== me && second.f === me && second.force < first.force * (needOf(state, first.f).militaryRivalShare + ARMS_RACE.above) ? ARMS_RACE.score : 0;
};

/** A treaty counts for both sides, so nobody walks up to a rival to hand it the last one for a Grand Alliance. */
const crownsAnother = (state: GameState, target: FactionId): boolean =>
  MAJORS.includes(target) && newTreaties(state, target) >= needOf(state, target).diplomaticTreaties - 1;

/** The own zone where a new unit does most good: exposed first, then closest to a rival. */
const bestBase = (state: GameState, mood: Mood): string | null => {
  const front = (zone: MapZone): number =>
    threatTo(state, mood, zone.id) * 3
    + neighborsOf(zone.id).filter(id => {
      const owner = state.zones[id].controller;
      return owner !== null && isEnemy(mood, owner);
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
  const race = armsRace(state, me);
  const unopened = frozenWishes(state, me).filter(id => !armedIn(state, me, id));
  // A ship already under way counts: one channel, one ship.
  const lacksBreaker = unopened.length > 0
    && !mine.some(u => u.type === 'icebreaker_combat' && !frozenWishes(state, me).includes(u.location));
  const dockFor = (type: UnitType): string => (type !== 'icebreaker_combat' || !lacksBreaker ? base
    : ownZones(state, me).filter(z => !blockadeAt(state, z.id))
      .sort((a, b) => zoneDistance(a.id, unopened[0]) - zoneDistance(b.id, unopened[0]) || a.id.localeCompare(b.id))[0]?.id ?? base);
  const possible = UNIT_TYPES.map(type => ({ type, base: dockFor(type) }))
    .map(row => ({ ...row, check: checkBuild(state, me, row.type, row.base) })).filter(({ check }) => check.ok);
  return possible.map(({ type, base, check }): Idea => {
    const channel = type === 'icebreaker_combat' && lacksBreaker ? CHANNEL.build : 0;
    const spec = UNIT_SPECS[type];
    const liking = profile.arsenal.indexOf(type);
    const owned = mine.filter(u => u.type === type).length;
    const spare = economicOutput - (check.cost.eo ?? 0);
    const score = gap <= 0 && race === 0 && channel === 0 ? 0
      : 12 + race + channel + Math.max(0, Math.min(4, gap)) * 3
        + (liking >= 0 ? 8 - liking * 2 : -4)
        - owned * 3
        + (type === 'ground_forces' && owned === 0 ? 10 : 0)
        - (spare < 30 ? 8 : 0);
    return {
      key: 'build', score: score && score + prizeIn(state, me, base) * 0.3, focus: 'military', kind: 'build', zoneId: base, detail: type,
      words: `build ${/^[AEIOU]/.test(spec.name) ? 'an' : 'a'} ${spec.name} in ${state.zones[base].name}`.replace('a Ground Forces', 'Ground Forces'),
      run: () => performBuild(state, me, type, base),
    };
  });
};

const warWords = (state: GameState, operation: OperationType, target: FactionId, zone: MapZone, units: number): string => {
  const force = units === 1 ? 'one unit' : `about ${units} units`;
  switch (operation) {
    case 'invasion': return `invade ${zone.name} with ${force}`;
    case 'strike': return `strike ${ownerFor(state, target)} forces in ${zone.name} with ${force}`;
    case 'blockade': return `blockade ${zone.name} with ${force}`;
    default: return `drive ${ownerFor(state, target)} forces out of ${zone.name} with ${force}`;
  }
};

/** The board as this rival will find it when its next turn comes: rested units and all its action points. For attacks that are only announced now. */
const nextTime = (state: GameState, me: FactionId): GameState => ({
  ...state,
  actionPoints: { ...state.actionPoints, [me]: RULES.actionPoints },
  militaryUnits: state.militaryUnits.map(u => (u.owner === me && u.acted ? { ...u, acted: false } : u)),
});

const warIdeas = (state: GameState, mood: Mood): Idea[] => {
  const { me, profile } = mood;
  if (!mood.plotting) return [];
  const legitimacy = state.factions[me].resources.legitimacy;
  const aggression = (profile.priorities.military + profile.riskTolerance) / 200;
  const lowestOdds = oddsWanted(profile);
  const operations: OperationType[] = ['invasion', 'strike', 'blockade', 'intercept'];
  const later = nextTime(state, me);

  return Object.keys(state.zones).flatMap(zoneId => {
    const zone = state.zones[zoneId];
    const target = targetsIn(state, me, zoneId).find(f => isEnemy(mood, f));
    if (!target) return [];
    return operations.flatMap((operation): Idea[] => {
      // Small powers defend; they only march to win back what was theirs.
      if (operation === 'invasion' && MINORS.includes(me) && ZONES[zoneId].controller !== me) return [];
      // The player is warned a turn ahead, so an invasion of their zone starts as a plan.
      const warned = operation === 'invasion' && zone.controller === state.playerFaction;
      if (warned ? !mayPlan(state, me, zoneId) || isBoughtOff(state, me) : !mood.belligerent) return [];
      // A zone about to vote may have left the player before the troops have packed.
      if (warned && campaignsIn(state, zoneId).some(c => earliestVote(state, c) <= state.turn)) return [];
      // Nobody can warn the owner of a zone that has none, so the player's units there may be struck but not overrun.
      if (operation === 'invasion' && !warned && target === state.playerFaction) return [];
      // Hunting ships in someone else's waters is for open crises; at home it is always fair.
      const atHome = zone.controller === me || blockadeAt(state, zoneId)?.target === me;
      if (operation === 'intercept' && !atHome && heatWith(state, me, target) < 1) return [];
      const board = warned ? later : state;
      const unitIds = suggestForce(board, me, operation, zoneId, target, lowestOdds + 6);
      if (unitIds.length === 0) return [];
      const order: OperationOrder = { operation, unitIds, zoneId, target };
      const preview = checkOperation(board, me, order);
      if (!preview.ok || preview.odds < lowestOdds - (warned ? RULES.threats.nerve : 0)) return [];
      if (legitimacy - (preview.cost.legitimacy ?? 0) < legitimacyReserve(profile)) return [];
      const worth = {
        invasion: 30 + zoneValue(zone) * (profile.priorities.territorial / 100),
        // A strike also wears down the reserves of a homeland, which opens the way for an invasion.
        strike: 10 + unitsAt(state, zoneId, target).length * 5 + garrisonOf(zone, target) * 0.4 + (homeDefence(state, zoneId)?.reserves ?? 0) * 0.2,
        blockade: 3 + blockadeDrain(zone) * 0.8,
        intercept: 4 + unitsAt(state, zoneId, target).length * 2
          + (atHome ? 7 : 0) + (blockadeAt(state, zoneId)?.target === me ? 20 : 0),
      }[operation as 'invasion' | 'strike' | 'blockade' | 'intercept'];
      const score = worth * (0.2 + aggression)
        + (preview.odds - lowestOdds) * 0.3
        + heatWith(state, me, target) * 7
        + (mood.grudges.includes(target) ? 10 : 0)
        + spite(state, mood, target)
        + (wantsBack(state, me, zoneId) ? 10 : 0)
        + prizeIn(state, me, zoneId)
        + landmarkStake(state, zoneId) * TROPHY.war
        // Diplomats rather let the other side fire first.
        - (profile.personality === 'diplomatic' && !mood.grudges.includes(target) ? 10 : 0)
        - mood.attacks * 14;
      return [{
        key: `war_${operation}`, score, focus: 'military', zoneId, target,
        kind: kindIn(state, me, zoneId, 'strike'),
        // An attack on the player is announced in its own way. Until then it stays private.
        ...(warned ? {} : { words: warWords(state, operation, target, zone, unitIds.length) }),
        run: () => {
          mood.attacks++;
          // The point is paid when the attack comes. Planning it still takes up one of the rival's orders this turn.
          if (warned) threaten(state, me, zoneId, preview.odds);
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
      ideas.push({
        key: operation, score, focus: 'military', zoneId,
        // Not to be mixed up with a patrol of the coast guard, which needs no units.
        detail: operation,
        kind: operation === 'defense' ? 'fortify' : operation === 'patrol' ? 'contest' : 'consolidate',
        words: operation === 'defense' ? `dig in at ${state.zones[zoneId].name}`
          : operation === 'patrol' ? `patrol ${state.zones[zoneId].name} with ${units.length === 1 ? 'one unit' : `${units.length} units`}`
            : `bring damaged units home to ${state.zones[zoneId].name}`,
        run: () => performOperation(state, me, it),
      });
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

  // A contest is decided by who is there, and a patrol may enter anybody's waters.
  openFlashpoints(state).forEach(({ zoneId }) => {
    const there = unitsAt(state, zoneId, me).filter(u => !u.acted);
    const wing = idle.filter(u => u.location !== zoneId && !openFlashpoints(state).some(f => f.zoneId === u.location)
      && u.status !== 'damaged' && zoneDistance(u.location, zoneId) <= rangeFor(u, 'patrol'));
    if (there.length + wing.length > 0)
      order('patrol', [...there, ...wing].slice(0, 2), zoneId, prizeIn(state, me, zoneId) + 6 - unitsAt(state, zoneId, me).length * 2);
  });

  // A channel stays open only as long as somebody armed is sitting in it.
  const wishes = frozenWishes(state, me);
  const sitting = (u: MilitaryUnitState): boolean => u.type === 'icebreaker_combat' && wishes.includes(u.location)
    && armedIn(state, me, u.location)?.id === u.id;
  const free = idle.filter(u => u.type === 'icebreaker_combat' && u.status !== 'damaged' && !sitting(u));
  wishes.filter(id => !armedIn(state, me, id)).forEach(zoneId => {
    const [ship] = [...free].sort((a, b) => zoneDistance(a.location, zoneId) - zoneDistance(b.location, zoneId) || a.id.localeCompare(b.id));
    if (!ship) return;
    const stop = [zoneId, ...Object.keys(state.zones).filter(id => zoneDistance(id, zoneId) < zoneDistance(ship.location, zoneId))]
      .filter(id => id !== ship.location && checkMove(state, me, [ship.id], id).ok)
      .sort((a, b) => zoneDistance(a, zoneId) - zoneDistance(b, zoneId) || a.localeCompare(b))[0];
    if (!stop) return;
    ideas.push({
      key: 'move', score: (CHANNEL.hold + zoneValue(state.zones[zoneId]) * CHANNEL.perValue) * (stop === zoneId ? 1 : CHANNEL.onTheWay),
      focus: 'territorial', zoneId: stop, detail: `${ship.id}:channel`, kind: 'expand',
      words: stop === zoneId ? `send an Armed Icebreaker to hold a channel open in ${state.zones[zoneId].name}`
        : `send an Armed Icebreaker to ${state.zones[stop].name}, on its way to ${state.zones[zoneId].name}`,
      run: () => performMove(state, me, [ship.id], stop),
    });
  });

  // Reposition: be where a claim opens up, or next to a rival's zone.
  idle.filter(u => unitSpec(u).mobility > 0 && u.status !== 'damaged' && !sitting(u)).forEach(unit => {
    const usefulness = (zoneId: string): number => {
      const zone = state.zones[zoneId];
      const claim = zone.controller === null && !unitsAt(state, zoneId, me).length
        && !neighborsOf(zoneId).some(id => state.zones[id].controller === me)
        ? 8 + (profile.expansionTargets.includes(zoneId) ? 8 : 0) : 0;
      const prize = prizeIn(state, me, zoneId) * (unitsAt(state, zoneId, me).length > (unit.location === zoneId ? 1 : 0) ? 0.3 : 0.8);
      const front = unit.type === 'ground_forces' && neighborsOf(zoneId).some(id => {
        const owner = state.zones[id].controller;
        return owner !== null && isEnemy(mood, owner);
      }) ? (12 + (mood.plotting && neighborsOf(zoneId).some(id => state.zones[id].controller === state.playerFaction) ? GATHERING : 0)) * military : 0;
      return claim + front + prize;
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
      ideas.push({
        key: 'move', score: gain + 4, focus: 'territorial', zoneId, detail: unit.id, kind: kindIn(state, me, zoneId, 'expand'),
        words: `send ${/^[AEIOU]/.test(unitSpec(unit).name) ? 'an' : 'a'} ${unitSpec(unit).name} to ${state.zones[zoneId].name}`.replace('a Ground Forces', 'Ground Forces'),
        run: () => performMove(state, me, [unit.id], zoneId),
      });
    }
  });
  return ideas;
};

// ---------------------------------------------------------------- announced attacks

/** Why it would stay at home, in words for the player, and what kind of reason that is. */
interface SecondThought {
  fate: AttackFate;
  text: string;
}

/** Why the attack no longer makes sense for the rival, or null when it goes ahead. Rolls no dice. */
const secondThoughts = (state: GameState, me: FactionId, plan: AttackPlan, preview: ReturnType<typeof checkOperation>): SecondThought | null => {
  const profile = AI_PROFILES[me];
  const player = state.playerFaction;
  const name = state.factions[me].shortName;
  const zone = state.zones[plan.zoneId];
  const { firm, oddsSlack } = RULES.threats;
  if (hasTreaty(state, me, player) || heatBetween(state, me, player) <= plan.calmBelow - (plan.firm ? firm.calm : 0))
    return { fate: 'calm', text: `Relations have calmed enough for ${name} to send its forces home.` };
  if (banned(state, me, 'invasion')) return { fate: 'rule', text: `${name} may not attack in this match.` };
  if (isBlocked(state, zone.id)) return { fate: 'weather', text: `The weather over ${zone.name} makes an attack impossible.` };
  if (!preview.ok) return { fate: 'forces', text: `${name} no longer has the forces in place to attack ${zone.name}.` };
  // A weak hand was weak when it was announced. What counts is whether it has got worse.
  if (preview.odds < Math.min(oddsWanted(profile), plan.win ?? 100) - (plan.firm ? firm.oddsSlack : oddsSlack))
    return { fate: 'defended', text: `${zone.name} is defended too well now for ${name} to risk it.` };
  const { legitimacy } = state.factions[me].resources;
  // Backing down in public costs standing too, so half the usual reserve is enough.
  if (legitimacy - (preview.cost.legitimacy ?? 0) < legitimacyReserve(profile) / 2)
    return { fate: 'outcry', text: `${name} cannot afford the outcry an attack on ${zone.name} would bring.` };
  return null;
};

const weigh = (state: GameState, plan: AttackPlan): { order: OperationOrder; win: number; off: SecondThought | null } => {
  const player = state.playerFaction;
  const unitIds = suggestForce(state, plan.by, 'invasion', plan.zoneId, player, oddsWanted(AI_PROFILES[plan.by]) + 6);
  const order: OperationOrder = { operation: 'invasion', unitIds, zoneId: plan.zoneId, target: player };
  const preview = checkOperation(state, plan.by, order);
  return { order, win: preview.odds, off: secondThoughts(state, plan.by, plan, preview) };
};

/** An announced attack as it stands now: its odds of winning, and why it would stay at home if the turn ended here. Changes nothing. */
export const attackOutlook = (state: GameState, plan: AttackPlan): { win: number; off: SecondThought | null } => {
  const { win, off } = weigh(state, plan);
  return { win, off };
};

/** Carries out or drops what this rival announced last turn. Runs before it thinks of anything new. */
const settlePlan = (state: GameState, me: FactionId): void => {
  const plan = activePlans(state).find(p => p.by === me && p.turn === state.turn);
  if (!plan) return;
  closeUltimatum(state, plan);
  if (state.zones[plan.zoneId].controller !== state.playerFaction) {
    // Somebody else took the zone in the meantime, so there is nothing left to tell the player.
    plan.calledOff = true;
    countFate(state, 'overtaken');
    return;
  }
  const { order, off } = weigh(state, plan);
  // Whether it is a bluff was settled with the announcement. Older saves settle it here.
  const bluff = !off && !plan.firm && (plan.bluff ?? chance(state, RULES.threats.bluffChance));
  if (off) callOff(state, plan, off.text, off.fate);
  else if (bluff) callOff(state, plan, bluffText(state, plan), 'bluff');
  else {
    plan.done = true;
    performOperation(state, me, order);
    countFate(state, state.zones[plan.zoneId].controller === me ? 'won' : 'beaten');
  }
};

// ---------------------------------------------------------------- choosing

/** A stage that takes no action point needs less of a reason. It still has to be a good use of the money. */
const FREE_STAGE = 5;

const projectIdeas = (state: GameState, mood: Mood): Idea[] => {
  const { me, profile } = mood;
  const free = stageIsFree(state, me);
  return fundingIdeas(state, me).slice(0, 2).map(({ projectId, value }): Idea => ({
    key: 'grand_project', detail: projectId, kind: 'project', focus: 'economic', free,
    score: 6 + (free ? FREE_STAGE : 0) + value * (0.12 + profile.priorities.economic / 400),
    words: `pay for the next stage of the ${GRAND_PROJECTS.find(p => p.id === projectId)?.name ?? 'grand project'}`,
    run: () => { fundProject(state, me, projectId); },
  }));
};

/** Launches, jammers and free internet. What each is worth stands in space.ts, next to the prices. */
const orbitIdeas = (state: GameState, mood: Mood): Idea[] => spaceIdeas(state, mood.me, {
  enemies: mood.enemies, attack: planOf(state, mood.me)?.zoneId, diplomatic: mood.profile.priorities.diplomatic, leader: leaderOf(state),
}).map((idea): Idea => ({
  ...idea,
  focus: idea.key === 'space_launch' ? 'economic' : idea.key === 'space_jam' ? 'military' : 'diplomatic',
  kind: idea.key === 'space_launch' ? 'invest' : idea.key === 'space_jam' ? 'pressure' : 'court',
}));

/** How it weighs winning a zone over by a vote, and holding on to one of its own. */
const VOTES = {
  base: 26, value: 0.45, momentum: 0.22, lastStep: 14,
  /** Several campaigns at once stay unfinished, and two powers in one zone spoil it for each other. */
  spread: 6, crowded: 6,
  /** Pulling down whoever is first. */
  leader: 45, foresight: 1.3,
  /** Doors that stand open. */
  restless: 8,
  /** Nobody starts without the means for the second order. */
  reserve: 30, unprepared: 10,
  /** Economy paid in place of influence hurts, and hurts most when there is little of it. */
  perEconomy: 0.12,
  /** Economy it would rather keep for ports and projects. Dipping into it takes a very good reason. */
  kept: 120, dipping: 30,
  /** It also takes the last of the influence, which projects, claims and treaties could use. */
  lastInfluence: 25,
  /** A first order worries nobody much. A zone about to vote does. */
  answer: -36, answerValue: 0.3, answerSupport: 0.24, lastChance: 15,
};

const campaignIdeas = (state: GameState, mood: Mood): Idea[] => {
  const { me, profile } = mood;
  if (!MAJORS.includes(me)) return [];
  const w = profile.priorities;
  const drive = 0.5 + (w.territorial + w.diplomatic) / 300;
  const running = openCampaigns(state).filter(c => c.by === me);
  const { influencePoints, economicOutput } = state.factions[me].resources;
  const need = moneyNeed(economicOutput);
  const pain = ({ eo = 0 }: ActionCost): number =>
    (eo === 0 ? 0 : VOTES.lastInfluence + eo * VOTES.perEconomy * need + (economicOutput - eo < VOTES.kept ? VOTES.dipping : 0));
  const purse = influencePoints + Math.max(0, economicOutput - VOTES.kept) / SUPPORT.economyPerInfluence;
  // Nobody asks people for their trust with an army at their door, and the quarrel over it must not keep a doubtful attack alive.
  const marching = !!planOf(state, me);
  const attempts = campaignOptions(state, me).filter(o => o.check.ok && !(marching && o.against === state.playerFaction)).map((o): Idea => {
    const zone = state.zones[o.zoneId];
    const others = running.filter(c => c.zoneId !== o.zoneId).length;
    const ahead = campaignsIn(state, o.zoneId).some(c => c.by !== me && c.support > o.support);
    return {
      key: 'campaign', kind: 'campaign', focus: 'diplomatic', zoneId: o.zoneId, target: o.against,
      score: (VOTES.base + zoneValue(zone) * VOTES.value + landmarkStake(state, o.zoneId) * TROPHY.campaign) * drive + o.support * VOTES.momentum
        + (o.orders === 1 ? VOTES.lastStep : 0) + (wantsBack(state, me, o.zoneId) ? 6 : 0)
        + (leaderOf(state) === o.against ? VOTES.leader * (mood.looksAhead ? VOTES.foresight : 1) : 0) + (isRestless(state, o.zoneId) ? VOTES.restless : 0)
        - (o.support === 0 ? others * VOTES.spread + (purse < VOTES.reserve ? VOTES.unprepared : 0) : 0) - (ahead ? VOTES.crowded : 0)
        - pain(o.check.cost),
      words: `campaign for the support of ${zone.name}, held by ${nameFor(state, o.against)}`,
      run: () => runCampaign(state, me, o.zoneId),
    };
  });
  const threatened = [...new Set(campaignsAgainst(state, me).map(c => c.zoneId))];
  const answers = threatened.filter(zoneId => checkAnswer(state, me, zoneId).ok).map((zoneId): Idea => {
    const [first] = campaignsIn(state, zoneId);
    return {
      key: 'answer_campaign', kind: 'fortify', focus: 'diplomatic', zoneId, target: first.by,
      score: VOTES.answer + zoneValue(state.zones[zoneId]) * VOTES.answerValue + landmarkStake(state, zoneId) * TROPHY.answer + first.support * VOTES.answerSupport
        + (earliestVote(state, first) <= state.turn + 1 ? VOTES.lastChance : 0) - pain(answerCost(state, me, zoneId)),
      words: `answer ${ownerFor(state, first.by)} campaign in ${state.zones[zoneId].name}`,
      run: () => answerCampaigns(state, me, zoneId),
    };
  });
  return [...attempts, ...answers];
};

/** The id by which a match modifier or ladder rule knows this order. */
const ruleOf = (idea: Idea): string =>
  idea.key.startsWith('war_') ? idea.key.slice('war_'.length) : idea.key === 'build' ? idea.detail ?? 'build' : idea.key;

/** Everything it could do now, with its agendas weighed in. */
const ideasFor = (state: GameState, mood: Mood): Idea[] => {
  mood.enemies = findEnemies(state, mood);
  const lean = ambitionLeans(state, mood.me);
  return [
    ...zoneIdeas(state, mood), ...policyIdeas(state, mood), ...buildIdeas(state, mood),
    ...warIdeas(state, mood), ...unitIdeas(state, mood), ...projectIdeas(state, mood),
    ...campaignIdeas(state, mood), ...orbitIdeas(state, mood),
  ]
    .filter(idea => idea.score > 0 && !banned(state, mood.me, ruleOf(idea)))
    .map(idea => ({ ...idea, score: idea.score * agendaLean(state, mood.me, idea) * lean(idea) }));
};

const moveId = (idea: Idea): string => [idea.key, idea.zoneId ?? '', idea.target ?? '', idea.detail ?? ''].join('|');

/** The player will hear of it: it is aimed at them, it happens before their eyes, or the whole Arctic talks about it. */
const makesNews = (state: GameState, idea: Idea): boolean =>
  !!idea.words && (idea.target === state.playerFaction || idea.kind === 'project' || idea.key === 'claim' || idea.key === 'landmark'
    || idea.key === 'space_launch' || idea.key === 'campaign' || idea.key === 'answer_campaign' || idea.key === 'green_standard'
    || idea.key.startsWith('war_') || idea.key === 'propose_treaty'
    || (!!idea.zoneId && canSee(state, state.playerFaction, idea.zoneId)));

/** A great power wants to be seen acting: until it has been this turn, public deeds weigh this much more. */
const SHOWS_THE_FLAG = 9;

/** The best idea as this rival sees it, or null when nothing is worth an action point. */
const bestOf = (state: GameState, mood: Mood, ideas: Idea[], bonus: (idea: Idea) => number): Idea | null => {
  const { noise, slip } = planningOf(state);
  const done = habits(state, mood.me);
  const rated = ideas
    .map(idea => ({
      idea,
      score: idea.score * (idea.focus === mood.focus ? 1.35 : 1)
        - (done.get(idea.key) ?? 0) * REPEAT_PENALTY + random(state) * noise + bonus(idea),
    }))
    // Less luck in the scores must not mean fewer orders.
    .filter(({ score }) => score > GOOD_ENOUGH - (USUAL_NOISE - noise) / 2);
  if (rated.length === 0) return null;
  if (slip > 0 && chance(state, slip)) return rated[randomInt(state, 0, rated.length - 1)].idea;
  return rated.reduce((best, next) => (next.score > best.score ? next : best)).idea;
};

// ---------------------------------------------------------------- intents

/** Kinds that make a turn worth watching. A rival shows one of these as its next move when it has a good one. */
const MAIN_MOVES: Partial<Record<IntentKind, number>> = {
  expand: 10, contest: 12, strike: 10, project: 9, campaign: 8, court: 5, pressure: 4, build: 3, invest: 2,
};

/** Settles what this rival feels like and will try first when the coming turn ends. Changes nothing but the dice. */
export const planNextMove = (state: GameState, me: FactionId): { temper: Temper; intent?: Intent } => {
  const temper = rollTemper(state, me);
  const name = state.factions[me].shortName;
  const plan = planOf(state, me);
  if (plan) {
    const { zoneId, turn } = plan;
    return { temper, intent: {
      kind: 'strike', zoneId, target: state.playerFaction, turn,
      text: `${name} is massing next to ${state.zones[zoneId].name} and may attack it.`,
    } };
  }
  const taken = Object.values(state.rivalMinds ?? {}).flatMap(m =>
    (m?.intent?.turn === state.turn && m.intent.move?.startsWith('claim|') ? [m.intent.zoneId] : []));
  const mood = readMood(state, me, temper);
  const ideas = ideasFor(state, mood)
    // Two rivals after the same empty zone would make one of them look foolish.
    .filter(idea => idea.words && !(idea.key === 'claim' && taken.includes(idea.zoneId)));
  const best = bestOf(state, mood, ideas, idea => MAIN_MOVES[idea.kind] ?? 0);
  if (!best) return { temper };
  return { temper, intent: {
    kind: best.kind, turn: state.turn, move: moveId(best),
    ...(best.zoneId ? { zoneId: best.zoneId } : {}), ...(best.target ? { target: best.target } : {}),
    text: `${name} is about to ${best.words}.`,
  } };
};

/** What came between a rival and the move it had shown. The first true reason counts. */
const whyNot = (state: GameState, mood: Mood, intent: Intent, answered: boolean): ChangeOfMind => {
  const { me } = mood;
  const [key] = intent.move!.split('|');
  const zone = intent.zoneId ? state.zones[intent.zoneId] : undefined;
  const same = (words: string): ChangeOfMind => ({ exact: words, rough: words });
  if (zone && isBlocked(state, zone.id) && (key === 'claim' || key === 'move' || key.startsWith('war_')))
    return { exact: `Weather has closed ${zone.name}.`, rough: 'The weather has closed the way.' };
  // A strike is aimed at forces, whoever holds the zone they are in.
  if (zone?.controller && ![me, intent.target].includes(zone.controller) && ['claim', 'move', 'war_invasion', 'campaign'].includes(key)) {
    const you = zone.controller === state.playerFaction;
    const winner = you ? 'You' : state.factions[zone.controller].shortName;
    return key === 'claim'
      ? { exact: `${winner} got to ${zone.name} first.`, rough: 'Another power got there first.' }
      : { exact: `${winner} ${you ? 'hold' : 'holds'} ${zone.name} now.`, rough: 'Another power holds the place now.' };
  }
  if (zone && key.startsWith('war_') && zone.controller === me) return same('It already has what it wanted.');
  if (intent.target && zone && zone.controller === null) return { exact: `Nobody holds ${zone.name} any more.`, rough: 'The target has gone.' };
  if (key.startsWith('war_') && intent.target) {
    if (hasTreaty(state, me, intent.target) || !isHostileTo(state, mood, intent.target)) return same('Relations have improved since.');
    const force = suggestForce(state, me, key.slice('war_'.length) as OperationType, zone!.id, intent.target, oddsWanted(mood.profile));
    if (apOf(state, me) > 0 && force.length > 0 && state.factions[me].resources.legitimacy < 45) return same('It cannot afford the outcry now.');
    return same(force.length === 0 ? 'Its forces are no longer in place.' : 'The odds are no longer good enough.');
  }
  if (intent.target && ['negotiate', 'invest', 'pressure', 'patrol'].includes(key)) return same('Relations have changed since.');
  if (key === 'campaign') {
    if (zone?.controller === me) return same('It already has what it wanted.');
    if (zone?.controller && campaignOf(state, me, zone.id)?.heldTurn === state.turn) {
      const you = zone.controller === state.playerFaction;
      return { exact: `${you ? 'You' : state.factions[zone.controller].shortName} answered its campaign in ${zone.name}.`, rough: 'Somebody answered it first.' };
    }
    if (zone && state.turnedDown?.[`${me}:${zone.id}`] === state.turn)
      return { exact: `Its campaign in ${zone.name} is over.`, rough: 'Its campaign has come to nothing.' };
    if (zone?.controller && !campaignOf(state, me, zone.id) && !mayStart(state, me, zone.id))
      return same('It has caught up on points, and only a power that is behind can start to win a zone over.');
  }
  if (key === 'answer_campaign' && !campaignsIn(state, zone!.id).length) return same('The campaign was over before it could answer.');
  if (key === 'build' && zone && blockadeAt(state, zone.id)) return { exact: `${zone.name} is blockaded.`, rough: 'A blockade is in the way.' };
  if (answered) return same('It had to answer you first.');
  if (key === 'defense' || key === 'evacuation' || key === 'move') return same('Its units were needed elsewhere.');
  return same('It could no longer afford it, or saw no more use in it.');
};

// ---------------------------------------------------------------- the turn

/** Puts what the player just did ahead of everything else. The dice still decide between two good answers. */
const ANSWERS = 24;

const isAnswer = (state: GameState, idea: Idea, mood: Reaction['mood']): boolean => {
  const player = state.playerFaction;
  // The answer is given in public, so a secret campaign does not count.
  if (!idea.words && !idea.key.startsWith('war_')) return false;
  const aimed = idea.target === player;
  if (idea.key === 'answer_campaign') return mood === 'angry' && aimed;
  return mood === 'pleased' ? aimed && (idea.kind === 'court' || idea.kind === 'invest')
    : aimed && (idea.kind === 'pressure' || idea.kind === 'strike' || idea.kind === 'contest' || idea.kind === 'campaign');
};

type Notice = Reaction & { memory: Memory };

const runFaction = (state: GameState, me: FactionId, maxActions: number, notice?: Notice): void => {
  settlePlan(state, me);
  const mind = state.rivalMinds?.[me];
  const temper = mind?.temper?.turn === state.turn ? mind.temper : rollTemper(state, me);
  const mood = readMood(state, me, temper);
  let acts = 0;
  let seen = false;
  const ready = (): boolean => acts < maxActions && apOf(state, me) > 0;
  const give = (idea: Idea): void => {
    acts++;
    seen ||= makesNews(state, idea);
    idea.run();
  };

  if (notice) {
    announceReaction(state, notice);
    const best = ready() ? bestOf(state, mood, ideasFor(state, mood).filter(i => isAnswer(state, i, notice.mood)), () => ANSWERS) : null;
    if (best) give(best);
  }

  const intent = mind?.intent;
  if (intent?.move && intent.turn === state.turn) {
    const move = ready() ? ideasFor(state, mood).find(idea => moveId(idea) === intent.move) : undefined;
    if (move) give(move);
    else announceChange(state, me, intent, whyNot(state, mood, intent, !!notice && acts > 0));
  }

  for (;;) {
    const open = ready();
    // With its points spent, a power can still pay for a stage that takes none.
    if (!open && (maxActions !== Infinity || !stageIsFree(state, me))) return;
    const best = bestOf(state, mood, open ? ideasFor(state, mood) : projectIdeas(state, mood).filter(i => i.free), idea => (!seen && makesNews(state, idea) ? SHOWS_THE_FLAG : 0));
    if (!best) return;
    give(best);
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
  ensureMinds(state);
  const notices = takeNotice(state);
  shuffled(state, MAJORS).forEach(f => runFaction(state, f, Infinity, notices.find(n => n.by === f)));
  if (state.turn % 2 === 0) shuffled(state, MINORS).forEach(f => runFaction(state, f, 2));
  else MINORS.filter(f => f !== state.playerFaction).forEach(f => settlePlan(state, f));
};
