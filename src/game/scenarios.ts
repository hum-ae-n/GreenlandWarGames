// Short matches with a start and three orders of their own. A scenario is an ordinary match that begins on a later turn: this file
// sets the table once and afterwards only reads. No rule knows about it. Words are in data/scenarios.ts, interfaces in docs/v3/CONTRACTS.md, section 10.
import { SCENARIOS, scenarioInfo } from '../data/scenarios';
import type { ScenarioId } from '../data/scenarios';
import type { FactionId, GameState, Resources, TensionLevel } from '../types/game';
import type { Ambition } from './ambitions';
import { nuclearHeat, readinessFor, tensionPercent } from './drama';
import { emit } from './events';
import { recordTurn, trackOf } from './history';
import type { TurnSummary } from './history';
import { MAJOR_FACTIONS, RULES, refreshActionPoints } from './rules';
import type { GameSession } from './session';
import { calculateVictoryPoints, getTensionBetween, newTreaties, setZoneController } from './state';
import { syncTechs } from './technology';
import { treatiesOf } from './treaties';
import { finalTable } from './victory';

export { SCENARIOS } from '../data/scenarios';
export type { ScenarioId, ScenarioInfo } from '../data/scenarios';

declare module '../types/game' {
  interface GameState {
    /** Set for a scenario. Missing in every other match. */
    scenario?: ScenarioId;
  }
}

// --- The starts ---

interface Setup {
  ice: number;
  /** Who holds what, where that differs from an ordinary start. */
  owners?: Record<string, FactionId>;
  resources: Partial<Record<FactionId, Partial<Resources>>>;
  relations: readonly (readonly [a: FactionId, b: FactionId, level: TensionLevel, value: number])[];
  /** Names from the ordinary start that do not exist yet on this date. */
  unsigned?: readonly (readonly [a: FactionId, b: FactionId, name: string])[];
  /** What the player's laboratories have finished. */
  techs: readonly string[];
  /** Economy earned on the turn before, as every power remembers it. */
  income: Partial<Record<FactionId, number>>;
  /** Rivals that have told the world what they want. */
  ambitions?: Partial<Record<FactionId, Ambition['id']>>;
  /** Units that stand somewhere else than on an ordinary first day. */
  moved?: Record<string, string>;
  /** Garrisons of the holder that differ from an ordinary first day. */
  garrisons?: Record<string, number>;
  campaigns?: readonly { zoneId: string; by: FactionId; support: number }[];
}

/** What nobody great has fetched by the middle of a match, somebody small has. It leaves less to pick up for a power that has much already. */
const QUIET_CORNERS: Record<string, FactionId> = { giuk_gap: 'norway', fram_strait: 'denmark', high_arctic_west: 'canada' };

