// The End Turn pipeline, crisis decisions and nuclear decisions.
// Every function here changes the state it is given and announces what it did with emit().

import type { FactionId, GameState, MilitaryUnitState, NuclearReadinessLevel, Resources } from '../types/game';
import { runRivals } from './ai';
import {
  ACHIEVEMENTS,
  READINESS_NAMES,
  READINESS_ORDER,
  generateCrisis,
  generateEnvironmentalEvent,
  generateResourceDiscovery,
  nextReadiness,
  nuclearHeat,
} from './drama';
import type { CrisisChoice, CrisisEvent } from './drama';
import { applyEconomicEffects } from './economics';
import { emit } from './events';
import { eventsThisTurn, offCooldown, recordTurn, startCooldown, trackOf } from './history';
import type { UnitType } from './military';
import { UNIT_SPECS } from './military';
import { tickMilitary } from './operations';
import { chance, pick, randomInt } from './rng';
import { RULES, refreshActionPoints } from './rules';
import type { GameSession } from './session';
import { calculateVictoryPoints, setZoneController, updateTension } from './state';
import { applyTechEffects, processResearch } from './technology';
import { settleMatch, updateStreaks } from './victory';

// --- Small helpers ---

const nameOf = (state: GameState, faction: FactionId): string => state.factions[faction].shortName;

const signed = (n: number): string => `${n > 0 ? '+' : ''}${Math.round(n)}`;

const joinList = (parts: string[]): string =>
  parts.length < 2 ? parts.join('') : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;

const RESOURCE_NAMES: Record<keyof Resources, string> = {
  influencePoints: 'influence',
  economicOutput: 'economy',
  icebreakerCapacity: 'icebreaker capacity',
  militaryReadiness: 'military readiness',
  legitimacy: 'legitimacy',
};

const describeDelta = (delta: Partial<Resources>): string[] =>
  (Object.keys(delta) as (keyof Resources)[])
    .filter(key => Math.round(delta[key] ?? 0) !== 0)
    .map(key => `${signed(delta[key]!)} ${RESOURCE_NAMES[key]}`);

const clamp = (n: number, max: number): number => Math.max(0, Math.min(max, n));

/** Keeps one faction inside every resource limit. */
export const capResources = (state: GameState, faction: FactionId): void => {
  const res = state.factions[faction].resources;
  res.influencePoints = clamp(res.influencePoints, RULES.influenceCap);
  res.economicOutput = clamp(res.economicOutput, RULES.economyCap);
  res.legitimacy = clamp(res.legitimacy, 100);
  res.militaryReadiness = clamp(res.militaryReadiness, 100);
};

const addResources = (state: GameState, faction: FactionId, delta: Partial<Resources>): void => {
  const res = state.factions[faction].resources;
  (Object.keys(delta) as (keyof Resources)[]).forEach(key => {
    res[key] = Math.max(0, res[key] + (delta[key] ?? 0));
  });
  capResources(state, faction);
};

const factionIds = (state: GameState): FactionId[] => Object.keys(state.factions) as FactionId[];

// --- 1. World events ---

interface WorldEvent {
  id: string;
  name: string;
  description: string;
  /** Percent chance per turn. */
  probability: number;
  iceMelt?: number;
  factions?: Partial<Record<FactionId, Partial<Resources>>>;
  tension?: { factions: [FactionId, FactionId]; change: number }[];
  /** Added to what the zone already has. */
  zone?: { zoneId: string; add: { oil?: number; gas?: number; minerals?: number; shipping?: number } };
}

