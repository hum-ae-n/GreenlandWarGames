// Who can win early, when, and what stops it. The clocks themselves are kept by updateStreaks in victory.ts.
// Interfaces: docs/v3/CONTRACTS.md, section 9.
import type { FactionId, GameState } from '../types/game';
import { policyById, checkPolicy, policyCost } from './actions';
import { ACT_STARTS, actOf, nameInText } from './acts';
import { AMBITION_IDS, clockOf } from './ambitions';
import type { AmbitionId } from './ambitions';
import { SANCTION_TYPES, checkDeal, checkSanction, dealOdds } from './commands/deals';
import { SANCTION_TEMPLATES } from './commands/economyData';
import { affordable, describeCost, joinList, refuse, relationOf, shortName } from './commands/effects';
import { TRADE_DEAL_TEMPLATES } from './economics';
import type { EndType } from './events';
import { emit } from './events';
import { trackOf } from './history';
import { banned } from './modifiers';
import { checkBuild, checkOperation, previewOperation, suggestForce } from './operations';
import { orderTension, treatyOdds } from './reputation';
import { chance } from './rng';
import { RULES, ambitionOf, markUsed, needOf, onceKey, pay, wasUsed } from './rules';
import type { ActionCost } from './rules';
import type { CommandPreview, GameCommand, GameSession } from './session';
import { newTreaties, updateTension } from './state';
import { campaignOptions, campaignsAgainst, checkAnswer, earliestVote } from './support';
import { TECH_TREE, turnsLeft as researchLeft } from './technology';
import { claimableZones } from './threats';
import { checkNotice, checkRenewal, treatiesOf } from './treaties';
import { MAJOR_POWERS, forceStrength, progressTo } from './victory';
import type { GoalProgress } from './victory';
import { checkZoneAction } from './zoneActions';

/** An order that sets the front-runner back, or that brings the player closer. */
export interface FinishHelp {
  label: string;
  price?: string;
  ok: boolean;
  /** Why it cannot be given now. */
  reason?: string;
  command?: GameCommand;
  zoneId?: string;
  panel?: 'economy' | 'tech' | 'reputation' | 'objectives' | 'actions';
  /** Set when one such order is not enough: how many it takes, and of what. */
  takes?: { n: number; of: string };
}

export interface FinishLine {
  faction: FactionId;
  mine: boolean;
  type: EndType;
  name: string;
  /** The condition holds now, so the clock is running. */
  running: boolean;
  /** End turns left until the win, 1 to 3. */
  turnsLeft: number;
  held: number;
  needed: number;
  title: string;
  text: string;
  /** At most two. For a rival what stops it, for the player what is missing. */
  help: FinishHelp[];
}

declare module '../types/game' {
  interface GameState {
    /** Emergency sessions there have been about each power. Each one makes the next dearer. */
    sessions?: Partial<Record<FactionId, number>>;
    /** The countdown has had its card in this match. */
    countdownTold?: boolean;
    /** The turn on which the clock of each power was last said to run out, and the one before when it has moved since: who moved it, if anybody did. */
    clockDates?: Partial<Record<FactionId, { type: AmbitionId; wins: number; was?: number; by?: FactionId }>>;
  }
}

/** A win further away than this is not news yet. */
export const NEAR = 3;
/** A goal the player could reach this turn is named from this progress on: a declared one a little sooner. */
const ALMOST = { declared: 50, silent: 65 } as const;
/** Such a win is only ever this near: one good turn, and one to hold it. Further off it is a plan, and the goal for the match has it. */
const WITHIN = 2;

const count = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;
const upper = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

export const priceOf = (cost: ActionCost): string =>
  [cost.ap > 0 ? `${cost.ap} AP` : '', describeCost(cost)].filter(Boolean).join(', ') || 'free';

