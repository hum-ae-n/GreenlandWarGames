// The one order that brings the player's goal closer now. One a turn, and then it says so.
// Interface: docs/v3/CONTRACTS.md, sections 10 and 11. Nothing else in src/game may import this file: it is fetched late.
import type { FactionId, GameState } from '../types/game';
import { COUNCIL_TENSION, STANDING, TREATY_TENSION, nextTreaty } from './actions';
import { nameInText } from './acts';
import { AMBITIONS, ambitionOf, ambitionSteps } from './ambitions';
import type { AmbitionId } from './ambitions';
import { previewCommand } from './commands';
import { counterOf } from './countermoves';
import { DEAL_TYPES, TRADERS, dealCost, dealOdds } from './commands/deals';
import { calculateDealEffects } from './commands/economyData';
import { TENSION_ORDER, isHostile, relationOf, tensionScore } from './commands/effects';
import { PORT, VENTURE } from './commands/projects';
import { tensionPercent, tensionStep } from './drama';
import { TRADE_DEAL_TEMPLATES, zoneIncome } from './economics';
import { finishLinesOf, priceOf } from './finishLine';
import type { GameEvt } from './events';
import { canContest, openFlashpoints } from './flashpoints';
import { incomeForecast, legitimacyForecast } from './forecast';
import { lostGoalNews, matchGoal } from './goals';
import { GRAND_PROJECTS } from './grandProjects';
import { eventsThisTurn } from './history';
import { landmarkIn, landmarkSites, landmarkWorth, nextLandmark } from './landmarks';
import { UNIT_SPECS } from './military';
import type { UnitType } from './military';
import { treatyWorth } from './modifiers';
import { openOffers } from './opportunities';
import { checkLaunch, nextLaunch } from './space';
import { orderTension, treatyOdds } from './reputation';
import { SIGNATURE_NUMBERS, SIGNATURES } from './signatures';
import { RULES, apOf, canPay, needOf, realmUpkeep, zoneUpkeep } from './rules';
import type { ActionCost } from './rules';
import type { CommandPreview, GameCommand, GameSession } from './session';
import { newTreaties } from './state';
import { SUPPORT, campaignOf, campaignOptions, campaignsAgainst, voteOutlook } from './support';
import { TECH_TREE, closedBy, knows, rivalTechOf, sumBonuses, turnsLeft, turnsToResearch } from './technology';
import type { TechState } from './technology';
import { activePlans, claimableZones, threatsTo } from './threats';
import { TREATY, treatiesOf } from './treaties';
import { MAJOR_POWERS, endName, forceStrength, standings } from './victory';
import { zoneActionCost, zoneYield } from './zoneActions';

export interface StepOrder {
  /** "Win support in Fram Strait". */
  label: string;
  /** "1 AP, 15 influence". */
  price?: string;
  /** What it adds to the goal: "+45 of 100 support", "+12 economy a turn". */
  gain: string;
  ok: boolean;
  /** Set when ok is false: what is missing and when it will not be. */
  reason?: string;
  /** The order itself. Given at once when the line is pressed, unless dice decide it: see givesAtOnce. Then, and without it, the zone or the panel opens. */
  command?: GameCommand;
  zoneId?: string;
  panel?: 'economy' | 'tech' | 'reputation' | 'objectives' | 'actions' | 'space';
}

export interface NextStep {
  goal: AmbitionId | 'points';
  declared: boolean;
  /** The player has declared something else, which is out of reach. This is what is left instead. */
  instead?: boolean;
  /** Only on the turn on which the declared goal is found to be out of reach: "Arctic Hegemony is out of reach", and a line to go with it. */
  lost?: { title: string; text: string };
  /** "Arctic Hegemony". */
  name: string;
  /** "Hold 7 zones". */
  title: string;
  have: number;
  need: number;
  /** "+40 influence", when this step pays. */
  pays?: string;
  /** Step 2 of 3 of a declared ambition. */
  at?: { step: number; of: number };
  /** 'order': today's order is still to be given. 'answer': a rival works against the goal and waits. 'given': the order of this turn is given. 'safe': the goal is met, nothing to add. */
  state: 'order' | 'answer' | 'given' | 'safe';
  /** Null for 'given' and 'safe'. */
  order: StepOrder | null;
  /** The zones to mark, the best first, three at most. Empty when the order has no place. */
  zones: string[];
  /** For 'given' and 'safe', one dry sentence with the facts. Stands where the order stood. */
  note?: string;
  /** For 'given' and 'safe': at most two other uses of the actions that are left, of different kinds. */
  ideas?: StepOrder[];
  /** What comes in tonight finds the store full: how much is lost, and one order that buys something for it. */
  brim?: { what: 'economy' | 'influence'; spill: number; order: StepOrder };
}

/** Partners that may say no, and offers with more than one answer, are decided where all of it is shown. */
export const givesAtOnce = ({ ok, command }: StepOrder): boolean =>
  ok && !!command && command.type !== 'take_opportunity' && command.type !== 'operation' && command.type !== 'propose_deal' && !(command.type === 'policy' && command.actionId === 'propose_treaty');

/** What sort of order it is: "claim", "propose_treaty", "campaign". */
export const kindOf = (command: GameCommand): string => ('actionId' in command ? command.actionId : command.type);

/** An order that might do it. `worth` only compares it with others of the same rank. */
interface Idea extends Pick<StepOrder, 'label' | 'gain' | 'zoneId' | 'panel'> {
  worth: number;
  command: GameCommand;
  /** The listed price, where the real one depends on the purse. */
  asks?: ActionCost;
}
/** The orders of one kind. The next rank is only asked when nothing in the one before it can be done. */
type Rank = () => Idea[];

const count = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;
/** "or you hold 3 zones, not 4". What happens without the order. */
const orHold = (n: number, one: string, many = `${one}s`): string => (n > 1 ? `or you hold ${count(n - 1, one, many)}, not ${n}` : `or you hold no ${one} at all`);
const plus = (n: number): string => `+${Math.round(n)}`;
const mine = (state: GameState): string[] => Object.keys(state.zones).filter(id => state.zones[id].controller === state.playerFaction);
/** As it stands inside a sentence. */
const named = (state: GameState, f: FactionId): string => (f === 'indigenous' ? 'the Indigenous Peoples' : nameInText(state, f));
const zoneName = (state: GameState, id: string): string => state.zones[id].name;
const others = (state: GameState): FactionId[] => (Object.keys(state.factions) as FactionId[]).filter(f => f !== state.playerFaction);
/** This turn included. */
const toGo = (state: GameState): number => RULES.maxTurns - state.turn + 1;

/** Victory points that a zone counts for a power that did not start with it. */
const pointsIn = (state: GameState, id: string): number => {
  const { resources: r, type } = state.zones[id];
  return 10 + RULES.expansionPoints + r.shipping * 2 + (r.oil + r.gas) * 1.5 + (type === 'chokepoint' ? 20 : 0) + (landmarkIn(state, id) ? landmarkWorth(state, id) : 0);
};

const incomeOf = ({ game, economy }: GameSession): number => zoneIncome(game, economy.marketPrices, game.playerFaction) - realmUpkeep(game, game.playerFaction);

/** Economy a turn that this zone adds, and what a larger realm costs to run taken off. */
const incomeFrom = (session: GameSession, id: string): number => {
  const { game } = session;
  const zones = { ...game.zones, [id]: { ...game.zones[id], controller: game.playerFaction } };
  return incomeOf({ ...session, game: { ...game, zones } }) - incomeOf(session);
};

