// The race for orbit: launches, jamming, and free internet for countries that never asked. What it is worth is in orbit.ts.
// The player and the rivals use the same functions and pay the same prices.
import type { FactionId, GameState } from '../types/game';
import { neighborsOf, zoneDistance } from './adjacency';
import { describeTension, isHostile, joinList, refuse, relationOf, shortName, verdict } from './commands/effects';
import { emit } from './events';
import { banned } from './modifiers';
import {
  CLIENTS, SATELLITES, SPACE, clientsOf, covers, isUnder, jamOver, jamsOn, programmeOf, providerOf, serves, tierOf,
} from './orbit';
import type { Programme, SpaceState } from './orbit';
import { MAJOR_FACTIONS, RULES, canPay, markUsed, onceKey, pay, wasUsed } from './rules';
import type { ActionCost } from './rules';
import type { CommandPreview } from './session';
import { updateTension } from './state';

const skyOf = (state: GameState): SpaceState => (state.space ??= { programmes: {}, jams: [], clients: {} });

const change = (state: GameState, faction: FactionId, patch: Partial<Programme>): void => {
  skyOf(state).programmes[faction] = { ...programmeOf(state, faction), ...patch };
};

const own = (faction: FactionId): { launch?: number; jam?: number; rest?: number; offer?: number } =>
  (SPACE.own as Partial<Record<FactionId, object>>)[faction] ?? {};

// ---------------------------------------------------------------- launches

export interface NextLaunch { name: string; points: number; spare: boolean }

/** What this power would launch next, or null when the sky is full. */
export const nextLaunch = (state: GameState, faction: FactionId): NextLaunch | null => {
  const { tier, spares } = programmeOf(state, faction);
  if (tier < SPACE.tiers.length) return { name: SPACE.tiers[tier].name, points: SPACE.tiers[tier].points, spare: false };
  return spares < SPACE.spare.most ? { name: 'Spare batch', points: SPACE.spare.points, spare: true } : null;
};

/** What a tier costs this power, whether it is next or not. */
export const tierPrice = (faction: FactionId, tier: number): number =>
  Math.round(SPACE.tiers[tier - 1].cost * (own(faction).launch ?? 1));

export const launchCost = (state: GameState, faction: FactionId): ActionCost => {
  const { tier, spares } = programmeOf(state, faction);
  const eo = tier < SPACE.tiers.length ? tierPrice(faction, tier + 1)
    : Math.min(RULES.economyCap, Math.round((SPACE.spare.cost + spares * SPACE.spare.dearer) * (own(faction).launch ?? 1)));
  return { ap: 1, eo };
};

/** The first turn on which this power can launch again. */
export const launchReady = (state: GameState, faction: FactionId): number => {
  const { lastLaunch, groundedUntil = 0 } = programmeOf(state, faction);
  return Math.max(SPACE.fromTurn, groundedUntil, lastLaunch === undefined ? 0 : lastLaunch + 1 + (own(faction).rest ?? SPACE.rest));
};

export const checkLaunch = (state: GameState, actor: FactionId): CommandPreview => {
  const cost = launchCost(state, actor);
  if (!MAJOR_FACTIONS.includes(actor)) return refuse(cost, 'Only the great powers have rockets that go up.');
  const rule = banned(state, actor, 'space_launch');
  if (rule) return refuse(cost, rule);
  if (!nextLaunch(state, actor)) return refuse(cost, 'The sky is full. Astronomers have asked you to stop.');
  const ready = launchReady(state, actor);
  if (state.turn < ready) return refuse(cost, state.turn < SPACE.fromTurn ? `The launch pad opens on turn ${ready}.` : `The next rocket is ready on turn ${ready}.`);
  return verdict(cost, canPay(state, actor, cost));
};