const RANDOM_EVENTS: readonly WorldEvent[] = [
  {
    id: 'ice_melt_acceleration',
    name: 'Ice is melting faster than forecast',
    description: 'Satellite data confirms new open water along the shipping lanes.',
    probability: 25,
    iceMelt: 3,
  },
  {
    id: 'oil_discovery',
    name: 'Major oil discovery on the Lomonosov Ridge',
    description: 'A geological survey reveals large new reserves in the High Arctic.',
    probability: 12,
    zone: { zoneId: 'lomonosov_ridge', add: { oil: 2, gas: 2, minerals: 1 } },
  },
  {
    id: 'shipping_incident',
    name: 'Freighter runs aground in contested waters',
    description: 'Rescue ships from two navies converge on the same wreck.',
    probability: 18,
    tension: [{ factions: ['usa', 'russia'], change: 10 }],
  },
  {
    id: 'indigenous_protest',
    name: 'Indigenous groups protest drilling',
    description: 'Protests against extraction gain worldwide attention.',
    probability: 18,
    factions: { usa: { legitimacy: -5 }, russia: { legitimacy: -5 }, indigenous: { influencePoints: 10 } },
  },
  {
    id: 'rare_earth_demand',
    name: 'Rare earth prices spike',
    description: 'A technology boom drives demand for Arctic minerals.',
    probability: 18,
    factions: { denmark: { economicOutput: 20 }, china: { influencePoints: 15 } },
  },
  {
    id: 'military_intercept',
    name: 'Fighters scramble over the Bering Sea',
    description: 'Aircraft are intercepted close to national airspace.',
    probability: 18,
    tension: [{ factions: ['usa', 'russia'], change: 12 }, { factions: ['nato', 'russia'], change: 10 }],
  },
  {
    id: 'submarine_detection',
    name: 'Unknown submarine tracked near cables',
    description: 'Sonar arrays follow a contact through sensitive waters.',
    probability: 12,
    tension: [{ factions: ['usa', 'russia'], change: 12 }, { factions: ['eu', 'russia'], change: 8 }],
  },
  {
    id: 'joint_rescue',
    name: 'Rival crews rescue a stranded expedition',
    description: 'Russian and Western teams work the ice together, and the pictures go around the world.',
    probability: 15,
    tension: [{ factions: ['usa', 'russia'], change: -12 }, { factions: ['eu', 'russia'], change: -10 }],
  },
  {
    id: 'science_summit',
    name: 'Arctic science summit in Tromsø',
    description: 'Governments share ice data and agree on common standards.',
    probability: 12,
    factions: { eu: { legitimacy: 3 }, norway: { legitimacy: 3 }, usa: { legitimacy: 2 }, china: { legitimacy: 2 }, russia: { legitimacy: 2 } },
    tension: [{ factions: ['usa', 'china'], change: -10 }, { factions: ['eu', 'china'], change: -8 }],
  },
];

const SCRIPTED_EVENTS: Readonly<Record<number, WorldEvent>> = {
  5: {
    id: 'china_investment',
    name: 'China opens an Arctic infrastructure fund',
    description: 'Beijing offers ports and cables across the region.',
    probability: 100,
    factions: { china: { influencePoints: 30, economicOutput: 20 } },
  },
  10: {
    id: 'greenland_referendum',
    name: 'Greenland debates independence',
    description: 'The parliament in Nuuk opens formal discussions.',
    probability: 100,
    factions: { denmark: { influencePoints: -10, legitimacy: 5 } },
    tension: [{ factions: ['usa', 'denmark'], change: 5 }, { factions: ['china', 'denmark'], change: -5 }],
  },
};

const meltIce = (state: GameState, amount: number): void => {
  state.globalIceExtent = Math.max(0, state.globalIceExtent - amount);
};

const applyWorldEvent = (state: GameState, event: WorldEvent): void => {
  const effects: string[] = [];
  if (event.iceMelt) {
    meltIce(state, event.iceMelt);
    effects.push(`Arctic ice falls to ${Math.round(state.globalIceExtent)}%`);
  }
  (Object.entries(event.factions ?? {}) as [FactionId, Partial<Resources>][]).forEach(([id, delta]) => {
    addResources(state, id, delta);
    effects.push(`${nameOf(state, id)} ${joinList(describeDelta(delta))}`);
  });
  const zone = event.zone && state.zones[event.zone.zoneId];
  if (zone && event.zone) {
    const { add } = event.zone;
    zone.resources = {
      ...zone.resources,
      oil: zone.resources.oil + (add.oil ?? 0),
      gas: zone.resources.gas + (add.gas ?? 0),
      minerals: zone.resources.minerals + (add.minerals ?? 0),
      shipping: zone.resources.shipping + (add.shipping ?? 0),
    };
    effects.push(`${zone.name} gains ${joinList(Object.entries(add).map(([k, v]) => `${v} ${k}`))}`);
  }
  event.tension?.forEach(({ factions: [a, b], change }) => {
    effects.push(`tension between ${nameOf(state, a)} and ${nameOf(state, b)} ${signed(change)}`);
  });
  emit(state, {
    kind: 'world',
    actor: 'world',
    importance: 2,
    title: event.name,
    text: `${event.description} ${effects.length > 0 ? `${effects.join('; ')}.` : ''}`.trim(),
    zoneId: event.zone?.zoneId,
    data: { eventId: event.id },
  });
  // After the headline, so a change of level reads as its consequence.
  event.tension?.forEach(({ factions: [a, b], change }) => updateTension(state, a, b, change));
};

