import type { FactionId, GameState, MapZone, Resources } from '../types/game';
import { neighborsOf } from './adjacency';
import { tensionStep } from './drama';
import { emit } from './events';
import { ownsProject } from './grandProjects';
import { FLEET_PAYS, ICE, closedSeasonLine, iceView, isLockedFor, shippingFactor } from './ice';
import { landmarkCost, landmarkIn, landmarkProblem, landmarkWorth, nextLandmark, raiseLandmark } from './landmarks';
import type { LandmarkId } from './landmarks';
import { banned } from './modifiers';
import { chance, random, randomInt } from './rng';
import { skyYield } from './orbit';
import { canRepeat, isBlocked, keepBill, markUsed, onceKey, pay, repeatPrice, RULES, wasUsed, zoneUpkeep } from './rules';
import type { ActionCost, ZoneActionId } from './rules';
import type { CommandPreview } from './session';
import { setZoneController, updateTension } from './state';
import { doorProblem } from './support';
import {
  addGarrison, adjust, costDelta, describeDelta, describeTension, garrisonOf, isHostile,
  mergeDelta, refuse, relationOf, sentence, shortName, signed, verdict,
} from './commands/effects';
import { zoneIntel } from './commands/intel';
import { addProject, VENTURE, ventureIn, venturePrice } from './commands/projects';

declare module '../types/game' {
  interface GameState {
    /** Turn on which each zone last paid extraction or tolls. Resting a zone restores its yield. */
    lastYieldTurn?: Record<string, number>;
  }
}

export const ZONE_ACTION_IDS: ZoneActionId[] = [
  'claim', 'explore', 'extract', 'toll', 'fortify', 'negotiate', 'invest', 'pressure', 'patrol', 'intel', 'landmark',
];

export const ZONE_ACTION_NAMES: Record<ZoneActionId, string> = {
  claim: 'Claim territory',
  explore: 'Survey resources',
  extract: 'Extract resources',
  toll: 'Collect tolls',
  fortify: 'Fortify',
  negotiate: 'Negotiate',
  invest: 'Joint venture',
  pressure: 'Pressure',
  patrol: 'Navigation patrol',
  intel: 'Intelligence',
  landmark: 'Build landmark',
};

const RICHNESS_CAP = 10;
const GARRISON_CAP = 30;
const FORTIFY_GARRISON = 4;
const SURVEY_CHANCE = 60;
const CLAIM_TENSION = 6;
const CLAIM_CONTESTED_TENSION = 12;
/** Share of the full yield by turns since the zone last paid. */
const REST_SHARE = [0.5, 0.5, 0.75, 1];

/** Whoever holds no more than the zones a power runs for free claims at the plain price. Each one beyond makes the next claim `step` influence dearer. */
export const CLAIM = { plainZones: RULES.realm.freeZones, step: 10 } as const;

const heldBy = (state: GameState, faction: FactionId): number =>
  Object.values(state.zones).filter(z => z.controller === faction).length;

/** What the order costs this power now. A joint venture depends on what it has running, a claim on how much it holds, talks on how many there were today. */
export const zoneActionCost = (state: GameState, actor: FactionId, actionId: ZoneActionId): ActionCost => {
  if (actionId === 'landmark') return landmarkCost(state, actor);
  const cost: ActionCost = RULES.zoneActionCosts[actionId];
  if (actionId === 'claim')
    return { ...cost, ip: (cost.ip ?? 0) + Math.max(0, heldBy(state, actor) - CLAIM.plainZones) * CLAIM.step };
  return actionId === 'invest' ? { ...cost, eo: venturePrice(state, actor, cost.eo ?? 0) } : repeatPrice(state, actor, actionId, cost);
};

const usedKey = (actor: FactionId, actionId: ZoneActionId, zoneId: string): string =>
  onceKey(actor, `zone_${actionId}`, zoneId);

const hasUnitIn = (state: GameState, faction: FactionId, zoneId: string): boolean =>
  state.militaryUnits.some(u => u.owner === faction && u.location === zoneId && u.status !== 'destroyed');

