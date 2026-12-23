// Drama & Excitement System
// Crises, surprises, achievements, and narrative moments

import type { FactionId, GameState, MapZone, NuclearReadinessLevel, TensionLevel } from '../types/game';
import type { LeaderId } from '../components/PixelArt';
import type { IconName } from '../ui/Icon';
import { eventSeverity } from './difficulty';
import { chance, nextId, pick } from './rng';
import { RULES } from './rules';
import { offCooldown, startCooldown } from './history';
import { crisisOdds } from './modifiers';

// =====================
// CRISIS EVENTS
// =====================

export type CrisisType =
  | 'submarine_detected'      // Enemy sub near your waters
  | 'aircraft_intercept'      // Hostile aircraft approaching
  | 'diplomatic_incident'     // Embassy crisis, captured spy
  | 'resource_sabotage'       // Pipeline attack, mining incident
  | 'indigenous_blockade'     // Protesters blocking operations
  | 'allied_request'          // Ally needs urgent help
  | 'defector_intel'          // Enemy defector with secrets
  | 'nuclear_accident'        // Reactor leak, missile test
  | 'territorial_incursion'   // Enemy forces in your zone
  | 'cyber_attack'            // Infrastructure under attack
  | 'hostage_situation'       // Civilians detained
  | 'greenland_unrest'        // Independence movement erupts
  | 'boats_in_ice';           // A small rescue, for a first match

export interface CrisisEvent {
  id: string;
  type: CrisisType;
  title: string;
  description: string;
  instigator?: FactionId;
  targetZone?: string;
  urgency: 'immediate' | 'urgent' | 'developing';
  choices: CrisisChoice[];
  /** Turns in which it can be answered, the first one included. */
  turnsToRespond: number;
  /** What happens when nobody answers in time. A crisis without it must be answered at once. */
  timeout?: { text: string; consequences: CrisisChoice['consequences'] };
}

export interface CrisisChoice {
  id: string;
  label: string;
  description: string;
  consequences: {
    tensionChange?: { faction: FactionId; amount: number }[];
    legitimacyChange?: number;
    economicChange?: number;
    influenceChange?: number;
    militaryReadinessChange?: number;
    unitLoss?: string;       // Unit ID to lose
    zoneControlChange?: { zone: string; newController: FactionId };
    triggerCombat?: { zone: string; attacker: FactionId };
    achievementUnlock?: string;
    leaderReaction?: { leader: LeaderId; context: string };
  };
  successChance?: number;    // If < 100, can fail
  failureConsequences?: CrisisChoice['consequences'];
}

const zonesOf = (state: GameState): MapZone[] =>
  Object.values(state.zones).filter(z => z.controller === state.playerFaction);

type CrisisMaker = (state: GameState) => CrisisEvent;

/** Every crisis, with the condition that makes it make sense for this player. */
const CRISES: { id: string; make: CrisisMaker; when?: (state: GameState) => boolean }[] = [
  { id: 'submarine', make: s => createSubmarineDetectedCrisis(s), when: s => zonesOf(s).length > 0 },
  { id: 'aircraft', make: s => createAircraftInterceptCrisis(s) },
  { id: 'spy', make: s => createDiplomaticIncidentCrisis(s) },
  { id: 'incursion', make: s => createTerritorialIncursionCrisis(s), when: s => zonesOf(s).length > 0 },
  { id: 'defector', make: s => createDefectorIntelCrisis(s) },
  { id: 'greenland', make: s => createGreenlandUnrestCrisis(s) },
  { id: 'blockade', make: s => createIndigenousBlockadeCrisis(s), when: s => zonesOf(s).length > 0 },
  { id: 'cyber', make: s => createCyberAttackCrisis(s) },
  { id: 'sabotage', make: s => createResourceSabotageCrisis(s), when: s => zonesOf(s).some(z => z.resources.oil > 3) },
  { id: 'climate', make: s => createClimateEmergencyCrisis(s) },
  { id: 'ally', make: s => createAlliedRequestCrisis(s) },
];

/** The one crisis of a guided start: small stakes, three fair answers, and time to think. */
export const createBoatsInIceCrisis = (state: GameState): CrisisEvent => ({
  id: nextId(state, 'crisis_boats'),
  type: 'boats_in_ice',
  title: 'Fishing boats caught in the ice',
  description: 'The wind has turned and closed the ice around four trawlers. The crews are safe and have food for a week, but they would like to know who is coming.',
  urgency: 'developing',
  turnsToRespond: 2,
  timeout: {
    text: 'The wind turns again and frees the boats. The crews thank the wind.',
    consequences: { legitimacyChange: -4 },
  },
  choices: [
    {
      id: 'send_icebreaker',
      label: 'Send an icebreaker',
      description: 'It costs fuel and three days, and everybody watches the ship go out.',
      consequences: { economicChange: -15, legitimacyChange: 6 },
    },
    {
      id: 'ask_neighbours',
      label: 'Ask the neighbours for help',
      description: 'Norway has a tug close by. Asking is cheap, and being asked is pleasant.',
      consequences: { influenceChange: -8, tensionChange: [{ faction: 'norway', amount: -15 }], legitimacyChange: 2 },
    },
    {
      id: 'drop_supplies',
      label: 'Drop supplies and wait',
      description: 'A transport plane leaves blankets, coffee and a radio.',
      consequences: { economicChange: -5 },
    },
  ],
});