const runWorldEvents = (state: GameState): void => {
  if (state.season === 'summer') {
    meltIce(state, 1);
    emit(state, {
      kind: 'environment',
      actor: 'world',
      title: 'Summer ice retreat',
      text: `The ice shrinks by 1 point to ${Math.round(state.globalIceExtent)}%.`,
      data: { name: 'Summer ice retreat', iceChange: -1 },
    });
  }

  const scripted = SCRIPTED_EVENTS[state.turn];
  if (scripted) applyWorldEvent(state, scripted);

  // Start at a random place in the list so the limit does not favour the first entries.
  const start = randomInt(state, 0, RANDOM_EVENTS.length - 1);
  let happened = 0;
  RANDOM_EVENTS.forEach((_, i) => {
    const event = RANDOM_EVENTS[(start + i) % RANDOM_EVENTS.length];
    if (happened >= RULES.events.maxRandomPerTurn || !offCooldown(state, event.id)) return;
    if (!chance(state, event.probability)) return;
    startCooldown(state, event.id);
    applyWorldEvent(state, event);
    happened++;
  });
};

// --- 2. Crisis, discovery, environment ---

const rollCrisis = (state: GameState): void => {
  if (state.activeCrisis) return;
  const crisis: CrisisEvent | null = generateCrisis(state);
  if (!crisis) return;
  state.activeCrisis = {
    ...crisis,
    choices: crisis.choices.map(c => ({
      ...c,
      consequences: c.consequences as Record<string, unknown>,
      failureConsequences: c.failureConsequences as Record<string, unknown> | undefined,
    })),
  };
  emit(state, {
    kind: 'crisis',
    actor: 'world',
    importance: 3,
    target: crisis.instigator,
    zoneId: crisis.targetZone,
    title: crisis.title,
    text: crisis.description,
    data: { crisisId: crisis.id },
  });
};

const rollDiscovery = (state: GameState): void => {
  const found = generateResourceDiscovery(state);
  const zone = found && state.zones[found.zoneId];
  if (!found || !zone) return;
  state.pendingDiscovery = found;
  (Object.keys(found.bonus) as (keyof typeof found.bonus)[]).forEach(key => {
    zone.resources[key] += found.bonus[key] ?? 0;
  });
  const bonus = found.economicBonus ?? 0;
  addResources(state, state.playerFaction, { economicOutput: bonus });
  const gains = Object.entries(found.bonus).map(([key, amount]) => `+${amount} ${key}`);
  emit(state, {
    kind: 'discovery',
    actor: state.playerFaction,
    importance: 2,
    zoneId: zone.id,
    title: `${found.name} in ${zone.name}`,
    text: `${zone.name} gains ${joinList(gains)}, and you receive ${bonus} economy.`,
    data: { name: found.name },
  });
};

const rollEnvironment = (state: GameState): void => {
  const event = generateEnvironmentalEvent(state);
  if (!event) return;
  state.pendingEnvironmentalEvent = event;
  const { globalIceMelt = 0, unitEffects = [], zoneEffects = [] } = event.effects;
  const effects: string[] = [];

  if (globalIceMelt) {
    meltIce(state, globalIceMelt);
    effects.push(`Ice falls ${globalIceMelt} points to ${Math.round(state.globalIceExtent)}%`);
  }
  unitEffects.forEach(({ factionId, damagePercent }) => {
    state.militaryUnits
      .filter(u => u.owner === factionId && u.status !== 'destroyed')
      .forEach(u => {
        u.strength = Math.max(10, Math.round(u.strength * (1 - damagePercent / 100)));
      });
    effects.push(`${nameOf(state, factionId)} units lose ${damagePercent}% strength`);
  });
  const closed = zoneEffects.filter(z => z.blocked && state.zones[z.zoneId]);
  if (closed.length > 0) {
    // One extra, because the countdown at the end of this turn takes one off straight away.
    state.blockedZones = {
      ...state.blockedZones,
      ...Object.fromEntries(closed.map(z => [z.zoneId, z.turns + 1])),
    };
    const turns = closed[0].turns;
    effects.push(
      `${joinList(closed.map(z => state.zones[z.zoneId].name))} closed for ${turns} ${turns === 1 ? 'turn' : 'turns'}: no claims, moves or operations`
    );
  }
  emit(state, {
    kind: 'environment',
    actor: 'world',
    importance: 2,
    zoneId: closed[0]?.zoneId,
    title: event.name,
    text: `${event.description} ${effects.join('; ')}.`,
    data: { name: event.name, iceChange: -globalIceMelt },
  });
};