const helpFrom = (label: string, { cost, ok, reason }: CommandPreview, rest: Partial<FinishHelp>): FinishHelp =>
  ({ label, price: priceOf(cost), ok, ...(ok ? {} : { reason }), ...rest });

// --- The emergency session ---

const sessionKey = (actor: FactionId): string => onceKey(actor, 'call_session', '');

/** What the next emergency session about this power costs. The same for whoever calls it. */
export const sessionCost = (state: GameState, target: FactionId): ActionCost =>
  ({ ap: RULES.session.ap, ip: RULES.session.ip + RULES.session.again * (state.sessions?.[target] ?? 0) });

/** May this power call an emergency session of the Arctic Council about another one now? */
export const checkSession = (state: GameState, actor: FactionId, target: FactionId): CommandPreview => {
  const cost = sessionCost(state, target);
  if (target === actor) return refuse(cost, 'You cannot object to yourself. The Council has checked.');
  const rule = banned(state, actor, 'call_session');
  if (rule) return refuse(cost, rule);
  if (wasUsed(state, sessionKey(actor))) return refuse(cost, 'One emergency a turn. The delegates have only just found their seats.');
  if (!MAJOR_POWERS.includes(target) || !clockOf(state, target))
    return refuse(cost, `Only once a clock has counted a turn. The Council does not hurry for ${nameInText(state, target)} before it is nearly too late.`);
  return affordable(state, actor, cost);
};

const SESSION_JOKES = [
  'A point of order took six months to translate. It was "no".',
  'The motion was to discuss whether there should be a motion. It passed after five months.',
  'Someone asked for a vote on the order of the agenda. Then someone asked for an agenda.',
  'The delegates agreed to disagree, and then disagreed about the wording.',
  'The microphone worked for one speaker in four, which was considered representative.',
  'Everybody has now been heard. Nobody has been listened to, but that is a separate item.',
] as const;

/** Sets every running clock of the target back by exactly one turn. Call checkSession first. */
export const callSession = (state: GameState, actor: FactionId, target: FactionId): void => {
  const cost = sessionCost(state, target);
  const clock = clockOf(state, target)!;
  pay(state, actor, cost);
  markUsed(state, sessionKey(actor));
  const streaks = trackOf(state).streaks[target]!;
  AMBITION_IDS.forEach(id => {
    if (!streaks[id]) return;
    streaks[id]!--;
    if (streaks[id] === 0) delete streaks[id];
  });
  const times = Object.values(state.sessions ?? {}).reduce((sum, n) => sum + n, 0);
  state.sessions = { ...state.sessions, [target]: (state.sessions?.[target] ?? 0) + 1 };
  const you = target === state.playerFaction;
  emit(state, {
    kind: 'world', actor, target, importance: you || actor === state.playerFaction ? 2 : 1,
    title: `${upper(nameInText(state, actor))} calls an emergency session about ${you ? 'you' : nameInText(state, target)}`,
    text: `${you ? 'Your clock' : 'The clock'} goes back one turn: ${clock.held - 1} of ${clock.needed} are done. It cost ${cost.ip} influence, and the next one will cost ${
      sessionCost(state, target).ip}. ${SESSION_JOKES[((state.rng?.seed ?? 0) + times) % SESSION_JOKES.length]}`,
    data: { eventId: 'emergency_session' },
  });
  updateTension(state, actor, target, RULES.session.tension);
};

/** Rivals that may and can call a session about this power now: on its last turn anybody, before that only those behind it. */
const objectors = (state: GameState, target: FactionId): FactionId[] => {
  const clock = clockOf(state, target);
  if (!clock) return [];
  const points = (f: FactionId): number => state.factions[f].victoryPoints;
  return MAJOR_POWERS.filter(f => f !== state.playerFaction && f !== target
    && (clock.left === 1 || points(f) < points(target)) && checkSession(state, f, target).ok)
    .sort((a, b) => state.factions[b].resources.influencePoints - state.factions[a].resources.influencePoints);
};

