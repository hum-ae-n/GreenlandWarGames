// What every crisis is made of: its shape, who is behind it, and how people and places are called in it.
// The crises themselves are in drama.ts and moreCrises.ts.
import type { FactionId, GameState, MapZone, TensionLevel } from '../types/game';
import type { LeaderId } from '../components/PixelArt';
import { getLeaderForFaction } from './leaders';

const LEVEL_INDEX: Record<TensionLevel, number> = {
  cooperation: 0, competition: 1, confrontation: 2, crisis: 3, conflict: 4,
};

/**
 * Tension as one continuous number from -50 (calm cooperation) to 250 (open conflict at its peak).
 * A level change moves the value to 50 of the next level, so the number never jumps.
 */
export const tensionHeat = (level: TensionLevel, value: number): number => LEVEL_INDEX[level] * 50 + value - 50;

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
  | 'greenland_unrest'        // Nuuk asks who decides
  | 'ship_arrested'           // A rival's ship chained to a quay
  | 'base_no_date'            // A base announced without a date
  | 'boats_in_ice'            // A small rescue, for a first match
  | 'home_trouble'            // Something at home that nobody planned
  | 'rival_trouble'           // Something of a rival's, on the player's side
  | 'ally_trouble'            // A friend with a wish
  | 'follow_up';              // An earlier answer comes back

export interface CrisisEvent {
  id: string;
  type: CrisisType;
  title: string;
  /** One sentence or two of at most 15 words, for the front of the card. The story is behind "More". */
  short?: string;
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
    /** Turns without a launch, this one included. */
    launchDelay?: number;
    unitLoss?: string;       // Unit ID to lose
    zoneControlChange?: { zone: string; newController: FactionId };
    triggerCombat?: { zone: string; attacker: FactionId };
    achievementUnlock?: string;
    leaderReaction?: { leader: LeaderId; context: string };
  };
  successChance?: number;    // If < 100, can fail
  failureConsequences?: CrisisChoice['consequences'];
}

export const zonesOf = (state: GameState): MapZone[] =>
  Object.values(state.zones).filter(z => z.controller === state.playerFaction);

// ---------------------------------------------------------------- who and how they are called

export const GREAT_POWERS: readonly FactionId[] = ['usa', 'russia', 'china', 'eu'];

export const ADJECTIVES: Record<FactionId, string> = {
  usa: 'American', russia: 'Russian', china: 'Chinese', eu: 'European', canada: 'Canadian',
  denmark: 'Danish', norway: 'Norwegian', nato: 'NATO', indigenous: 'Inuit',
};

export const upper = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);
export const article = (faction: FactionId): string => (faction === 'usa' || faction === 'indigenous' ? 'an' : 'a');

/** The name as it stands inside a sentence. */
export const named = (state: GameState, faction: FactionId): string =>
  `${faction === 'usa' || faction === 'eu' ? 'the ' : ''}${state.factions[faction].shortName}`;

export const leaderOf = (faction: FactionId): LeaderId => getLeaderForFaction(faction) ?? 'nato_chief';

/** Zone names stand in the middle of sentences here: "in the Kara Sea", "in Svalbard", "on the Alaska Coast". */
export const whereOf = (state: GameState, zoneId: string): string => {
  const name = (state.zones[zoneId]?.name ?? 'the High Arctic').replace(/ \([A-Z]+\)$/, '');
  const word = name.endsWith('Pole') ? 'at' : /(Coast|Ridge|Route \w+)$/.test(name) ? 'on' : 'in';
  return `${word} ${/(Sea|Pole|Ridge|Coast|Strait|Gap|Archipelago)$|Route|Passage/.test(name) ? 'the ' : ''}${name}`;
};

/**
 * The great power this match is really about: the one the player gets on with worst.
 * Null while the player cooperates with all of them, so that nobody is a villain by default.
 */
export const matchRival = (state: GameState): FactionId | null => {
  const heatOf = (other: FactionId): number => {
    const rel = state.relations.find(r => r.factions.includes(state.playerFaction) && r.factions.includes(other));
    return rel && rel.tensionLevel !== 'cooperation' ? tensionHeat(rel.tensionLevel, rel.tensionValue) : -Infinity;
  };
  const [first] = GREAT_POWERS
    .filter(f => f !== state.playerFaction && Number.isFinite(heatOf(f)))
    .sort((a, b) => heatOf(b) - heatOf(a) || state.factions[b].victoryPoints - state.factions[a].victoryPoints);
  return first ?? null;
};

export type Result = CrisisChoice['consequences'];

/** Whoever is behind a crisis: the rival of the match, or nobody that anybody can name. */
export interface Culprit {
  id: FactionId | undefined;
  /** One text when there is a name to put in it, another when there is none. */
  say: (named: (name: string, adjective: string) => string, nameless: string) => string;
  /**
   * The same result with tension towards the culprit added, and what its leader says to it.
   * Without a culprit there is nobody to be angry with. What would have cost peace then costs a little reputation.
   */
  heat: (amount: number, result?: Result, context?: string) => Result;
}

export const culpritOf = (state: GameState): Culprit => {
  const id = matchRival(state);
  if (!id) return {
    id: undefined,
    say: (_, nameless) => nameless,
    heat: (amount, result = {}) =>
      (amount > 0 ? { ...result, legitimacyChange: (result.legitimacyChange ?? 0) - Math.max(2, Math.round(amount / 8)) } : result),
  };
  return {
    id,
    say: words => words(named(state, id), ADJECTIVES[id]),
    heat: (amount, result = {}, context) => ({
      ...result, tensionChange: [{ faction: id, amount }],
      ...(context ? { leaderReaction: { leader: leaderOf(id), context } } : {}),
    }),
  };
};

/** Places with a mayor. Open sea has none, and the treaty keeps bases out of Svalbard. */
export const townsOf = (state: GameState): MapZone[] => {
  const own = zonesOf(state).filter(z => z.id !== 'svalbard' && !['international', 'continental_shelf'].includes(z.type));
  const land = own.filter(z => z.type === 'territorial');
  return land.length > 0 ? land : own;
};

/** Whose spare key the player has, best friend first. */
const ALLIES: Partial<Record<FactionId, readonly FactionId[]>> = {
  usa: ['canada', 'norway'], russia: ['china'], china: ['russia'], eu: ['norway', 'canada'],
};

/**
 * Who calls for help: an old friend, unless it is the very power this match is a quarrel with, or not on speaking terms
 * any more. Null when no friend is left to call.
 */
export const allyOf = (state: GameState): FactionId | null => {
  const rival = matchRival(state);
  return (ALLIES[state.playerFaction] ?? ['canada']).find(f => f !== rival && !['crisis', 'conflict'].includes(
    state.relations.find(r => r.factions.includes(state.playerFaction) && r.factions.includes(f))?.tensionLevel ?? 'cooperation')) ?? null;
};