const countDownBlocks = (state: GameState): void => {
  state.blockedZones = Object.fromEntries(
    Object.entries(state.blockedZones ?? {})
      .map(([id, turns]) => [id, turns - 1] as const)
      .filter(([, turns]) => turns > 0)
  );
};

/** Without fresh incidents, hot relations cool a little each turn. */
const coolTensions = (state: GameState): void => {
  state.relations.forEach(r => {
    updateTension(state, r.factions[0], r.factions[1], -RULES.tensionCooling[r.tensionLevel]);
  });
};

// --- 3. The nuclear ladder ---

const legitimacyCost = (level: NuclearReadinessLevel): number =>
  level === 'defcon1' ? RULES.nuclear.legitimacyPerTurn.defcon1
    : level === 'defcon2' ? RULES.nuclear.legitimacyPerTurn.defcon2
      : 0;

const tensionCause = (state: GameState): string => {
  const { rival } = nuclearHeat(state);
  if (!rival) return 'No nuclear power is involved';
  const relation = state.relations.find(r => r.factions.includes(rival) && r.factions.includes(state.playerFaction))!;
  const level = relation.tensionLevel === 'conflict' ? 'open conflict' : relation.tensionLevel;
  return `Relations with ${nameOf(state, rival)} are at ${level} (${Math.round(relation.tensionValue)} of 100)`;
};

const announceReadiness = (state: GameState, from: NuclearReadinessLevel, to: NuclearReadinessLevel, cause: string): void => {
  const rising = READINESS_ORDER.indexOf(to) > READINESS_ORDER.indexOf(from);
  const cost = legitimacyCost(to);
  emit(state, {
    kind: 'nuclear',
    actor: 'world',
    target: nuclearHeat(state).rival ?? undefined,
    importance: rising && cost > 0 ? 3 : rising || cost > 0 ? 2 : 1,
    title: rising ? `Nuclear readiness rises to ${READINESS_NAMES[to]}` : `Nuclear readiness eases to ${READINESS_NAMES[to]}`,
    text: `${cause}.${cost > 0 ? ` You lose ${cost} legitimacy every turn at this level.` : ''}`,
    data: { from, to, cause },
  });
};

const startNuclearWar = (state: GameState, cause: string): void => {
  trackOf(state).nuclearWar = { cause };
  state.nuclearPrompt = null;
};

