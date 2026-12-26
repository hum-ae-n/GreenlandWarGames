// Drama & Excitement System
// Crises, surprises, achievements, and narrative moments

import type { FactionId, GameState, MapZone, NuclearReadinessLevel, TensionLevel } from '../types/game';
import type { LeaderId } from '../components/PixelArt';
import type { IconName } from '../ui/Icon';
import { eventSeverity } from './difficulty';
import { chance, nextId, pick } from './rng';
import { RULES } from './rules';
import { offCooldown, startCooldown } from './history';
import { getLeaderForFaction } from './leaders';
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
  | 'greenland_unrest'        // Nuuk asks who decides
  | 'ship_arrested'           // A rival's ship chained to a quay
  | 'base_no_date'            // A base announced without a date
  | 'boats_in_ice';           // A small rescue, for a first match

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

// ---------------------------------------------------------------- who and how they are called

const GREAT_POWERS: readonly FactionId[] = ['usa', 'russia', 'china', 'eu'];

const ADJECTIVES: Record<FactionId, string> = {
  usa: 'American', russia: 'Russian', china: 'Chinese', eu: 'European', canada: 'Canadian',
  denmark: 'Danish', norway: 'Norwegian', nato: 'NATO', indigenous: 'Inuit',
};

const upper = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);
const article = (faction: FactionId): string => (faction === 'usa' ? 'an' : 'a');

/** The name as it stands inside a sentence. */
const named = (state: GameState, faction: FactionId): string =>
  `${faction === 'usa' || faction === 'eu' ? 'the ' : ''}${state.factions[faction].shortName}`;

const leaderOf = (faction: FactionId): LeaderId => getLeaderForFaction(faction) ?? 'nato_chief';

/** Zone names stand in the middle of sentences here: "in the Kara Sea", "in Svalbard", "on the Alaska Coast". */
const whereOf = (state: GameState, zoneId: string): string => {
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

type Result = CrisisChoice['consequences'];

/** Whoever is behind a crisis: the rival of the match, or nobody that anybody can name. */
interface Culprit {
  id: FactionId | undefined;
  /** One text when there is a name to put in it, another when there is none. */
  say: (named: (name: string, adjective: string) => string, nameless: string) => string;
  /**
   * The same result with tension towards the culprit added, and what its leader says to it.
   * Without a culprit there is nobody to be angry with. What would have cost peace then costs a little reputation.
   */
  heat: (amount: number, result?: Result, context?: string) => Result;
}

const culpritOf = (state: GameState): Culprit => {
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

// ---------------------------------------------------------------- what a match remembers

/** Answers that come back later: in a second crisis, and in the last pages of the match. */
export interface CrisisMarks {
  /** The base the generals announced. `settled` once it had a date, a builder or an end. */
  base?: { zoneId: string; since: number; settled: boolean; returned?: boolean; answer?: string; answered?: number };
  /** The arrested ship with a café on board. */
  cafe?: { turn: number; owner: FactionId };
  /** The arrested ship and what the player answered, the café included. */
  ship?: { turn: number; owner: FactionId; answer: string };
  /** What the career counts, up to and including this turn. */
  counted?: { votesLost: number; dug: number; upTo: number };
}

declare module '../types/game' {
  interface GameState {
    crisisMarks?: CrisisMarks;
  }
  interface CrisisEventState {
    /** Missing in older saves: then the first sentence of the story stands in for it. */
    short?: string;
  }
}

/** The base that was announced and never got a date. Null when there is none. */
export const baseWithoutDate = (state: GameState): { zoneId: string; since: number } | null => {
  const base = state.crisisMarks?.base;
  return base && !base.settled ? { zoneId: base.zoneId, since: base.since } : null;
};

/** The arrested ship on which the player opened a café, and whose ship it was. Null when there is none. */
export const cafeOnBoard = (state: GameState): { turn: number; owner: FactionId } | null =>
  state.crisisMarks?.cafe ?? null;

const BASE_CRISIS = 'crisis_base';
const SHIP_CRISIS = 'crisis_ship';
/** Answers that leave the base without a date. Silence is one of them. */
const NO_DATE: readonly string[] = ['no_date', 'announce_again', 'timeout'];
/** Turns before the mayor asks again. */
const MAYOR_WAITS = 2;

/** Writes down an answer that will matter later. `choiceId` is "timeout" when nobody answered. */
export const noteCrisisAnswer = (
  state: GameState, crisis: { id: string; targetZone?: string; instigator?: FactionId }, choiceId: string,
): void => {
  if (crisis.id.startsWith(BASE_CRISIS) && crisis.targetZone) {
    const before = state.crisisMarks?.base;
    state.crisisMarks = {
      ...state.crisisMarks,
      base: { zoneId: crisis.targetZone, since: before?.since ?? state.turn, settled: !NO_DATE.includes(choiceId), returned: before?.returned, answer: choiceId, answered: state.turn },
    };
  }
  if (crisis.id.startsWith(SHIP_CRISIS) && crisis.instigator) {
    const { turn } = state;
    const owner = crisis.instigator;
    state.crisisMarks = {
      ...state.crisisMarks, ship: { turn, owner, answer: choiceId }, ...(choiceId === 'open_cafe' ? { cafe: { turn, owner } } : {}),
    };
  }
};

/**
 * Counts what the career will ask about since the last count: votes the player lost, and orders to dig something up.
 * Called once a turn, because the log forgets its first turns, and once more when the match is over.
 */
export const keepCount = (state: GameState): { votesLost: number; dug: number } => {
  const { votesLost = 0, dug = 0, upTo = 0 } = state.crisisMarks?.counted ?? {};
  const me = state.playerFaction;
  // The turn under way can still bring more, so it is counted when it is over.
  const last = state.outcome ? state.turn : state.turn - 1;
  const fresh = (state.log ?? []).filter(e => e.turn > upTo && e.turn <= last);
  const total = {
    votesLost: votesLost + fresh.filter(e => e.kind === 'capture' && e.data.peaceful && e.data.previousOwner === me).length,
    dug: dug + fresh.filter(e => e.actor === me && ((e.kind === 'zone_action' && e.data.actionId === 'extract')
      || (e.kind === 'policy' && e.data.actionId === 'resource_extraction'))).length,
  };
  if (last > upTo && total.votesLost + total.dug > 0) state.crisisMarks = { ...state.crisisMarks, counted: { ...total, upTo: last } };
  return total;
};

/** The mayor asks a second time, once in a match, as long as the town is still the player's. */
const mayorAsksAgain = (state: GameState): boolean => {
  const base = state.crisisMarks?.base;
  return !!base && !base.settled && !base.returned && state.turn - base.since >= MAYOR_WAITS
    && state.zones[base.zoneId]?.controller === state.playerFaction;
};

/** Places with a mayor. Open sea has none, and the treaty keeps bases out of Svalbard. */
const townsOf = (state: GameState): MapZone[] => {
  const own = zonesOf(state).filter(z => z.id !== 'svalbard' && !['international', 'continental_shelf'].includes(z.type));
  const land = own.filter(z => z.type === 'territorial');
  return land.length > 0 ? land : own;
};

/** The court in Svalbard is Norwegian, or the player's. It never sits in judgement on whoever owns the building. */
const canArrest = (state: GameState): boolean => {
  const holder = state.zones.svalbard?.controller;
  return !!matchRival(state) && (holder === 'norway' || holder === state.playerFaction);
};

type CrisisMaker = (state: GameState) => CrisisEvent;

/** Every crisis, with the condition that makes it make sense for this player. */
export const CRISES: { id: string; make: CrisisMaker; when?: (state: GameState) => boolean }[] = [
  { id: 'submarine', make: s => createSubmarineCrisis(s), when: s => zonesOf(s).length > 0 },
  { id: 'aircraft', make: s => createAircraftInterceptCrisis(s) },
  { id: 'spy', make: s => createDiplomaticIncidentCrisis(s) },
  { id: 'incursion', make: s => createTerritorialIncursionCrisis(s), when: s => zonesOf(s).length > 0 },
  { id: 'defector', make: s => createDefectorIntelCrisis(s) },
  { id: 'greenland', make: s => createGreenlandCrisis(s) },
  { id: 'blockade', make: s => createIndigenousBlockadeCrisis(s), when: s => zonesOf(s).length > 0 },
  { id: 'cyber', make: s => createCyberAttackCrisis(s) },
  { id: 'sabotage', make: s => createResourceSabotageCrisis(s), when: s => zonesOf(s).some(z => z.resources.oil > 3) },
  { id: 'climate', make: s => createClimateEmergencyCrisis(s) },
  { id: 'ally', make: s => createAlliedRequestCrisis(s), when: s => allyOf(s) !== null },
  { id: 'arrest', make: s => createArrestedShipCrisis(s), when: canArrest },
  { id: 'base', make: s => createBaseCrisis(s), when: s => !s.crisisMarks?.base && townsOf(s).length > 0 },
];

/** The one crisis of a guided start: small stakes, three fair answers, and time to think. */
export const createBoatsInIceCrisis = (state: GameState): CrisisEvent => ({
  id: nextId(state, 'crisis_boats'),
  type: 'boats_in_ice',
  title: 'Fishing boats caught in the ice',
  short: 'Four trawlers. A week of fish.',
  description: 'The wind has turned and closed the ice around four trawlers. The crews are safe and have food for a week, all of it fish. They would like to know who is coming.',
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
      description: 'A transport plane leaves blankets, coffee and a radio. No fish.',
      consequences: { economicChange: -5 },
    },
  ],
});

