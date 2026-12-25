// Large works paid for in stages over several turns. One power finishes each, and the others lose the race.
// `Project` in commands/projects.ts is something else: ventures, ports and icebreakers.
import type { FactionId, GameState, MapZone, Resources } from '../types/game';
import { stageIsFree } from './acts';
import { neighborsOf } from './adjacency';
import { addGarrison, deltaParts, describeCost, garrisonOf, isHostile, joinList, relationOf, shortName } from './commands/effects';
import { emit } from './events';
import { projectWaves, refundShareOf } from './modifiers';
import { random } from './rng';
import { MAJOR_FACTIONS, RULES, canPay, pay } from './rules';
import type { ActionCost, Check } from './rules';
import { addResources, updateTension } from './state';

export type GrandProjectId =
  | 'polar_cable' | 'floating_port' | 'icebreaker_flagship' | 'research_city'
  | 'sensor_net' | 'seed_archive' | 'rescue_command';

export interface GrandProjectInfo {
  id: string;
  name: string;
  /** One sentence on what it is. */
  text: string;
  /** What the first power to finish it gets, with numbers. */
  reward: string;
  stages: number;
  /** What one stage costs a power without zones. grandProjectCost has the real price. */
  stageCost: ActionCost;
  /** Victory points for its owner. */
  points: number;
  /** Which zone it is built in. */
  site: string;
  /** What each paid stage is, first to last. */
  steps: readonly string[];
}

/** Paid stages per power. The first to pay the last one owns the project. */
export interface GrandProjectState {
  id: string;
  /** Where it stands on the map, chosen by its first builder. */
  zoneId?: string;
  paid: Partial<Record<FactionId, number>>;
  /** The last turn each power paid. One stage a turn. */
  lastPaid: Partial<Record<FactionId, number>>;
  owner?: FactionId;
  finishedTurn?: number;
  /** What each power has put in. Half of it comes back to those who lose the race. */
  spent?: Partial<Record<FactionId, { eo: number; ip: number }>>;
  /** Who held the zone when it was last looked at. A new major power there takes the project over. */
  holder?: FactionId | null;
}

declare module '../types/game' {
  interface GameState {
    grandProjects?: GrandProjectState[];
    /** Stages each power may still pay at half price, won in a contested zone. */
    projectGrants?: Partial<Record<FactionId, number>>;
  }
}

export interface GrandProjectView {
  info: GrandProjectInfo;
  state: GrandProjectState;
  yours: number;
  /** The rival closest to finishing. Null when none has started. */
  rival: { faction: FactionId; paid: number } | null;
  /** Can the player pay a stage now, and if not, why. */
  check: Check;
}

/** What the benefits are worth. The reward texts below are written from these. */
export const BENEFITS = {
  cable: { economy: 4, influence: 2 },
  port: { perShipping: 0.5 },
  flagship: { icebreakers: 4 },
  city: { actionPoints: 1 },
  net: { garrison: 2, upTo: 24 },
  archive: { legitimacy: 40 },
  /** `tension` is in stored points, `shown` the same on the 0 to 100 scale players read. */
  rescue: { tension: 9, shown: 3 },
} as const;

type Info = GrandProjectInfo & { id: GrandProjectId };