// --- Ground ---

/** An answer that keeps a zone which would vote tonight. */
const keeping = (state: GameState): Idea[] => campaignsAgainst(state, state.playerFaction)
  .map(c => ({ c, look: voteOutlook(state, c) })).filter(({ look }) => look.canStop && look.voteTurn <= state.turn)
  .map(({ c }) => ({
    label: `Answer in ${zoneName(state, c.zoneId)}`, gain: orHold(mine(state).length, 'zone'), zoneId: c.zoneId,
    command: { type: 'answer_campaign', zoneId: c.zoneId }, worth: 1000 + pointsIn(state, c.zoneId),
  }));

const claiming = (state: GameState, gainOf: (id: string) => string, worthOf: (id: string) => number): Idea[] =>
  claimableZones(state, state.playerFaction).map(zoneId => ({
    label: `Claim ${zoneName(state, zoneId)}`, gain: gainOf(zoneId), zoneId,
    command: { type: 'zone_action', actionId: 'claim', zoneId }, worth: worthOf(zoneId),
  }));

const campaigning = (state: GameState, worthOf: (id: string, orders: number, support: number) => number): Idea[] =>
  campaignOptions(state, state.playerFaction).map(({ zoneId, support, gain, orders, voteTurn }) => {
    const since = campaignOf(state, state.playerFaction, zoneId)?.startedTurn ?? state.turn;
    // Before the vote can come support stops just short of enough.
    const roof = state.turn - since >= SUPPORT.warning ? SUPPORT.needed : SUPPORT.before;
    return {
      label: `Win support in ${zoneName(state, zoneId)}`, zoneId, asks: SUPPORT.cost,
      gain: support >= roof ? `${Math.round(support)} of ${SUPPORT.needed} support, vote on turn ${voteTurn}` : `${plus(Math.min(gain, roof - support))} of ${SUPPORT.needed} support, vote on turn ${voteTurn}`,
      command: { type: 'campaign', zoneId }, worth: worthOf(zoneId, orders, support) - voteTurn * 0.01,
    };
  });

// --- Money ---

/** Cash for the next order. It does not raise the income, so it is only named when economy is what is missing. */
const digging = (state: GameState, need: number): Idea[] => mine(state).map(zoneId => {
  const { amount } = zoneYield(state, state.playerFaction, 'extract', zoneId);
  const room = RULES.economyCap - state.factions[state.playerFaction].resources.economicOutput;
  return {
    label: `Extract in ${zoneName(state, zoneId)}`, gain: `${plus(amount)} economy now, ${need} are needed for the next order`, zoneId,
    command: { type: 'zone_action' as const, actionId: 'extract' as const, zoneId }, worth: Math.min(amount, room),
  };
}).filter(idea => idea.worth >= 1);

const earning = (session: GameSession): Idea[] => {
  const { game, economy, tech } = session;
  const me = game.playerFaction;
  const left = toGo(game);
  const spent = (eo: number, ip = 0): number => (eo + ip) / 10;
  const rows: Idea[] = [
    ...claiming(game, id => `${plus(incomeFrom(session, id))} economy a turn`, id => incomeFrom(session, id) * 10 - 3),
    // It pays only after a vote that may be lost, so it counts for less.
    ...campaigning(game, id => incomeFrom(session, id) * 3).filter(idea => left > 4 && idea.worth > 0),
    ...others(game).flatMap(partner => (TRADERS.includes(partner) ? DEAL_TYPES : []).map((dealType): Idea => {
      const gain = calculateDealEffects(dealType, me).faction1Gains.economicOutput ?? 0;
      const { chance } = dealOdds(game, me, dealType, partner);
      const { name } = TRADE_DEAL_TEMPLATES[dealType];
      return {
        label: `${name} with ${named(game, partner)}`, gain: `${plus(gain)} economy a turn at ${chance}% odds`, panel: 'economy',
        command: { type: 'propose_deal', dealType, partner }, worth: gain ? (gain * chance) / 10 - spent(0, dealCost(game, me, dealType).ip) : 0,
      };
    })),
    ...Object.values(game.zones).filter(z => z.controller && z.controller !== me).map(({ id, name }): Idea => ({
      label: `Joint venture in ${name}`, gain: `${plus(VENTURE.perTurn)} economy a turn for ${VENTURE.turns} turns`, zoneId: id,
      command: { type: 'zone_action', actionId: 'invest', zoneId: id }, worth: VENTURE.perTurn * 10 - spent(RULES.zoneActionCosts.invest.eo) - (isHostile(relationOf(game, me, game.zones[id].controller!)) ? 99 : 0),
    })),
    {
      label: 'Build port facilities', gain: `${plus(PORT.perTurn)} economy a turn for ${PORT.turns} turns`, panel: 'actions',
      command: { type: 'policy', actionId: 'shipping_investment' }, worth: PORT.perTurn * 10 - spent(30),
    },
    // A technology that closes the door on another one is a choice for the player.
    ...(tech.currentResearch ? [] : Object.values(TECH_TREE)).filter(t => !rivalTechOf(t.id) && turnsToResearch(game, t) < left).map((t): Idea => {
      const gain = (t.effects.economy ?? 0) + zoneIncome(game, economy.marketPrices, me, sumBonuses([...tech.researched, t.id])) - zoneIncome(game, economy.marketPrices, me);
      const turns = turnsToResearch(game, t);
      return {
        label: `Research ${t.name}`, gain: `${plus(gain)} economy a turn, in ${count(turns, 'turn')}`, panel: 'tech',
        command: { type: 'start_research', techId: t.id }, worth: gain * (10 - turns) - spent(t.cost.economicOutput, t.cost.influencePoints),
      };
    }),
  ];
  return rows.filter(row => row.worth > 0 && !row.gain.startsWith('+0'));
};

// --- Paper ---

const signing = (state: GameState): Idea[] => {
  const me = state.playerFaction;
  const signed = treatiesOf(state, me).filter(t => t.signedInMatch);
  return [
    ...signed.filter(t => t.turnsLeft !== null).map((t): Idea => ({
      label: `Renew the ${t.name.replace('Arctic ', '')} with ${named(state, t.partner)}`, gain: orHold(newTreaties(state, me), 'new treaty', 'new treaties'), panel: 'reputation',
      command: { type: 'renew_treaty', partner: t.partner, name: t.name }, worth: 1000 - t.turnsLeft!,
    })),
    // One that somebody else has proposed and paid for only needs a yes.
    ...openOffers(state).flatMap(offer => offer.options.flatMap(({ id, effects }): Idea[] => effects.flatMap(e => (e.kind !== 'sign' && e.kind !== 'treaty' ? [] : [{
      label: `Sign what ${named(state, e.with)} ${e.with === 'indigenous' ? 'have' : 'has'} put on your desk`, gain: '+1 treaty, for certain', panel: 'actions' as const,
      command: { type: 'take_opportunity' as const, opportunityId: offer.id, optionId: id }, worth: 120,
    }])))),
    ...others(state).filter(f => nextTreaty(state, me, f)).map((target): Idea => {
      const { chance } = treatyOdds(state, me, target);
      return {
        label: `Treaty with ${named(state, target)}`, gain: `+1 treaty at ${chance}% odds`, panel: 'actions',
        // A signature counts for both, so a rival that collects them comes last.
        command: { type: 'policy', actionId: 'propose_treaty', target }, worth: chance - (ambitionOf(state, target)?.id === 'diplomatic' ? 40 : 0),
      };
    }),
  ];
};