/** From turn 3, a set chance each turn. The same crisis does not come back within the cooldown. */
export const generateCrisis = (state: GameState): CrisisEvent | null => {
  // A guided match has its first, mild crisis at the end of turn 2. The real ones begin on turn 4.
  if (state.guided && state.turn === 2) return createBoatsInIceCrisis(state);
  if (state.turn < RULES.events.crisisFromTurn || !chance(state, crisisOdds(state, RULES.events.crisisChance))) return null;
  // The second visit of the mayor takes the place of a draw, so there are no more crises than before.
  if (mayorAsksAgain(state)) return createBaseAgainCrisis(state);
  const pool = CRISES.filter(c => (!c.when || c.when(state)) && offCooldown(state, `crisis:${c.id}`));
  if (pool.length === 0) return null;
  const chosen = pick(state, pool);
  startCooldown(state, `crisis:${chosen.id}`);
  return chosen.make(state);
};

/** Cables run through these zones. A submarine here is not lost. */
const CABLE_ZONES: readonly string[] = ['svalbard', 'norwegian_sea', 'giuk_gap'];

const createSubmarineCrisis = (state: GameState): CrisisEvent => {
  const targetZone = pick(state, zonesOf(state)).id;
  const rival = matchRival(state);
  return rival && CABLE_ZONES.includes(targetZone)
    ? createRehearsalCrisis(state, targetZone, rival)
    : createSubmarineDetectedCrisis(state, targetZone);
};

const createRehearsalCrisis = (state: GameState, targetZone: string, rival: FactionId): CrisisEvent => ({
  id: nextId(state, 'crisis_sub'),
  type: 'submarine_detected',
  title: 'Rehearsal under the ice',
  short: 'A submarine is practising on your cable. It has brought an audience.',
  description: `${upper(`${article(rival)} ${ADJECTIVES[rival]}`)} submarine is practising on a cable ${whereOf(state, targetZone)}. It has not cut anything. It has stopped, measured and nodded, four times now, and it has brought an audience.`,
  instigator: rival,
  targetZone,
  urgency: 'immediate',
  turnsToRespond: 1,
  choices: [
    {
      id: 'lights_on',
      label: 'Turn on the lights',
      description: 'Every lamp you have, pointed at the sea bed, and a camera. The show is over, and it was not good.',
      consequences: {
        legitimacyChange: 10,
        tensionChange: [{ faction: rival, amount: 15 }],
        leaderReaction: { leader: leaderOf(rival), context: 'threat' },
      },
    },
    {
      id: 'send_photograph',
      label: 'Send a photograph',
      description: `Your envoy lays it on a table in private. ${upper(named(state, rival))} admires the cable and has never seen the submarine. It leaves the same night.`,
      consequences: {
        influenceChange: -12,
        tensionChange: [{ faction: rival, amount: -18 }],
        leaderReaction: { leader: leaderOf(rival), context: 'negotiation' },
      },
    },
    {
      id: 'practise_back',
      label: 'Practise back',
      description: 'They have cables too. Two crews rehearse the same play in the dark. It ends in respect or in a dent.',
      consequences: { influenceChange: 20, militaryReadinessChange: 5 },
      successChance: 60,
      failureConsequences: {
        tensionChange: [{ faction: rival, amount: 35 }],
        legitimacyChange: -10,
        leaderReaction: { leader: leaderOf(rival), context: 'threat' },
      },
    },
    {
      id: 'move_cable',
      label: 'Lay the cable elsewhere',
      description: 'Expensive, dull and safe. The old one stays where it is, so that nobody rehearses alone.',
      consequences: { economicChange: -25, militaryReadinessChange: 5 },
    },
  ],
});