const SETUPS: Readonly<Record<ScenarioId, Setup>> = {
  january_2026: {
    ice: 72,
    owners: QUIET_CORNERS,
    resources: {
      usa: { influencePoints: 95, economicOutput: 100, legitimacy: 65 },
      russia: { influencePoints: 50, economicOutput: 110 },
      china: { influencePoints: 90, economicOutput: 180 },
      eu: { influencePoints: 90, economicOutput: 190 },
    },
    relations: [
      ['usa', 'denmark', 'crisis', 30], ['usa', 'eu', 'competition', 70], ['usa', 'norway', 'competition', 40],
      ['usa', 'canada', 'cooperation', 35], ['usa', 'nato', 'cooperation', 90],
    ],
    // It was signed in September of that year.
    unsigned: [['usa', 'denmark', 'New York Agreement 2026']],
    techs: ['arctic_council_influence', 'indigenous_partnerships', 'offshore_drilling'],
    income: { usa: 60, russia: 45, china: 60, eu: 60 },
    ambitions: { china: 'economic', russia: 'military' },
    campaigns: [{ zoneId: 'nsr_east', by: 'china', support: 40 }, { zoneId: 'nsr_west', by: 'eu', support: 40 }],
  },
  winter_convoy: {
    ice: 68,
    owners: {
      ...QUIET_CORNERS, kara: 'eu', fram_strait: 'eu', high_arctic_west: 'eu', chukchi_ru: 'usa', laptev: 'china', high_arctic_east: 'china', lomonosov_ridge: 'china',
    },
    resources: {
      russia: { influencePoints: 95, economicOutput: 250, icebreakerCapacity: 2, legitimacy: 50 },
      usa: { influencePoints: 40, economicOutput: 110 },
      china: { influencePoints: 60, economicOutput: 160 },
      eu: { influencePoints: 60, economicOutput: 160 },
    },
    relations: [['russia', 'china', 'cooperation', 70]],
    techs: ['offshore_drilling', 'arctic_shipping_routes'],
    income: { usa: 60, russia: 50, china: 70, eu: 65 },
    ambitions: { china: 'economic' },
    // It went to help somebody else.
    moved: { russia_unit_5: 'murmansk', russia_unit_3: 'east_siberian' },
    garrisons: { east_siberian: 24, nsr_east: 16 },
    campaigns: [{ zoneId: 'nsr_east', by: 'china', support: 5 }],
  },
  purely_scientific: {
    ice: 60,
    owners: {
      high_arctic_east: 'china', lomonosov_ridge: 'china', laptev: 'china',
      fram_strait: 'eu', nsr_west: 'eu', high_arctic_west: 'usa', chukchi_ru: 'usa', north_pole: 'russia', kara: 'eu',
    },
    resources: {
      china: { influencePoints: 40, economicOutput: 130 },
      usa: { influencePoints: 45, economicOutput: 150 },
      russia: { influencePoints: 45, economicOutput: 140 },
      eu: { influencePoints: 40, economicOutput: 160 },
    },
    relations: [['usa', 'china', 'confrontation', 70], ['russia', 'eu', 'crisis', 20], ['russia', 'china', 'competition', 30]],
    techs: ['offshore_drilling', 'polar_research_stations'],
    income: { usa: 65, russia: 60, china: 80, eu: 70 },
    ambitions: { eu: 'diplomatic', russia: 'military' },
  },
  twenty_seven_jumpers: {
    ice: 70,
    owners: QUIET_CORNERS,
    resources: {
      eu: { influencePoints: 100, economicOutput: 110 },
      russia: { influencePoints: 50, economicOutput: 80 },
      usa: { influencePoints: 60, economicOutput: 150 },
      china: { influencePoints: 80, economicOutput: 190 },
    },
    relations: [['russia', 'eu', 'confrontation', 90], ['eu', 'canada', 'competition', 30]],
    techs: ['arctic_council_influence', 'indigenous_partnerships'],
    income: { usa: 60, russia: 40, china: 70, eu: 40 },
    ambitions: { russia: 'military' },
    campaigns: [{ zoneId: 'nsr_east', by: 'china', support: 40 }],
  },
};

/** Units find a quay of their own when their zone has changed hands. */
const HOMES: Partial<Record<FactionId, string>> = { russia: 'murmansk' };