/** "tension 58 to 55 of 100", on the scale the player reads. */
const calmer = (state: GameState, target: FactionId, change: number): string => {
  const { tensionLevel, tensionValue } = relationOf(state, state.playerFaction, target)!;
  const at = TENSION_ORDER.indexOf(tensionLevel);
  const below = tensionValue + change <= 0 && at > 0;
  const after = below ? tensionPercent(TENSION_ORDER[at - 1], Math.max(1, tensionValue + change + 50)) : tensionPercent(tensionLevel, Math.max(0, tensionValue + change));
  return `tension ${tensionPercent(tensionLevel, tensionValue)} to ${after} of 100${below ? `: ${TENSION_ORDER[at - 1]}` : ''}`;
};

/** Everything that makes one power like the player more, the most for its price first. */
const talking = (state: GameState, target: FactionId): Idea[] => {
  const me = state.playerFaction;
  const calm = (change: number): number => orderTension(state, me, change);
  const odds = treatyOdds(state, me, target).chance;
  const name = named(state, target);
  // Whoever is all smiles already cannot smile more.
  if (relationOf(state, me, target)?.tensionLevel === 'cooperation' && relationOf(state, me, target)!.tensionValue < 1) return [];
  return [
    ...Object.values(state.zones).filter(z => z.controller === target).map((z): Idea => ({
      label: `Talk to ${name} about ${z.name}`, gain: calmer(state, target, -10), zoneId: z.id,
      command: { type: 'zone_action', actionId: 'negotiate', zoneId: z.id }, worth: 10 / 21,
    })),
    {
      label: `Treaty with ${name}`, gain: `${calmer(state, target, calm(TREATY_TENSION))}, at ${odds}% odds`, panel: 'actions',
      command: { type: 'policy', actionId: 'propose_treaty', target }, worth: nextTreaty(state, me, target) ? (15 * odds) / 100 / 36 : 0,
    },
    {
      label: `Council motion with ${name}`, gain: calmer(state, target, calm(COUNCIL_TENSION)), panel: 'actions',
      command: { type: 'policy', actionId: 'arctic_council_motion', target }, worth: 8 / 31,
    },
  ];
};

/** The great powers that are not friends yet, the nearest to it first. With three friends, the one that might stop being one. */
const nearlyFriends = (state: GameState): FactionId[] => {
  const powers = MAJOR_POWERS.filter(f => f !== state.playerFaction).sort((a, b) => tensionScore(state, state.playerFaction, a) - tensionScore(state, state.playerFaction, b));
  const cool = powers.filter(f => relationOf(state, state.playerFaction, f)?.tensionLevel !== 'cooperation');
  return cool.length > 0 ? cool : powers.reverse();
};

// --- Steel and science ---

const arming = (state: GameState): Idea[] => {
  const me = state.playerFaction;
  const own = forceStrength(state, me);
  const top = Math.max(...MAJOR_POWERS.filter(f => f !== me).map(f => forceStrength(state, f)));
  const share = (force: number): number => Math.round((100 * top) / Math.max(1, force));
  const homes = mine(state).sort((a, b) => pointsIn(state, b) - pointsIn(state, a));
  return (Object.keys(UNIT_SPECS) as UnitType[]).flatMap(unitType => homes.map((zoneId, i): Idea => ({
    label: `Build ${UNIT_SPECS[unitType].name} in ${zoneName(state, zoneId)}`, gain: `strongest rival ${share(own)}% to ${share(own + 100)}% of you`, zoneId,
    // Every new unit is as strong as the next one, so the cheapest wins.
    command: { type: 'build_unit', unitType, zoneId }, worth: 1000 - UNIT_SPECS[unitType].costEO - UNIT_SPECS[unitType].costIP * 2 - i,
  })));
};

/** What is still missing for a technology, itself included, in an order in which it can be done. Null when a door on the way is closed. */
const wayTo = ({ tech }: GameSession, id: string, found: string[] = []): string[] | null => {
  if (knows(tech, id) || found.includes(id)) return found;
  if (closedBy(tech, id)) return null;
  for (const base of TECH_TREE[id].prerequisites) if (!wayTo({ tech } as GameSession, base, found)) return null;
  found.push(id);
  return found;
};

const learning = (session: GameSession): Idea[] => {
  const { game, tech } = session;
  if (tech.currentResearch) return [];
  const long = (ids: string[]): number => ids.reduce((sum, id) => sum + turnsToResearch(game, TECH_TREE[id]), 0);
  return Object.values(TECH_TREE).filter(t => t.tier === 3 && !tech.researched.includes(t.id)).flatMap(t => {
    const way = wayTo(session, t.id);
    return way?.length ? [{ t, way }] : [];
  }).sort((a, b) => long(a.way) - long(b.way)).slice(0, 1).flatMap(({ t, way }) => way
    .filter(id => TECH_TREE[id].prerequisites.every(base => knows(tech, base)))
    .map((id): Idea => ({
      label: `Research ${TECH_TREE[id].name}`, panel: 'tech', command: { type: 'start_research', techId: id }, worth: 100 - turnsToResearch(game, TECH_TREE[id]),
      gain: `done in ${count(turnsToResearch(game, TECH_TREE[id]), 'turn')}, ${id === t.id ? 'and it is a final one' : `${way.length - 1} more to a final one`}`,
    })));
};

/** Legitimacy that the scientific goal still lacks. */
const standing = (state: GameState, more = false): Idea[] => {
  const me = state.playerFaction;
  const { legitimacy } = state.factions[me].resources;
  const need = needOf(state, me).scientificLegitimacy;
  if (legitimacy >= need && !more) return [];
  const [friend] = others(state).sort((a, b) => tensionScore(state, me, a) - tensionScore(state, me, b));
  return [{
    label: `Council motion with ${named(state, friend)}`, gain: `${plus(Math.min(100 - legitimacy, STANDING.arctic_council_motion))} legitimacy, you have ${Math.floor(legitimacy)} of ${need}`, panel: 'actions',
    command: { type: 'policy', actionId: 'arctic_council_motion', target: friend }, worth: 1,
  }];
};

// --- Points ---

/** From this share of a full treasury on, money is only worth what can still be bought with it. */
const RICH = 0.5;

/** What a price is worth in points that could have been had elsewhere: influence counts half a point itself. */
const inPoints = (state: GameState, ip: number, eo = 0): number =>
  6 + ip * 0.5 + eo * (state.factions[state.playerFaction].resources.economicOutput > RULES.economyCap * RICH ? 0.04 : 0.12);

/** Useless, dear and worth points: the one thing that money alone buys. */
const building = (state: GameState): Idea[] => landmarkSites(state, state.playerFaction).slice(0, 3).map((zoneId, i) => {
  const command = { type: 'zone_action', actionId: 'landmark', zoneId } as const;
  return {
    label: `Build landmark in ${zoneName(state, zoneId)}`, gain: `${plus(landmarkWorth(state, zoneId))} points for the ${nextLandmark(state, state.playerFaction).name}`, zoneId, command,
    worth: landmarkWorth(state, zoneId) / inPoints(state, 0, zoneActionCost(state, state.playerFaction, 'landmark').eo) - i * 0.01,
  };
});