const createSubmarineDetectedCrisis = (state: GameState, targetZone: string): CrisisEvent => {
  const { id, say, heat } = culpritOf(state);

  return {
    id: nextId(state, 'crisis_sub'),
    type: 'submarine_detected',
    title: 'Somebody is under your ice',
    short: 'It has been parked there long enough to receive post.',
    description: `Sonar has found a submarine ${whereOf(state, targetZone)}. ${say((_, adjective) => `It is ${adjective}`, 'It does not say whose it is')}, it is very quiet, and it has parked next to something you would rather not discuss. It has been there long enough to receive post.`,
    instigator: id,
    targetZone,
    urgency: 'immediate',
    turnsToRespond: 1,
    choices: [
      {
        id: 'depth_charge',
        label: 'Knock on the roof',
        description: 'Warning charges, close enough to spill the captain\'s tea. It surfaces, or leaves, or takes it personally.',
        consequences: heat(25, { legitimacyChange: -5 }, 'threat'),
        successChance: 80,
        failureConsequences: heat(40, { legitimacyChange: -15 }),
      },
      {
        id: 'track_silently',
        label: 'Follow it quietly',
        description: 'Find out where it goes and what it listens to. If it turns round, both crews will pretend to be whales.',
        consequences: { influenceChange: 15, achievementUnlock: 'shadow_hunter' },
        successChance: 60,
        failureConsequences: heat(15),
      },
      {
        id: 'diplomatic_protest',
        label: 'Write a letter',
        description: say(
          () => 'A formal protest. The submarine does not open its mail, but its government has to.',
          'A formal protest, to whom it may concern. Several governments write back that it does not concern them.'),
        consequences: heat(10, { legitimacyChange: 5 }),
      },
      {
        id: 'ignore',
        label: 'See nothing',
        description: 'The sonar operator is sent to have his ears checked. They are glad. Your allies are not fooled, and nor is the operator.',
        // Nobody to calm down, but the allies have questions either way.
        consequences: heat(-5, { legitimacyChange: -10, militaryReadinessChange: -5, influenceChange: -15 }),
      },
    ],
  };
};

const createAircraftInterceptCrisis = (state: GameState): CrisisEvent => {
  const { id, say, heat } = culpritOf(state);

  return {
    id: nextId(state, 'crisis_aircraft'),
    type: 'aircraft_intercept',
    title: 'Two planes and no manners',
    short: 'You asked eleven times who they are. They turned the radio down.',
    description: `Two ${say((_, adjective) => `${adjective} military aircraft`, 'military aircraft without markings')} are heading for your airspace very fast. You have asked them eleven times who they are. They have turned the radio down. You have minutes to decide.`,
    instigator: id,
    urgency: 'immediate',
    turnsToRespond: 1,
    choices: [
      {
        id: 'scramble_intercept',
        label: 'Send up fighters',
        description: 'Your pilots fly alongside and wave them out. Fuel is not free, and neither is the waving.',
        consequences: heat(20, { economicChange: -10 }),
      },
      {
        id: 'weapons_lock',
        label: 'Aim at them',
        description: 'Lock on with the targeting radar. A red lamp lights up in their cockpit, and somebody up there has to stay sensible.',
        consequences: heat(35, {}, 'threat'),
        successChance: 90,
        // A fight needs somebody to fight with.
        failureConsequences: heat(60, id ? { triggerCombat: { zone: 'high_arctic_east', attacker: id } } : { militaryReadinessChange: -10 }),
      },
      {
        id: 'observe_only',
        label: 'Watch and take notes',
        description: 'You learn how they fly, and they learn that you let them. Your air force will sulk for a week.',
        consequences: heat(5, { militaryReadinessChange: -5, influenceChange: 10 }),
      },
    ],
  };
};

const createDiplomaticIncidentCrisis = (state: GameState): CrisisEvent => {
  const { id, say, heat } = culpritOf(state);

  return {
    id: nextId(state, 'crisis_diplo'),
    type: 'diplomatic_incident',
    title: 'Your bird expert is arrested',
    short: 'He was counting birds. In February, in the dark, with four passports.',
    description: `${say(name => `${upper(name)} has arrested one of your people at its Arctic research station`, 'One of your people has been arrested at an international research station')}, for spying. He told them that he was counting birds. It was dark, it was February, and he had four passports.`,
    instigator: id,
    urgency: 'urgent',
    turnsToRespond: 2,
    timeout: {
      text: 'The trial goes ahead without you. Asked to name one bird, he names your whole department instead.',
      consequences: heat(15, { legitimacyChange: -20, influenceChange: -25 }),
    },
    choices: [
      {
        id: 'deny_everything',
        label: 'Never heard of him',
        description: 'Your government has no such person. Nobody believes it, least of all the person.',
        consequences: heat(10, { legitimacyChange: -15 }),
      },
      {
        id: 'negotiate_release',
        label: 'Swap him quietly',
        description: 'You have one of theirs, who says he is a plumber. Exchange them on a bridge at night, as tradition demands.',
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
        label: 'Demand him back loudly',
        description: 'A matter of human rights, with a podium and a large photograph of him next to a bird.',
        consequences: heat(20, { legitimacyChange: 10 }, 'threat'),
      },
    ],
  };
};