/** Waters that freeze and open again every year. A partner's ice pilots know them; the permanent pack is for your own ships. */
const isSeasonal = (zone: MapZone): boolean => zone.iceMonths > 0 && zone.iceMonths <= 9;

/** This paper gives landing rights whatever the mood is between the two who signed it. */
const LANDING_RIGHTS = 'New York Agreement 2026';

/** A treaty partner on good terms lends its ice pilots. */
const isHost = (state: GameState, faction: FactionId, other: FactionId): boolean => {
  const relation = relationOf(state, faction, other);
  return !!relation && (relation.treaties.includes(LANDING_RIGHTS)
    || (relation.tensionLevel === 'cooperation' && relation.treaties.length > 0));
};

/** In reach: a zone that touches one of yours, one with your unit in it, or seasonal ice next to a treaty partner. */
const inReach = (state: GameState, faction: FactionId, zoneId: string): boolean =>
  hasUnitIn(state, faction, zoneId) || neighborsOf(zoneId).some(id => {
    const owner = state.zones[id]?.controller;
    return !!owner && (owner === faction
      || (isSeasonal(state.zones[zoneId]) && isHost(state, faction, owner)));
  });

const OUT_OF_REACH = 'You need a neighbouring zone or a unit there first. Treaty partners can only help where the ice opens each summer.';

/** Icebreakers raise what a frozen sea yields: 2% each, at most 20%. */
const iceBonus = (state: GameState, faction: FactionId): number =>
  1 + Math.min(FLEET_PAYS, state.factions[faction].resources.icebreakerCapacity) * 0.02;

/** What extracting or collecting tolls would pay right now, and whether the zone is still recovering. */
export const zoneYield = (
  state: GameState, actor: FactionId, actionId: 'extract' | 'toll', zoneId: string,
): { amount: number; share: number } => {
  const { oil, gas, minerals, shipping } = state.zones[zoneId].resources;
  const last = state.lastYieldTurn?.[`${actionId}:${zoneId}`];
  const rested = last === undefined || ownsProject(state, actor, 'icebreaker_flagship')
    ? 3 : Math.min(3, Math.max(0, state.turn - last));
  const full = actionId === 'extract' ? oil + gas + minerals * 0.5 : shipping * 1.5 * shippingFactor(state, actor, zoneId);
  return { amount: Math.round(full * REST_SHARE[rested] * iceBonus(state, actor) * skyYield(state, actor, zoneId)), share: REST_SHARE[rested] };
};

/** Zones where this action makes sense for the actor. Used to decide which buttons a panel shows. */
export const relevantZoneActions = (state: GameState, actor: FactionId, zoneId: string): ZoneActionId[] => {
  const zone = state.zones[zoneId];
  if (!zone) return [];
  if (!zone.controller) return ['claim', 'explore', 'intel'];
  if (zone.controller === actor) return [
    'extract', ...(zone.type === 'chokepoint' ? ['toll'] as const : []), 'fortify', 'explore',
    // Not a word about them before their time, and none where one stands already.
    ...(state.turn >= RULES.landmarks.fromTurn && !landmarkIn(state, zoneId) ? ['landmark'] as const : []),
  ];
  return isHostile(relationOf(state, actor, zone.controller))
    ? ['intel', 'pressure', 'patrol', 'negotiate', 'invest']
    : ['intel', 'negotiate', 'invest', 'pressure', 'patrol'];
};