const stepNuclear = (state: GameState): void => {
  const track = trackOf(state);
  const { warChancePerTurn } = RULES.nuclear;

  // Standing at DEFCON 1, whether by choice or by silence, gets one warning and then becomes a gamble.
  if (track.lastReadiness === 'defcon1' && state.nuclearReadiness === 'defcon1' && !track.talked) {
    track.turnsOnTheBrink++;
    const turns = track.turnsOnTheBrink;
    if (turns > 1 && chance(state, (turns - 1) * warChancePerTurn)) {
      startNuclearWar(state, `After ${turns} turns at DEFCON 1 a false alarm was taken for the real thing.`);
      return;
    }
    emit(state, {
      kind: 'nuclear',
      actor: 'world',
      importance: 3,
      title: 'Launch crews are close to breaking point',
      text: `You have stood at DEFCON 1 for ${turns} ${turns === 1 ? 'turn' : 'turns'} without backing down. Another turn like this carries a ${Math.min(100, turns * warChancePerTurn)}% chance of nuclear war.`,
      data: { from: 'defcon1', to: 'defcon1', cause: 'Forces stay on a hair trigger' },
    });
  } else {
    track.turnsOnTheBrink = 0;
  }
  track.talked = false;

  // A nuclear alert ordered since last turn holds until the next one, and its own cause is the one to show.
  const from = state.nuclearReadiness;
  const raised = READINESS_ORDER.indexOf(from) > READINESS_ORDER.indexOf(track.lastReadiness);
  const to = raised ? from : nextReadiness(from, nuclearHeat(state).heat);
  const alert = raised ? eventsThisTurn(state).filter(e => e.kind === 'nuclear').pop() : undefined;
  const cause = alert?.kind === 'nuclear' ? alert.data.cause.replace(/\.$/, '') : tensionCause(state);
  state.nuclearReadiness = to;
  track.lastReadiness = to;
  if (to !== from) announceReadiness(state, from, to, cause);

  const cost = legitimacyCost(to);
  if (cost === 0) {
    state.nuclearPrompt = null;
    return;
  }
  addResources(state, state.playerFaction, { legitimacy: -cost });
  if (to === from)
    emit(state, {
      kind: 'world',
      actor: 'world',
      title: `${READINESS_NAMES[to]} costs you ${cost} legitimacy`,
      text: `${cause}. Lower the tension to bring readiness down.`,
      data: { eventId: 'nuclear_cost' },
    });
  // DEFCON 1 asks every turn. DEFCON 2 asks when it is reached.
  if (to !== from || raised || to === 'defcon1' || state.nuclearPrompt) state.nuclearPrompt = { level: to, cause };
};

/**
 * The player's answer to a nuclear prompt.
 * - escalate: a first strike. Always ends the match in defeat.
 * - maintain: holds the current level. At DEFCON 1, holding turn after turn risks an accidental war.
 * - deescalate: a back channel that usually lowers tension with the hottest rival; failing costs influence.
 */
export const resolveNuclear = (
  state: GameState,
  choice: 'escalate' | 'maintain' | 'deescalate'
): { success: boolean } => {
  if (state.outcome || !state.nuclearPrompt) return { success: false };
  const level = state.nuclearReadiness;
  const track = trackOf(state);
  const rival = nuclearHeat(state).rival;
  const rivalName = rival ? nameOf(state, rival) : 'the other side';
  state.nuclearPrompt = null;

  if (choice === 'escalate') {
    startNuclearWar(state, `You ordered a first strike against ${rivalName}, and the answer came within minutes.`);
    settleMatch(state);
    return { success: false };
  }

  if (choice === 'maintain') {
    emit(state, {
      kind: 'nuclear',
      actor: state.playerFaction,
      target: rival ?? undefined,
      title: `You hold at ${READINESS_NAMES[level]}`,
      text: `Forces stay ready. This costs ${legitimacyCost(level)} legitimacy every turn${
        level === 'defcon1' ? ', and every turn without talks makes an accidental launch more likely' : ''
      }.`,
      data: { from: level, to: level, cause: 'You chose to hold' },
    });
    return { success: true };
  }

  track.talked = true;
  const { deescalateChance, deescalateRelief } = RULES.nuclear;
  if (!rival || !chance(state, deescalateChance)) {
    addResources(state, state.playerFaction, { influencePoints: -15 });
    emit(state, {
      kind: 'nuclear',
      actor: state.playerFaction,
      target: rival ?? undefined,
      importance: 2,
      title: `${rivalName} rejects your back channel`,
      text: `The offer leaks and costs you 15 influence. Readiness stays at ${READINESS_NAMES[level]}.`,
      data: { from: level, to: level, cause: 'De-escalation failed' },
    });
    return { success: false };
  }
  updateTension(state, state.playerFaction, rival, -deescalateRelief);
  const to = nextReadiness(level, nuclearHeat(state).heat);
  state.nuclearReadiness = to;
  track.lastReadiness = to;
  emit(state, {
    kind: 'nuclear',
    actor: state.playerFaction,
    target: rival,
    importance: 2,
    title: `${rivalName} agrees to step back`,
    text: `Tension with ${rivalName} falls by up to ${deescalateRelief}. Readiness is now ${READINESS_NAMES[to]}.`,
    data: { from: level, to, cause: 'Back-channel talks worked' },
  });
  return { success: true };
};

// --- 4. Income ---

