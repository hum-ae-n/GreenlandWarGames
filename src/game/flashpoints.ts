// Contested objectives: one zone, one prize and a date. Whoever is strongest there on the day gets it.
import type { FactionId, GameState, MapZone, Resources } from '../types/game';
import { contestFactor } from './acts';
import { neighborsOf } from './adjacency';
import { deltaParts, joinList, shortName } from './commands/effects';
import { ventureIn } from './commands/projects';
import { emit } from './events';
import { eventsThisTurn } from './history';
import { routeOpenedOn, rushingRoutes } from './ice';
import { contestOdds, contestPoints, contestStart } from './modifiers';
import { chance, nextId, pick, random, randomInt } from './rng';
import { MAJOR_FACTIONS, RULES, isBlocked } from './rules';
import { addResources } from './state';

/** A contested objective: a place, a prize and a date. */
export interface Flashpoint {
  id: string;
  zoneId: string;
  title: string;
  /** What decides it, in one sentence. */
  text: string;
  /** What the winner gets, with numbers. */
  prize: string;
  startedTurn: number;
  /** The turn whose end settles it. */
  endsTurn: number;
  /** Points so far. The highest wins. */
  score: Partial<Record<FactionId, number>>;
  winner?: FactionId | null;
  /** Which of the prizes it is. */
  prizeId: PrizeId;
  /** Victory points for the winner. */
  points: number;
}

declare module '../types/game' {
  interface GameState {
    flashpoints?: Flashpoint[];
  }
}

export type PrizeId = 'wreck' | 'pilots' | 'drilling' | 'hearing' | 'builders';

interface Prize {
  id: PrizeId;
  title: (zone: string) => string;
  story: string;
  /** Without the victory points, which every prize has. */
  reward: string;
  when?: (zone: MapZone) => boolean;
  delta?: Partial<Resources>;
  /** Turns with one more action point. */
  extraActions?: number;
  /** Grand project stages at half price. */
  halfPrice?: number;
}

const EXTRA_ACTIONS = 3;
const HALF_PRICE = 2;

const PRIZES: readonly Prize[] = [
  {
    id: 'wreck', title: zone => `Fallen satellite in ${zone}`,
    story: 'Its memory still holds two years of everybody\'s radio traffic.',
    reward: `1 extra action point in each of the next ${EXTRA_ACTIONS} turns`, extraActions: EXTRA_ACTIONS,
  },
  {
    id: 'pilots', title: zone => `Pilot rights for ${zone}`, when: z => z.resources.shipping >= 4,
    story: 'The shipping lines want one flag to guide every convoy through.',
    reward: '45 influence', delta: { influencePoints: 45 },
  },
  {
    id: 'drilling', title: zone => `Test drilling in ${zone}`, when: z => z.resources.oil + z.resources.gas >= 6,
    story: 'The first good core sample will decide where the investors put their money.',
    reward: '100 economy', delta: { economicOutput: 100 },
  },
  {
    id: 'hearing', title: zone => `The hearing on ${zone}`,
    story: 'A court in Hamburg will rule on these waters, and it wants to see who is really there.',
    reward: '14 legitimacy and 20 influence', delta: { legitimacy: 14, influencePoints: 20 },
  },
  {
    id: 'builders', title: zone => `Builders wait in ${zone}`,
    story: 'An idle construction fleet will sign with whoever can keep it safe.',
    reward: `your next ${HALF_PRICE} grand project stages at half price`, halfPrice: HALF_PRICE,
  },
];

const { score: SCORE } = RULES.flashpoints;

export const FLASHPOINT_RULES =
  `At each turn's end: ${SCORE.control} for holding the zone, ${SCORE.unit} for each unit there (${SCORE.maxUnits} at most), `
  + `${SCORE.presence} for a patrol or fortifying there that turn, ${SCORE.venture} for a joint venture there. The most points win; a tie goes to nobody.`;

export const openFlashpoints = (state: GameState): Flashpoint[] =>
  (state.flashpoints ?? []).filter(f => f.winner === undefined);