/** Called by resolveTurn before the rivals give their other orders, so that they pay for it with an action like everybody else. At most one a turn. */
export const stepSessions = (state: GameState): void => {
  const [next] = MAJOR_POWERS.map(target => ({ target, clock: clockOf(state, target), callers: objectors(state, target) }))
    .filter(row => row.clock && row.clock.left <= NEAR && row.callers.length > 0)
    .sort((a, b) => a.clock!.left - b.clock!.left);
  if (next && chance(state, next.clock!.left === 1 ? RULES.session.chance.last : RULES.session.chance.early))
    callSession(state, next.callers[0], next.target);
};

// --- What stops a rival ---

const objection = (state: GameState, target: FactionId): FinishHelp =>
  helpFrom('Emergency session', checkSession(state, state.playerFaction, target), { command: { type: 'call_session', target } });

/** The nearest way to take ground from a power before its clock runs out: a vote that comes in time, or else a battle worth trying. */
const takeZone = (state: GameState, target: FactionId, left: number): FinishHelp | null => {
  const me = state.playerFaction;
  const surplus = Object.values(state.zones).filter(z => z.controller === target).length - needOf(state, target).hegemonicZones;
  // The number is said in the text of the line: a button has no room for it after a long name.
  const more = surplus > 0 ? { takes: { n: surplus + 1, of: 'zones' } } : {};
  const vote = campaignOptions(state, me).find(o => o.against === target && o.voteTurn <= state.turn + left - 1 && o.check.ok);
  if (vote) return helpFrom(`Vote: ${state.zones[vote.zoneId].name}`, vote.check, { command: { type: 'campaign', zoneId: vote.zoneId }, zoneId: vote.zoneId, ...more });
  const [battle] = Object.values(state.zones).filter(z => z.controller === target).flatMap(zone => {
    const order = { operation: 'invasion' as const, zoneId: zone.id, unitIds: suggestForce(state, me, 'invasion', zone.id) };
    if (order.unitIds.length === 0) return [];
    const check = checkOperation(state, me, order);
    const { odds } = previewOperation(state, me, order);
    return check.ok && odds >= 45 ? [{ zone, check, odds }] : [];
  }).sort((a, b) => b.odds - a.odds);
  return battle ? helpFrom(`Take ${battle.zone.name}, ${battle.odds}%`, battle.check, { zoneId: battle.zone.id, ...more }) : null;
};

/** The mildest sanction that brings its income below the line, or else the hardest that is possible. */
const sanction = ({ game, economy }: GameSession, target: FactionId): FinishHelp => {
  const me = game.playerFaction;
  const income = trackOf(game).income[target] ?? 0;
  const rows = SANCTION_TYPES.map(type => ({
    type, cut: SANCTION_TEMPLATES[type].effects.economicPenalty, check: checkSanction(game, economy, me, type, target),
  })).sort((a, b) => a.cut - b.cut);
  const open = rows.filter(r => r.check.ok);
  const best = open.find(r => income * (1 - r.cut / 100) < needOf(game, target).economicIncome) ?? open[open.length - 1] ?? rows[0];
  const after = Math.round(income * (1 - best.cut / 100));
  return helpFrom(`Sanction: -${best.cut}%`, best.check, {
    command: { type: 'impose_sanction', sanctionType: best.type, target }, panel: 'economy',
    ...(after < needOf(game, target).economicIncome ? {} : { takes: { n: after - needOf(game, target).economicIncome + 1, of: 'economy more than sanctions cut' } }),
  });
};

/** A signature of the player's own that the alliance cannot do without, while there is time to take it back. */
const withdraw = (state: GameState, target: FactionId, left: number): FinishHelp | null => {
  if (left < 2 || newTreaties(state, target) > needOf(state, target).diplomaticTreaties) return null;
  const me = state.playerFaction;
  const treaty = treatiesOf(state, me).find(t => t.partner === target && checkNotice(state, me, target, t.name).ok);
  return treaty ? helpFrom(`Give notice on your ${treaty.name}`, checkNotice(state, me, target, treaty.name), {
    command: { type: 'give_notice', partner: target, name: treaty.name },
  }) : null;
};