/** Called once by createSession, before rivals choose their first plans. */
export const applyScenario = (session: GameSession, id: ScenarioId): void => {
  const info = scenarioInfo(id);
  const setup = SETUPS[id];
  const { game, tech } = session;
  if (!info || !setup || game.playerFaction !== info.faction) return;
  game.scenario = id;

  // Everything below is dated on the turn before the first, so that the match has a yesterday.
  game.turn = info.startTurn - 1;
  game.globalIceExtent = setup.ice;
  for (const [zoneId, owner] of Object.entries(setup.owners ?? {})) setZoneController(game, zoneId, owner);
  for (const unit of game.militaryUnits) {
    unit.location = setup.moved?.[unit.id] ?? unit.location;
    const holder = game.zones[unit.location].controller;
    if (setup.owners && holder !== unit.owner && HOMES[unit.owner]) unit.location = HOMES[unit.owner]!;
  }
  for (const [zoneId, size] of Object.entries(setup.garrisons ?? {})) game.zones[zoneId].militaryPresence = { [game.zones[zoneId].controller!]: size };
  for (const [faction, resources] of Object.entries(setup.resources)) Object.assign(game.factions[faction as FactionId].resources, resources);
  for (const [a, b, level, value] of setup.relations) {
    const relation = getTensionBetween(game, a, b)!;
    relation.tensionLevel = level;
    relation.tensionValue = value;
  }
  for (const [a, b, name] of setup.unsigned ?? []) {
    const relation = getTensionBetween(game, a, b)!;
    relation.treaties = relation.treaties.filter(t => t !== name);
  }

  const { icebreakerCapacity } = game.factions[info.faction].resources;
  tech.researched = [...setup.techs];
  syncTechs(game, tech);
  // The icebreakers are part of the story, whatever the laboratories say.
  if (setup.resources[info.faction]?.icebreakerCapacity !== undefined) game.factions[info.faction].resources.icebreakerCapacity = icebreakerCapacity;

  for (const [faction, ambition] of Object.entries(setup.ambitions ?? {}))
    game.ambitions = { ...game.ambitions, [faction]: { id: ambition, declaredTurn: game.turn, stepsDone: 0 } };
  if (setup.campaigns) game.campaigns = setup.campaigns.map(({ zoneId, by, support }) => ({
    zoneId, by, support, against: game.zones[zoneId].controller!, startedTurn: game.turn, lastTurn: game.turn,
  }));

  const track = trackOf(game);
  track.income = { ...setup.income };
  track.firstIncome = { ...setup.income };
  track.heldZone = (Object.keys(game.factions) as FactionId[]).filter(f => game.factions[f].controlledZones.length > 0);
  game.nuclearReadiness = readinessFor(nuclearHeat(game).heat);
  track.lastReadiness = game.nuclearReadiness;
  for (const faction of Object.keys(game.factions) as FactionId[]) game.factions[faction].victoryPoints = calculateVictoryPoints(game, faction);

  // Yesterday's news, and yesterday's line in the history: the first front page, the trend and the replay begin with them.
  emit(game, { kind: 'world', actor: 'world', importance: 2, title: info.before.title, text: info.before.text, data: { eventId: 'scenario' } });
  recordTurn(game);
  game.log = [...(game.log ?? []), ...(game.eventQueue ?? [])];
  game.eventQueue = [];

  game.turn = info.startTurn;
  game.season = info.startTurn % 2 === 1 ? 'summer' : 'winter';
  game.year = info.startYear;
  refreshActionPoints(game);
};

// --- The orders ---

export interface ScenarioOrder {
  text: string;
  have: number;
  need: number;
  state: 'open' | 'done' | 'lost';
  /** The lower the better: `have` has to come down to `need`. */
  atMost?: boolean;
  /** `have` is a place in the table: 1 is first. */
  place?: boolean;
  /** Where it stands, in words: "1 of 3 zones held". */
  now: string;
}

type Reading = Omit<ScenarioOrder, 'text'>;
type Judge = (session: GameSession, startTurn: number) => Reading;

const TAXED: readonly FactionId[] = ['canada', 'norway', 'denmark', 'eu', 'nato'];
/** Where the four ships are, and the way out. */
const WATERS = ['east_siberian', 'nsr_east'];

/** Every finished turn that was really played. */
const played = (game: GameState, startTurn: number): TurnSummary[] => (game.turnHistory ?? []).filter(t => t.turn >= startTurn);

/** Judged when the match is over, whoever ended it and however. */
const atTheEnd = (game: GameState, fits: boolean): Reading['state'] => (!game.outcome ? 'open' : fits ? 'done' : 'lost');

/** Counts from the moment it is reached. Lost when the date has passed. */
const byTurn = (game: GameState, met: boolean, lastTurn: number): Reading['state'] =>
  (met ? 'done' : game.outcome || game.turn > lastTurn ? 'lost' : 'open');

const PLACES = ['1st', '2nd', '3rd', '4th'];

const first: Judge = ({ game }) => {
  const have = finalTable(game).findIndex(row => row.faction === game.playerFaction) + 1;
  return { have, need: 1, place: true, now: `${PLACES[have - 1]} of ${MAJOR_FACTIONS.length}`, state: atTheEnd(game, have === 1) };
};

