// The one order that brings the player's goal closer now. Interface: docs/v3/CONTRACTS.md, section 10.
import type { FactionId, GameState } from '../types/game';
import { COUNCIL_TENSION, STANDING, TREATY_TENSION, nextTreaty } from './actions';
import { nameInText } from './acts';
import { AMBITIONS, ambitionOf, ambitionSteps } from './ambitions';
import type { AmbitionId } from './ambitions';
import { previewCommand } from './commands';
import { DEAL_TYPES, TRADERS, dealOdds } from './commands/deals';
import { calculateDealEffects } from './commands/economyData';
import { TENSION_ORDER, isHostile, relationOf, tensionScore } from './commands/effects';
import { PORT, VENTURE } from './commands/projects';
import { tensionPercent } from './drama';
import { TRADE_DEAL_TEMPLATES, zoneIncome } from './economics';
import { finishLinesOf, priceOf } from './finishLine';
import { incomeForecast } from './forecast';
import { matchGoal } from './goals';
import { GRAND_PROJECTS } from './grandProjects';
import { UNIT_SPECS } from './military';
import type { UnitType } from './military';
import { treatyWorth } from './modifiers';
import { openOffers } from './opportunities';
import { orderTension, treatyOdds } from './reputation';
import { RULES, apOf, canPay, needOf, realmUpkeep, zoneUpkeep } from './rules';
import type { ActionCost } from './rules';
import type { CommandPreview, GameCommand, GameSession } from './session';
import { SUPPORT, campaignOf, campaignOptions, campaignsAgainst, voteOutlook } from './support';
import { TECH_TREE, closedBy, knows, rivalTechOf, sumBonuses, turnsLeft, turnsToResearch } from './technology';
import type { TechState } from './technology';
import { claimableZones } from './threats';
import { treatiesOf } from './treaties';
import { MAJOR_POWERS, endName, forceStrength, standings } from './victory';
import { zoneYield } from './zoneActions';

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
  panel?: 'economy' | 'tech' | 'reputation' | 'objectives' | 'actions';
}