const catchUp = (state: GameState, target: FactionId): FinishHelp | null => {
  const me = state.playerFaction;
  const short = forceStrength(state, target) * needOf(state, target).militaryRivalShare - forceStrength(state, me);
  if (short <= 0) return null;
  const units = Math.ceil(short / 100);
  const homes = Object.values(state.zones).filter(z => z.controller === me).map(z => ({ zone: z, check: checkBuild(state, me, 'ground_forces', z.id) }));
  const home = homes.find(h => h.check.ok) ?? homes[0];
  return home ? helpFrom('Build troops', home.check, {
    command: { type: 'build_unit', unitType: 'ground_forces', zoneId: home.zone.id }, zoneId: home.zone.id,
    ...(units > 1 ? { takes: { n: units, of: 'new units' } } : {}),
  }) : null;
};

/** One order that ends the friendship, and with it the prize for it. Named only when a single one is enough. */
const offend = (state: GameState, target: FactionId): FinishHelp | null => {
  const me = state.playerFaction;
  const relation = relationOf(state, me, target);
  if (relation?.tensionLevel !== 'cooperation') return null;
  const rude = [['diplomatic_protest', 5], ['naval_patrol', 8], ['military_exercise', 15], ['show_of_force', 25]] as const;
  const enough = rude.filter(([id, tension]) => relation.tensionValue + orderTension(state, me, tension, policyById(id)?.military) >= 100);
  const [id] = enough.find(([order]) => checkPolicy(state, me, order, target).ok) ?? enough[0] ?? [];
  return id ? helpFrom(`${policyById(id)!.name}: peace off`, checkPolicy(state, me, id, target), {
    command: { type: 'policy', actionId: id, target }, panel: 'actions',
  }) : null;
};

const stopping = (session: GameSession, target: FactionId, type: AmbitionId, left: number): FinishHelp[] => {
  const { game } = session;
  const other = {
    hegemonic: () => takeZone(game, target, left), economic: () => sanction(session, target), diplomatic: () => withdraw(game, target, left),
    military: () => catchUp(game, target), nobel_peace: () => offend(game, target), scientific: () => null,
  }[type]();
  return [objection(game, target), ...(other ? [other] : [])];
};

// --- What the player still needs ---

/** A treaty or a zone that would go before the clock is done. */
const protecting = (state: GameState, type: AmbitionId, left: number): FinishHelp | null => {
  const me = state.playerFaction;
  const last = state.turn + left - 1;
  if (type === 'diplomatic') {
    const ending = treatiesOf(state, me).find(t => t.signedInMatch && t.turnsLeft !== null && t.turnsLeft <= left && checkRenewal(state, me, t.partner, t.name).ok);
    return ending ? helpFrom(`Renew the ${ending.name} with ${shortName(state, ending.partner)}`, checkRenewal(state, me, ending.partner, ending.name), {
      command: { type: 'renew_treaty', partner: ending.partner, name: ending.name },
    }) : null;
  }
  if (type !== 'hegemonic' && type !== 'economic') return null;
  const campaign = campaignsAgainst(state, me).find(c => earliestVote(state, c) <= last && checkAnswer(state, me, c.zoneId).ok);
  return campaign ? helpFrom(`Answer the campaign in ${state.zones[campaign.zoneId].name}`, checkAnswer(state, me, campaign.zoneId), {
    command: { type: 'answer_campaign', zoneId: campaign.zoneId }, zoneId: campaign.zoneId,
  }) : null;
};