/** From turn 3, a set chance each turn. The same crisis does not come back within the cooldown. */
export const generateCrisis = (state: GameState): CrisisEvent | null => {
  // A guided match has its first, mild crisis at the end of turn 2. The real ones begin on turn 4.
  if (state.guided && state.turn === 2) return createBoatsInIceCrisis(state);
  if (state.turn < RULES.events.crisisFromTurn || !chance(state, crisisOdds(state, RULES.events.crisisChance))) return null;
  const pool = CRISES.filter(c => (!c.when || c.when(state)) && offCooldown(state, `crisis:${c.id}`));
  if (pool.length === 0) return null;
  const chosen = pick(state, pool);
  startCooldown(state, `crisis:${chosen.id}`);
  return chosen.make(state);
};

const createSubmarineDetectedCrisis = (state: GameState): CrisisEvent => {
  const enemyFaction: FactionId = state.playerFaction === 'russia' ? 'usa' : 'russia';
  const targetZone = pick(state, zonesOf(state)).id;

  return {
    id: nextId(state, 'crisis_sub'),
    type: 'submarine_detected',
    title: 'Submarine contact',
    description: `Sonar arrays have detected an unidentified submarine in ${state.zones[targetZone]?.name || 'your waters'}. Signature analysis suggests it's ${state.factions[enemyFaction].shortName}. The vessel is operating in stealth mode near sensitive installations.`,
    instigator: enemyFaction,
    targetZone,
    urgency: 'immediate',
    turnsToRespond: 1,
    choices: [
      {
        id: 'depth_charge',
        label: 'Depth Charge Warning',
        description: 'Drop warning depth charges to force it to surface or leave.',
        consequences: {
          tensionChange: [{ faction: enemyFaction, amount: 25 }],
          legitimacyChange: -5,
          leaderReaction: { leader: enemyFaction === 'russia' ? 'putin' : 'trump', context: 'threat' },
        },
        successChance: 80,
        failureConsequences: {
          tensionChange: [{ faction: enemyFaction, amount: 40 }],
          legitimacyChange: -15,
        },
      },
      {
        id: 'track_silently',
        label: 'Track Silently',
        description: 'Shadow the submarine to gather intelligence on their patrol patterns.',
        consequences: {
          influenceChange: 15,
          achievementUnlock: 'shadow_hunter',
        },
        successChance: 60,
        failureConsequences: {
          tensionChange: [{ faction: enemyFaction, amount: 15 }],
        },
      },
      {
        id: 'diplomatic_protest',
        label: 'Lodge Protest',
        description: 'File formal diplomatic complaint through back channels.',
        consequences: {
          tensionChange: [{ faction: enemyFaction, amount: 10 }],
          legitimacyChange: 5,
        },
      },
      {
        id: 'ignore',
        label: 'Do Nothing',
        description: 'Pretend you didn\'t detect it. Avoid escalation at the cost of credibility.',
        consequences: {
          legitimacyChange: -10,
          militaryReadinessChange: -5,
          tensionChange: [{ faction: enemyFaction, amount: -5 }], // They appreciate non-escalation
          influenceChange: -15, // Allies question your resolve
        },
      },
    ],
  };
};

const createAircraftInterceptCrisis = (state: GameState): CrisisEvent => {
  const enemyFaction: FactionId = state.playerFaction === 'russia' ? 'usa' : 'russia';

  return {
    id: nextId(state, 'crisis_aircraft'),
    type: 'aircraft_intercept',
    title: 'Aircraft approaching',
    description: `Two ${state.factions[enemyFaction].shortName} military aircraft are approaching your airspace at high speed. They have not responded to radio contact. You have minutes to decide.`,
    instigator: enemyFaction,
    urgency: 'immediate',
    turnsToRespond: 1,
    choices: [
      {
        id: 'scramble_intercept',
        label: 'Scramble Fighters',
        description: 'Launch interceptors to escort them out.',
        consequences: {
          tensionChange: [{ faction: enemyFaction, amount: 20 }],
          economicChange: -10,
        },
      },
      {
        id: 'weapons_lock',
        label: 'Lock Weapons',
        description: 'Paint them with targeting radar. A serious warning.',
        consequences: {
          tensionChange: [{ faction: enemyFaction, amount: 35 }],
          leaderReaction: { leader: enemyFaction === 'russia' ? 'putin' : 'trump', context: 'threat' },
        },
        successChance: 90,
        failureConsequences: {
          tensionChange: [{ faction: enemyFaction, amount: 60 }],
          triggerCombat: { zone: 'high_arctic_east', attacker: enemyFaction },
        },
      },
      {
        id: 'observe_only',
        label: 'Monitor Only',
        description: 'Track their flight path and report through channels.',
        consequences: {
          tensionChange: [{ faction: enemyFaction, amount: 5 }],
          militaryReadinessChange: -5, // Seen as passive
          influenceChange: 10, // Gathering intel
        },
      },
    ],
  };
};