const legality = (state: GameState, actor: FactionId, actionId: ZoneActionId, zone: MapZone): string | null => {
  const owner = zone.controller;
  const own = owner === actor;
  const relation = owner && !own ? relationOf(state, actor, owner) : undefined;

  switch (actionId) {
    case 'claim':
      if (own) return `You already hold ${zone.name}.`;
      if (owner) return `${shortName(state, owner)} already holds ${zone.name}.`;
      if (isBlocked(state, zone.id)) return `${zone.name} is closed by weather.`;
      if (doorProblem(state, actor, zone.id)) return doorProblem(state, actor, zone.id);
      if (!inReach(state, actor, zone.id)) return OUT_OF_REACH;
      return ICE.stops.claims && isLockedFor(state, actor, zone.id) ? iceView(state, actor, zone.id).text : null;
    case 'explore':
      if (owner && !own) return `${shortName(state, owner)} does not let you survey here.`;
      if (!own && !inReach(state, actor, zone.id)) return OUT_OF_REACH;
      return zone.resources.oil >= RICHNESS_CAP && zone.resources.gas >= RICHNESS_CAP
        ? 'Every deposit here has been found.' : null;
    case 'fortify':
      if (!own) return 'You can only fortify your own zones.';
      return garrisonOf(zone, actor) >= GARRISON_CAP ? `The garrison is at its limit of ${GARRISON_CAP}.` : null;
    case 'extract':
      return own ? null : 'You can only extract from your own zones.';
    case 'toll':
      if (!own) return 'You can only collect tolls in your own zones.';
      if (zone.type !== 'chokepoint') return 'Tolls need a chokepoint.';
      return ICE.stops.shipping && isLockedFor(state, actor, zone.id) ? iceView(state, actor, zone.id).text : closedSeasonLine(state) || null;
    case 'negotiate':
    case 'invest':
      if (own) return 'This is your own zone.';
      if (!owner || !relation) return 'Nobody holds this zone, so there is no one to talk to.';
      if (isHostile(relation)) return `Relations with ${shortName(state, owner)} are too hostile.`;
      return actionId === 'invest' && ventureIn(state, actor, zone.id)
        ? 'You already have a venture running here.' : null;
    case 'pressure':
    case 'patrol':
      if (own) return 'This is your own zone.';
      if (!owner || !relation) return 'Nobody holds this zone.';
      return isHostile(relation) ? null : 'Only against a rival at confrontation or worse.';
    case 'intel':
      return own ? 'You already know your own zone.' : null;
    case 'landmark':
      return landmarkProblem(state, actor, zone.id);
  }
};

/** Why the faction may not claim this zone whatever it pays, or null when position, weather and ice allow it. */
export const claimProblem = (state: GameState, faction: FactionId, zoneId: string): string | null => {
  const zone = state.zones[zoneId];
  return zone ? legality(state, faction, 'claim', zone) : 'Unknown zone.';
};

export const checkZoneAction = (
  state: GameState, actor: FactionId, actionId: ZoneActionId, zoneId: string,
): CommandPreview => {
  if (!RULES.zoneActionCosts[actionId]) return refuse({ ap: 0 }, 'Unknown action.');
  const cost = zoneActionCost(state, actor, actionId);
  const zone = state.zones[zoneId];
  if (!zone) return refuse(cost, 'Unknown zone.');
  const rule = banned(state, actor, actionId);
  if (rule) return refuse(cost, rule);
  const problem = legality(state, actor, actionId, zone);
  if (problem) return refuse(cost, problem);
  if (wasUsed(state, usedKey(actor, actionId, zoneId))) return refuse(cost, 'Already done here this turn.');
  return verdict(cost, canRepeat(state, actor, actionId, cost));
};

/** The factions a claim annoys: neighbours and anyone with a unit in the zone. */
const claimWitnesses = (state: GameState, actor: FactionId, zoneId: string): Map<FactionId, number> => {
  const witnesses = new Map<FactionId, number>();
  for (const id of neighborsOf(zoneId)) {
    const owner = state.zones[id]?.controller;
    if (owner && owner !== actor) witnesses.set(owner, CLAIM_TENSION);
  }
  for (const unit of state.militaryUnits)
    if (unit.location === zoneId && unit.owner !== actor && unit.status !== 'destroyed')
      witnesses.set(unit.owner, CLAIM_CONTESTED_TENSION);
  return witnesses;
};

const TOLL_PAYERS: FactionId[] = ['china', 'eu'];