/** The other thing that money alone buys. It needs no zone, so it is there for whoever has none left to build in. */
const launching = (state: GameState): Idea[] => {
  const next = nextLaunch(state, state.playerFaction);
  const { ok, cost } = checkLaunch(state, state.playerFaction);
  return next && ok ? [{
    label: `Launch the ${next.name.toLowerCase()}`, gain: `${plus(next.points)} points${next.spare ? '' : ', and more zones in view'}`, panel: 'space', command: { type: 'space_launch' },
    worth: next.points / inPoints(state, 0, cost.eo),
  }] : [];
};

const scoring = (session: GameSession): Idea[] => {
  const { game } = session;
  const me = game.playerFaction;
  const leader = standings(game).find(row => row.faction !== me)!.faction;
  const views = (game.grandProjects ?? []).flatMap(p => GRAND_PROJECTS.filter(info => info.id === p.id).map(info => ({ info, p })));
  return [
    ...claiming(game, id => `${plus(pointsIn(game, id))} points`, id => pointsIn(game, id) / inPoints(game, 25 + Math.max(0, mine(game).length - 3) * 10)),
    // Ground taken from whoever leads counts nearly twice.
    ...campaigning(game, (id, orders) => (pointsIn(game, id) * (game.zones[id].controller === leader ? 1.6 : 1)) / Math.max(1, orders) / inPoints(game, 15)),
    ...building(game),
    ...launching(game),
    ...views.filter(({ p }) => !p.owner).map(({ info, p }): Idea => {
      const paid = p.paid[me] ?? 0;
      const ahead = Math.max(0, ...MAJOR_POWERS.filter(f => f !== me).map(f => (p.paid[f] ?? 0) - paid));
      return {
        label: `Fund the ${info.name}`, gain: `stage ${paid + 1} of ${info.stages}, ${info.points} points at the end`, panel: 'actions',
        command: { type: 'fund_project', projectId: info.id }, worth: info.points / (info.stages - paid + ahead * 2) / inPoints(game, info.stageCost.ip ?? 0, info.stageCost.eo ?? 0),
      };
    }),
    ...signing(game).filter(idea => idea.command.type === 'renew_treaty' || idea.worth >= 40).map((idea): Idea => {
      const each = treatyWorth(game, RULES.treatyPoints);
      return idea.command.type === 'renew_treaty' ? { ...idea, gain: `keeps ${each} points`, worth: each / 15 }
        : { ...idea, gain: idea.gain.replace('+1 treaty', `${plus(each)} points`), worth: (each * idea.worth) / 100 / inPoints(game, 30) };
    }),
  ];
};

/** Below this much influence, and above that much economy, China changes one into the other. */
const LOAN = { below: 75, above: 0.5 } as const;

/** The one order that only this power has, on an evening on which it pays. */
const ownOrder = (state: GameState): Idea[] => {
  const me = state.playerFaction;
  const { influencePoints, economicOutput } = state.factions[me].resources;
  const asked = campaignsAgainst(state, me).length;
  if (me === 'china' && influencePoints < LOAN.below && economicOutput > RULES.economyCap * LOAN.above) return [{
    label: SIGNATURES.china!.orderName, gain: `${plus(SIGNATURE_NUMBERS.loan.influence)} influence, which is what you are short of`, panel: 'actions',
    command: { type: 'policy', actionId: 'silk_loan' }, worth: 2.6,
  }];
  if (me === 'russia' && asked > 1) return [{
    label: SIGNATURES.russia!.orderName, gain: `${asked} campaigns against you lose ${SIGNATURE_NUMBERS.convoy.support} support each`, panel: 'actions',
    command: { type: 'policy', actionId: 'ice_convoy' }, worth: asked * 0.7,
  }];
  return [];
};

/** Orders beside the goal that still count for something: what cannot wait, the contests, the points, and walls where somebody is looking over them. */
const besides = (session: GameSession): Idea[] => {
  const { game } = session;
  const me = game.playerFaction;
  return [
    ...keeping(game),
    ...signing(game).filter(idea => idea.command.type === 'renew_treaty'),
    ...activePlans(game).filter(p => p.turn === game.turn && !p.calledOff).map((p): Idea => ({
      label: `Fortify ${zoneName(game, p.zoneId)}`, gain: `a stronger garrison before ${named(game, p.by)} comes`, zoneId: p.zoneId,
      command: { type: 'zone_action', actionId: 'fortify', zoneId: p.zoneId }, worth: 900,
    })),
    ...openFlashpoints(game).filter(f => canContest(game, me, f.zoneId)).flatMap((f): Idea[] => {
      const rival = Math.max(0, ...MAJOR_POWERS.filter(p => p !== me).map(p => f.score[p] ?? 0));
      const gain = `+${RULES.flashpoints.score.presence} in the contest, you have ${f.score[me] ?? 0} and the best rival ${rival}`;
      return (['patrol', 'fortify'] as const).map((actionId, i) => ({
        label: `${actionId === 'patrol' ? 'Patrol' : 'Fortify'} ${zoneName(game, f.zoneId)}`, gain, zoneId: f.zoneId,
        command: { type: 'zone_action', actionId, zoneId: f.zoneId }, worth: 2.5 - i * 0.1,
      }));
    }),
    ...ownOrder(game),
    // The last few points of support before a vote are no use of an evening.
    ...scoring(session).filter(({ command: c }) => c.type !== 'renew_treaty' && !(c.type === 'campaign' && (campaignOf(game, me, c.zoneId)?.support ?? 0) > SUPPORT.before - 15)),
    ...threatsTo(game, me).filter(t => t.level === 'watch').slice(0, 3).map((t, i): Idea => ({
      label: `Fortify ${zoneName(game, t.zoneId)}`, gain: `a stronger garrison where ${named(game, t.by)} has forces in reach`, zoneId: t.zoneId,
      command: { type: 'zone_action', actionId: 'fortify', zoneId: t.zoneId }, worth: 0.3 - i * 0.01,
    })),
  ];
};

/** What is left when the points and the walls have nothing new to offer: income, a paper from the laboratory, a kind word. */
const pastimes = (session: GameSession): Idea[] => [
  ...earning(session).map(idea => ({ ...idea, worth: Math.min(0.29, idea.worth / 400) })),
  ...standing(session.game, true).map(idea => ({ ...idea, worth: 0.1 })),
];

// --- The choice ---

/** Odds in percent from which nobody needs to be talked round any more. */
const WILLING = 80;

const ranksFor = (session: GameSession, goal: NextStep['goal']): Rank[] => {
  const { game } = session;
  const keep: Rank = () => keeping(game);
  switch (goal) {
    case 'hegemonic': return [keep, () => claiming(game, () => `+1 zone, ${mine(game).length + 1} in all`, id => pointsIn(game, id)),
      () => campaigning(game, (_, orders, support) => support - orders * 30)];
    case 'economic': return [() => keeping(game).filter(idea => idea.zoneId && zoneIncome({ ...game, zones: { z: game.zones[idea.zoneId] } }, session.economy.marketPrices, game.playerFaction) > zoneUpkeep(game, game.playerFaction)),
      () => earning(session)];
    case 'diplomatic': return [() => signing(game).filter(idea => idea.worth >= 20),
      // Talks open a door that is still half shut. Whoever would sign tomorrow anyway needs no more of them.
      () => { const [best] = others(game).filter(f => nextTreaty(game, game.playerFaction, f)).map(f => ({ f, chance: treatyOdds(game, game.playerFaction, f).chance }))
        .filter(({ chance }) => chance < WILLING).sort((a, b) => b.chance - a.chance);
        return best ? talking(game, best.f).filter(idea => kindOf(idea.command) !== 'propose_treaty') : []; }];
    case 'military': return [() => arming(game)];
    case 'scientific': return [() => learning(session), () => standing(game)];
    case 'nobel_peace': return [...nearlyFriends(game).map((f): Rank => () => talking(game, f).filter(idea => idea.worth > 0))];
    case 'points': return [keep, () => besides(session)];
  }
};