const createTerritorialIncursionCrisis = (state: GameState): CrisisEvent => {
  const { id, say, heat } = culpritOf(state);
  const targetZone = pick(state, zonesOf(state)).id;

  return {
    id: nextId(state, 'crisis_incursion'),
    type: 'territorial_incursion',
    title: 'Warships on a short cut',
    short: 'They call it freedom of navigation. It has stopped to take pictures.',
    description: `${say((_, adjective) => `${adjective} warships`, 'Warships that have lost their flags')} have turned up ${whereOf(state, targetZone)} without asking. They call it freedom of navigation. The navigation has stopped in the middle and is taking pictures.`,
    instigator: id,
    targetZone,
    urgency: 'immediate',
    turnsToRespond: 1,
    choices: [
      {
        id: 'naval_intercept',
        label: 'Escort them out',
        description: 'Your warships sail beside them, very close and very slowly, like a shop detective.',
        consequences: heat(30, { economicChange: -15 }),
      },
      {
        id: 'warning_shots',
        label: 'Fire across the bow',
        description: 'It is clear in every language. If somebody over there is slow at languages, there will be fighting.',
        consequences: heat(50, { legitimacyChange: -20 }, 'threat'),
        successChance: 75,
        failureConsequences: heat(80, id ? { triggerCombat: { zone: targetZone, attacker: id } } : { militaryReadinessChange: -15 }),
      },
      {
        id: 'diplomatic_channel',
        label: 'Pick up the hotline',
        description: say(
          () => 'You ask them to leave, with a deadline and a please. The music while you hold costs influence.',
          'You call every capital in turn and ask for their ships back. The music while you hold costs influence.'),
        consequences: heat(15, { influenceChange: -10 }),
      },
    ],
  };
};

const createDefectorIntelCrisis = (state: GameState): CrisisEvent => {
  const { id, say, heat } = culpritOf(state);

  return {
    id: nextId(state, 'crisis_defector'),
    type: 'defector_intel',
    title: 'A general with two suitcases',
    short: 'The catch of the decade, or a trap with excellent references.',
    description: `A senior ${say((_, adjective) => `${adjective} officer wants to change sides`, 'officer wants to change sides, and will say which side he is on once he is on yours')}. He offers submarine routes, missile positions and his honest opinion of his colleagues. It is the catch of the decade, or a trap with excellent references.`,
    instigator: id,
    urgency: 'urgent',
    turnsToRespond: 2,
    timeout: {
      text: 'He waits at the border until somebody else meets him. Your number is in his pocket, with a heart next to it.',
      consequences: heat(20, { influenceChange: -20, legitimacyChange: -5 }),
    },
    choices: [
      {
        id: 'accept_defector',
        label: 'Bring him over',
        description: 'A plane, a forest road and a man with a newspaper. If it is a trap, you lose the plane, and the newspaper writes about you.',
        consequences: {
          influenceChange: 30,
          achievementUnlock: 'intelligence_coup',
        },
        successChance: 50,
        failureConsequences: heat(40, { unitLoss: 'random_aircraft', legitimacyChange: -20 }),
      },
      {
        id: 'demand_proof',
        label: 'Ask for a sample',
        description: 'One page of secrets before you send the car. If the message leaks, you lose him and the page.',
        consequences: {
          influenceChange: 15,
        },
        successChance: 70,
        failureConsequences: heat(15, { influenceChange: -10, legitimacyChange: -5 }),
      },
      {
        id: 'reject_trap',
        label: 'Decline politely',
        description: 'Too good to be true, say your experts, who have said it about everything since 1983. They stay on alert.',
        consequences: {
          legitimacyChange: 5,
          influenceChange: -5,  // Missed potential intel
          militaryReadinessChange: 5, // Increased caution
        },
      },
    ],
  };
};