/** Assumes checkZoneAction passed. Pays, changes the state and emits the event. */
export const performZoneAction = (
  state: GameState, actor: FactionId, actionId: ZoneActionId, zoneId: string,
): void => {
  const zone = state.zones[zoneId];
  const owner = zone.controller;
  const name = shortName(state, actor);
  const cost = zoneActionCost(state, actor, actionId);
  const importance = actor === state.playerFaction ? 2 : 1;
  pay(state, actor, cost);
  keepBill(state, usedKey(actor, actionId, zoneId), cost);
  markUsed(state, usedKey(actor, actionId, zoneId));

  const report = (title: string, text: string, gained: Partial<Resources> = {}, more: { landmark?: LandmarkId } = {}): void => {
    emit(state, {
      kind: 'zone_action', actor, zoneId, importance, title, text,
      target: owner && owner !== actor ? owner : undefined,
      data: { actionId, delta: mergeDelta(costDelta(cost), gained), ...more },
    });
  };
  const annoy = (other: FactionId, change: number): string => {
    updateTension(state, actor, other, change);
    return describeTension(state, actor, other, change);
  };

  switch (actionId) {
    case 'claim': {
      const witnesses = claimWitnesses(state, actor, zoneId);
      setZoneController(state, zoneId, actor);
      emit(state, {
        kind: 'claim', actor, zoneId, importance: 2,
        title: `${name} claims ${zone.name}`,
        text: witnesses.size
          ? `Tension rises with ${[...witnesses].map(([f, n]) => `${shortName(state, f)} (${signed(tensionStep(n))})`).join(', ')}.`
          : 'Nobody objects.',
        data: { previousOwner: null },
      });
      witnesses.forEach((change, faction) => updateTension(state, actor, faction, change));
      break;
    }
    case 'explore': {
      if (!chance(state, SURVEY_CHANCE)) {
        report(`Survey of ${zone.name} finds nothing`, 'The team comes home empty-handed.');
        break;
      }
      const kinds = (['oil', 'gas'] as const).filter(k => zone.resources[k] < RICHNESS_CAP);
      const kind = kinds[Math.floor(random(state) * kinds.length)];
      const found = Math.min(randomInt(state, 1, 3), RICHNESS_CAP - zone.resources[kind]);
      zone.resources[kind] += found;
      report(`${name} finds ${kind} in ${zone.name}`, `+${found} ${kind}, now ${zone.resources[kind]}.`);
      break;
    }
    case 'fortify': {
      const added = Math.min(FORTIFY_GARRISON, GARRISON_CAP - garrisonOf(zone, actor));
      addGarrison(zone, actor, added);
      const gained = adjust(state, actor, { militaryReadiness: 3 });
      report(`${name} fortifies ${zone.name}`,
        sentence(`+${added} garrison, now ${garrisonOf(zone, actor)}`, describeDelta(gained)), gained);
      break;
    }
    case 'extract': {
      const { amount, share } = zoneYield(state, actor, 'extract', zoneId);
      (state.lastYieldTurn ??= {})[`extract:${zoneId}`] = state.turn;
      const gained = adjust(state, actor, { economicOutput: amount });
      report(`${name} extracts from ${zone.name}`,
        `${sentence(describeDelta(gained) || 'no yield')}${share < 1 ? ' The zone had not fully recovered.' : ''}`, gained);
      break;
    }
    case 'toll': {
      const { amount, share } = zoneYield(state, actor, 'toll', zoneId);
      (state.lastYieldTurn ??= {})[`toll:${zoneId}`] = state.turn;
      const gained = adjust(state, actor, { economicOutput: amount });
      const effects = TOLL_PAYERS.filter(f => f !== actor).map(f => annoy(f, 2));
      report(`${name} collects tolls at ${zone.name}`,
        `${sentence(describeDelta(gained), ...effects)}${share < 1 ? ' Traffic had not fully recovered.' : ''}`, gained);
      break;
    }
    case 'negotiate': {
      const effect = annoy(owner!, -10);
      const gained = adjust(state, actor, { legitimacy: 1 });
      report(`${name} opens talks on ${zone.name}`, sentence(effect, describeDelta(gained)), gained);
      break;
    }
    case 'invest': {
      addProject(state, {
        kind: 'venture', name: `Joint venture in ${zone.name}`, owner: actor, partner: owner!, zoneId,
        turnsLeft: VENTURE.turns,
      });
      const effect = annoy(owner!, VENTURE.tension);
      report(`${name} starts a joint venture in ${zone.name}`,
        sentence(`Pays ${VENTURE.perTurn} economy a turn for ${VENTURE.turns} turns while relations hold`, effect));
      break;
    }
    case 'pressure': {
      const lost = adjust(state, owner!, { influencePoints: -12, legitimacy: -3 });
      const effect = annoy(owner!, 12);
      report(`${name} pressures ${shortName(state, owner!)} over ${zone.name}`,
        sentence(`${shortName(state, owner!)}: ${describeDelta(lost) || 'no change'}`, effect));
      break;
    }
    case 'patrol': {
      const gained = adjust(state, actor, { militaryReadiness: 4, legitimacy: 2 });
      const effect = annoy(owner!, 8);
      report(`${name} sails through ${zone.name}`, sentence(describeDelta(gained), effect), gained);
      break;
    }
    case 'intel': {
      const player = actor === state.playerFaction;
      emit(state, {
        kind: 'intel', actor, zoneId, importance, target: owner ?? undefined,
        title: player ? `Intelligence on ${zone.name}` : `${name} is watching ${zone.name}`,
        text: player ? 'The report is in.' : 'Its analysts want to know what is there.',
        data: { lines: player ? zoneIntel(state, actor, zoneId) : [] },
      });
      break;
    }
    case 'landmark': {
      const { id, name: building, line } = raiseLandmark(state, actor, zoneId);
      report(`${name} opens the ${building} in ${zone.name}`,
        `${line} ${landmarkWorth(state, zoneId)} points for whoever holds the zone.`, {}, { landmark: id });
      break;
    }
  }
};