const claimNext = (state: GameState): FinishHelp | null => {
  const me = state.playerFaction;
  const claims = claimableZones(state, me).map(zoneId => ({ zoneId, check: checkZoneAction(state, me, 'claim', zoneId) }));
  const claim = claims.find(c => c.check.ok);
  if (claim) return helpFrom(`Claim ${state.zones[claim.zoneId].name}`, claim.check, {
    command: { type: 'zone_action', actionId: 'claim', zoneId: claim.zoneId }, zoneId: claim.zoneId,
  });
  const [vote] = campaignOptions(state, me).filter(o => o.check.ok);
  return vote ? helpFrom(`Campaign in ${state.zones[vote.zoneId].name}`, vote.check, { command: { type: 'campaign', zoneId: vote.zoneId }, zoneId: vote.zoneId }) : null;
};

const signNext = (state: GameState): FinishHelp | null => {
  const me = state.playerFaction;
  const [best] = state.relations.filter(r => r.factions.includes(me)).map(r => r.factions.find(f => f !== me)!)
    .map(target => ({ target, check: checkPolicy(state, me, 'propose_treaty', target), odds: treatyOdds(state, me, target).chance }))
    .filter(row => row.check.ok).sort((a, b) => b.odds - a.odds);
  return best ? helpFrom(`Treaty with ${shortName(state, best.target)}, ${best.odds}% odds`, best.check, {
    command: { type: 'policy', actionId: 'propose_treaty', target: best.target }, panel: 'actions',
  }) : null;
};

const earnMore = ({ game, economy }: GameSession): FinishHelp => {
  const me = game.playerFaction;
  const [deal] = (Object.keys(TRADE_DEAL_TEMPLATES) as (keyof typeof TRADE_DEAL_TEMPLATES)[])
    .flatMap(dealType => (Object.keys(game.factions) as FactionId[]).filter(f => f !== me)
      .map(partner => ({ dealType, partner, check: checkDeal(game, economy, me, dealType, partner) })))
    .filter(row => row.check.ok).map(row => ({ ...row, odds: dealOdds(game, me, row.dealType, row.partner).chance })).sort((a, b) => b.odds - a.odds);
  return deal ? helpFrom(`${TRADE_DEAL_TEMPLATES[deal.dealType].name} with ${shortName(game, deal.partner)}, ${deal.odds}% odds`, deal.check, {
    command: { type: 'propose_deal', dealType: deal.dealType, partner: deal.partner }, panel: 'economy',
  }) : { label: 'Look for income', ok: true, panel: 'economy' };
};

const befriend = (state: GameState): FinishHelp | null => {
  const me = state.playerFaction;
  const [cool] = MAJOR_POWERS.filter(f => f !== me && relationOf(state, me, f)?.tensionLevel !== 'cooperation')
    .map(f => ({ f, tension: relationOf(state, me, f)?.tensionValue ?? 0 })).sort((a, b) => a.tension - b.tension);
  if (!cool) return null;
  const motion = checkPolicy(state, me, 'arctic_council_motion', cool.f);
  return helpFrom(`Talk to ${shortName(state, cool.f)} in the Council`, motion.ok ? motion
    : { ...motion, cost: policyCost(policyById('arctic_council_motion')!, state, me) }, {
    command: { type: 'policy', actionId: 'arctic_council_motion', target: cool.f }, panel: 'actions',
  });
};

const learnNext = ({ game, tech }: GameSession): FinishHelp => {
  const me = game.playerFaction;
  const need = needOf(game, me);
  if (tech.currentResearch && tech.researched.filter(id => TECH_TREE[id]?.tier === 3).length < need.scientificTechs)
    return { label: `${TECH_TREE[tech.currentResearch].name}: ready in ${count(researchLeft(tech), 'turn')}`, ok: true, panel: 'tech' };
  const short = Math.ceil(need.scientificLegitimacy - game.factions[me].resources.legitimacy);
  return short > 0 ? { label: `Raise legitimacy by ${short}`, ok: true, panel: 'reputation' } : { label: 'Open the laboratory', ok: true, panel: 'tech' };
};