const createDiplomaticIncidentCrisis = (state: GameState): CrisisEvent => {
  const enemyFaction: FactionId = state.playerFaction === 'china' ? 'usa' : 'china';

  return {
    id: nextId(state, 'crisis_diplo'),
    type: 'diplomatic_incident',
    title: 'Spy captured',
    description: `${state.factions[enemyFaction].shortName} intelligence services have detained one of your operatives in their Arctic research station. They're threatening prosecution for espionage.`,
    instigator: enemyFaction,
    urgency: 'urgent',
    turnsToRespond: 2,
    timeout: {
      text: 'The trial goes ahead without you, and your operative talks.',
      consequences: { legitimacyChange: -20, influenceChange: -25, tensionChange: [{ faction: enemyFaction, amount: 15 }] },
    },
    choices: [
      {
        id: 'deny_everything',
        label: 'Deny All Knowledge',
        description: '"This person has no connection to our government."',
        consequences: {
          legitimacyChange: -15,
          tensionChange: [{ faction: enemyFaction, amount: 10 }],
        },
      },
      {
        id: 'negotiate_release',
        label: 'Negotiate Release',
        description: 'Offer a quiet exchange - we have some of theirs too.',
        consequences: {
          influenceChange: -20,
          achievementUnlock: 'cold_war_veteran',
        },
        successChance: 70,
        failureConsequences: {
          legitimacyChange: -20,
          influenceChange: -30,
        },
      },
      {
        id: 'public_demand',
        label: 'Public Demand',
        description: 'Publicly demand their release. Make it a human rights issue.',
        consequences: {
          tensionChange: [{ faction: enemyFaction, amount: 20 }],
          legitimacyChange: 10,
          leaderReaction: { leader: enemyFaction === 'china' ? 'xi' : 'trump', context: 'threat' },
        },
      },
    ],
  };
};

const createTerritorialIncursionCrisis = (state: GameState): CrisisEvent => {
  const enemyFaction: FactionId = state.playerFaction === 'russia' ? 'usa' : 'russia';
  const targetZone = pick(state, zonesOf(state)).id;

  return {
    id: nextId(state, 'crisis_incursion'),
    type: 'territorial_incursion',
    title: 'Territorial violation',
    description: `${state.factions[enemyFaction].shortName} naval vessels have entered ${state.zones[targetZone]?.name || 'your territorial waters'} without permission. They claim "freedom of navigation" but this is a clear provocation.`,
    instigator: enemyFaction,
    targetZone,
    urgency: 'immediate',
    turnsToRespond: 1,
    choices: [
      {
        id: 'naval_intercept',
        label: 'Naval Intercept',
        description: 'Send warships to shadow and harass them.',
        consequences: {
          tensionChange: [{ faction: enemyFaction, amount: 30 }],
          economicChange: -15,
        },
      },
      {
        id: 'warning_shots',
        label: 'Fire Warning Shots',
        description: 'A dangerous but clear message.',
        consequences: {
          tensionChange: [{ faction: enemyFaction, amount: 50 }],
          legitimacyChange: -20,
          leaderReaction: { leader: enemyFaction === 'russia' ? 'putin' : 'trump', context: 'threat' },
        },
        successChance: 75,
        failureConsequences: {
          tensionChange: [{ faction: enemyFaction, amount: 80 }],
          triggerCombat: { zone: targetZone, attacker: enemyFaction },
        },
      },
      {
        id: 'diplomatic_channel',
        label: 'Hotline Call',
        description: 'Use the direct line to demand they leave.',
        consequences: {
          tensionChange: [{ faction: enemyFaction, amount: 15 }],
          influenceChange: -10,
        },
      },
    ],
  };
};

const createDefectorIntelCrisis = (state: GameState): CrisisEvent => {
  const enemyFaction: FactionId = state.playerFaction === 'russia' ? 'china' : 'russia';

  return {
    id: nextId(state, 'crisis_defector'),
    type: 'defector_intel',
    title: 'Defector opportunity',
    description: `A high-ranking ${state.factions[enemyFaction].shortName} Arctic military official wants to defect. They're offering detailed intelligence on enemy submarine patrol routes and missile positions. But it could be a trap.`,
    instigator: enemyFaction,
    urgency: 'urgent',
    turnsToRespond: 2,
    timeout: {
      text: 'The defector stops waiting and is arrested at the border with your number in his pocket.',
      consequences: { influenceChange: -20, legitimacyChange: -5, tensionChange: [{ faction: enemyFaction, amount: 20 }] },
    },
    choices: [
      {
        id: 'accept_defector',
        label: 'Accept Defector',
        description: 'Extract them immediately. The intel could be game-changing.',
        consequences: {
          influenceChange: 30,
          achievementUnlock: 'intelligence_coup',
        },
        successChance: 50,
        failureConsequences: {
          tensionChange: [{ faction: enemyFaction, amount: 40 }],
          unitLoss: 'random_aircraft',
          legitimacyChange: -20,
        },
      },
      {
        id: 'demand_proof',
        label: 'Demand Proof First',
        description: 'Ask for sample intel before committing. If the channel leaks, the defector is lost.',
        consequences: {
          influenceChange: 15,
        },
        successChance: 70,
        failureConsequences: {
          influenceChange: -10,
          legitimacyChange: -5,
          tensionChange: [{ faction: enemyFaction, amount: 15 }],
        },
      },
      {
        id: 'reject_trap',
        label: 'Assume It\'s a Trap',
        description: 'Too risky. Decline the offer but maintain vigilance.',
        consequences: {
          legitimacyChange: 5,
          influenceChange: -5,  // Missed potential intel
          militaryReadinessChange: 5, // Increased caution
        },
      },
    ],
  };
};