/** Assumes checkLaunch passed. The satellites work at once, and new ones do not listen to old jammers. */
export const performLaunch = (state: GameState, actor: FactionId): void => {
  const next = nextLaunch(state, actor)!;
  const cost = launchCost(state, actor);
  const { tier, spares } = programmeOf(state, actor);
  const freed = jamsOn(state, actor).length;
  pay(state, actor, cost);
  change(state, actor, { ...(next.spare ? { spares: spares + 1 } : { tier: tier + 1 }), lastLaunch: state.turn });
  const sky = skyOf(state);
  sky.jams = sky.jams.filter(j => j.on !== actor);
  const name = shortName(state, actor);
  const seen = Object.keys(state.zones).filter(id => isUnder(state, actor, id)).length;
  emit(state, {
    kind: 'space', actor, importance: actor === state.playerFaction ? 2 : 1,
    title: `${name} launches ${SATELLITES[actor]}: ${next.name}`,
    text: `${cost.eo} economy went up. +${next.points} points. ${next.spare ? 'Nobody needed them, and they are very shiny.' : `${seen} zones are covered now.`}${
      freed > 0 ? ' The new ones do not listen to the old jammers.' : ''}`,
    data: { act: 'launch', tier: tierOf(state, actor), by: actor },
  });
};

// ---------------------------------------------------------------- jamming

export const jamCost = (faction: FactionId): ActionCost => {
  const share = own(faction).jam ?? 1;
  return { ap: 1, ip: Math.round(SPACE.jam.ip * share), eo: Math.round(SPACE.jam.eo * share) };
};

/** A jammer needs somewhere to stand: a zone or a unit next door, or satellites of one's own above. */
const canPointAt = (state: GameState, actor: FactionId, zoneId: string): boolean =>
  covers(state, actor, zoneId) || [zoneId, ...neighborsOf(zoneId)].some(id => state.zones[id].controller === actor
    || state.militaryUnits.some(u => u.owner === actor && u.location === id && u.status !== 'destroyed'));

export const checkJam = (state: GameState, actor: FactionId, target: FactionId, zoneId: string): CommandPreview => {
  const cost = jamCost(actor);
  const zone = state.zones[zoneId];
  if (!zone || !MAJOR_FACTIONS.includes(actor) || !MAJOR_FACTIONS.includes(target)) return refuse(cost, 'There is nothing to jam.');
  if (target === actor) return refuse(cost, 'Your own satellites are bad enough without help.');
  const rule = banned(state, actor, 'space_jam');
  if (rule) return refuse(cost, rule);
  if (tierOf(state, target) === 0) return refuse(cost, `${shortName(state, target)} has nothing up there yet.`);
  if (jamOver(state, target, zoneId)) return refuse(cost, `${zone.name} is jammed already.`);
  if (!isUnder(state, target, zoneId)) return refuse(cost, `${shortName(state, target)} does not cover ${zone.name}.`);
  if (!canPointAt(state, actor, zoneId)) return refuse(cost, `You need a zone, a unit or satellites near ${zone.name}.`);
  if (wasUsed(state, onceKey(actor, 'space_jam', 'self'))) return refuse(cost, 'One jammer a turn. It has to cool down.');
  return verdict(cost, canPay(state, actor, cost));
};

/** Assumes checkJam passed. */
export const performJam = (state: GameState, actor: FactionId, target: FactionId, zoneId: string): void => {
  pay(state, actor, jamCost(actor));
  markUsed(state, onceKey(actor, 'space_jam', 'self'));
  const untilTurn = state.turn + (tierOf(state, target) >= SPACE.sturdy.tier ? SPACE.sturdy.turns : SPACE.jam.turns);
  skyOf(state).jams.push({ by: actor, on: target, zoneId, untilTurn });
  const name = state.zones[zoneId].name;
  emit(state, {
    kind: 'space', actor, target, zoneId, importance: [actor, target].includes(state.playerFaction) ? 2 : 1,
    title: `${shortName(state, actor)} jams ${SATELLITES[target]} over ${name}`,
    text: `${shortName(state, target)} has no satellites there or in the zones around it until turn ${untilTurn} is over. A new launch ends it.`,
    data: { act: 'jam', tier: tierOf(state, target), by: actor },
  });
  updateTension(state, actor, target, SPACE.jam.tension);
};

/** Zones worth jamming: those that take the most working coverage from the target, its own zones first. */
export const jamTargets = (state: GameState, actor: FactionId, target: FactionId): string[] => {
  const worth = (zoneId: string): number => [zoneId, ...neighborsOf(zoneId)].filter(id => covers(state, target, id))
    .reduce((sum, id) => sum + (state.zones[id].controller === target ? 4 : 1), 0);
  return Object.keys(state.zones).filter(id => isUnder(state, target, id) && !jamOver(state, target, id) && canPointAt(state, actor, id))
    .map(id => ({ id, value: worth(id) })).sort((a, b) => b.value - a.value || a.id.localeCompare(b.id)).map(row => row.id);
};