const missing = (session: GameSession, type: AmbitionId): FinishHelp[] => {
  const { game } = session;
  const next = {
    hegemonic: () => claimNext(game), economic: () => earnMore(session), diplomatic: () => signNext(game),
    military: () => {
      const me = game.playerFaction;
      const homes = Object.values(game.zones).filter(z => z.controller === me).map(z => ({ id: z.id, check: checkBuild(game, me, 'ground_forces', z.id) }));
      const home = homes.find(h => h.check.ok) ?? homes[0];
      return home ? helpFrom('Build troops', home.check, {
        command: { type: 'build_unit', unitType: 'ground_forces', zoneId: home.id }, zoneId: home.id,
      }) : null;
    },
    scientific: () => learnNext(session), nobel_peace: () => befriend(game),
  }[type]();
  return next ? [next] : [];
};

// --- The lines ---

/** What the front-runner is already doing, once the numbers have been said. */
const ON_THE_WAY: Record<AmbitionId, string> = {
  hegemonic: 'The new letterhead is printed.',
  economic: 'An accountant has been seen smiling.',
  diplomatic: 'The family photograph is booked.',
  military: 'The parade has a date.',
  scientific: 'The footnotes are being bound.',
  nobel_peace: 'The doves are on standby.',
};
const LAST_TURN: Record<AmbitionId, string> = {
  hegemonic: 'The bunting is up.',
  economic: 'The champagne has been deducted.',
  diplomatic: 'Everybody has said cheese.',
  military: 'The band is tuning.',
  scientific: 'The press release has passed review.',
  nobel_peace: 'The doves have been counted.',
};

/** In the last turn the number gives way to words: nobody should have to work out what "1 turn" means. */
const whenText = (turns: number): string => (turns === 1 ? 'this turn' : `in ${count(turns, 'turn')}`);

/** The last emergency session of this turn about a power, and who called it. */
const callerOf = (state: GameState, target: FactionId): FactionId | undefined =>
  [...(state.log ?? []), ...(state.eventQueue ?? [])].filter(e => e.turn === state.turn && e.kind === 'world' && e.target === target && e.data.eventId === 'emergency_session').pop()?.actor as FactionId | undefined;

/** The date has moved since the player last read it: from when, and by whose hand. Null while it stands. */
const movedClock = (state: GameState, faction: FactionId, type: AmbitionId, wins: number): { was: number; by?: FactionId } | null => {
  const said = state.clockDates?.[faction];
  if (said?.type !== type) return null;
  if (wins > said.wins) return { was: said.wins, by: callerOf(state, faction) };
  return said.was !== undefined && wins > said.was ? { was: said.was, by: said.by } : null;
};

/** "The EU bought a turn. China now wins on turn 18: Grand Alliance". Nobody is told "this turn" twice without hearing why. */
const movedText = (state: GameState, faction: FactionId, turns: number, name: string, by?: FactionId): string => {
  const date = `turn ${state.turn + turns - 1}`;
  const why = by === state.playerFaction ? 'You bought a turn' : by ? `${upper(nameInText(state, by))} bought a turn` : 'The clock had to start again';
  return `${why}. ${upper(nameInText(state, faction))} now wins ${turns === 1 ? `tonight, ${date}` : `on ${date}`}: ${name}`;
};

/** What the player reads next turn about each running clock, and what became of the date from last time. Called once a turn, before the turn is counted on. */
const noteClocks = (session: GameSession, lines: FinishLine[]): void => {
  const { game } = session;
  const next = game.turn + 1;
  lines.filter(l => !l.mine && l.running).forEach(({ faction, type, turnsLeft }) => {
    const wins = next + turnsLeft - 1;
    const before = game.clockDates?.[faction];
    const by = callerOf(game, faction);
    const moved = before?.type === type && wins > before.wins ? { was: before.wins, ...(by ? { by } : {}) } : {};
    game.clockDates = { ...game.clockDates, [faction]: { type: type as AmbitionId, wins, ...moved } };
  });
};