const createGreenlandCrisis = (state: GameState): CrisisEvent => {
  return {
    id: nextId(state, 'crisis_greenland'),
    type: 'greenland_unrest',
    title: 'Greenland would like a word',
    short: 'Everybody says that Greenland is important. Nuuk would like it in writing.',
    description: 'Three great powers have announced that Greenland is important to them. Greenland has announced that it was already important before they came. Its government in Nuuk asks each of you for one sentence, in writing, on who decides.',
    urgency: 'developing',
    turnsToRespond: 3,
    timeout: {
      text: 'Nuuk filled in the sentence for you. It used the word "absent".',
      consequences: { influenceChange: -25, legitimacyChange: -10 },
    },
    choices: [
      {
        id: 'support_independence',
        label: 'Write ‘Greenland decides’',
        description: 'It is the shortest thing your ministry has ever published. Four lawyers have asked to add a footnote.',
        consequences: {
          tensionChange: [{ faction: 'denmark', amount: -20 }],
          influenceChange: 10,
          legitimacyChange: 10,
          leaderReaction: { leader: 'nielsen', context: 'victory' },
        },
      },
      {
        id: 'offer_investment',
        label: 'Offer to build beds',
        description: 'Everybody brings soldiers. Nobody has brought a mattress. It is a lot of money, and they will remember who paid.',
        consequences: {
          economicChange: -40,
          influenceChange: 25,
          achievementUnlock: 'arctic_investor',
          leaderReaction: { leader: 'nielsen', context: 'victory' },
        },
      },
      {
        id: 'hospital_ship',
        label: 'Send a hospital ship',
        description: 'They have asked you not to. It is a very large ship. It may charm the harbour, or block it.',
        consequences: {
          economicChange: -15,
          influenceChange: 20,
          leaderReaction: { leader: 'nielsen', context: 'negotiation' },
        },
        successChance: 50,
        failureConsequences: {
          economicChange: -15,
          legitimacyChange: -6,
          leaderReaction: { leader: 'nielsen', context: 'defeat' },
        },
      },
      {
        id: 'now_yours',
        label: 'Say that it is now yours',
        description: 'The document says otherwise. You did not read the document. The headline is free, and lasts until somebody does.',
        consequences: {
          tensionChange: [{ faction: 'denmark', amount: 25 }],
          influenceChange: 15,
          legitimacyChange: -10,
          leaderReaction: { leader: 'nielsen', context: 'threat' },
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
    title: 'The road is closed',
    short: 'They want to be asked before you dig. Your own brochure promises it.',
    description: `Inuit communities have parked across the road to your works ${whereOf(state, targetZone)}. They want to be asked before things are dug up, as your own brochure promises on page two. The cameras have found the brochure.`,
    targetZone,
    urgency: 'urgent',
    turnsToRespond: 2,
    timeout: {
      text: 'The camp gets a kitchen, a choir and better press than your ministry. Every broadcast asks why nobody came.',
      consequences: { legitimacyChange: -20, economicChange: -35 },
    },
    choices: [
      {
        id: 'negotiate_rights',
        label: 'Sit down and listen',
        description: 'A real agreement, a share of the money and a meeting without slides. Your ministry has never tried it and is quite nervous.',
        consequences: {
          economicChange: -20,
          legitimacyChange: 20,
          achievementUnlock: 'indigenous_ally',
          leaderReaction: { leader: 'indigenous_elder', context: 'victory' },
        },
      },
      {
        id: 'token_concessions',
        label: 'Offer a consultation',
        description: 'A form, a hotline and a mural. They have seen the mural before. It buys time, or a much longer road block.',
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
        label: 'Clear the road',
        description: 'Police arrive at dawn, in secret. So do nine camera crews. The road is open, and so is every newspaper.',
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
  const { id, say, heat } = culpritOf(state);

  return {
    id: nextId(state, 'crisis_cyber'),
    type: 'cyber_attack',
    title: 'Every screen says hello',
    short: 'The maps are gone, and every printer is printing its manual.',
    description: `Somebody is inside your Arctic command network. The maps are gone, two bases cannot open their own doors, and every printer is printing its manual. The trail leads ${say(name => `to ${name}. It is a tidy trail, with signposts`, 'round in a circle, past your own front door')}.`,
    instigator: id,
    urgency: 'immediate',
    turnsToRespond: 1,
    choices: [
      {
        id: 'counter_hack',
        label: 'Hack them back',
        description: say(
          () => 'Your best people are nineteen and very motivated. If it fails, the next lights to go out are yours.',
          'Your best people are nineteen and very motivated. They only lack an address. If they guess wrong, the next lights to go out are yours.'),
        consequences: heat(25, { economicChange: -15 }),
        successChance: 60,
        failureConsequences: {
          militaryReadinessChange: -20,
          economicChange: -30,
        },
      },
      {
        id: 'isolate_systems',
        label: 'Pull the plug',
        description: 'Switch it off, wait ten seconds, switch it on again. It costs a quiet week, and nobody has found anything better.',
        consequences: {
          militaryReadinessChange: -10,
          economicChange: -10,
        },
      },
      {
        id: 'public_attribution',
        label: say(() => 'Name them in public', 'Admit it in public'),
        description: say(
          () => 'Publish the evidence, with arrows on it. They will deny everything, in a statement that comes out of your printer.',
          'Publish what you know, which is one page with a question mark. It is so honest that nobody has a statement ready.'),
        consequences: id ? heat(15, { legitimacyChange: 10 }, 'negotiation') : { legitimacyChange: 6 },
      },
    ],
  };
};

const createResourceSabotageCrisis = (state: GameState): CrisisEvent => {
  const { id, say, heat } = culpritOf(state);
  const targetZone = pick(state, zonesOf(state).filter(z => z.resources.oil > 3)).id;

  return {
    id: nextId(state, 'crisis_sabotage'),
    type: 'resource_sabotage',
    title: 'A hole in the pipeline',
    short: 'The condolences arrived an hour before the explosion.',
    description: `Something has blown up your oil pipeline ${whereOf(state, targetZone)}. The experts rule out age, weather and seals. ${say(name => `${upper(name)} has sent its condolences. They`, 'Condolences have come in from everywhere. One card is unsigned, and it')} arrived an hour before the explosion.`,
    instigator: id,
    targetZone,
    urgency: 'urgent',
    turnsToRespond: 2,
    timeout: {
      text: 'The leak burns for weeks. Three ministries agree on one thing, that it belongs to the other two.',
      consequences: { economicChange: -55, legitimacyChange: -10, militaryReadinessChange: -10 },
    },
    choices: [
      {
        id: 'military_response',
        label: say(() => 'Break something of theirs', 'Break something of somebody\'s'),
        description: say(
          () => 'Strike their pipes in return. It is simple and loud, and history will call it the plumbing war.',
          'Strike a pipe in return, any pipe. It is simple and loud, and the owner will certainly come forward.'),
        consequences: heat(50, { economicChange: -20, legitimacyChange: -15 }, 'threat'),
        successChance: 70,
        failureConsequences: heat(70, { economicChange: -40, legitimacyChange: -30 }),
      },
      {
        id: 'economic_sanctions',
        label: 'Impose sanctions',
        description: say(
          () => 'It hurts them, and it hurts you. The allies who join in will mention it at dinner for years.',
          'Against persons unknown. It hurts you, and possibly them. The allies who join in will mention it at dinner for years.'),
        consequences: heat(20, { economicChange: -30, legitimacyChange: 15, influenceChange: 20 }),
      },
      {
        id: 'covert_response',
        label: 'Answer in the dark',
        description: say(
          () => 'Something of theirs stops working, and nobody knows why. If somebody finds out why, everybody will.',
          'Something stops working somewhere, and nobody knows why. If somebody finds out why, everybody will.'),
        consequences: {
          influenceChange: 25,
          economicChange: -15,
        },
        successChance: 55,
        failureConsequences: heat(40, { legitimacyChange: -25 }, 'threat'),
      },
      {
        id: 'absorb_loss',
        label: 'Buy a new pipe',
        description: 'Repair it and say nothing. It is the grown-up answer, and they will mistake it for fear.',
        consequences: heat(-10, { economicChange: -40, legitimacyChange: 5, militaryReadinessChange: -10 }),
      },
    ],
  };
};

const createClimateEmergencyCrisis = (state: GameState): CrisisEvent => {
  const { say, heat } = culpritOf(state);
  return {
    id: nextId(state, 'crisis_climate'),
    type: 'nuclear_accident', // Reusing type for similar urgency
    title: 'The ice shelf has left',
    short: 'Nine governments have sent their thoughts. The thoughts were no use.',
    description: 'An ice shelf the size of a small country has broken off and is travelling. Villages along the coast need help now. So far nine governments have sent their thoughts, and the thoughts have not been any use.',
    urgency: 'developing',
    turnsToRespond: 3,
    timeout: {
      text: 'Volunteers do the work, with two boats and a soup kettle, and every channel asks them where you were.',
      consequences: { legitimacyChange: -20, influenceChange: -15 },
    },
    choices: [
      {
        id: 'massive_aid',
        label: 'Send everything that floats',
        description: 'Ships, planes, engineers and no speeches. It costs a fortune, and people will remember it.',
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
        label: 'Send the usual',
        description: 'Tents, generators and a deputy minister. The generators are very popular.',
        consequences: {
          economicChange: -25,
          legitimacyChange: 10,
          influenceChange: 10,
        },
      },
      {
        id: 'exploit_situation',
        label: 'Use the distraction',
        description: 'Everyone is looking at the ice, so your forces move into the new water. Canada, Greenland and Norway look up too early.',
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
        label: 'Bring a chart',
        description: `The chart proves that it was ${say(name => name, 'the ice itself')}. It is a new chart. The ink is still wet, like everything else.`,
        consequences: heat(20, { legitimacyChange: -10, influenceChange: 5 }),
      },
    ],
  };
};

/** Whose spare key the player has, best friend first. */
const ALLIES: Partial<Record<FactionId, readonly FactionId[]>> = {
  usa: ['canada', 'norway'], russia: ['china'], china: ['russia'], eu: ['norway', 'canada'],
};

/**
 * Who calls for help: an old friend, unless it is the very power this match is a quarrel with, or not on speaking terms
 * any more. Null when no friend is left to call.
 */
const allyOf = (state: GameState): FactionId | null => {
  const rival = matchRival(state);
  return (ALLIES[state.playerFaction] ?? ['canada']).find(f => f !== rival && !['crisis', 'conflict'].includes(
    state.relations.find(r => r.factions.includes(state.playerFaction) && r.factions.includes(f))?.tensionLevel ?? 'cooperation')) ?? null;
};

const ALLY_CRISIS = 'crisis_ally';

/** The friend that called, read from the name of the crisis. Null for any other crisis, and for one from an older match. */
export const callerOf = (crisisId: string): FactionId | null => {
  const name = crisisId.startsWith(`${ALLY_CRISIS}_`) ? crisisId.slice(ALLY_CRISIS.length + 1).split('_')[0] : '';
  return name in ADJECTIVES ? name as FactionId : null;
};

const createAlliedRequestCrisis = (state: GameState): CrisisEvent => {
  const { id: enemyFaction, say } = culpritOf(state);
  const allyFaction = allyOf(state)!;
  const allyLeader = leaderOf(allyFaction);
  /** Tension with the friend, and with whoever is pushing it, when that has a name. */
  const between = (enemy: number, ally: number): { faction: FactionId; amount: number }[] =>
    [...(enemyFaction ? [{ faction: enemyFaction, amount: enemy }] : []), { faction: allyFaction, amount: ally }];

  return {
    id: nextId(state, `${ALLY_CRISIS}_${allyFaction}`),
    type: 'allied_request',
    title: 'Your ally is on the phone',
    short: 'The agreement says "at once". They have underlined it.',
    description: `${state.factions[allyFaction].shortName} feels pushed ${say(name => `by ${name}`, 'by somebody, and will not say by whom over the phone,')} and has found your defence agreement in a drawer. Page one says "at once". They have underlined it. If you refuse, the drawer will soon have room for something else.`,
    urgency: 'urgent',
    turnsToRespond: 2,
    timeout: {
      text: 'Your ally finds the silence easy to understand, and asks for its spare key back.',
      consequences: {
        legitimacyChange: -20, influenceChange: -30, tensionChange: [{ faction: allyFaction, amount: 55 }],
      },
    },
    choices: [
      {
        id: 'full_support',
        label: 'Send the fleet',
        description: 'You keep your word in front of everybody. It costs fuel, and your own coast becomes a very quiet place.',
        consequences: {
          tensionChange: between(40, -30),
          economicChange: -30,
          militaryReadinessChange: -15, // Forces committed elsewhere
          legitimacyChange: 15,
          leaderReaction: { leader: allyLeader, context: 'victory' },
        },
      },
      {
        id: 'limited_support',
        label: 'Send one ship and a band',
        description: 'It is help, technically. Your ally counts the ships. It does not take long.',
        consequences: {
          tensionChange: between(20, 10), // They're disappointed
          economicChange: -15,
          militaryReadinessChange: -5,
        },
      },
      {
        id: 'diplomatic_only',
        label: 'Send warm words',
        description: 'You stand beside them in spirit. The spirit has no radar, and your ally has pointed that out.',
        consequences: {
          tensionChange: between(10, 25), // Betrayed
          legitimacyChange: -10,
          influenceChange: -15,
          leaderReaction: { leader: allyLeader, context: 'threat' },
        },
      },
      {
        id: 'refuse',
        label: 'Let it ring',
        description: 'You were in the bath. You save money, and you lose a friend who knows where you live.',
        consequences: {
          tensionChange: [{ faction: allyFaction, amount: 50 }], // Alliance broken
          legitimacyChange: -20,
          influenceChange: -25,
          economicChange: 10, // Saved money
          leaderReaction: { leader: allyLeader, context: 'defeat' },
        },
      },
    ],
  };
};

const createArrestedShipCrisis = (state: GameState): CrisisEvent => {
  const rival = matchRival(state)!;
  const leader = leaderOf(rival);
  const yours = state.zones.svalbard.controller === state.playerFaction;

  return {
    id: nextId(state, SHIP_CRISIS),
    type: 'ship_arrested',
    title: 'A ship under arrest',
    short: 'One side calls it piracy. The judge calls it Wednesday.',
    description: `A court has chained ${article(rival)} ${ADJECTIVES[rival]} research ship to the quay in Svalbard, over another country's unpaid bill. ${upper(named(state, rival))} calls it piracy. The judge calls it Wednesday. ${yours ? 'It is your quay' : 'Norway would rather not say anything alone'}, so everybody is looking at you.`,
    instigator: rival,
    targetZone: 'svalbard',
    urgency: 'urgent',
    turnsToRespond: 2,
    timeout: {
      text: 'The court rules without you. Both sides thank you for nothing, in those words.',
      consequences: { legitimacyChange: -10, influenceChange: -12 },
    },
    choices: [
      {
        id: 'respect_court',
        label: 'Respect the court',
        description: 'The law is the law, even in a hall that is also the cinema. The ship stays, and its owner sulks.',
        consequences: {
          legitimacyChange: 12,
          tensionChange: [{ faction: rival, amount: 20 }],
          leaderReaction: { leader, context: 'threat' },
        },
      },
      {
        id: 'lose_key',
        label: 'Lose the key',
        description: 'The chain is open in the morning and the ship is gone. The night watchman remembers a lot of fog, and only fog.',
        consequences: {
          legitimacyChange: -10,
          tensionChange: [{ faction: rival, amount: -25 }],
          leaderReaction: { leader, context: 'victory' },
        },
      },
      {
        id: 'pay_bill',
        label: 'Offer to pay the bill',
        description: 'Nobody has ever tried this. The court is happy, the owner is suspicious, and your treasury wants a word.',
        consequences: {
          economicChange: -30,
          legitimacyChange: 6,
          tensionChange: [{ faction: rival, amount: -12 }],
        },
      },
      {
        id: 'open_cafe',
        label: 'Put a café on board',
        description: 'If it has to lie there, it can serve waffles. The whole Arctic comes to look. The owner would like its bridge back.',
        consequences: {
          influenceChange: 18,
          tensionChange: [{ faction: rival, amount: 10 }],
          leaderReaction: { leader, context: 'threat' },
        },
      },
    ],
  };
};

/** Who is nervous about a new base: the rival of the match, or nobody. */
const nervous = (state: GameState, amount: number): Pick<CrisisChoice['consequences'], 'tensionChange'> => {
  const rival = matchRival(state);
  return rival ? { tensionChange: [{ faction: rival, amount }] } : {};
};

const createBaseCrisis = (state: GameState): CrisisEvent => {
  const targetZone = pick(state, townsOf(state)).id;

  return {
    id: nextId(state, BASE_CRISIS),
    type: 'base_no_date',
    title: 'The base with no date',
    short: 'The generals announced it. Now they ask what the town is called.',
    description: `Your generals have announced a new base ${whereOf(state, targetZone)}. The mayor of the nearest town asks when, how large and what for. The generals ask what the town is called.`,
    targetZone,
    urgency: 'urgent',
    turnsToRespond: 2,
    timeout: {
      text: 'The base is announced a second time, by somebody else. The mayor writes the question down again, larger.',
      consequences: { legitimacyChange: -8, influenceChange: -8 },
    },
    choices: [
      {
        id: 'give_date',
        label: 'Give a date',
        description: 'Nobody has done this before. The generals now have to build it, and the calendar is on the mayor\'s wall.',
        consequences: { economicChange: -30, militaryReadinessChange: 12, legitimacyChange: 4, ...nervous(state, 10) },
      },
      {
        id: 'hire_local',
        label: 'Hire local firms',
        description: 'They know where the ground is solid and which month not to dig. It costs money now and buys a friendly town.',
        consequences: { economicChange: -20, legitimacyChange: 12 },
      },
      {
        id: 'no_date',
        label: 'Give no date',
        description: 'Free today, and it sounds strong. But the mayor keeps the letter and will ask once more, and the answers get dearer.',
        consequences: { influenceChange: 8 },
      },
      {
        id: 'cancel_base',
        label: 'Cancel it',
        description: 'The base has never been so popular as on the day it is withdrawn. The generals are hurt. They liked the logo.',
        consequences: { influenceChange: -15, ...nervous(state, -15) },
      },
    ],
  };
};

const createBaseAgainCrisis = (state: GameState): CrisisEvent => {
  const base = state.crisisMarks!.base!;
  const { zoneId, since } = base;
  const waited = state.turn - since;
  // Once is once, whatever comes of it.
  state.crisisMarks = { ...state.crisisMarks, base: { ...base, returned: true } };

  return {
    id: nextId(state, `${BASE_CRISIS}_again`),
    type: 'base_no_date',
    title: 'The base still has no date',
    short: 'The mayor is back, with the same question in larger letters.',
    description: `The mayor has written again. It is ${waited} turns since your generals announced a base ${whereOf(state, zoneId)}, and the town has put up a sign: "Future site of something". Tourists photograph it. When, how large, what for, and who pays for the sign?`,
    targetZone: zoneId,
    urgency: 'urgent',
    turnsToRespond: 2,
    timeout: {
      text: 'The town gives up on you and opens a car park on the site. It is ready on time.',
      consequences: { legitimacyChange: -15, influenceChange: -15 },
    },
    choices: [
      {
        id: 'give_date_late',
        label: 'Give a date after all',
        description: 'It is late, and everybody knows it, so the builders charge extra. But there will be a base, and a day.',
        consequences: { economicChange: -50, militaryReadinessChange: 12, ...nervous(state, 10) },
      },
      {
        id: 'hire_local_late',
        label: 'Hire whoever still answers',
        description: 'The good firms have found other work. The rest have found out what you offered last time.',
        consequences: { economicChange: -35, legitimacyChange: 6 },
      },
      {
        id: 'announce_again',
        label: 'Announce it again',
        description: 'A bigger flag, a new logo and the word "soon". The mayor will not write a third time. The newspapers will.',
        consequences: { legitimacyChange: -12, influenceChange: -8 },
      },
      {
        id: 'cancel_base_late',
        label: 'Cancel it',
        description: 'There is nothing to take down except the sign, and the town wants to keep the sign.',
        consequences: { influenceChange: -25, ...nervous(state, -15) },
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

/** Side-neutral wording: the winner and the loser read the same words. */
export const SURPRISE_WORDS: Readonly<Record<CombatSurprise['type'], { title: string; description: string }>> = {
  critical_hit: { title: 'Critical hit', description: 'The attackers knocked out the command post in the first minutes. The defenders finished the battle by group chat.' },
  critical_miss: { title: 'Friendly fire', description: 'The attackers fired on their own side. The report calls it a surprise inspection.' },
  ambush: { title: 'Perfect ambush', description: 'The defenders were looking the other way. The attackers had counted on that, and on lunch.' },
  weather_chaos: { title: 'Arctic storm', description: 'A blizzard swallowed the battlefield and hurt both sides. It is the only one not to claim victory.' },
  heroic_stand: { title: 'Heroic stand', description: 'The defenders held a line that nobody expected to hold. Nobody had told them.' },
  reinforcements: { title: 'Reinforcements arrive', description: 'Fresh forces reached the defenders in the middle of the fight. They had stopped to ask the way.' },
  equipment_failure: { title: 'Equipment failure', description: 'The defenders\' systems froze at the worst moment. It is in the manual, which had also frozen.' },
};

export const rollCombatSurprise = (state: GameState, isAttacker: boolean): CombatSurprise | null => {
  // 20% chance of something dramatic
  if (!chance(state, 20)) return null;

  const surprises: Omit<CombatSurprise, 'title' | 'description'>[] = isAttacker ? [
    { type: 'critical_hit', damageMultiplier: 2.0 },
    { type: 'critical_miss', damageMultiplier: 0.5, bonusEffect: 'self_damage' },
    { type: 'ambush', damageMultiplier: 1.8 },
    { type: 'weather_chaos', damageMultiplier: 1.2, bonusEffect: 'mutual_damage' },
  ] : [
    { type: 'heroic_stand', damageMultiplier: 0.5 },
    { type: 'reinforcements', damageMultiplier: 0.6, bonusEffect: 'defender_boost' },
    { type: 'equipment_failure', damageMultiplier: 1.5 },
  ];

  const surprise = pick(state, surprises);
  return { ...surprise, ...SURPRISE_WORDS[surprise.type] };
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
    description: 'Followed a submarine without being noticed. You know what its crew had for lunch',
    icon: 'sonar',
    rarity: 'rare',
    reward: { influencePoints: 25 },
  },
  cold_war_veteran: {
    id: 'cold_war_veteran',
    name: 'Cold War Veteran',
    description: 'Swapped spies on a bridge at night. Neither of them was a plumber',
    icon: 'eye',
    rarity: 'rare',
    reward: { influencePoints: 20, legitimacy: 5 },
  },
  intelligence_coup: {
    id: 'intelligence_coup',
    name: 'Intelligence Coup',
    description: 'Brought a defector over in one piece, with both suitcases',
    icon: 'files',
    rarity: 'epic',
    reward: { influencePoints: 40 },
  },
  arctic_investor: {
    id: 'arctic_investor',
    name: 'Arctic Investor',
    description: 'Paid for building in Greenland with your own money. Nuuk asked twice whether that was a mistake',
    icon: 'coins',
    rarity: 'common',
    reward: { economicOutput: 30 },
  },
  indigenous_ally: {
    id: 'indigenous_ally',
    name: 'Indigenous Ally',
    description: 'Asked the people who live there, and then did what was agreed. Your ministry is still looking for the trick',
    icon: 'handshake',
    rarity: 'rare',
    reward: { legitimacy: 15, influencePoints: 15 },
  },
  first_blood: {
    id: 'first_blood',
    name: 'First Blood',
    description: 'Won your first battle. The general has already chosen a pose for the statue',
    icon: 'swords',
    rarity: 'common',
    reward: { influencePoints: 10 },
  },
  zone_conqueror: {
    id: 'zone_conqueror',
    name: 'Zone Conqueror',
    description: 'Captured 3 zones from other powers. All three would like a word',
    icon: 'flag',
    rarity: 'rare',
    reward: { influencePoints: 30, economicOutput: 20 },
  },
  nuclear_brinksman: {
    id: 'nuclear_brinksman',
    name: 'Nuclear Brinksman',
    description: 'Let relations sink to crisis and then calmed them down. You may take credit for both',
    icon: 'nuclear',
    rarity: 'epic',
    reward: { legitimacy: 20, influencePoints: 25 },
  },
  arctic_hegemon: {
    id: 'arctic_hegemon',
    name: 'Arctic Hegemon',
    description: 'Held more than half of all Arctic zones. The walruses have been informed',
    icon: 'crown',
    rarity: 'legendary',
    reward: { influencePoints: 50, economicOutput: 50, legitimacy: 20 },
  },
  peacemaker: {
    id: 'peacemaker',
    name: 'Peacemaker',
    description: 'Stayed at cooperation with everybody for 5 turns in a row. The prize went to somebody else',
    icon: 'dove',
    rarity: 'epic',
    reward: { legitimacy: 30 },
  },
  climate_hero: {
    id: 'climate_hero',
    name: 'Climate Champion',
    description: 'Sent everything that floats to a climate disaster, and not one speech',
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
      name: 'A great deal of oil',
      description: 'A drill went down for a soil sample and came up with a career. There is far more oil here than anybody had written down.',
      bonus: { oil: 4 },
      economicBonus: 25,
    },
    {
      name: 'A large gas field',
      description: 'The bubbles in the tea water did not come from the kettle. It is a large gas field, and nobody may light a pipe until further notice.',
      bonus: { gas: 5 },
      economicBonus: 20,
    },
    {
      name: 'Rare earths',
      description: 'Seventeen metals with names that nobody can spell, all in one place. Every telephone in the world now wants to be your friend.',
      bonus: { minerals: 6 },
      economicBonus: 30,
    },
    {
      name: 'A passage without ice',
      description: 'Where the chart says ice there is water, and it leads somewhere useful. The shipping companies are delighted. The chart is embarrassed.',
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
    description: 'It is so cold that the thermometers have gone indoors. Engines, guns and tempers crack on every side.',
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
    description: 'The ice has broken its own record again, and nobody has congratulated it. New water opens, and the lawyers set sail.',
    effects: { globalIceMelt: 5 },
  },
  {
    name: 'Arctic superstorm',
    description: 'A storm the size of a continent sits down on the central Arctic. Asked when it will leave, it gets louder.',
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
    description: 'Greenland lets go of icebergs the size of towns. They drift into the shipping lanes and do not answer the radio.',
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