const createGreenlandUnrestCrisis = (state: GameState): CrisisEvent => {
  return {
    id: nextId(state, 'crisis_greenland'),
    type: 'greenland_unrest',
    title: 'Greenland independence surge',
    description: `Massive protests in Nuuk demanding independence referendum. Denmark is struggling to maintain control. Both USA and China are courting the independence movement with investment promises.`,
    urgency: 'developing',
    turnsToRespond: 3,
    timeout: {
      text: 'Nuuk decides without you, and others are thanked from the balcony.',
      consequences: { influenceChange: -25, legitimacyChange: -10 },
    },
    choices: [
      {
        id: 'support_independence',
        label: 'Support Independence',
        description: 'Publicly back Greenlandic self-determination.',
        consequences: {
          tensionChange: [{ faction: 'denmark', amount: 30 }],
          influenceChange: 20,
          legitimacyChange: 10,
          leaderReaction: { leader: 'frederiksen', context: 'threat' },
        },
      },
      {
        id: 'offer_investment',
        label: 'Offer Investment',
        description: 'Promise massive infrastructure investment to Greenland.',
        consequences: {
          economicChange: -40,
          influenceChange: 25,
          achievementUnlock: 'arctic_investor',
        },
      },
      {
        id: 'support_denmark',
        label: 'Back Denmark',
        description: 'Support the status quo and Danish sovereignty.',
        consequences: {
          tensionChange: [{ faction: 'denmark', amount: -20 }],
          legitimacyChange: -5,
        },
      },
      {
        id: 'stay_neutral',
        label: 'Stay Neutral',
        description: 'This is an internal matter. Focus on your own interests.',
        consequences: {
          influenceChange: -10,  // Missing an opportunity
          legitimacyChange: -5,  // Seen as disengaged
        },
      },
    ],
  };
};

const createIndigenousBlockadeCrisis = (state: GameState): CrisisEvent => {
  const targetZone = pick(state, zonesOf(state)).id;

  return {
    id: nextId(state, 'crisis_indigenous'),
    type: 'indigenous_blockade',
    title: 'Indigenous protest',
    description: `Inuit communities are blockading your resource extraction operations in ${state.zones[targetZone]?.name}. International media is watching. They're demanding consultation rights and environmental protections.`,
    targetZone,
    urgency: 'urgent',
    turnsToRespond: 2,
    timeout: {
      text: 'The camp grows into a town, and every broadcast opens with the question why nobody came.',
      consequences: { legitimacyChange: -20, economicChange: -35 },
    },
    choices: [
      {
        id: 'negotiate_rights',
        label: 'Negotiate in Good Faith',
        description: 'Meet their leaders and offer genuine partnership.',
        consequences: {
          economicChange: -20,
          legitimacyChange: 20,
          achievementUnlock: 'indigenous_ally',
          leaderReaction: { leader: 'indigenous_elder', context: 'victory' },
        },
      },
      {
        id: 'token_concessions',
        label: 'Token Concessions',
        description: 'Offer minor adjustments to quiet them down.',
        consequences: {
          economicChange: -5,
          legitimacyChange: -5,
        },
        successChance: 60,
        failureConsequences: {
          legitimacyChange: -20,
          economicChange: -30,
        },
      },
      {
        id: 'forceful_removal',
        label: 'Clear the Blockade',
        description: 'Use security forces to remove protesters.',
        consequences: {
          legitimacyChange: -30,
          tensionChange: [{ faction: 'indigenous', amount: 50 }],
          leaderReaction: { leader: 'indigenous_elder', context: 'threat' },
        },
      },
    ],
  };
};

const createCyberAttackCrisis = (state: GameState): CrisisEvent => {
  const enemyFaction: FactionId = state.playerFaction === 'china' ? 'russia' : 'china';

  return {
    id: nextId(state, 'crisis_cyber'),
    type: 'cyber_attack',
    title: 'Cyber attack',
    description: `Your Arctic military command networks are under sophisticated cyber attack. Attribution points to ${state.factions[enemyFaction].shortName} state actors. Communications are degraded and you're temporarily blind in some sectors.`,
    instigator: enemyFaction,
    urgency: 'immediate',
    turnsToRespond: 1,
    choices: [
      {
        id: 'counter_hack',
        label: 'Counter-Attack',
        description: 'Launch retaliatory cyber operations against their systems.',
        consequences: {
          tensionChange: [{ faction: enemyFaction, amount: 25 }],
          economicChange: -15,
        },
        successChance: 60,
        failureConsequences: {
          militaryReadinessChange: -20,
          economicChange: -30,
        },
      },
      {
        id: 'isolate_systems',
        label: 'Defensive Lockdown',
        description: 'Isolate affected systems and restore from backups.',
        consequences: {
          militaryReadinessChange: -10,
          economicChange: -10,
        },
      },
      {
        id: 'public_attribution',
        label: 'Public Attribution',
        description: 'Publicly blame them with evidence. International pressure.',
        consequences: {
          tensionChange: [{ faction: enemyFaction, amount: 15 }],
          legitimacyChange: 10,
          leaderReaction: { leader: enemyFaction === 'china' ? 'xi' : 'putin', context: 'negotiation' },
        },
      },
    ],
  };
};