const winText = (state: GameState, who: string, you: boolean, turns: number, name: string): string =>
  `${upper(who)} ${you ? 'win' : 'wins'} ${whenText(turns)}: ${name}${state.turn + turns - 1 === RULES.maxTurns && turns > 1 ? ', on the last evening' : ''}`;

/** What would still end the player's own clock, with the numbers in force now. */
const STOPPER: Record<AmbitionId, (session: GameSession) => string> = {
  hegemonic: ({ game }) => {
    const me = game.playerFaction;
    const held = Object.values(game.zones).filter(z => z.controller === me).length;
    const need = needOf(game, me).hegemonicZones;
    return `${held} zones, ${need} will do: losing ${held - need + 1} stops it.`;
  },
  economic: ({ game }) => `${trackNumber(game)} economy a turn: under ${needOf(game, game.playerFaction).economicIncome}, or second place, stops it.`,
  diplomatic: ({ game }) => `${newTreaties(game, game.playerFaction)} treaties: under ${needOf(game, game.playerFaction).diplomaticTreaties} stops it, and a partner in crisis does not count.`,
  military: ({ game }) => `A rival back at ${Math.round(needOf(game, game.playerFaction).militaryRivalShare * 100)}% of your forces stops it.`,
  scientific: ({ game }) => `${Math.round(game.factions[game.playerFaction].resources.legitimacy)} legitimacy: under ${needOf(game, game.playerFaction).scientificLegitimacy} stops it.`,
  nobel_peace: () => 'One quarrel with a great power stops it.',
};
const trackNumber = (game: GameState): number => Math.round(game.track?.income[game.playerFaction] ?? 0);

const orderName = (h: FinishHelp): string => (h.command?.type === 'call_session' ? 'the emergency session' : h.label);

/** The last evening before a rival's win: which order still helps, or that none does. */
const verdict = (help: FinishHelp[]): string => {
  const works = help.filter(h => h.ok && !h.takes);
  if (works.length === 1) return `One order still helps: ${orderName(works[0])}.`;
  if (works.length > 1) return `Two orders still help: ${works.map(orderName).join(', or ')}.`;
  return help.some(h => h.ok) ? 'No single order stops it now.' : 'No order of yours stops it now.';
};

/** When one of the orders is not enough by itself, how many it takes. */
const tally = (help: FinishHelp[]): string => {
  const short = help.find(h => h.takes)?.takes;
  return short ? `It takes ${short.n} ${short.of} to stop it. ` : '';
};