// ---------------------------------------------------------------- customers

export const offerCost = (faction: FactionId): ActionCost => {
  const share = own(faction).offer ?? 1;
  return { ap: 1, ip: Math.round(SPACE.offer.ip * share), eo: Math.round(SPACE.offer.eo * share) };
};

export const checkOffer = (state: GameState, actor: FactionId, partner: FactionId): CommandPreview => {
  const cost = offerCost(actor);
  if (!MAJOR_FACTIONS.includes(actor) || !CLIENTS.includes(partner)) return refuse(cost, 'They have satellites of their own.');
  const rule = banned(state, actor, 'space_offer');
  if (rule) return refuse(cost, rule);
  const name = shortName(state, partner);
  const holder = providerOf(state, partner);
  if (holder === actor) return refuse(cost, `${name} is your customer already.`);
  if (!Object.values(state.zones).some(z => z.controller === partner)) return refuse(cost, `${name} has no zone left to receive anything in.`);
  if (!serves(state, actor, partner)) return refuse(cost, `Your satellites do not reach ${name} now.`);
  if (isHostile(relationOf(state, actor, partner))) return refuse(cost, `${name} does not take presents from you.`);
  if (holder && serves(state, holder, partner) && tierOf(state, actor) <= tierOf(state, holder))
    return refuse(cost, `${name} is happy with ${shortName(state, holder)}. Launch a higher tier, or jam its signal first.`);
  return verdict(cost, canPay(state, actor, cost));
};

/** Assumes checkOffer passed. */
export const performOffer = (state: GameState, actor: FactionId, partner: FactionId): void => {
  const before = providerOf(state, partner);
  pay(state, actor, offerCost(actor));
  skyOf(state).clients[partner] = { by: actor, since: state.turn };
  updateTension(state, actor, partner, SPACE.offer.tension);
  const name = shortName(state, partner);
  emit(state, {
    kind: 'space', actor, target: partner, importance: [actor, before].includes(state.playerFaction) ? 2 : 1,
    title: `${name} signs up for ${SATELLITES[actor]}`,
    text: `+${SPACE.offer.points} points${before ? `, taken from ${shortName(state, before)}` : ''}. +${SPACE.offer.treaty} on the odds of a treaty, ${
      describeTension(state, actor, partner, SPACE.offer.tension)}. The first month is free. So is the listening.`,
    data: { act: 'offer', tier: tierOf(state, actor), by: actor },
  });
};

// ---------------------------------------------------------------- each turn, and what goes wrong

/** Jams run out, and a country without a zone needs no dish. Called at the end of a turn. */
export const stepSpace = (state: GameState): void => {
  const sky = state.space;
  if (!sky) return;
  const over = sky.jams.filter(j => j.untilTurn <= state.turn);
  sky.jams = sky.jams.filter(j => j.untilTurn > state.turn);
  const back = over.filter(j => j.on === state.playerFaction).map(j => state.zones[j.zoneId].name);
  if (back.length > 0) emit(state, {
    kind: 'space', actor: state.playerFaction, importance: 1,
    title: `${SATELLITES[state.playerFaction]} is back over ${joinList(back)}`, text: 'The jamming has stopped. Forty thousand updates are waiting.',
    data: { act: 'clear', tier: tierOf(state, state.playerFaction), by: state.playerFaction },
  });
  for (const client of CLIENTS)
    if (sky.clients[client] && !Object.values(state.zones).some(z => z.controller === client)) delete sky.clients[client];
};

/** An accident: no launch for so many turns, this one included. */
export const groundRockets = (state: GameState, faction: FactionId, turns: number): void =>
  change(state, faction, { groundedUntil: Math.max(programmeOf(state, faction).groundedUntil ?? 0, state.turn + turns) });

// ---------------------------------------------------------------- rivals

/** An order in space that a rival could give now. The scale is that of the other ideas in ai.ts. */
export interface SpaceIdea {
  key: 'space_launch' | 'space_jam' | 'space_offer';
  score: number;
  target?: FactionId;
  zoneId?: string;
  words: string;
  run: () => void;
}