export const GRAND_PROJECTS: readonly Info[] = [
  {
    id: 'polar_cable', name: 'Trans-polar data cable', stages: 4, points: 50,
    text: 'Fibre under the ice joins Asia, Europe and America by the shortest road there is.',
    reward: `+${BENEFITS.cable.economy} economy and +${BENEFITS.cable.influence} influence a turn for each power on good terms with you.`,
    stageCost: { ap: 1, eo: 80, ip: 25 },
    site: 'your zone with the most shipping',
    steps: ['Seabed survey', 'Landing station', 'Cable under the pack', 'First light'],
  },
  {
    id: 'floating_port', name: 'Floating deep-water port', stages: 4, points: 60,
    text: 'A harbour the size of a town, towed into place and anchored where no quay could stand.',
    reward: 'Each turn, 1 economy for every 2 shipping in its zone and all the zones around it, whoever holds them.',
    stageCost: { ap: 1, eo: 140, ip: 10 },
    site: 'your zone with the busiest waters around it',
    steps: ['Dry dock', 'Pontoons', 'The long tow', 'Cranes and moorings'],
  },
  {
    id: 'icebreaker_flagship', name: 'Nuclear icebreaker flagship', stages: 5, points: 65,
    text: 'Three reactors and a bow of solid steel keep one sea lane open all year.',
    reward: `+${BENEFITS.flagship.icebreakers} icebreakers, and your zones always extract and collect tolls at full yield.`,
    stageCost: { ap: 1, eo: 130, ip: 10 },
    site: 'your zone with the most months of ice',
    steps: ['Keel laid', 'Reactors in', 'Hull closed', 'Sea trials', 'Commissioning'],
  },
  {
    id: 'research_city', name: 'Polar research city', stages: 5, points: 65,
    text: 'Six thousand people under one roof, open all year, with every ministry on the same corridor.',
    reward: `+${BENEFITS.city.actionPoints} action point every turn.`,
    stageCost: { ap: 1, eo: 100, ip: 25 },
    site: 'your zone with the most minerals',
    steps: ['Base camp', 'Power plant', 'The dome', 'Laboratories', 'Opening day'],
  },
  {
    id: 'sensor_net', name: 'Under-ice sensor net', stages: 3, points: 45,
    text: 'Ten thousand quiet microphones on the seabed, and somebody always listening.',
    reward: `+${BENEFITS.net.garrison} garrison a turn in each of your zones, up to ${BENEFITS.net.upTo}.`,
    stageCost: { ap: 1, eo: 140, ip: 10 },
    site: 'your zone with the weakest garrison',
    steps: ['Test array', 'Trawling the line', 'Listening post'],
  },
  {
    id: 'seed_archive', name: 'Seed and ice archive', stages: 3, points: 45,
    text: 'Every crop on Earth and two million years of ice cores, kept where the cold does the work.',
    reward: `Your legitimacy is raised to ${BENEFITS.archive.legitimacy} each turn whenever it has fallen below that.`,
    stageCost: { ap: 1, eo: 70, ip: 30 },
    site: 'your zone with the most months of ice',
    steps: ['The tunnel', 'The vaults', 'First deposit'],
  },
  {
    id: 'rescue_command', name: 'Arctic rescue command', stages: 4, points: 50,
    text: 'One number for every ship in trouble, whatever flag it flies.',
    reward: `Tension with every power falls by ${BENEFITS.rescue.shown} of 100 each turn.`,
    stageCost: { ap: 1, eo: 65, ip: 30 },
    site: 'your zone with the most shipping',
    steps: ['Radio network', 'Helicopter bases', 'Joint crews', 'The first call'],
  },
];

const infoOf = (id: string): Info | undefined => GRAND_PROJECTS.find(p => p.id === id);

export const projectInfo = (id: string): GrandProjectInfo | undefined => infoOf(id);

const stateOf = (state: GameState, id: string): GrandProjectState | undefined =>
  (state.grandProjects ?? []).find(p => p.id === id);

const paidBy = (project: GrandProjectState, faction: FactionId): number => project.paid[faction] ?? 0;

export const ownsProject = (state: GameState, faction: FactionId, id: GrandProjectId): boolean =>
  stateOf(state, id)?.owner === faction;

/** Turns in which a stage can still be paid, this one included. */
const turnsToGo = (state: GameState): number => RULES.maxTurns - state.turn + 1;

// --- Where it stands ---

const garrisonIn = (zone: MapZone): number => garrisonOf(zone, zone.controller);

const portTraffic = (state: GameState, zoneId: string): number =>
  [zoneId, ...neighborsOf(zoneId)].reduce((sum, id) => sum + state.zones[id].resources.shipping, 0);

const SITE_VALUE: Record<GrandProjectId, (state: GameState, zone: MapZone) => number> = {
  polar_cable: (_s, z) => z.resources.shipping,
  floating_port: (s, z) => portTraffic(s, z.id),
  icebreaker_flagship: (_s, z) => z.iceMonths,
  research_city: (_s, z) => z.resources.minerals,
  sensor_net: (_s, z) => -garrisonIn(z),
  seed_archive: (_s, z) => z.iceMonths,
  rescue_command: (_s, z) => z.resources.shipping,
};