/** Turns left, this one included. */
export const flashpointTurnsLeft = (state: GameState, flashpoint: Flashpoint): number =>
  Math.max(0, flashpoint.endsTurn - state.turn + 1);

const unitsThere = (state: GameState, faction: FactionId, zoneId: string): number =>
  state.militaryUnits.filter(u => u.owner === faction && u.location === zoneId && u.status !== 'destroyed').length;

export interface FlashpointPart {
  label: string;
  points: number;
}

/** What a power would score in the zone if the turn ended now, part by part. */
export const flashpointParts = (state: GameState, faction: FactionId, zoneId: string): FlashpointPart[] => {
  const units = Math.min(SCORE.maxUnits, unitsThere(state, faction, zoneId) * SCORE.unit);
  const showed = eventsThisTurn(state).some(e =>
    e.kind === 'zone_action' && e.actor === faction && e.zoneId === zoneId && ['patrol', 'fortify'].includes(e.data.actionId));
  return [
    { label: 'holds the zone', points: state.zones[zoneId].controller === faction ? SCORE.control : 0 },
    { label: 'units there', points: units },
    { label: 'patrol or fortify this turn', points: showed ? SCORE.presence : 0 },
    { label: 'joint venture', points: ventureIn(state, faction, zoneId) ? SCORE.venture : 0 },
  ].filter(part => part.points > 0);
};

const scoring = (state: GameState, faction: FactionId, zoneId: string): number =>
  flashpointParts(state, faction, zoneId).reduce((sum, part) => sum + part.points, 0);

/** Null when nobody has scored or the top is shared. */
const leaderOf = (score: Flashpoint['score']): FactionId | null => {
  const rows = MAJOR_FACTIONS.map(f => ({ f, points: score[f] ?? 0 })).sort((a, b) => b.points - a.points);
  return rows[0].points > 0 && rows[0].points > rows[1].points ? rows[0].f : null;
};

export const flashpointLeader = (flashpoint: Flashpoint): FactionId | null => leaderOf(flashpoint.score);

export interface FlashpointRow {
  faction: FactionId;
  points: number;
  /** What it would add if the turn ended now. */
  adding: number;
}

/** Every power with points or something there, highest first. The player is always in it. */
export const flashpointStandings = (state: GameState, flashpoint: Flashpoint): FlashpointRow[] =>
  MAJOR_FACTIONS.map(faction => ({
    faction, points: flashpoint.score[faction] ?? 0, adding: scoring(state, faction, flashpoint.zoneId),
  })).filter(row => row.points > 0 || row.adding > 0 || row.faction === state.playerFaction)
    .sort((a, b) => b.points - a.points || b.adding - a.adding);

// --- Opening ---

/** A power can reach a zone it holds or borders, and one with its units in it or next to it. */
export const canContest = (state: GameState, faction: FactionId, zoneId: string): boolean => {
  const near = [zoneId, ...neighborsOf(zoneId)];
  return near.some(id => state.zones[id].controller === faction) ||
    state.militaryUnits.some(u => u.owner === faction && u.status !== 'destroyed' && near.includes(u.location));
};