/** When an order that cannot be given now will be possible: "Next turn: 15 influence are needed and you have 9." */
const whenOf = (session: GameSession, { asks }: Idea, { cost: real, reason = '' }: CommandPreview): string => {
  const { game } = session;
  const cost = asks ?? real;
  const { influencePoints, economicOutput } = game.factions[game.playerFaction].resources;
  const lacks = ([['influence', cost.ip ?? 0, influencePoints, 'influencePoints'], ['economy', cost.eo ?? 0, economicOutput, 'economicOutput']] as const).filter(([, need, have]) => need > have);
  const noAp = apOf(game, game.playerFaction) < cost.ap;
  if (lacks.length === 0 && !noAp) return /turn/.test(reason) && !/this turn\.$/.test(reason) ? reason : 'Next turn: they have heard you once today, and once was plenty.';
  const income = lacks.length ? incomeForecast(session) : {};
  const wait = Math.max(1, ...lacks.map(([, need, have, key]) => ((income[key] ?? 0) > 0 ? Math.ceil((need - have) / income[key]!) : Infinity)));
  if (lacks.length === 0 && game.turn >= RULES.maxTurns) return 'Every action is spent, and there is no next turn to wait for.';
  const when = game.turn + wait > RULES.maxTurns ? 'Not in this match' : wait === 1 ? 'Next turn' : `On turn ${game.turn + wait}`;
  if (lacks.length === 0) return `${when}: every action of this turn is spent.`;
  return `${when}: ${lacks.map(([name, need]) => `${need} ${name}`).join(' and ')} are needed and you have ${lacks.map(([, , have]) => Math.floor(have)).join(' and ')}.`;
};

/** Said when there is not even an order to wait for. */
const NOTHING: Record<NextStep['goal'], string> = {
  hegemonic: 'No zone can be claimed or won over now. Look again next turn, when the ice has moved.',
  economic: 'Everything that pays is running already. Look again next turn, when prices and moods have changed.',
  diplomatic: 'Nobody has a paper left to sign. Look again when one of them runs out.',
  military: 'You hold no zone to build in. Win one first.',
  scientific: 'Every road to a final technology is walked or closed.',
  nobel_peace: 'Everybody has been talked to today. Next turn they will have forgotten it.',
  points: 'Nothing on the board pays points for an order now. Look again next turn.',
};

/** The laboratory on the day the project under way is finished. */
const afterwards = (tech: TechState): TechState => ({ ...tech, currentResearch: null, researched: [...tech.researched, ...(tech.currentResearch ? [tech.currentResearch] : [])] });

const toOrder = ({ label, gain, command, zoneId, panel }: Idea, check: CommandPreview, reason?: string): StepOrder => ({
  label, price: priceOf(check.cost), gain, ok: check.ok, ...(check.ok ? {} : { reason }), command,
  ...(zoneId ? { zoneId } : {}), ...(panel ? { panel } : {}),
});

interface Row { idea: Idea; check: CommandPreview }

const checked = (session: GameSession, ideas: Idea[]): Row[] => ideas.map(idea => ({ idea, check: previewCommand(session, idea.command) }));

/** The best first, and what has been ordered on several of the last evenings behind something new that is nearly as good. */
const freshFirst = (rows: Row[], { often, tired }: Habits): Row[] => {
  const worth = ({ idea }: Row): number => idea.worth * (idea.worth > 0 && idea.worth < 900 ? WEAR[Math.min(WEAR.length - 1, often.get(kindOf(idea.command)) ?? 0)] : 1);
  return rows.filter(({ idea }) => !tired.has(kindOf(idea.command))).sort((a, b) => worth(b) - worth(a));
};

/** Orders beside the goal, the best first, that do not touch what the goal is waiting for. */
const meanwhile = (session: GameSession, habits: Habits, spares: (cost: ActionCost) => boolean): Row | undefined => {
  for (const pool of [besides, pastimes]) {
    const [best] = freshFirst(checked(session, pool(session)), habits).filter(({ check }) => check.ok && spares(check.cost));
    if (best) return best;
  }
  return undefined;
};

type Choice = Pick<NextStep, 'zones'> & { order: StepOrder };

const alone = ({ idea, check }: Row, gain = idea.gain): Choice => ({ order: toOrder({ ...idea, gain }, check), zones: idea.zoneId ? [idea.zoneId] : [] });

const orderFor = (session: GameSession, goal: NextStep['goal'], ranks = ranksFor(session, goal)): Choice => {
  const { game, tech } = session;
  const purse = game.factions[game.playerFaction].resources;
  let waiting: Row | undefined;
  /** Good, and the third evening of the same. It comes back only when nothing else moves anything. */
  let stale: Row | undefined;
  const habits = habitsOf(game);
  for (const rank of ranks) {
    const rows = checked(session, rank().sort((a, b) => b.worth - a.worth));
    const open = rows.filter(row => row.check.ok);
    const [best] = freshFirst(open, habits);
    if (best) {
      const kind = kindOf(best.idea.command);
      const zones = best.idea.zoneId ? [best, ...open].filter(row => kindOf(row.idea.command) === kind && row.idea.zoneId).map(row => row.idea.zoneId!) : [];
      return { order: toOrder(best.idea, best.check), zones: [...new Set(zones)].slice(0, 3) };
    }
    stale ??= open[0];
    // Only what a full purse or a new turn would allow is worth waiting for. What the rules forbid is not.
    const later = rows.filter(({ idea, check }) => !check.ok && (idea.command.type === 'campaign' || canPay(game, game.playerFaction, check.cost).reason === check.reason));
    // One that only waits for an action comes before one that waits for money.
    waiting ??= later.find(({ check: { cost } }) => (cost.ip ?? 0) <= purse.influencePoints && (cost.eo ?? 0) <= purse.economicOutput) ?? later[0];
  }
  if (stale) {
    const change = meanwhile(session, habits, () => true);
    return alone(change ?? stale);
  }
  // Nothing can be done for want of money: then money is the order.
  const next = goal === 'scientific' && !waiting ? learning({ ...session, tech: afterwards(tech) })[0] : undefined;
  const lacking = waiting?.check.cost.eo ?? (next ? previewCommand({ ...session, tech: afterwards(tech) }, next.command).cost.eo ?? 0 : 0);
  // Once a turn: digging for the order must not become the order.
  if (!habits.tired.has('extract') && !deedsOf(game).some(e => kindOfDeed(e) === 'extract') && lacking > purse.economicOutput) {
    const dig = checked(session, digging(game, lacking).sort((a, b) => b.worth - a.worth)).find(row => row.check.ok);
    if (dig) return alone(dig);
  }
  if (goal === 'scientific' && tech.currentResearch) {
    const wait = turnsLeft(tech);
    const { name } = TECH_TREE[tech.currentResearch];
    // The hands are free while the laboratory works. What the next technology costs stays in the purse.
    const cost = next && TECH_TREE[(next.command as { techId: string }).techId].cost;
    const income = incomeForecast(session);
    const spares = ({ ip = 0, eo = 0 }: ActionCost): boolean => purse.influencePoints - ip >= (cost?.influencePoints ?? 0) - RULES.baseIncome.influence * wait
      && (eo === 0 || purse.economicOutput - eo >= (cost?.economicOutput ?? 0) - (income.economicOutput ?? 0) * wait);
    const free = meanwhile(session, habits, spares);
    if (free) return alone(free, `${free.idea.gain}. The laboratory needs ${count(wait, 'more turn')}`);
    return { zones: [], order: { label: name, gain: `ready in ${count(wait, 'turn')}`, ok: false, panel: 'tech', reason: `The laboratory needs ${count(wait, 'more turn')}, and no order makes it faster.` } };
  }
  // The goal has to wait, the evening has not. What the goal is short of stays where it is.
  const need = waiting ? waiting.idea.asks ?? waiting.check.cost : { ap: 0 };
  const free = meanwhile(session, habits, ({ ip = 0, eo = 0 }) =>
    !(ip > 0 && (need.ip ?? 0) > purse.influencePoints - ip) && !(eo > 0 && (need.eo ?? 0) > purse.economicOutput - eo));
  if (free) return alone(free);
  if (waiting) return { ...alone(waiting), order: toOrder(waiting.idea, waiting.check, whenOf(session, waiting.idea, waiting.check)) };
  return { order: { label: 'No order for this now', gain: 'nothing', ok: false, reason: NOTHING[goal], panel: 'objectives' }, zones: [] };
};