/**
 * The builder's own zone that suits the project best. A power without zones rents ground from a neighbour it is
 * on good terms with, and failing that builds in open water. Two projects share a zone only when nothing else is left.
 */
export const siteFor = (state: GameState, faction: FactionId, projectId: string): string => {
  const value = SITE_VALUE[projectId as GrandProjectId];
  const zones = Object.values(state.zones);
  const taken = new Set((state.grandProjects ?? []).filter(p => p.id !== projectId).map(p => p.zoneId));
  const own = zones.filter(z => z.controller === faction);
  const rented = zones.filter(z =>
    z.controller && !MAJOR_FACTIONS.includes(z.controller) && !isHostile(relationOf(state, faction, z.controller)));
  const open = zones.filter(z => !z.controller);
  const pool = [own, rented, open, zones].find(list => list.length > 0)!;
  const free = pool.filter(z => !taken.has(z.id));
  return [...(free.length > 0 ? free : pool)]
    .sort((a, b) => value(state, b) - value(state, a) || a.id.localeCompare(b.id))[0].id;
};

// --- Paying ---

const halfOff = (state: GameState, faction: FactionId): boolean => (state.projectGrants?.[faction] ?? 0) > 0;

const half = (n: number): number => Math.ceil(n / 2);

/** What the next stage costs this power: more for each zone it holds, half with a builders' grant. */
export const grandProjectCost = (state: GameState, faction: FactionId, projectId: string): ActionCost => {
  const info = infoOf(projectId);
  if (!info) return { ap: 0 };
  const { eo = 0, ip = 0 } = info.stageCost;
  const ap = stageIsFree(state, faction) ? 0 : info.stageCost.ap;
  const zones = Object.values(state.zones).filter(z => z.controller === faction).length;
  const full = eo + Math.min(zones, RULES.grandProjects.zonesCounted) * RULES.grandProjects.perZone;
  return halfOff(state, faction) ? { ap, eo: half(full), ip: half(ip) } : { ap, eo: full, ip };
};

export const checkFunding = (state: GameState, faction: FactionId, projectId: string): Check => {
  const info = infoOf(projectId);
  if (!info) return { ok: false, reason: 'There is no such project.' };
  const project = stateOf(state, projectId);
  if (!project) return { ok: false, reason: `The ${info.name} is not open for building.` };
  if (project.owner === faction) return { ok: false, reason: 'It is finished, and it is yours.' };
  if (project.owner) return { ok: false, reason: `${shortName(state, project.owner)} has finished it.` };
  if (!MAJOR_FACTIONS.includes(faction)) return { ok: false, reason: 'Only the major powers can build it.' };
  if (project.lastPaid[faction] === state.turn) return { ok: false, reason: 'One stage a turn. The crews are at work.' };
  const missing = info.stages - paidBy(project, faction);
  if (missing > turnsToGo(state))
    return { ok: false, reason: `Too late: ${missing} stages are missing and only ${turnsToGo(state)} ${turnsToGo(state) === 1 ? 'turn is' : 'turns are'} left.` };
  return canPay(state, faction, grandProjectCost(state, faction, projectId));
};

/** Share of its money that a power gets back when it loses the race for a project. */
export const projectRefund = (state: GameState, faction: FactionId): number =>
  refundShareOf(state, faction, RULES.grandProjects.refundShare);

/** What a power that has lost the race gets back: half of everything it paid, or nothing by a rule of the ladder. */
const refund = (state: GameState, project: GrandProjectState, faction: FactionId): Partial<Resources> => {
  const share = projectRefund(state, faction);
  const spent = project.spent?.[faction] ?? { eo: 0, ip: 0 };
  return {
    economicOutput: Math.floor(spent.eo * share),
    influencePoints: Math.floor(spent.ip * share),
  };
};

const paidStages = (project: GrandProjectState, faction: FactionId): string =>
  `${paidBy(project, faction)} paid ${paidBy(project, faction) === 1 ? 'stage' : 'stages'}`;