/** Opens a contest somewhere, or on one of `only`. Returns false when no zone or no time is left for it. */
const openOne = (state: GameState, only?: readonly string[]): boolean => {
  const { turns: [shortest, longest] } = RULES.flashpoints;
  const points = contestPoints(state, RULES.flashpoints.points) * contestFactor(state);
  const room = RULES.maxTurns - state.turn;
  if (room < shortest) return false;
  const used = new Set((state.flashpoints ?? []).map(f => f.zoneId));
  const open = Object.values(state.zones)
    .filter(z => !isBlocked(state, z.id) && (only ? only.includes(z.id) : !used.has(z.id)))
    .map(zone => ({ zone, powers: MAJOR_FACTIONS.filter(f => canContest(state, f, zone.id)) }));
  // On a route that has just opened a second contest, or one with a single power near, is better than none.
  const rows = [
    open.filter(row => !used.has(row.zone.id) && row.powers.length >= 2),
    ...(only ? [open.filter(row => row.powers.length >= 2), open.filter(row => row.powers.length >= 1)] : []),
  ].find(list => list.length > 0);
  if (!rows) return false;
  // The player should have a stake in it whenever that is possible.
  const mine = rows.filter(row => row.powers.includes(state.playerFaction));
  const zone = [...(mine.length > 0 ? mine : rows)]
    .map(row => ({ ...row, order: random(state) ** (1 / row.powers.length) }))
    .sort((a, b) => b.order - a.order)[0].zone;
  const last = (state.flashpoints ?? []).slice(-1)[0]?.prizeId;
  const prize = pick(state, PRIZES.filter(p =>
    p.id !== last && (!p.when || p.when(zone))
    // Half-price stages are worth nothing once there is no time left to build.
    && (!p.halfPrice || state.turn <= RULES.maxTurns - 7)));
  const turns = Math.min(room, randomInt(state, shortest, longest));
  const flashpoint: Flashpoint = {
    id: nextId(state, 'flashpoint'), zoneId: zone.id, prizeId: prize.id, points,
    title: prize.title(zone.name), text: prize.story, prize: `${points} victory points and ${prize.reward}`,
    startedTurn: state.turn + 1, endsTurn: state.turn + turns,
    score: Object.fromEntries(MAJOR_FACTIONS.flatMap(f => (contestStart(state, f) > 0 ? [[f, contestStart(state, f)]] : []))),
  };
  (state.flashpoints ??= []).push(flashpoint);
  emit(state, {
    kind: 'flashpoint', actor: 'world', zoneId: zone.id, importance: 3, title: flashpoint.title,
    text: `${prize.story} The strongest power in ${zone.name} after turn ${flashpoint.endsTurn} wins ${flashpoint.prize}.`,
    data: { flashpointId: flashpoint.id, status: 'opened' },
  });
  return true;
};

/** A route that opened a short while ago and has had no contest since. */
const freshRoute = (state: GameState): readonly string[] | undefined =>
  rushingRoutes(state).find(route => !(state.flashpoints ?? []).some(f =>
    route.zones.includes(f.zoneId) && f.startedTurn > routeOpenedOn(state, route.id)!))?.zones;

// --- Settling ---

const give = (state: GameState, winner: FactionId, prize: Prize): string => {
  const parts: string[] = [];
  if (prize.delta) {
    const before = { ...state.factions[winner].resources };
    addResources(state, winner, prize.delta);
    const after = state.factions[winner].resources;
    parts.push(...deltaParts(Object.fromEntries(
      (Object.keys(prize.delta) as (keyof Resources)[]).map(k => [k, after[k] - before[k]]))));
  }
  if (prize.extraActions) {
    (state.extraActionUntil ??= {})[winner] = state.turn + prize.extraActions;
    parts.push(prize.reward);
  }
  if (prize.halfPrice) {
    (state.projectGrants ??= {})[winner] = (state.projectGrants?.[winner] ?? 0) + prize.halfPrice;
    parts.push(`the next ${prize.halfPrice} grand project stages at half price`);
  }
  return joinList(parts);
};

const settle = (state: GameState, flashpoint: Flashpoint): void => {
  const winner = leaderOf(flashpoint.score);
  flashpoint.winner = winner;
  const zone = state.zones[flashpoint.zoneId].name;
  const prize = PRIZES.find(p => p.id === flashpoint.prizeId);
  const top = Math.max(0, ...MAJOR_FACTIONS.map(f => flashpoint.score[f] ?? 0));
  if (!winner || !prize) {
    const tied = MAJOR_FACTIONS.filter(f => top > 0 && flashpoint.score[f] === top).map(f => shortName(state, f));
    emit(state, {
      kind: 'flashpoint', actor: 'world', zoneId: flashpoint.zoneId, importance: 2,
      title: tied.length > 0 ? `Nobody wins ${zone}` : `Nobody came to ${zone}`,
      text: tied.length > 0
        ? `${joinList(tied)} are level at ${top}, so the prize is withdrawn.`
        : 'No power scored there, so the prize is withdrawn.',
      data: { flashpointId: flashpoint.id, status: 'settled', winner: null },
    });
    return;
  }
  const won = give(state, winner, prize);
  const second = MAJOR_FACTIONS.filter(f => f !== winner && (flashpoint.score[f] ?? 0) > 0)
    .sort((a, b) => (flashpoint.score[b] ?? 0) - (flashpoint.score[a] ?? 0))[0];
  emit(state, {
    kind: 'flashpoint', actor: winner, zoneId: flashpoint.zoneId, importance: 3, target: second,
    title: `${shortName(state, winner)} wins the contest for ${zone}`,
    text: `${top} points${second ? ` against ${flashpoint.score[second]} for ${shortName(state, second)}` : ', unopposed'}. It gets ${
      flashpoint.points} victory points${won ? ` and ${won}` : ''}.`,
    data: { flashpointId: flashpoint.id, status: 'settled', winner },
  });
};