const step = (change: number): string => signed(tensionStep(change));

/** One line for a button: what happens if you press it now. */
export const describeZoneAction = (
  state: GameState, actor: FactionId, actionId: ZoneActionId, zoneId: string,
): string => {
  const zone = state.zones[zoneId];
  const owner = zone.controller && zone.controller !== actor ? shortName(state, zone.controller) : '';
  switch (actionId) {
    case 'claim': {
      const upset = [...claimWitnesses(state, actor, zoneId)].map(([f, n]) => `${shortName(state, f)} ${step(n)}`);
      const held = heldBy(state, actor);
      const run = held >= RULES.realm.freeZones ? `. It costs ${zoneUpkeep(state, actor)} economy a turn to run` : '';
      const dear = held > CLAIM.plainZones
        ? `. ${CLAIM.step} influence dearer for each zone beyond ${CLAIM.plainZones}: you hold ${held}, and the flag shop has noticed` : '';
      return `${upset.length ? `Yours at once. Tension: ${upset.join(', ')}` : 'Yours at once, and nobody objects'}${run}${dear}`;
    }
    case 'explore':
      return `${SURVEY_CHANCE}% chance of +1 to +3 oil or gas`;
    case 'extract':
    case 'toll': {
      const { amount, share } = zoneYield(state, actor, actionId, zoneId);
      const price = actionId === 'extract' ? `, melts ${ICE.orders.extract} points of ice` : '';
      return `+${amount} economy now${share < 1 ? `, ${share * 100}% yield while it recovers` : ', full yield'}${price}`;
    }
    case 'fortify':
      return `+${FORTIFY_GARRISON} garrison, +3 readiness`;
    case 'negotiate':
      return `${step(-10)} tension with ${owner}, +1 legitimacy`;
    case 'invest':
      return `+${VENTURE.perTurn} economy a turn for ${VENTURE.turns} turns, frozen if relations turn hostile. The next one costs ${VENTURE.dearer} more`;
    case 'pressure':
      return `${owner} loses 12 influence, 3 legitimacy. ${step(12)} tension`;
    case 'patrol':
      return `+4 readiness, +2 legitimacy. ${step(8)} tension`;
    case 'intel':
      return 'Shows units, resources and the likely next step';
    case 'landmark':
      return `${nextLandmark(state, actor).name}: +${landmarkWorth(state, zoneId)} points for whoever holds this zone. The next one costs more`;
  }
};