const finish = (state: GameState, faction: FactionId, info: Info, project: GrandProjectState): void => {
  project.owner = faction;
  project.finishedTurn = state.turn;
  // It opens where its owner can look after it, not where a rival first broke ground.
  if (!project.zoneId || state.zones[project.zoneId].controller !== faction) project.zoneId = siteFor(state, faction, info.id);
  project.holder = state.zones[project.zoneId].controller;
  if (info.id === 'icebreaker_flagship') addResources(state, faction, { icebreakerCapacity: BENEFITS.flagship.icebreakers });
  const name = shortName(state, faction);
  emit(state, {
    kind: 'project', actor: faction, importance: 3, zoneId: project.zoneId,
    title: `${name} finishes the ${info.name}`,
    text: `It stands in ${state.zones[project.zoneId].name} and is worth ${info.points} points. ${info.reward}`,
    data: { projectId: info.id, status: 'finished', paid: info.stages, stages: info.stages },
  });
  MAJOR_FACTIONS.filter(f => f !== faction && paidBy(project, f) > 0).forEach(loser => {
    const before = { ...state.factions[loser].resources };
    addResources(state, loser, refund(state, project, loser));
    const after = state.factions[loser].resources;
    const back = deltaParts({
      economicOutput: after.economicOutput - before.economicOutput,
      influencePoints: after.influencePoints - before.influencePoints,
    });
    emit(state, {
      kind: 'project', actor: loser, target: faction, zoneId: project.zoneId, importance: loser === state.playerFaction ? 3 : 1,
      title: `${shortName(state, loser)} loses the race for the ${info.name}`,
      text: projectRefund(state, loser) === 0
        ? `${name} was first. Nothing of what the ${paidStages(project, loser)} cost comes back.`
        : `${name} was first. Half of what the ${paidStages(project, loser)} cost comes back${
          back.length > 0 ? `: ${joinList(back)}` : ', but the treasury is full'}.`,
      data: { projectId: info.id, status: 'lost', paid: paidBy(project, loser), stages: info.stages },
    });
  });
};

/** Pays one stage: cost, progress, reward and events. The player and the rivals use the same one. */
export const fundProject = (state: GameState, faction: FactionId, projectId: string): boolean => {
  if (!checkFunding(state, faction, projectId).ok) return false;
  const info = infoOf(projectId)!;
  const project = stateOf(state, projectId)!;
  const cost = grandProjectCost(state, faction, projectId);
  if (halfOff(state, faction)) state.projectGrants![faction]!--;
  pay(state, faction, cost);
  const spent = project.spent?.[faction] ?? { eo: 0, ip: 0 };
  project.spent = { ...project.spent, [faction]: { eo: spent.eo + (cost.eo ?? 0), ip: spent.ip + (cost.ip ?? 0) } };
  const paid = paidBy(project, faction) + 1;
  project.paid[faction] = paid;
  project.lastPaid[faction] = state.turn;
  project.zoneId ??= siteFor(state, faction, projectId);

  if (paid >= info.stages) {
    finish(state, faction, info, project);
    return true;
  }
  const ahead = rivalOf(project, faction);
  emit(state, {
    kind: 'project', actor: faction, zoneId: project.zoneId, importance: faction === state.playerFaction || paid === 1 || paid === info.stages - 1 ? 2 : 1,
    title: paid === 1 ? `${shortName(state, faction)} starts the ${info.name}` : `${info.name}: ${info.steps[paid - 1].toLowerCase()}`,
    text: `${shortName(state, faction)} has paid stage ${paid} of ${info.stages} for ${describeCost(cost)}.${
      ahead ? ` ${shortName(state, ahead.faction)} is at ${ahead.paid}.` : ' Nobody else has started.'}`,
    data: { projectId, status: paid === 1 ? 'started' : 'stage', paid, stages: info.stages },
  });
  return true;
};

// --- Reading ---