export interface NextStep {
  goal: AmbitionId | 'points';
  declared: boolean;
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
  order: StepOrder | null;
  /** The zones to mark, the best first, three at most. Empty when the order has no place. */
  zones: string[];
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
  return 10 + RULES.expansionPoints + r.shipping * 2 + (r.oil + r.gas) * 1.5 + (type === 'chokepoint' ? 20 : 0);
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
    label: `Answer in ${zoneName(state, c.zoneId)}`, gain: `keeps 1 of your ${count(mine(state).length, 'zone')}`, zoneId: c.zoneId,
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
      const { name, baseCost } = TRADE_DEAL_TEMPLATES[dealType];
      return {
        label: `${name} with ${named(game, partner)}`, gain: `${plus(gain)} economy a turn at ${chance}% odds`, panel: 'economy',
        command: { type: 'propose_deal', dealType, partner }, worth: gain ? (gain * chance) / 10 - spent(0, baseCost) : 0,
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
      label: `Renew the ${t.name.replace('Arctic ', '')} with ${named(state, t.partner)}`, gain: `keeps 1 of your ${count(signed.length, 'new treaty', 'new treaties')}`, panel: 'reputation',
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
const standing = (state: GameState): Idea[] => {
  const me = state.playerFaction;
  const { legitimacy } = state.factions[me].resources;
  const need = needOf(state, me).scientificLegitimacy;
  if (legitimacy >= need) return [];
  const [friend] = others(state).sort((a, b) => tensionScore(state, me, a) - tensionScore(state, me, b));
  return [{
    label: `Council motion with ${named(state, friend)}`, gain: `${plus(Math.min(100 - legitimacy, STANDING.arctic_council_motion))} legitimacy, you have ${Math.floor(legitimacy)} of ${need}`, panel: 'actions',
    command: { type: 'policy', actionId: 'arctic_council_motion', target: friend }, worth: 1,
  }];
};

// --- Points ---

/** What a price is worth in points that could have been had elsewhere: influence counts half a point itself. */
const inPoints = (ip: number, eo = 0): number => 6 + ip * 0.5 + eo * 0.12;

const scoring = (session: GameSession): Idea[] => {
  const { game } = session;
  const me = game.playerFaction;
  const leader = standings(game).find(row => row.faction !== me)!.faction;
  const views = (game.grandProjects ?? []).flatMap(p => GRAND_PROJECTS.filter(info => info.id === p.id).map(info => ({ info, p })));
  return [
    ...claiming(game, id => `${plus(pointsIn(game, id))} points`, id => pointsIn(game, id) / inPoints(25 + Math.max(0, mine(game).length - 3) * 10)),
    // Ground taken from whoever leads counts nearly twice.
    ...campaigning(game, (id, orders) => (pointsIn(game, id) * (game.zones[id].controller === leader ? 1.6 : 1)) / Math.max(1, orders) / inPoints(15)),
    ...views.filter(({ p }) => !p.owner).map(({ info, p }): Idea => {
      const paid = p.paid[me] ?? 0;
      const ahead = Math.max(0, ...MAJOR_POWERS.filter(f => f !== me).map(f => (p.paid[f] ?? 0) - paid));
      return {
        label: `Fund the ${info.name}`, gain: `stage ${paid + 1} of ${info.stages}, ${info.points} points at the end`, panel: 'actions',
        command: { type: 'fund_project', projectId: info.id }, worth: info.points / (info.stages - paid + ahead * 2) / inPoints(info.stageCost.ip ?? 0, info.stageCost.eo ?? 0),
      };
    }),
    ...signing(game).filter(idea => idea.command.type === 'renew_treaty' || idea.worth >= 40).map((idea): Idea => {
      const each = treatyWorth(game, RULES.treatyPoints);
      return idea.command.type === 'renew_treaty' ? { ...idea, gain: `keeps ${each} points`, worth: each / 15 }
        : { ...idea, gain: idea.gain.replace('+1 treaty', `${plus(each)} points`), worth: (each * idea.worth) / 100 / inPoints(30) };
    }),
  ];
};

// --- The choice ---

const ranksFor = (session: GameSession, goal: NextStep['goal']): Rank[] => {
  const { game } = session;
  const keep: Rank = () => keeping(game);
  switch (goal) {
    case 'hegemonic': return [keep, () => claiming(game, () => `+1 zone, ${mine(game).length + 1} in all`, id => pointsIn(game, id)),
      () => campaigning(game, (_, orders, support) => support - orders * 30)];
    case 'economic': return [() => keeping(game).filter(idea => idea.zoneId && zoneIncome({ ...game, zones: { z: game.zones[idea.zoneId] } }, session.economy.marketPrices, game.playerFaction) > zoneUpkeep(game, game.playerFaction)),
      () => earning(session)];
    case 'diplomatic': return [() => signing(game).filter(idea => idea.worth >= 20),
      () => { const [best] = others(game).filter(f => nextTreaty(game, game.playerFaction, f)).sort((a, b) => treatyOdds(game, game.playerFaction, b).chance - treatyOdds(game, game.playerFaction, a).chance);
        return best ? talking(game, best) : []; }];
    case 'military': return [() => arming(game)];
    case 'scientific': return [() => learning(session), () => standing(game)];
    case 'nobel_peace': return [...nearlyFriends(game).map((f): Rank => () => talking(game, f).filter(idea => idea.worth > 0))];
    case 'points': return [keep, () => scoring(session)];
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

const orderFor = (session: GameSession, goal: NextStep['goal']): { order: StepOrder; zones: string[] } => {
  const { game, tech } = session;
  const make = ({ label, gain, command, zoneId, panel }: Idea, check: CommandPreview, reason?: string): StepOrder => ({
    label, price: priceOf(check.cost), gain, ok: check.ok, ...(check.ok ? {} : { reason }), command,
    ...(zoneId ? { zoneId } : {}), ...(panel ? { panel } : {}),
  });
  let waiting: { idea: Idea; check: CommandPreview } | undefined;
  for (const rank of ranksFor(session, goal)) {
    const rows = rank().sort((a, b) => b.worth - a.worth).map(idea => ({ idea, check: previewCommand(session, idea.command) }));
    const open = rows.filter(row => row.check.ok);
    if (open.length > 0) {
      const [{ idea, check }] = open;
      const zones = idea.zoneId ? open.filter(row => kindOf(row.idea.command) === kindOf(idea.command) && row.idea.zoneId).map(row => row.idea.zoneId!) : [];
      return { order: make(idea, check), zones: [...new Set(zones)].slice(0, 3) };
    }
    // Only what a full purse or a new turn would allow is worth waiting for. What the rules forbid is not.
    waiting ??= rows.find(({ idea, check }) => idea.command.type === 'campaign' || canPay(game, game.playerFaction, check.cost).reason === check.reason);
  }
  // Nothing can be done for want of money: then money is the order.
  const next = goal === 'scientific' && !waiting ? learning({ ...session, tech: afterwards(tech) })[0] : undefined;
  const lacking = waiting?.check.cost.eo ?? (next ? previewCommand({ ...session, tech: afterwards(tech) }, next.command).cost.eo ?? 0 : 0);
  if (lacking > game.factions[game.playerFaction].resources.economicOutput) {
    const [dig] = digging(game, lacking).sort((a, b) => b.worth - a.worth).map(idea => ({ idea, check: previewCommand(session, idea.command) })).filter(row => row.check.ok);
    if (dig) return { order: make(dig.idea, dig.check), zones: [dig.idea.zoneId!] };
  }
  if (goal === 'scientific' && tech.currentResearch) {
    const wait = turnsLeft(tech);
    const { name } = TECH_TREE[tech.currentResearch];
    // The hands are free while the laboratory works. What the next technology costs stays in the purse.
    const kept = (next ? TECH_TREE[(next.command as { techId: string }).techId].cost.influencePoints : 0) - RULES.baseIncome.influence * wait;
    const [free] = scoring(session).sort((a, b) => b.worth - a.worth).map(idea => ({ idea, check: previewCommand(session, idea.command) }))
      .filter(({ check }) => check.ok && game.factions[game.playerFaction].resources.influencePoints - (check.cost.ip ?? 0) >= kept);
    if (free) return {
      order: make({ ...free.idea, gain: `${free.idea.gain}. The laboratory needs ${count(wait, 'more turn')}` }, free.check), zones: free.idea.zoneId ? [free.idea.zoneId] : [],
    };
    return { zones: [], order: { label: name, gain: `ready in ${count(wait, 'turn')}`, ok: false, panel: 'tech', reason: `The laboratory needs ${count(wait, 'more turn')}, and no order makes it faster.` } };
  }
  if (waiting) return {
    order: make(waiting.idea, waiting.check, whenOf(session, waiting.idea, waiting.check)), zones: waiting.idea.zoneId ? [waiting.idea.zoneId] : [],
  };
  return { order: { label: 'No order for this now', gain: 'nothing', ok: false, reason: NOTHING[goal], panel: 'objectives' }, zones: [] };
};

const work = (session: GameSession): NextStep | null => {
  const { game } = session;
  if (game.turn < AMBITIONS.fromTurn || game.outcome || finishLinesOf(session).length > 0) return null;
  const { task, title, have, need } = matchGoal(session, false);
  const goal = (task as { goal: NextStep['goal'] }).goal;
  const declared = ambitionOf(game, game.playerFaction)?.id === goal;
  const steps = declared ? ambitionSteps(session, game.playerFaction) : [];
  const next = steps.findIndex(step => !step.done);
  return {
    goal, declared, name: endName(goal), title, have, need, ...orderFor(session, goal),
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