// --- Whether today's order is still to come ---

/** What the player has done since the turn began, as the log has it. A reload keeps it and undo takes it back. */
const deedsOf = (state: GameState): GameEvt[] => eventsThisTurn(state).filter(e => e.actor === state.playerFaction && e.turn === state.turn);

/** The order behind an entry of the log, in the words of kindOf, or null when it was none. */
const kindOfDeed = (e: GameEvt): string | null => {
  switch (e.kind) {
    case 'claim': return 'claim';
    case 'support': return e.data.status === 'answered' ? 'answer_campaign' : ['started', 'grew'].includes(e.data.status) ? 'campaign' : null;
    case 'battle': return e.data.operation;
    case 'deal': return e.data.status === 'signed' || e.data.status === 'refused' ? 'propose_deal' : null;
    case 'zone_action': case 'policy': return e.data.actionId;
    case 'project': return e.data.status === 'lost' ? null : 'fund_project';
    case 'research': return e.data.status === 'started' ? 'start_research' : null;
    case 'build': return 'build_unit';
    case 'space': return `space_${e.data.act}`;
    default: return null;
  }
};

const GROUND = ['claim', 'campaign', 'invasion'];
const TALKS = ['negotiate', 'arctic_council_motion'];
const PAPER = ['propose_treaty', 'renew_treaty'];
/** Good for points, whatever the goal. */
const SHOW = ['patrol', 'fortify', 'landmark', 'fund_project', 'space_launch'];

/** The kinds of order that a goal lives on. */
const SERVES: Record<NextStep['goal'], readonly string[]> = {
  hegemonic: [...GROUND, 'answer_campaign'],
  economic: [...GROUND, 'answer_campaign', 'propose_deal', 'invest', 'shipping_investment', 'start_research'],
  diplomatic: [...PAPER, ...TALKS],
  military: ['build_unit'],
  scientific: ['start_research', 'arctic_council_motion'],
  nobel_peace: ['propose_treaty', ...TALKS],
  points: [...GROUND, ...PAPER, ...SHOW, 'answer_campaign'],
};
/** What the line falls back on when the goal has nothing new to offer. */
const BESIDES: readonly string[] = [...SERVES.points, ...SERVES.economic, 'arctic_council_motion', 'silk_loan', 'ice_convoy'];

/** The goal itself has something to order that was not ordered on both of the last two evenings. */
const hasOwn = (session: GameSession, goal: NextStep['goal']): boolean => {
  const { tired } = habitsOf(session.game);
  return ranksFor(session, goal).some(rank => checked(session, rank()).some(({ idea, check }) => check.ok && !tired.has(kindOf(idea.command))));
};

/** The last order of this turn that served the goal, given through the line or by hand. */
const givenFor = (session: GameSession, goal: NextStep['goal']): GameEvt | undefined => {
  const { game, tech } = session;
  const busy = !!tech.currentResearch;
  let own: boolean | undefined;
  return deedsOf(game).reverse().find(e => {
    const kind = kindOfDeed(e);
    if (!kind) return false;
    // While the laboratory works the line gives the free hands something to do, and that is the order then.
    if (goal === 'scientific') return kind === 'start_research' ? busy : (busy || learning(session).length === 0) && BESIDES.includes(kind);
    // Something beside the goal is the order of the day only when the goal had nothing new to ask for.
    if (!SERVES[goal].includes(kind)) return BESIDES.includes(kind) && !(own ??= hasOwn(session, goal));
    // Neither costs an action. The laboratory works by itself, and a renewal only keeps what is there: the day's work comes after them.
    if (goal === 'economic' && kind === 'start_research') return false;
    if (goal === 'diplomatic' && kind === 'renew_treaty') return newTreaties(game, game.playerFaction) >= needOf(game, game.playerFaction).diplomaticTreaties;
    if (goal === 'nobel_peace') return !!e.target && MAJOR_POWERS.includes(e.target);
    // Talking only prepares a signature. When somebody would sign now, the day's work is still to do.
    return goal !== 'diplomatic' || !TALKS.includes(kind) || !signing(game).some(idea => idea.worth >= 20 && previewCommand(session, idea.command).ok);
  });
};

/** Friends this close to a quarrel, of 100, are worth a visit. */
const TOUCHY = 85;

interface Met {
  /** One sentence: what is held, and what would undo it. */
  note: string;
  /** What keeps it, when it could be gone by next turn. */
  guard: Rank;
}