/** The competitor closest to finishing. The leader in points does not matter here. */
const rivalOf = (project: GrandProjectState, faction: FactionId): { faction: FactionId; paid: number } | null =>
  MAJOR_FACTIONS.filter(f => f !== faction && paidBy(project, f) > 0)
    .map(f => ({ faction: f, paid: paidBy(project, f) }))
    .sort((a, b) => b.paid - a.paid)[0] ?? null;

/** The projects open to the player now, and the finished ones. */
export const grandProjectViews = (state: GameState): GrandProjectView[] =>
  (state.grandProjects ?? []).flatMap(project => {
    const info = infoOf(project.id);
    if (!info) return [];
    const rival = rivalOf(project, state.playerFaction);
    return [{
      info, state: project, yours: paidBy(project, state.playerFaction), rival,
      check: checkFunding(state, state.playerFaction, project.id),
    }];
  });

/** The turn the next wave opens, or null when all have. */
export const nextWaveTurn = (state: GameState): number | null => {
  const { perWave } = RULES.grandProjects;
  const waves = projectWaves(state, RULES.grandProjects.waves);
  const opened = Math.ceil((state.grandProjects ?? []).length / perWave);
  return opened < waves.length ? Math.max(waves[opened], state.turn + 1) : null;
};

const friends = (state: GameState, faction: FactionId): number =>
  (Object.keys(state.factions) as FactionId[]).filter(f => {
    const relation = f !== faction && relationOf(state, faction, f);
    return !!relation && !isHostile(relation);
  }).length;

const portIncome = (state: GameState, zoneId: string): number =>
  Math.floor(portTraffic(state, zoneId) * BENEFITS.port.perShipping);

/** How well a project suits a power, 0 to 25. */
const fitOf = (state: GameState, faction: FactionId, id: GrandProjectId): number => {
  const zones = Object.values(state.zones).filter(z => z.controller === faction).length;
  switch (id) {
    case 'polar_cable': return friends(state, faction) * 3;
    case 'floating_port': return portIncome(state, siteFor(state, faction, id)) * 0.7;
    case 'icebreaker_flagship': return Math.min(25, zones * 2.5);
    case 'research_city': return 20;
    case 'sensor_net': return Math.min(20, zones * 2);
    case 'seed_archive': return state.factions[faction].resources.legitimacy < 55 ? 22 : 10;
    case 'rescue_command': return 6 + ((Object.keys(state.factions) as FactionId[]).length - 1 - friends(state, faction)) * 4;
  }
};

/** What a rival could fund now, best first. `value` is 0-100. */
export const fundingIdeas = (state: GameState, faction: FactionId): { projectId: string; value: number }[] =>
  (state.grandProjects ?? []).flatMap(project => {
    const info = infoOf(project.id);
    if (!info || !checkFunding(state, faction, project.id).ok) return [];
    const mine = paidBy(project, faction);
    const behind = Math.max(0, (rivalOf(project, faction)?.paid ?? 0) - mine);
    const { economicOutput } = state.factions[faction].resources;
    const left = economicOutput - (grandProjectCost(state, faction, project.id).eo ?? 0);
    const value = 30 + fitOf(state, faction, info.id)
      // Every stage already paid is money lost if someone else finishes first.
      + (mine / info.stages) * 45
      + (economicOutput / RULES.economyCap) * 20
      - behind * 14 - (info.stages - mine === 1 ? 0 : left < 30 ? 15 : 0);
    return [{ projectId: project.id, value: Math.round(Math.max(0, Math.min(100, value))) }];
  }).sort((a, b) => b.value - a.value || a.projectId.localeCompare(b.projectId));

export const projectPoints = (state: GameState, faction: FactionId): number =>
  (state.grandProjects ?? []).reduce((sum, p) => sum + (p.owner === faction ? infoOf(p.id)?.points ?? 0 : 0), 0);

/** What finished projects pay this turn. Counted with the rest of the income. */
export const projectIncome = (state: GameState, faction: FactionId): Partial<Resources> => {
  let economy = 0;
  let influence = 0;
  if (ownsProject(state, faction, 'polar_cable')) {
    economy += friends(state, faction) * BENEFITS.cable.economy;
    influence += friends(state, faction) * BENEFITS.cable.influence;
  }
  const port = stateOf(state, 'floating_port');
  if (port?.owner === faction && port.zoneId) economy += portIncome(state, port.zoneId);
  return { ...(economy ? { economicOutput: economy } : {}), ...(influence ? { influencePoints: influence } : {}) };
};