const baseIncome = (state: GameState): void => {
  factionIds(state).forEach(id => {
    const res = state.factions[id].resources;
    res.influencePoints += RULES.baseIncome.influence;
    res.economicOutput += RULES.baseIncome.economy;
    // A government at 0 has already fallen, so nothing recovers from there.
    if (res.legitimacy > 0 && res.legitimacy < RULES.legitimacyRecovery.below)
      res.legitimacy += RULES.legitimacyRecovery.perTurn;
    Object.values(state.zones).forEach(zone => {
      if (zone.controller !== id) return;
      res.economicOutput += (zone.resources.oil + zone.resources.gas) * 0.5 + zone.resources.shipping * 0.3;
    });
  });
};

const runIncome = ({ game: state, economy, tech }: GameSession): void => {
  const player = state.factions[state.playerFaction].resources;
  const before = { ...player };
  const economyBefore = Object.fromEntries(factionIds(state).map(id => [id, state.factions[id].resources.economicOutput]));

  baseIncome(state);
  applyEconomicEffects(state, economy);
  applyTechEffects(state, tech);

  const track = trackOf(state);
  factionIds(state).forEach(id => {
    track.income[id] = state.factions[id].resources.economicOutput - economyBefore[id];
  });
  const wasted = Math.max(0, player.economicOutput - RULES.economyCap);
  factionIds(state).forEach(id => capResources(state, id));

  tickMilitary(state);

  const delta: Partial<Resources> = {
    economicOutput: Math.round(player.economicOutput - before.economicOutput),
    influencePoints: Math.round(player.influencePoints - before.influencePoints),
    legitimacy: Math.round(player.legitimacy - before.legitimacy),
  };
  const parts = describeDelta(delta);
  emit(state, {
    kind: 'income',
    actor: state.playerFaction,
    title: `Income: ${parts.length > 0 ? parts.join(', ') : 'no change'}`,
    text: `You now have ${Math.round(player.economicOutput)} economy and ${Math.round(player.influencePoints)} influence.${
      wasted >= 1 ? ` ${Math.round(wasted)} economy was wasted because you can store only ${RULES.economyCap}.` : ''
    }`,
    data: { delta },
  });
};

const runResearch = ({ game: state, tech }: GameSession): void => {
  const result = processResearch(state, tech);
  if (!result.completed || !result.tech) return;
  emit(state, {
    kind: 'research',
    actor: state.playerFaction,
    importance: 2,
    title: `Research complete: ${result.tech.name}`,
    text: `${result.tech.description}. ${tech.researched.length} ${tech.researched.length === 1 ? 'technology' : 'technologies'} finished so far.`,
    data: { techId: result.tech.id, status: 'completed' },
  });
};

// --- 5. Achievements ---

const LEVELS = ['cooperation', 'competition', 'confrontation', 'crisis', 'conflict'];

const checkAchievements = (state: GameState): void => {
  const player = state.playerFaction;
  const track = trackOf(state);

  for (const evt of eventsThisTurn(state)) {
    if (evt.kind === 'battle') {
      const { attacker, defender, success } = evt.data;
      if ((attacker === player && success) || (defender === player && !success)) track.battlesWon++;
    } else if (evt.kind === 'capture') {
      const { previousOwner } = evt.data;
      if (evt.actor === player && previousOwner && previousOwner !== player && evt.zoneId && !track.captured.includes(evt.zoneId))
        track.captured.push(evt.zoneId);
    } else if (evt.kind === 'tension' && LEVELS.indexOf(evt.data.to) >= 3 && !track.crisisWith.includes(evt.data.with)) {
      track.crisisWith.push(evt.data.with);
    }
  }
  const own = state.relations.filter(r => r.factions.includes(player));
  const calmedDown = own.some(r =>
    LEVELS.indexOf(r.tensionLevel) < 3 && r.factions.some(f => track.crisisWith.includes(f))
  );
  track.calmTurns = own.every(r => r.tensionLevel === 'cooperation') ? track.calmTurns + 1 : 0;
  const zones = Object.values(state.zones);
  const held = zones.filter(z => z.controller === player).length;

  if (track.battlesWon > 0) unlockAchievement(state, 'first_blood');
  if (track.captured.length >= 3) unlockAchievement(state, 'zone_conqueror');
  if (held > zones.length / 2) unlockAchievement(state, 'arctic_hegemon');
  if (calmedDown) unlockAchievement(state, 'nuclear_brinksman');
  if (track.calmTurns >= 5) unlockAchievement(state, 'peacemaker');
};