/** Everything the goal asks for is there. Null while something is missing. The clock may still have to run. */
const metBy = (session: GameSession, goal: NextStep['goal']): Met | null => {
  const { game, economy, tech } = session;
  const me = game.playerFaction;
  const need = needOf(game, me);
  const nothing: Rank = () => [];
  switch (goal) {
    case 'hegemonic': {
      const spare = mine(game).length - need.hegemonicZones;
      return spare < 0 ? null : {
        note: `You hold ${count(mine(game).length, 'zone')} and need ${need.hegemonicZones}: ${spare ? `it takes ${spare + 1} lost votes to undo that` : 'one lost vote would undo that'}, and ${nightly(game, HELD)}.`,
        guard: () => (spare === 0 ? keeping(game) : []),
      };
    }
    case 'economic': {
      const income = (f: FactionId): number => Math.round(game.track?.income[f] ?? 0);
      const second = Math.max(...MAJOR_POWERS.filter(f => f !== me).map(income));
      const spare = income(me) - Math.max(need.economicIncome, second + 1);
      return spare < 0 ? null : {
        note: `You earn ${income(me)} economy a turn and need ${income(me) - spare}: ${spare + 1} less would undo that, which is ${spare < 15 ? 'one contract' : 'one good zone'}, and ${nightly(game, HELD)}.`,
        guard: () => keeping(game).filter(idea => zoneIncome({ ...game, zones: { z: game.zones[idea.zoneId!] } }, economy.marketPrices, me) - zoneUpkeep(game, me) > spare),
      };
    }
    case 'diplomatic': {
      const held = newTreaties(game, me);
      const spare = held - need.diplomaticTreaties;
      const papers = treatiesOf(game, me).filter(t => t.signedInMatch && !t.suspended && t.turnsLeft !== null && game.turn + t.turnsLeft - 1 < RULES.maxTurns);
      const last = papers[0] && `the ${papers[0].name} with ${named(game, papers[0].partner)} runs out after turn ${game.turn + papers[0].turnsLeft! - 1}`;
      return spare < 0 ? null : {
        note: `You hold ${count(held, 'new treaty', 'new treaties')} and need ${need.diplomaticTreaties}: ${last ?? 'only a partner in crisis would undo that'}, and ${nightly(game, HELD)}.`,
        guard: () => (papers.filter(t => t.turnsLeft! <= TREATY.window).length > spare ? signing(game).filter(idea => idea.command.type === 'renew_treaty') : []),
      };
    }
    case 'military': {
      const own = forceStrength(game, me);
      const [top] = MAJOR_POWERS.filter(f => f !== me).map(f => ({ f, force: forceStrength(game, f) })).sort((a, b) => b.force - a.force);
      const limit = need.militaryRivalShare;
      return own <= 0 || top.force >= own * limit ? null : {
        note: `${upper(named(game, top.f))} is at ${Math.round((100 * top.force) / own)}% of your forces: ${Math.round(limit * 100)}% would undo your lead, and ${count(Math.max(1, Math.ceil((own * limit - top.force) / 100)), 'new unit')} would do it.`,
        guard: nothing,
      };
    }
    case 'scientific': {
      const done = tech.researched.filter(id => TECH_TREE[id]?.tier === 3).length;
      const { legitimacy } = game.factions[me].resources;
      return done < need.scientificTechs || legitimacy < need.scientificLegitimacy ? null : {
        note: `The science is done and ${Math.floor(legitimacy)} legitimacy will do: less than ${need.scientificLegitimacy} would undo it, and ${nightly(game, HELD)}.`,
        guard: () => (legitimacyForecast(session) < need.scientificLegitimacy ? standing(game, true) : []),
      };
    }
    case 'nobel_peace': {
      const rows = MAJOR_POWERS.filter(f => f !== me).map(f => ({ f, at: relationOf(game, me, f)! })).sort((a, b) => b.at.tensionValue - a.at.tensionValue);
      const [cool] = rows;
      return rows.some(({ at }) => at.tensionLevel !== 'cooperation') ? null : {
        note: `All three great powers are friends: one quarrel would undo that, and ${named(game, cool.f)} is nearest to it, at ${Math.round(cool.at.tensionValue)}% of the way.`,
        guard: () => (cool.at.tensionValue >= TOUCHY ? talking(game, cool.f).filter(idea => idea.worth > 0) : []),
      };
    }
    case 'points': return null;
  }
};

/** What follows "China signs the treaty, and": one for every evening from the second act to the last, so that none comes twice. */
const QUIPS = [
  'the next one is due tomorrow', 'asking twice would look needy', 'the rest of the day is yours', 'the ink wants to dry in peace', 'history has gone to lunch',
  'the minutes will say it was close', 'nobody has complained yet', 'the interpreter has asked for a raise', 'three ministries claim the idea', 'the stamp was the hard part',
  'the photograph is being retaken', 'the opposition would have used a different pen', 'the archive has run out of folders', 'your deputy has already forgotten his objection',
] as const;

/** The same for a goal that is held: one for every evening of the last two acts. */
const HELD = [
  'maps are drawn in pencil', 'the champagne is on a short lease', 'nobody dares to move the furniture', 'the applause has been told to wait', 'the guards have been asked to look relaxed',
  'the victory speech is on its ninth draft', 'the neighbours have started to count along', 'the band knows only the first half', 'luck has sent an invoice', 'your rivals call it a phase',
  'the press asks what you will do next, and so do you', 'the monument has been measured twice', 'everybody is suddenly an old friend', 'the clock is the only one working late',
] as const;

/** Another one each turn, starting somewhere else in every match. */
const nightly = (state: GameState, lines: readonly string[]): string =>
  lines[(state.turn + Math.abs(Math.trunc(state.rng?.seed ?? 0))) % lines.length];

/** Orders of one sort on this many turns running are enough. */
const ENOUGH = 2;
/** What an order is worth when it was given on none, one, two or more of the last few turns. */
const WEAR = [1, 0.8, 0.55, 0.35] as const;
const LOOK_BACK = 4;

interface Habits {
  /** On how many of the last turns each kind was ordered. */
  often: Map<string, number>;
  /** Ordered on each of the last two turns. A third one running is only asked for when nothing else moves anything. */
  tired: ReadonlySet<string>;
}

/** What the player has ordered lately, whatever for. */
const habitsOf = ({ log = [], turn, playerFaction }: GameState): Habits => {
  const evenings = Array.from({ length: LOOK_BACK }, (_, i) => new Set(log
    .filter(e => e.actor === playerFaction && e.turn === turn - 1 - i).flatMap(e => kindOfDeed(e) ?? [])));
  const often = new Map<string, number>();
  evenings.forEach(kinds => kinds.forEach(kind => often.set(kind, (often.get(kind) ?? 0) + 1)));
  const recent = evenings.slice(0, ENOUGH);
  return { often, tired: new Set([...recent[0]].filter(kind => recent.every(kinds => kinds.has(kind)))) };
};

const upper = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

/** Both ways to take ground are one kind of work. */
const sortOf = (kind: string): string => (GROUND.includes(kind) ? 'ground' : kind);

/** What the actions that are left could do beside the goal: two orders of different kinds, those that will not wait first. */
const ideasFor = (session: GameSession, goal: NextStep['goal']): StepOrder[] => {
  const { game } = session;
  const done = new Set(deedsOf(game).map(kindOfDeed));
  const busy = (kind: string): boolean => (goal === 'points' ? [...done].some(d => d && sortOf(d) === sortOf(kind)) : SERVES[goal].includes(kind));
  const { often, tired } = habitsOf(game);
  const wear = (idea: Idea): number => (idea.worth >= 900 ? idea.worth : idea.worth * (tired.has(kindOf(idea.command)) ? 0.2 : WEAR[Math.min(WEAR.length - 1, often.get(kindOf(idea.command)) ?? 0)]));
  const rows = besides(session).filter(idea => idea.worth > 0.3).map(idea => ({ ...idea, worth: wear(idea) }));
  const seen = new Set<string>();
  const found: StepOrder[] = [];
  for (const idea of rows.sort((a, b) => b.worth - a.worth)) {
    const kind = kindOf(idea.command);
    // What would be lost tonight may be named although it serves the goal. Everything else has to be a change of subject.
    if (seen.has(sortOf(kind)) || (busy(kind) && idea.worth < 900)) continue;
    const check = previewCommand(session, idea.command);
    if (!check.ok) continue;
    seen.add(sortOf(kind));
    found.push(toOrder(idea, check));
    if (found.length === 2) break;
  }
  return found;
};

/** Less than this is not worth a word. */
const SPILL = { economy: 10, influence: 5 } as const;

/** What the turn pays when there is room for all of it: the forecast stops at the rim of the purse, and here the question is what runs over. */
const payday = (session: GameSession): ReturnType<typeof incomeForecast> => {
  const { game } = session;
  const own = game.factions[game.playerFaction];
  const resources = { ...own.resources, economicOutput: Math.min(own.resources.economicOutput, RULES.economyCap / 3), influencePoints: Math.min(own.resources.influencePoints, RULES.influenceCap / 3) };
  return incomeForecast({ ...session, game: { ...game, factions: { ...game.factions, [game.playerFaction]: { ...own, resources } } } });
};