const createResourceSabotageCrisis = (state: GameState): CrisisEvent => {
  const enemyFaction: FactionId = state.playerFaction === 'russia' ? 'usa' : 'russia';
  const targetZone = pick(state, zonesOf(state).filter(z => z.resources.oil > 3)).id;

  return {
    id: nextId(state, 'crisis_sabotage'),
    type: 'resource_sabotage',
    title: 'Pipeline explosion',
    description: `A major explosion has crippled your oil pipeline infrastructure in ${state.zones[targetZone]?.name || 'the Arctic'}. Intelligence suggests sabotage, possibly by ${state.factions[enemyFaction].shortName} operatives. The damage will take months to repair.`,
    instigator: enemyFaction,
    targetZone,
    urgency: 'urgent',
    turnsToRespond: 2,
    timeout: {
      text: 'The leak burns for weeks while the ministries argue about whose job it is.',
      consequences: { economicChange: -55, legitimacyChange: -10, militaryReadinessChange: -10 },
    },
    choices: [
      {
        id: 'military_response',
        label: 'Military Retaliation',
        description: 'Strike their infrastructure in kind. An eye for an eye.',
        consequences: {
          tensionChange: [{ faction: enemyFaction, amount: 50 }],
          economicChange: -20,
          legitimacyChange: -15,
          leaderReaction: { leader: enemyFaction === 'russia' ? 'putin' : 'trump', context: 'threat' },
        },
        successChance: 70,
        failureConsequences: {
          tensionChange: [{ faction: enemyFaction, amount: 70 }],
          economicChange: -40,
          legitimacyChange: -30,
        },
      },
      {
        id: 'economic_sanctions',
        label: 'Impose Sanctions',
        description: 'Hit them where it hurts - their economy. Rally international support.',
        consequences: {
          tensionChange: [{ faction: enemyFaction, amount: 20 }],
          economicChange: -30, // Sanctions hurt both sides
          legitimacyChange: 15,
          influenceChange: 20,
        },
      },
      {
        id: 'covert_response',
        label: 'Covert Operations',
        description: 'Respond in kind, secretly. Deniable but effective.',
        consequences: {
          influenceChange: 25,
          economicChange: -15,
        },
        successChance: 55,
        failureConsequences: {
          tensionChange: [{ faction: enemyFaction, amount: 40 }],
          legitimacyChange: -25,
          leaderReaction: { leader: enemyFaction === 'russia' ? 'putin' : 'trump', context: 'threat' },
        },
      },
      {
        id: 'absorb_loss',
        label: 'Accept the Loss',
        description: 'Rebuild quietly and avoid escalation. But they\'ll see it as weakness.',
        consequences: {
          economicChange: -40,
          legitimacyChange: 5,
          militaryReadinessChange: -10,
          tensionChange: [{ faction: enemyFaction, amount: -10 }],
        },
      },
    ],
  };
};

const createClimateEmergencyCrisis = (state: GameState): CrisisEvent => {
  return {
    id: nextId(state, 'crisis_climate'),
    type: 'nuclear_accident', // Reusing type for similar urgency
    title: 'Climate emergency',
    description: `A massive ice shelf collapse has created a climate emergency. Rising seas threaten coastal Arctic communities. The world is watching how you respond - this could define your legacy.`,
    urgency: 'developing',
    turnsToRespond: 3,
    timeout: {
      text: 'Volunteers do the work, and they say so to every camera.',
      consequences: { legitimacyChange: -20, influenceChange: -15 },
    },
    choices: [
      {
        id: 'massive_aid',
        label: 'Major Relief Effort',
        description: 'Deploy all available resources to help affected communities.',
        consequences: {
          economicChange: -50,
          legitimacyChange: 30,
          influenceChange: 25,
          achievementUnlock: 'climate_hero',
          leaderReaction: { leader: 'indigenous_elder', context: 'victory' },
        },
      },
      {
        id: 'moderate_response',
        label: 'Standard Response',
        description: 'Provide aid while maintaining operational capacity.',
        consequences: {
          economicChange: -25,
          legitimacyChange: 10,
          influenceChange: 10,
        },
      },
      {
        id: 'exploit_situation',
        label: 'Exploit the Chaos',
        description: 'Use the distraction to advance military positions in newly accessible areas.',
        consequences: {
          economicChange: 15,
          legitimacyChange: -25,
          militaryReadinessChange: 15,
          tensionChange: [
            { faction: 'canada', amount: 20 },
            { faction: 'denmark', amount: 20 },
            { faction: 'norway', amount: 20 },
          ],
        },
      },
      {
        id: 'blame_others',
        label: 'Blame Rivals',
        description: 'Point the finger at other nations\' emissions. Deflect responsibility.',
        consequences: {
          legitimacyChange: -10,
          tensionChange: [
            { faction: 'russia', amount: 10 },
            { faction: 'china', amount: 10 },
          ],
          influenceChange: 5,
        },
      },
    ],
  };
};