const scoreTurn = (state: GameState, flashpoint: Flashpoint): void => {
  const before = leaderOf(flashpoint.score);
  MAJOR_FACTIONS.forEach(f => {
    const points = scoring(state, f, flashpoint.zoneId);
    if (points > 0) flashpoint.score[f] = (flashpoint.score[f] ?? 0) + points;
  });
  if (state.turn >= flashpoint.endsTurn) {
    settle(state, flashpoint);
    return;
  }
  const now = leaderOf(flashpoint.score);
  if (now === before) return;
  const mine = now === state.playerFaction || before === state.playerFaction;
  const zone = state.zones[flashpoint.zoneId].name;
  const left = flashpoint.endsTurn - state.turn;
  emit(state, {
    kind: 'flashpoint', actor: now ?? 'world', zoneId: flashpoint.zoneId, target: before ?? undefined, importance: mine ? 2 : 1,
    title: now ? `${shortName(state, now)} leads the contest for ${zone}` : `The contest for ${zone} is level`,
    text: `${joinList(MAJOR_FACTIONS.filter(f => flashpoint.score[f]).sort((a, b) => flashpoint.score[b]! - flashpoint.score[a]!)
      .map(f => `${shortName(state, f)} ${flashpoint.score[f]}`))}. ${left} ${left === 1 ? 'turn' : 'turns'} to go.`,
    data: { flashpointId: flashpoint.id, status: 'lead', winner: now },
  });
};

/** Opens, scores and settles them. Called by resolveTurn after runRivals. */
export const stepFlashpoints = (state: GameState): void => {
  openFlashpoints(state).forEach(f => scoreTurn(state, f));
  const next = state.turn + 1;
  if (openFlashpoints(state).length > 0 || next < RULES.flashpoints.fromTurn) return;
  const route = freshRoute(state);
  if (route && openOne(state, route)) return;
  if ((state.flashpoints ?? []).length === 0 || chance(state, contestOdds(state, RULES.flashpoints.chance))) openOne(state);
};

// --- For the rivals and the total ---

/** 0-100: how much a power gains by being strong in this zone now, from flashpoints and grand projects. */
export const objectiveValue = (state: GameState, faction: FactionId, zoneId: string): number => {
  const contest = openFlashpoints(state).find(f => f.zoneId === zoneId);
  let value = 0;
  if (contest) {
    const left = flashpointTurnsLeft(state, contest);
    const mine = contest.score[faction] ?? 0;
    const best = Math.max(0, ...MAJOR_FACTIONS.filter(f => f !== faction).map(f => contest.score[f] ?? 0));
    const most = SCORE.control + SCORE.maxUnits + SCORE.presence;
    // Nobody spends on a race that is over, won or lost.
    const open = mine + most * left >= best && best + most * left >= mine;
    value += open ? Math.min(75, 45 + (4 - Math.min(4, left)) * 8 + (Math.abs(mine - best) <= most ? 6 : 0)) : 0;
  }
  const finished = (state.grandProjects ?? []).filter(p => p.owner && p.zoneId === zoneId).length;
  return Math.min(100, value + finished * 40);
};

export const flashpointPoints = (state: GameState, faction: FactionId): number =>
  (state.flashpoints ?? []).reduce((sum, f) => sum + (f.winner === faction ? f.points ?? 0 : 0), 0);