const lineFor = (session: GameSession, faction: FactionId, goal: GoalProgress): FinishLine | null => {
  const { game } = session;
  const type = goal.type as AmbitionId;
  const mine = faction === game.playerFaction;
  const { held, needed, met: running, name } = goal;
  const stalled = !running && held > 0;
  if (!running && !stalled) {
    // Not started yet. What a rival might do is guesswork, but the player may know how near the door is.
    const near = mine && !goal.waiting && goal.bestTurn !== null && goal.bestTurn - game.turn + 1 <= WITHIN
      && goal.progress >= (ambitionOf(game, faction)?.id === type ? ALMOST.declared : ALMOST.silent);
    if (!near) return null;
  }
  const turnsLeft = running || stalled ? needed - held : goal.bestTurn! - game.turn + 1;
  if (turnsLeft < 1 || turnsLeft > NEAR || game.turn + turnsLeft - 1 > RULES.maxTurns) return null;
  const who = mine ? 'you' : nameInText(game, faction);
  const detail = `${goal.detail}.`;
  const base = { faction, mine, type: goal.type, name, running, turnsLeft, held, needed };
  if (running && mine) {
    const angry = objectors(game, faction).map(f => nameInText(game, f));
    const guard = protecting(game, type, turnsLeft);
    return {
      ...base, title: winText(game, who, true, turnsLeft, name),
      text: `${STOPPER[type](session)} ${angry.length > 0 ? `${upper(joinList(angry))} can still call a session: +1 turn.`
        : `No rival can call a session now. ${LAST_TURN[type]}`}`,
      help: guard ? [guard] : [],
    };
  }
  if (running) {
    const help = stopping(session, faction, type, turnsLeft);
    const moved = movedClock(game, faction, type, game.turn + turnsLeft - 1);
    return {
      ...base, title: moved ? movedText(game, faction, turnsLeft, name, moved.by) : winText(game, who, false, turnsLeft, name),
      text: turnsLeft === 1 ? `${verdict(help)} ${detail} ${LAST_TURN[type]}` : `${tally(help)}${detail} ${ON_THE_WAY[type]}`,
      help,
    };
  }
  if (stalled) return {
    ...base, title: mine ? `Your clock has stopped: ${name}` : `${upper(who)} is stopped, for now: ${name}`,
    text: `${detail} ${mine ? `Get it back before the turn ends, or ${count(held, 'turn')} of patience ${held === 1 ? 'was' : 'were'} for nothing.`
      : `Back by turn's end, it resumes at ${held}/${needed}.`}`,
    help: mine ? missing(session, type) : [objection(game, faction)],
  };
  return {
    ...base, title: `You can win ${whenText(turnsLeft)}: ${name}`,
    text: `${detail} Played well, it is over after turn ${goal.bestTurn}. Nobody else has been told.`,
    help: missing(session, type),
  };
};

/** Everybody within three turns of a win that is not on points, the nearest first. Pure. */
export const finishLines = (session: GameSession): FinishLine[] => {
  const { game } = session;
  if (game.outcome) return [];
  return MAJOR_POWERS.flatMap(faction => {
    const said = ambitionOf(game, faction)?.id;
    const [nearest] = AMBITION_IDS.flatMap(id => lineFor(session, faction, progressTo(session, faction, id)) ?? [])
      .sort((a, b) => Number(b.running) - Number(a.running) || a.turnsLeft - b.turnsLeft || Number(b.type === said) - Number(a.type === said));
    return nearest ? [nearest] : [];
  }).sort((a, b) => Number(b.running) - Number(a.running) || a.turnsLeft - b.turnsLeft || Number(a.mine) - Number(b.mine));
};

const published = new WeakMap<GameSession, FinishLine[]>();

/** finishLines, worked out once for each session that the store has published. Rules must not use it: they change a session in place. */
export const finishLinesOf = (session: GameSession): FinishLine[] => {
  let lines = published.get(session);
  if (!lines) published.set(session, lines = finishLines(session));
  return lines;
};

/**
 * Writes down what the player will read about every clock. The first clock of a rival in a match gets a card of its own. Called by resolveTurn once the acts have been stepped: a turn that
 * opens an act or forms a pact has a card already, and then this one waits until the next.
 */
export const announceCountdown = (session: GameSession): void => {
  const { game } = session;
  const next = game.turn + 1;
  if (!MAJOR_POWERS.some(f => f !== game.playerFaction && clockOf(game, f))) return;
  const lines = finishLines({ ...session, game: { ...game, turn: next } });
  noteClocks(session, lines);
  if (game.countdownTold || next === ACT_STARTS[actOf(next)] || game.pact?.startedTurn === next) return;
  const line = lines.find(l => !l.mine && l.running && l.held > 0);
  if (!line) return;
  game.countdownTold = true;
  emit(game, {
    kind: 'world', actor: line.faction, importance: 3, title: line.title,
    // In the last turn the text has said which order helps already.
    text: line.turnsLeft === 1 ? line.text : `${line.text} An emergency session takes one turn back: ${line.help[0].price}.`,
    data: { eventId: 'final_countdown' },
  });
};