const createAlliedRequestCrisis = (state: GameState): CrisisEvent => {
  // Determine ally based on player faction
  const allyFaction: FactionId = state.playerFaction === 'usa' ? 'canada' :
                                  state.playerFaction === 'russia' ? 'china' :
                                  state.playerFaction === 'china' ? 'russia' :
                                  state.playerFaction === 'eu' ? 'norway' : 'canada';
  const enemyFaction: FactionId = state.playerFaction === 'russia' || state.playerFaction === 'china' ? 'usa' : 'russia';
  const allyLeader = allyFaction === 'canada' ? 'carney' :
                     allyFaction === 'china' ? 'xi' :
                     allyFaction === 'russia' ? 'putin' :
                     allyFaction === 'norway' ? 'store' : 'carney';

  return {
    id: nextId(state, 'crisis_ally'),
    type: 'allied_request',
    title: 'Ally requests aid',
    description: `${state.factions[allyFaction].shortName} is facing military pressure from ${state.factions[enemyFaction].shortName} and has invoked your mutual defense agreement. They need immediate military support. Refusing could end the alliance.`,
    urgency: 'urgent',
    turnsToRespond: 2,
    timeout: {
      text: 'Your ally finds the silence easy to understand.',
      consequences: {
        legitimacyChange: -20, influenceChange: -30, tensionChange: [{ faction: allyFaction, amount: 55 }],
      },
    },
    choices: [
      {
        id: 'full_support',
        label: 'Full Military Support',
        description: 'Honor the alliance. Deploy significant forces to their aid.',
        consequences: {
          tensionChange: [
            { faction: enemyFaction, amount: 40 },
            { faction: allyFaction, amount: -30 },
          ],
          economicChange: -30,
          militaryReadinessChange: -15, // Forces committed elsewhere
          legitimacyChange: 15,
          leaderReaction: { leader: allyLeader as LeaderId, context: 'victory' },
        },
      },
      {
        id: 'limited_support',
        label: 'Limited Support',
        description: 'Send some forces but hold back your best units.',
        consequences: {
          tensionChange: [
            { faction: enemyFaction, amount: 20 },
            { faction: allyFaction, amount: 10 }, // They\'re disappointed
          ],
          economicChange: -15,
          militaryReadinessChange: -5,
        },
      },
      {
        id: 'diplomatic_only',
        label: 'Diplomatic Support Only',
        description: 'Offer political backing but no troops. "We stand with you in spirit."',
        consequences: {
          tensionChange: [
            { faction: enemyFaction, amount: 10 },
            { faction: allyFaction, amount: 25 }, // Betrayed
          ],
          legitimacyChange: -10,
          influenceChange: -15,
          leaderReaction: { leader: allyLeader as LeaderId, context: 'threat' },
        },
      },
      {
        id: 'refuse',
        label: 'Refuse Aid',
        description: 'This isn\'t our fight. Preserve our forces.',
        consequences: {
          tensionChange: [{ faction: allyFaction, amount: 50 }], // Alliance broken
          legitimacyChange: -20,
          influenceChange: -25,
          economicChange: 10, // Saved money
          leaderReaction: { leader: allyLeader as LeaderId, context: 'defeat' },
        },
      },
    ],
  };
};

// =====================
// COMBAT SURPRISES
// =====================

export interface CombatSurprise {
  type: 'critical_hit' | 'critical_miss' | 'ambush' | 'reinforcements' | 'weather_chaos' | 'equipment_failure' | 'heroic_stand';
  title: string;
  description: string;
  damageMultiplier?: number;
  bonusEffect?: string;
}

export const rollCombatSurprise = (state: GameState, isAttacker: boolean): CombatSurprise | null => {
  // 20% chance of something dramatic
  if (!chance(state, 20)) return null;

  const surprises: CombatSurprise[] = isAttacker ? [
    {
      type: 'critical_hit',
      title: 'Critical hit',
      description: 'Your forces achieved tactical surprise! Enemy command structure disrupted.',
      damageMultiplier: 2.0,
    },
    {
      type: 'critical_miss',
      title: 'Friendly fire',
      description: 'Coordination failure led to friendly fire incident!',
      damageMultiplier: 0.5,
      bonusEffect: 'self_damage',
    },
    {
      type: 'ambush',
      title: 'Perfect ambush',
      description: 'Your forces caught the enemy completely off guard!',
      damageMultiplier: 1.8,
    },
    {
      type: 'weather_chaos',
      title: 'Arctic storm',
      description: 'Sudden blizzard obscures the battlefield! Both sides take losses.',
      damageMultiplier: 1.2,
      bonusEffect: 'mutual_damage',
    },
  ] : [
    {
      type: 'heroic_stand',
      title: 'Heroic stand',
      description: 'Defenders held the line against overwhelming odds!',
      damageMultiplier: 0.5,
    },
    {
      type: 'reinforcements',
      title: 'Reinforcements arrive',
      description: 'Allied forces arrived unexpectedly to bolster defense!',
      damageMultiplier: 0.6,
      bonusEffect: 'defender_boost',
    },
    {
      type: 'equipment_failure',
      title: 'Equipment malfunction',
      description: 'Critical systems failed in the Arctic cold!',
      damageMultiplier: 1.5,
    },
  ];

  return pick(state, surprises);
};

// =====================
// ACHIEVEMENTS
// =====================

export interface Achievement {
  id: string;
  name: string;
  description: string;
  icon: IconName;
  rarity: 'common' | 'rare' | 'epic' | 'legendary';
  reward: {
    influencePoints?: number;
    economicOutput?: number;
    legitimacy?: number;
    specialAbility?: string;
  };
}