/** Unlocks an achievement once, pays its reward and announces it. */
export const unlockAchievement = (state: GameState, id: string): void => {
  const achievement = ACHIEVEMENTS[id];
  if (!achievement || state.unlockedAchievements.includes(id)) return;
  state.unlockedAchievements.push(id);
  const { influencePoints, economicOutput, legitimacy } = achievement.reward;
  const reward: Partial<Resources> = {
    ...(influencePoints && { influencePoints }),
    ...(economicOutput && { economicOutput }),
    ...(legitimacy && { legitimacy }),
  };
  addResources(state, state.playerFaction, reward);
  emit(state, {
    kind: 'achievement',
    actor: state.playerFaction,
    importance: 2,
    title: `Achievement: ${achievement.name}`,
    text: `${achievement.description}. Reward: ${joinList(describeDelta(reward))}.`,
    data: { achievementId: id },
  });
};

// --- Crisis decisions ---

type Consequences = CrisisChoice['consequences'];

const readyUnits = (state: GameState, faction: FactionId): MilitaryUnitState[] =>
  state.militaryUnits.filter(u => u.owner === faction && u.status !== 'destroyed');

const damageUnit = (unit: MilitaryUnitState, damage: number): boolean => {
  unit.strength = Math.max(0, unit.strength - damage);
  if (unit.strength <= 0) unit.status = 'destroyed';
  else if (unit.strength < 50) unit.status = 'damaged';
  return unit.status === 'destroyed';
};

/** `unitLoss` is a unit id, or "random_<type>" for any of the player's units of that kind (or any at all). */
const loseUnit = (state: GameState, which: string): string | null => {
  const units = readyUnits(state, state.playerFaction);
  const type = which.startsWith('random_') ? which.slice('random_'.length) : null;
  const sameType = units.filter(u => u.type === type);
  const pool = type ? (sameType.length > 0 ? sameType : units) : units.filter(u => u.id === which);
  if (pool.length === 0) return null;
  const unit = pick(state, pool);
  damageUnit(unit, unit.strength);
  return UNIT_SPECS[unit.type as UnitType]?.name ?? unit.type;
};

/**
 * `triggerCombat` is a short skirmish, not a full operation: one unit on each side, even odds.
 * The loser takes 45 damage and the winner 15. No zone changes hands. A side with no units loses nothing.
 */
const skirmish = (state: GameState, zoneId: string, attacker: FactionId): void => {
  const player = state.playerFaction;
  const zone = state.zones[zoneId];
  const mine = readyUnits(state, player);
  const local = mine.filter(u => u.location === zoneId);
  const defenders = local.length > 0 ? local : mine;
  const attackers = readyUnits(state, attacker);
  const defending = defenders.length > 0 ? pick(state, defenders) : null;
  const attacking = attackers.length > 0 ? pick(state, attackers) : null;
  const success = chance(state, 50);
  const losses = [
    ...(attacking ? [{ unit: attacking, damage: success ? 15 : 45 }] : []),
    ...(defending ? [{ unit: defending, damage: success ? 45 : 15 }] : []),
  ].map(({ unit, damage }) => ({
    unitId: unit.id,
    unitType: unit.type as UnitType,
    owner: unit.owner,
    damage,
    destroyed: damageUnit(unit, damage),
  }));
  const place = zone?.name ?? 'the High Arctic';
  const winner = nameOf(state, success ? attacker : player);
  emit(state, {
    kind: 'battle',
    actor: attacker,
    target: player,
    zoneId: zone ? zoneId : undefined,
    importance: 3,
    title: `Shots fired in ${place}`,
    text: `${nameOf(state, attacker)} and ${nameOf(state, player)} exchange fire. ${winner} comes off better; no territory changes hands.`,
    data: {
      attacker,
      defender: player,
      operation: 'strike',
      zoneId,
      success,
      captured: false,
      odds: 50,
      attackerUnits: attacking ? [attacking.type as UnitType] : [],
      defenderUnits: defending ? [defending.type as UnitType] : [],
      losses,
      description: `A stand-off in ${place} turned into a short exchange of fire.`,
      worldReaction: 'Governments call for calm.',
      tensionChange: 0,
      legitimacyCost: 0,
    },
  });
};