const WISH = {
  /** Money it keeps, what a launch is worth to it, and what the lead of the best sky adds for each tier. */
  launch: { kept: 45, base: 19, perEconomy: 0.09, behind: 3, last: 6 },
  /** Blinding somebody pays before an attack, and over the ground of an enemy that leads. */
  jam: { attack: 72, base: 26, perZone: 6, leader: 20, most: 66, reserve: 40 },
  offer: { base: 19, diplomat: 0.1, poach: 5 },
} as const;

/** `enemies` in order, `attack` the zone it has announced an attack on, `diplomatic` its priority 0-100. */
export const spaceIdeas = (
  state: GameState, me: FactionId, { enemies, attack, diplomatic, leader }: { enemies: FactionId[]; attack?: string; diplomatic: number; leader: FactionId | null },
): SpaceIdea[] => {
  if (state.turn < SPACE.fromTurn || !MAJOR_FACTIONS.includes(me)) return [];
  const res = state.factions[me].resources;
  const ideas: SpaceIdea[] = [];
  const launch = checkLaunch(state, me);
  const left = res.economicOutput - (launch.cost.eo ?? 0);
  if (launch.ok && left >= WISH.launch.kept) {
    const next = nextLaunch(state, me)!;
    const best = Math.max(...MAJOR_FACTIONS.filter(f => f !== me).map(f => tierOf(state, f)));
    ideas.push({
      key: 'space_launch', words: `launch more ${SATELLITES[me]} satellites`, run: () => performLaunch(state, me),
      score: WISH.launch.base + left * WISH.launch.perEconomy + Math.max(0, best - tierOf(state, me)) * WISH.launch.behind
        + (jamsOn(state, me).length > 0 ? WISH.launch.last : 0) - (next.spare ? WISH.launch.last : 0),
    });
  }
  for (const target of enemies.filter(f => MAJOR_FACTIONS.includes(f) && tierOf(state, f) >= SPACE.aim.tier)) {
    const urgent = attack && state.zones[attack].controller === target && covers(state, target, attack) ? attack : undefined;
    const zoneId = urgent ?? jamTargets(state, me, target)[0];
    // One at a time is a message. Two would be a habit.
    const busy = jamsOn(state, target).some(j => j.by === me);
    if (!zoneId || !checkJam(state, me, target, zoneId).ok || (!urgent && (busy || res.influencePoints < WISH.jam.reserve))) continue;
    const ground = [zoneId, ...neighborsOf(zoneId)].filter(id => state.zones[id].controller === target && covers(state, target, id)).length;
    ideas.push({
      key: 'space_jam', target, zoneId, words: `jam ${SATELLITES[target]} over ${state.zones[zoneId].name}`, run: () => performJam(state, me, target, zoneId),
      score: urgent ? WISH.jam.attack : Math.min(WISH.jam.most, WISH.jam.base + ground * WISH.jam.perZone + (target === leader ? WISH.jam.leader : 0)),
    });
  }
  for (const partner of CLIENTS.filter(f => checkOffer(state, me, f).ok)) ideas.push({
    key: 'space_offer', target: partner, words: `offer ${shortName(state, partner)} free ${SATELLITES[me]}`, run: () => performOffer(state, me, partner),
    score: WISH.offer.base + diplomatic * WISH.offer.diplomat + (providerOf(state, partner) ? WISH.offer.poach : 0),
  });
  return ideas;
};

/** How far the zone that lies furthest out can be from the Pole. */
export const FURTHEST = Math.max(...SPACE.tiers.map(t => t.reach));

/** For the panel: one power's sky in numbers. */
export const skyReport = (state: GameState, faction: FactionId): { tier: number; covered: string[]; jammed: string[]; clients: FactionId[] } => {
  const under = Object.keys(state.zones).filter(id => isUnder(state, faction, id)).sort((a, b) => zoneDistance('north_pole', a) - zoneDistance('north_pole', b));
  return {
    tier: tierOf(state, faction), covered: under.filter(id => covers(state, faction, id)),
    jammed: under.filter(id => !covers(state, faction, id)), clients: clientsOf(state, faction),
  };
};