export const ACHIEVEMENTS: Record<string, Achievement> = {
  shadow_hunter: {
    id: 'shadow_hunter',
    name: 'Shadow Hunter',
    description: 'Successfully tracked an enemy submarine without detection',
    icon: 'sonar',
    rarity: 'rare',
    reward: { influencePoints: 25 },
  },
  cold_war_veteran: {
    id: 'cold_war_veteran',
    name: 'Cold War Veteran',
    description: 'Completed a successful spy exchange',
    icon: 'eye',
    rarity: 'rare',
    reward: { influencePoints: 20, legitimacy: 5 },
  },
  intelligence_coup: {
    id: 'intelligence_coup',
    name: 'Intelligence Coup',
    description: 'Successfully extracted a high-value defector',
    icon: 'files',
    rarity: 'epic',
    reward: { influencePoints: 40 },
  },
  arctic_investor: {
    id: 'arctic_investor',
    name: 'Arctic Investor',
    description: 'Secured major investment deal in the Arctic',
    icon: 'coins',
    rarity: 'common',
    reward: { economicOutput: 30 },
  },
  indigenous_ally: {
    id: 'indigenous_ally',
    name: 'Indigenous Ally',
    description: 'Built genuine partnership with Arctic indigenous peoples',
    icon: 'handshake',
    rarity: 'rare',
    reward: { legitimacy: 15, influencePoints: 15 },
  },
  first_blood: {
    id: 'first_blood',
    name: 'First Blood',
    description: 'Won your first military engagement',
    icon: 'swords',
    rarity: 'common',
    reward: { influencePoints: 10 },
  },
  zone_conqueror: {
    id: 'zone_conqueror',
    name: 'Zone Conqueror',
    description: 'Captured 3 zones from enemy factions',
    icon: 'flag',
    rarity: 'rare',
    reward: { influencePoints: 30, economicOutput: 20 },
  },
  nuclear_brinksman: {
    id: 'nuclear_brinksman',
    name: 'Nuclear Brinksman',
    description: 'Reached Crisis tension level and de-escalated',
    icon: 'nuclear',
    rarity: 'epic',
    reward: { legitimacy: 20, influencePoints: 25 },
  },
  arctic_hegemon: {
    id: 'arctic_hegemon',
    name: 'Arctic Hegemon',
    description: 'Control more than 50% of Arctic zones',
    icon: 'crown',
    rarity: 'legendary',
    reward: { influencePoints: 50, economicOutput: 50, legitimacy: 20 },
  },
  peacemaker: {
    id: 'peacemaker',
    name: 'Peacemaker',
    description: 'Maintained Cooperation with all factions for 5 turns',
    icon: 'dove',
    rarity: 'epic',
    reward: { legitimacy: 30 },
  },
  climate_hero: {
    id: 'climate_hero',
    name: 'Climate Champion',
    description: 'Led a major climate emergency relief effort',
    icon: 'world',
    rarity: 'rare',
    reward: { legitimacy: 20, influencePoints: 20 },
  },
};

// =====================
// RESOURCE DISCOVERIES
// =====================

export interface ResourceDiscovery {
  id: string;
  name: string;
  description: string;
  zoneId: string;
  bonus: {
    oil?: number;
    gas?: number;
    minerals?: number;
    shipping?: number;
  };
  economicBonus?: number;
}

export const generateResourceDiscovery = (state: GameState): ResourceDiscovery | null => {
  const playerZones = zonesOf(state);
  if (playerZones.length === 0 || !chance(state, RULES.events.discoveryChance)) return null;

  const discoveries = [
    {
      name: 'Massive Oil Reserves',
      description: 'Geological survey reveals vast untapped oil reserves!',
      bonus: { oil: 4 },
      economicBonus: 25,
    },
    {
      name: 'Natural Gas Deposit',
      description: 'Major natural gas field discovered!',
      bonus: { gas: 5 },
      economicBonus: 20,
    },
    {
      name: 'Rare Earth Minerals',
      description: 'Significant rare earth mineral deposits found!',
      bonus: { minerals: 6 },
      economicBonus: 30,
    },
    {
      name: 'Ice-Free Passage',
      description: 'Climate shift has opened new shipping lanes!',
      bonus: { shipping: 3 },
      economicBonus: 15,
    },
  ];

  const pool = discoveries.filter(d => offCooldown(state, `discovery:${d.name}`));
  if (pool.length === 0) return null;
  const discovery = pick(state, pool);
  startCooldown(state, `discovery:${discovery.name}`);
  const zone = pick(state, playerZones);

  return {
    id: nextId(state, 'discovery'),
    ...discovery,
    zoneId: zone.id,
    description: `${discovery.description} Location: ${zone.name}`,
  };
};

// =====================
// ENVIRONMENTAL EVENTS
// =====================

export interface EnvironmentalEvent {
  id: string;
  name: string;
  description: string;
  effects: {
    globalIceMelt?: number;
    zoneEffects?: { zoneId: string; blocked: boolean; turns: number }[];
    unitEffects?: { factionId: FactionId; damagePercent: number }[];
  };
}