/** Applies the player's choice for the active crisis. Rolls the chance itself. */
export const applyCrisisChoice = (state: GameState, choiceId: string): { success: boolean } => {
  const crisis = state.activeCrisis;
  const choice = crisis?.choices.find(c => c.id === choiceId);
  if (!crisis || !choice || state.outcome) return { success: false };

  const success = choice.successChance === undefined || chance(state, choice.successChance);
  const result = (success ? choice.consequences : choice.failureConsequences ?? {}) as Consequences;
  const player = state.playerFaction;
  const before = { ...state.factions[player].resources };
  addResources(state, player, {
    legitimacy: result.legitimacyChange ?? 0,
    economicOutput: result.economicChange ?? 0,
    influencePoints: result.influenceChange ?? 0,
    militaryReadiness: result.militaryReadinessChange ?? 0,
  });
  const after = state.factions[player].resources;
  const effects = describeDelta(
    Object.fromEntries((Object.keys(after) as (keyof Resources)[]).map(k => [k, after[k] - before[k]]))
  );
  result.tensionChange?.forEach(t => {
    if (t.faction !== player) effects.push(`tension with ${nameOf(state, t.faction)} ${signed(t.amount)}`);
  });
  if (result.unitLoss) {
    const lost = loseUnit(state, result.unitLoss);
    if (lost) effects.push(`one ${lost} lost`);
  }

  state.activeCrisis = null;
  emit(state, {
    kind: 'crisis_resolved',
    actor: player,
    target: crisis.instigator,
    zoneId: crisis.targetZone,
    importance: 2,
    title: `${choice.label}: ${success ? 'it worked' : 'it backfired'}`,
    text: effects.length > 0 ? `Result: ${effects.join(', ')}.` : 'Nothing else changes.',
    data: { crisisId: crisis.id, choiceId, success },
  });

  result.tensionChange?.forEach(t => {
    if (t.faction !== player) updateTension(state, player, t.faction, t.amount);
  });
  const handover = result.zoneControlChange;
  if (handover && state.zones[handover.zone]) {
    const previousOwner = state.zones[handover.zone].controller;
    setZoneController(state, handover.zone, handover.newController);
    emit(state, {
      kind: 'capture',
      actor: handover.newController,
      target: previousOwner ?? undefined,
      zoneId: handover.zone,
      importance: 3,
      title: `${nameOf(state, handover.newController)} takes ${state.zones[handover.zone].name}`,
      text: `${state.zones[handover.zone].name} changed hands as a result of the crisis.`,
      data: { previousOwner },
    });
  }
  if (result.triggerCombat) skirmish(state, result.triggerCombat.zone, result.triggerCombat.attacker);
  if (result.achievementUnlock) unlockAchievement(state, result.achievementUnlock);
  settleMatch(state);
  return { success };
};

// --- The turn ---

const noteHolders = (state: GameState): void => {
  const track = trackOf(state);
  Object.values(state.zones).forEach(z => {
    if (z.controller && !track.heldZone.includes(z.controller)) track.heldZone.push(z.controller);
  });
};

/** Resolves the whole End Turn for the session it is given. Does nothing once the match has ended. */
export const resolveTurn = (session: GameSession): void => {
  const state = session.game;
  if (state.outcome) return;
  state.phase = 'assessment';
  state.pendingDiscovery = null;
  state.pendingEnvironmentalEvent = null;
  noteHolders(state);

  runWorldEvents(state);
  runRivals(state);
  rollCrisis(state);
  rollDiscovery(state);
  rollEnvironment(state);
  coolTensions(state);
  stepNuclear(state);
  runIncome(session);
  runResearch(session);
  noteHolders(state);
  checkAchievements(state);
  factionIds(state).forEach(id => {
    state.factions[id].victoryPoints = calculateVictoryPoints(state, id);
  });
  updateStreaks(session);
  const over = settleMatch(state);
  recordTurn(state);
  state.phase = 'planning';
  if (over) return;

  state.turn++;
  state.season = state.season === 'summer' ? 'winter' : 'summer';
  if (state.season === 'summer') state.year++;
  refreshActionPoints(state);
  countDownBlocks(state);
};