/** Money that will find no room tonight, and the best thing to buy with it. `order` is the one that the line asks for already: it may spend enough by itself. */
const brimOf = (session: GameSession, goal: NextStep['goal'], order: StepOrder | null): NextStep['brim'] => {
  const { game } = session;
  const me = game.playerFaction;
  if (apOf(game, me) <= (order?.ok ? 1 : 0)) return undefined;
  const { economicOutput, influencePoints } = game.factions[me].resources;
  // Most evenings the purse is nowhere near full, and nobody has to do the sums.
  if (economicOutput < RULES.economyCap / 2 && influencePoints < RULES.influenceCap / 2) return undefined;
  const income = payday(session);
  const spent = order?.ok && order.command ? previewCommand(session, order.command).cost : { ap: 0 };
  const main = order?.command ? sortOf(kindOf(order.command)) : '';
  const habits = habitsOf(game);
  for (const [what, key, over] of [
    ['economy', 'eo', economicOutput + (income.economicOutput ?? 0) - RULES.economyCap],
    ['influence', 'ip', influencePoints + (income.influencePoints ?? 0) - RULES.influenceCap],
  ] as const) {
    const spill = Math.round(over - (spent[key] ?? 0));
    if (spill < SPILL[what]) continue;
    // Nobody counts money after the last evening: then only what is worth points at once is worth buying.
    const lasts = (idea: Idea): boolean => game.turn < RULES.maxTurns || ['landmark', 'fund_project', 'space_launch'].includes(kindOf(idea.command));
    // The points first, and a monument before a wall: it swallows more. The goal has had its order.
    // An army is made of money, so money that would be lost is another unit, whatever the day's order was.
    const own = goal !== 'military' && (order?.command ? SERVES[goal].includes(kindOf(order.command)) : order === null);
    const pools: [Rank, Habits][] = [
      // On an evening on which the goal had nothing new to ask for, more of the same is still a good thing to do with money that would be lost.
      [() => (own || goal === 'points' ? [] : ranksFor(session, goal).flatMap(rank => rank())), { ...habits, tired: new Set() }],
      [() => [
        ...besides(session).map(idea => (kindOf(idea.command) === 'landmark' ? { ...idea, worth: idea.worth * 3 } : idea)),
        // An empty laboratory beside a full purse is the oldest mistake in government.
        ...earning(session).filter(idea => idea.command.type === 'start_research').map(idea => ({ ...idea, worth: goal === 'economic' ? 9 : 2 })),
      ], habits],
      [() => (goal === 'points' ? [] : ranksFor(session, goal).flatMap(rank => rank())), habits],
      [() => [...pastimes(session), ...arming(game).slice(0, 12).map(idea => ({ ...idea, worth: 0.2 }))], habits],
    ];
    for (const [pool, wary] of pools) {
      const [best] = freshFirst(checked(session, pool()), wary)
        .filter(({ idea, check }) => check.ok && idea.worth > 0 && lasts(idea) && (check.cost[key] ?? 0) >= Math.min(spill, SPILL[what] * 2) && (goal === 'military' || sortOf(kindOf(idea.command)) !== main));
      if (best) return { what, spill, order: toOrder(best.idea, best.check) };
    }
  }
  return undefined;
};

/** A rival waits for an answer. Where it is given both answers are shown, so the price names both. */
const answering = (session: GameSession): Pick<NextStep, 'state' | 'order' | 'zones'> | null => {
  const { game } = session;
  const counter = counterOf(game);
  const offer = counter && openOffers(game).find(o => o.id === counter.offerId);
  if (!counter || !offer) return null;
  const rows = offer.options.map(({ id, cost, effects }) => {
    const command: GameCommand = { type: 'take_opportunity', opportunityId: offer.id, optionId: id };
    const anger = effects.flatMap(e => (e.kind === 'tension' ? [`+${tensionStep(e.change)} tension`] : []));
    return { command, price: [priceOf(cost), ...anger].join(', '), check: previewCommand(session, command) };
  });
  const row = rows.find(({ check }) => check.ok) ?? rows[0];
  const { ok, reason } = row.check;
  return {
    state: 'answer', zones: counter.zoneId ? [counter.zoneId] : [],
    order: {
      label: `Answer ${named(game, counter.by)} about ${counter.about}`, gain: `or ${counter.threat}`, price: rows.map(({ price }) => price).join(' or '),
      ok, ...(ok ? {} : { reason: `Neither answer can be paid now. ${reason}` }), command: row.command, panel: 'actions',
    },
  };
};

/** Where the goal stands today: a rival first, then what is met, then what is given, and otherwise the order. */
const standOf = (session: GameSession, goal: NextStep['goal']): Pick<NextStep, 'state' | 'order' | 'zones' | 'note' | 'ideas'> => {
  const { game } = session;
  const open = answering(session);
  if (open) return open;
  const met = metBy(session, goal);
  const given = givenFor(session, goal);
  const rest = (state: 'given' | 'safe', note: string): ReturnType<typeof standOf> => ({ state, order: null, zones: [], note, ideas: ideasFor(session, goal) });
  if (met) {
    const rows = given ? [] : met.guard();
    if (rows.some(({ command }) => previewCommand(session, command).ok)) return { state: 'order', ...orderFor(session, goal, [() => rows]) };
    return rest('safe', met.note);
  }
  // Seeing off a rival is a day's work for the goal as well.
  const done = given ?? deedsOf(game).find(e => e.kind === 'world' && e.data.eventId === 'counter_settled');
  if (done) return rest('given', `${done.title}, and ${nightly(game, QUIPS)}.`);
  return { state: 'order', ...orderFor(session, goal) };
};

const work = (session: GameSession): NextStep | null => {
  const { game } = session;
  if (game.turn < AMBITIONS.fromTurn || game.outcome || finishLinesOf(session).length > 0) return null;
  const { task, title, have, need } = matchGoal(session, false);
  const goal = (task as { goal: NextStep['goal'] }).goal;
  const said = ambitionOf(game, game.playerFaction)?.id;
  const declared = said === goal;
  const news = declared ? null : lostGoalNews(game);
  const stand = standOf(session, goal);
  const brim = stand.state === 'answer' ? undefined : brimOf(session, goal, stand.order);
  // The brim is one of the two other uses, and the first.
  const ideas = stand.ideas?.filter(idea => !brim || kindOf(idea.command!) !== kindOf(brim.order.command!)).slice(0, brim ? 1 : 2);
  const steps = declared ? ambitionSteps(session, game.playerFaction) : [];
  const next = steps.findIndex(step => !step.done);
  return {
    goal, declared, name: endName(goal), title, have, need, ...stand, ...(ideas ? { ideas } : {}), ...(brim ? { brim } : {}),
    ...(said && !declared ? { instead: true } : {}), ...(news ? { lost: { title: news.title, text: news.text } } : {}),
    ...(next < 0 ? {} : { pays: steps[next].pays, at: { step: next + 1, of: steps.length } }),
  };
};

const published = new WeakMap<GameSession, { step: NextStep | null }>();

/** For drawing: worked out once per published session, like finishLinesOf. Null before Act II, after the match, and while a countdown has the place. */
export const nextStepOf = (session: GameSession): NextStep | null => {
  let known = published.get(session);
  if (!known) published.set(session, known = { step: work(session) });
  return known.step;
};