const ENVIRONMENTAL_EVENTS: Omit<EnvironmentalEvent, 'id'>[] = [
  {
    name: 'Polar vortex',
    description: 'An extreme cold snap wears down forces across the Arctic.',
    effects: {
      unitEffects: [
        { factionId: 'usa', damagePercent: 5 },
        { factionId: 'russia', damagePercent: 3 },
        { factionId: 'china', damagePercent: 8 },
        { factionId: 'eu', damagePercent: 5 },
      ],
    },
  },
  {
    name: 'Record ice melt',
    description: 'Arctic ice hits a record low. New waters are opening.',
    effects: { globalIceMelt: 5 },
  },
  {
    name: 'Arctic superstorm',
    description: 'A huge storm shuts down the central Arctic.',
    effects: {
      zoneEffects: [
        { zoneId: 'north_pole', blocked: true, turns: 2 },
        { zoneId: 'high_arctic_west', blocked: true, turns: 2 },
        { zoneId: 'high_arctic_east', blocked: true, turns: 2 },
      ],
    },
  },
  {
    name: 'Iceberg calving',
    description: 'Giant icebergs break off Greenland and drift into the shipping lanes.',
    effects: {
      zoneEffects: [
        { zoneId: 'greenland_east', blocked: true, turns: 1 },
        { zoneId: 'fram_strait', blocked: true, turns: 1 },
      ],
    },
  },
];

export const generateEnvironmentalEvent = (state: GameState): EnvironmentalEvent | null => {
  if (!chance(state, RULES.events.environmentChance)) return null;
  const pool = ENVIRONMENTAL_EVENTS.filter(e => offCooldown(state, `environment:${e.name}`));
  if (pool.length === 0) return null;
  const chosen = structuredClone(pick(state, pool));
  startCooldown(state, `environment:${chosen.name}`);
  chosen.effects.unitEffects?.forEach(e => {
    if (e.factionId === state.playerFaction) e.damagePercent = Math.max(1, Math.round(e.damagePercent * eventSeverity(state)));
  });
  return { id: nextId(state, 'environment'), ...chosen };
};

// =====================
// NUCLEAR LADDER
// =====================

export type NuclearReadiness = NuclearReadinessLevel;

export const NUCLEAR_POWERS: readonly FactionId[] = ['usa', 'russia', 'china'];

export const READINESS_ORDER: readonly NuclearReadinessLevel[] = [
  'peacetime', 'elevated', 'defcon3', 'defcon2', 'defcon1',
];

export const READINESS_NAMES: Record<NuclearReadinessLevel, string> = {
  peacetime: 'Peacetime',
  elevated: 'Elevated',
  defcon3: 'DEFCON 3',
  defcon2: 'DEFCON 2',
  defcon1: 'DEFCON 1',
};

const LEVEL_INDEX: Record<TensionLevel, number> = {
  cooperation: 0, competition: 1, confrontation: 2, crisis: 3, conflict: 4,
};

/**
 * Tension as one continuous number from -50 (calm cooperation) to 250 (open conflict at its peak).
 * A level change moves the value to 50 of the next level, so the number never jumps.
 */
export const tensionHeat = (level: TensionLevel, value: number): number => LEVEL_INDEX[level] * 50 + value - 50;

const HEAT_MIN = -50;
const HEAT_RANGE = 300;

/**
 * The tension number every player reads: 0 is calm cooperation, 100 is open conflict at its peak.
 * It runs through all five levels, so worse is always a higher number.
 */
export const tensionPercent = (level: TensionLevel, value: number): number =>
  Math.max(0, Math.min(100, Math.round(((tensionHeat(level, value) - HEAT_MIN) / HEAT_RANGE) * 100)));

/** A change in stored tension on the same 0 to 100 scale. Never rounds a real change away. */
export const tensionStep = (change: number): number =>
  change === 0 ? 0 : Math.sign(change) * Math.max(1, Math.round((Math.abs(change) / HEAT_RANGE) * 100));

/** The hottest relation between the player and a nuclear power. It alone sets the readiness target. */
export const nuclearHeat = (state: GameState): { heat: number; rival: FactionId | null } => {
  let heat = -50;
  let rival: FactionId | null = null;
  state.relations.forEach(rel => {
    if (!rel.factions.includes(state.playerFaction)) return;
    const other = rel.factions.find(f => f !== state.playerFaction)!;
    if (!NUCLEAR_POWERS.includes(other)) return;
    const h = tensionHeat(rel.tensionLevel, rel.tensionValue);
    if (h > heat || rival === null) {
      heat = h;
      rival = other;
    }
  });
  return { heat, rival };
};

/** Where readiness settles for a given heat, ignoring hysteresis. */
export const readinessFor = (heat: number): NuclearReadinessLevel => {
  const { enter } = RULES.nuclear;
  if (heat >= enter.defcon1) return 'defcon1';
  if (heat >= enter.defcon2) return 'defcon2';
  if (heat >= enter.defcon3) return 'defcon3';
  if (heat >= enter.elevated) return 'elevated';
  return 'peacetime';
};

/**
 * The readiness after this turn. It moves one step at a time, and only steps down once the heat is
 * clearly below the line it crossed, so it does not flicker.
 */
export const nextReadiness = (current: NuclearReadinessLevel, heat: number): NuclearReadinessLevel => {
  const index = READINESS_ORDER.indexOf(current);
  if (READINESS_ORDER.indexOf(readinessFor(heat)) > index) return READINESS_ORDER[index + 1];
  if (index === 0) return current;
  const line = RULES.nuclear.enter[current as Exclude<NuclearReadinessLevel, 'peacetime'>];
  return heat < line - RULES.nuclear.hysteresis ? READINESS_ORDER[index - 1] : current;
};