const TENSION = 43;
const calmGreenland: Judge = ({ game }) => {
  const { tensionLevel, tensionValue } = getTensionBetween(game, 'usa', 'denmark')!;
  const have = tensionPercent(tensionLevel, tensionValue);
  return { have, need: TENSION, atMost: true, now: `Now ${have}`, state: atTheEnd(game, have <= TENSION) };
};

const PEN = 1;
const friendsAgain: Judge = ({ game }) => {
  const have = treatiesOf(game, 'usa').filter(t => t.signedInMatch && !t.suspended && TAXED.includes(t.partner)).length;
  return { have, need: PEN, now: `${have} of ${PEN}`, state: atTheEnd(game, have >= PEN) };
};

const keepShips: Judge = ({ game }, startTurn) => {
  const have = WATERS.filter(id => game.zones[id].controller === 'russia').length;
  // One evening under another flag is enough. The ministry reads the papers.
  const lost = have < WATERS.length || played(game, startTurn).some(t => WATERS.some(id => t.owners[id] !== 'russia'));
  return { have, need: WATERS.length, now: `${have} of ${WATERS.length} held`, state: lost ? 'lost' : game.outcome ? 'done' : 'open' };
};

const FLEET = { need: 8, lastTurn: 17 };
const buildFleet: Judge = ({ game }, startTurn) => {
  const now = Math.floor(game.factions.russia.resources.icebreakerCapacity);
  const met = now >= FLEET.need && game.turn <= FLEET.lastTurn
    || played(game, startTurn).some(t => t.turn <= FLEET.lastTurn && t.player.icebreakerCapacity >= FLEET.need);
  return { have: now, need: FLEET.need, now: `${now} of ${FLEET.need}`, state: byTurn(game, met, FLEET.lastTurn) };
};

const PAPERS = { need: 6, lastTurn: 18 };
const publish: Judge = ({ game, tech }) => {
  const have = tech.researched.length;
  // Finished work is never lost, and the log knows its date. The first ones are older than the match.
  const inTime = have - (game.log ?? []).filter(e => e.kind === 'research' && e.data.status === 'completed' && e.turn > PAPERS.lastTurn).length;
  return { have, need: PAPERS.need, now: `${have} of ${PAPERS.need}`, state: byTurn(game, inTime >= PAPERS.need, PAPERS.lastTurn) };
};

const VOTES = 2;
const winVote: Judge = ({ game }) => {
  const have = game.votesWon?.china ?? 0;
  return { have, need: VOTES, now: `${have} of ${VOTES}`, state: byTurn(game, have >= VOTES, RULES.maxTurns) };
};

const TREATIES = 4;
const sign: Judge = ({ game }) => {
  const have = newTreaties(game, 'eu');
  return { have, need: TREATIES, now: `${have} of ${TREATIES}`, state: atTheEnd(game, have >= TREATIES) };
};

const HEATING = 65;
const payForHeating: Judge = ({ game }) => {
  const have = Math.max(0, Math.round(game.track?.income.eu ?? 0));
  return { have, need: HEATING, now: `${have} last turn`, state: atTheEnd(game, have >= HEATING) };
};

/** In the order of the texts in data/scenarios.ts. */
const JUDGES: Readonly<Record<ScenarioId, readonly Judge[]>> = {
  january_2026: [calmGreenland, friendsAgain, first],
  winter_convoy: [keepShips, buildFleet, first],
  purely_scientific: [publish, winVote, first],
  twenty_seven_jumpers: [sign, payForHeating, first],
};

/** The three orders as they stand. Empty in an ordinary match. Pure. */
export const scenarioOrders = (session: GameSession): ScenarioOrder[] => {
  const info = SCENARIOS.find(s => s.id === session.game.scenario);
  return info ? JUDGES[info.id].map((judge, i) => ({ text: info.orders[i], ...judge(session, info.startTurn) })) : [];
};

/** Orders fulfilled when the match is over, 0-3. */
export const scenarioStars = (session: GameSession): number =>
  (session.game.outcome ? scenarioOrders(session).filter(o => o.state === 'done').length : 0);