// --- Each turn ---

/** Which projects make sense for a power that holds little land. Every wave has one of these and one other. */
const OPEN_TO_ALL: readonly GrandProjectId[] = ['polar_cable', 'research_city', 'seed_archive', 'rescue_command'];

const openWave = (state: GameState): void => {
  const { perWave } = RULES.grandProjects;
  const present = new Set((state.grandProjects ?? []).map(p => p.id));
  const shuffled = GRAND_PROJECTS.filter(p => !present.has(p.id))
    .map(info => ({ info, order: random(state) })).sort((a, b) => a.order - b.order).map(row => row.info);
  const first = shuffled.find(p => OPEN_TO_ALL.includes(p.id));
  const second = shuffled.find(p => !OPEN_TO_ALL.includes(p.id));
  const opened = [first, second].filter(p => p !== undefined);
  state.grandProjects = [...(state.grandProjects ?? []), ...opened.map(({ id }) => ({ id, paid: {}, lastPaid: {} }))];
  emit(state, {
    kind: 'world', actor: 'world', importance: 2,
    title: `${opened.length === 1 ? 'A grand project opens' : 'Two grand projects open'} for building`,
    text: `The first power to pay every stage owns it: ${joinList(opened.map(p => `the ${p.name} (${p.stages} stages, ${p.points} points)`))}.`,
    data: { eventId: `grand_projects_${Math.ceil(state.grandProjects.length / perWave)}` },
  });
};

/** A finished project goes with the ground it stands on. */
const followTheZone = (state: GameState, project: GrandProjectState): void => {
  const info = infoOf(project.id);
  if (!info || !project.owner || !project.zoneId) return;
  const zone = state.zones[project.zoneId];
  if (zone.controller === project.holder) return;
  project.holder = zone.controller;
  const taker = zone.controller;
  if (!taker || taker === project.owner || !MAJOR_FACTIONS.includes(taker)) return;
  const loser = project.owner;
  project.owner = taker;
  const own = taker === state.playerFaction || loser === state.playerFaction;
  emit(state, {
    kind: 'project', actor: taker, target: loser, zoneId: zone.id, importance: own ? 3 : 2,
    title: `${shortName(state, taker)} takes over the ${info.name}`,
    text: `Whoever takes ${zone.name} takes what stands there. ${shortName(state, loser)} loses its benefit and its ${info.points} points.`,
    data: { projectId: info.id, status: 'finished', paid: info.stages, stages: info.stages },
  });
};

/** New waves, changes of hands and lasting benefits. Called by resolveTurn before income is counted. */
export const stepGrandProjects = (state: GameState): void => {
  (state.grandProjects ?? []).forEach(project => followTheZone(state, project));

  for (const faction of MAJOR_FACTIONS) {
    if (ownsProject(state, faction, 'sensor_net'))
      Object.values(state.zones).filter(z => z.controller === faction).forEach(zone => {
        const { garrison, upTo } = BENEFITS.net;
        const added = Math.min(garrison, upTo - garrisonIn(zone));
        if (added > 0) addGarrison(zone, faction, added);
      });
    const res = state.factions[faction].resources;
    // A government at 0 has already fallen.
    if (ownsProject(state, faction, 'seed_archive') && res.legitimacy > 0)
      res.legitimacy = Math.max(res.legitimacy, BENEFITS.archive.legitimacy);
    if (ownsProject(state, faction, 'rescue_command'))
      (Object.keys(state.factions) as FactionId[]).filter(f => f !== faction)
        .forEach(f => updateTension(state, faction, f, -BENEFITS.rescue.tension));
  }

  const { perWave } = RULES.grandProjects;
  const waves = projectWaves(state, RULES.grandProjects.waves);
  const opened = Math.ceil((state.grandProjects ?? []).length / perWave);
  if (opened < waves.length && state.turn + 1 >= waves[opened]) openWave(state);
};
