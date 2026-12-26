// The demand behind an announced attack: what the rival wants, what each answer brings, and how likely it means it.
// The attack itself is planned and carried out in ai.ts. The numbers are RULES.threats.
import { ZONES } from '../data/zones';
import type { FactionId, GameState } from '../types/game';
import { nameInText } from './acts';
import { AI_PROFILES, attackOutlook } from './ai';
import { shortName } from './commands/effects';
import { tensionStep } from './drama';
import { emit } from './events';
import { landmarkStake } from './landmarks';
import { addOffer } from './opportunities';
import { pick, randomInt } from './rng';
import { RULES } from './rules';
import type { ActionCost } from './rules';
import { addResources, updateTension } from './state';
import { SUPPORT, campaignOf, campaignProblem, campaignsAgainst, dropCampaign } from './support';
import { activePlans, callOff, planOf, rememberPlan } from './threats';
import type { AttackPlan } from './threats';
import { checkNotice, giveNotice, treatiesOf } from './treaties';

/** What a rival wants for staying at home. */
export type Demand =
  | { kind: 'tribute'; resource: 'economicOutput' | 'influencePoints'; amount: number }
  | { kind: 'notice'; partner: FactionId; name: string }
  | { kind: 'campaign'; zoneId: string }
  | { kind: 'leave_alone'; zoneId: string; turns: number };

export interface Ultimatum {
  by: FactionId;
  zoneId: string;
  /** "60 economy", "that you give notice to Norway". In words, with the number. */
  demand: string;
  /** The offer in which the player answers. */
  offerId: string;
  /** 0-100: how likely it comes if the player does nothing. As shown to the player, and true in simulation within 10 points. */
  odds: number;
  answered: 'open' | 'paid' | 'refused';
}

/** The three answers, as effects of an offer. */
export type UltimatumEffect =
  | { kind: 'comply'; by: FactionId; demand: Demand }
  | { kind: 'stand_firm'; by: FactionId }
  | { kind: 'call_bluff'; by: FactionId };

declare module '../types/game' {
  interface GameState {
    /** Until when a rival that has been paid, or caught bluffing, leaves the player in peace. */
    boughtPeace?: Partial<Record<FactionId, number>>;
  }
}

const T = RULES.threats;

const upper = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

const fill = (text: string, words: Record<string, string>): string =>
  text.replace(/\{(\w+)\}/g, (_, key: string) => words[key] ?? '');

const PRIZE = `${T.call.applause.influence} influence and ${T.call.applause.legitimacy} legitimacy`;

// --- Words ---

/** The demand as a press release. {asks} is "asks for 60 economy" or "asks that you leave Kara Sea alone for 4 turns". */
export const DEMAND_LINES: Partial<Record<FactionId, readonly string[]>> = {
  usa: [
    'A statement in capital letters {asks}, and calls it the best deal {zone} has ever been offered.',
    'The White House {asks}. The fact sheet has three photographs of {zone}, and one of them is of {zone}.',
    'Washington {asks}, and has already printed your thank-you card.',
    'An envoy in a golf cart {asks}. He describes {zone} as "beautiful, and very undervalued".',
    'A press release {asks}. The cap that goes with it is sold separately.',
  ],
  russia: [
    'A communiqué of one sentence {asks}. The other eleven pages are maps.',
    'Moscow {asks}, and regrets in advance what {zone} is about to do to itself.',
    'A routine exercise {asks}. It is the first exercise with a letterhead.',
    'Somebody at the far end of a very long table {asks}. It took a while to arrive.',
    'The ministry {asks}, citing history. History has been shown the statement and has no further comment.',
  ],
  china: [
    'The white paper "On Harmony in {zone}" {asks} on page one. Pages two to ninety are about harmony.',
    'A spokesperson {asks}, and regrets that four ministries have had their feelings hurt.',
    'A friendly note {asks}. It is called a win-win, and both wins are marked on the map.',
    'The embassy {asks}, and encloses a calendar in which {zone} has already changed colour.',
    'Beijing {asks}. It is in no hurry at all. The deadline is this turn.',
  ],
  eu: [
    'Regulation 2027/{number} {asks}. Annex II is an invasion.',
    'A joint declaration {asks}, now that twenty-seven delegations have agreed on the comma.',
    'Brussels {asks}. The demand exists in 24 languages, and sounds like an apology in 23.',
    'The Commission {asks} within the statutory period, which is this turn. There is a form.',
    'A working group on {zone} {asks}. It has a logo, catering and, new this year, a landing force.',
  ],
};

const SMALL_POWERS: readonly string[] = [
  '{Who} {asks}. It has borrowed a louder microphone for the occasion.',
  '{Who} {asks}, politely, twice, and with a frigate.',
  '{Who} {asks}. The whole navy has signed the letter, and there was room left on the page.',
];

const SMALL_CAUGHT: readonly string[] = [
  'The frigate has a hole in it. It has had it since spring.',
  'The navy was needed elsewhere, by its owner, who rents it out.',
];

const PAID: Partial<Record<FactionId, readonly string[]>> = {
  usa: ['It owes you nothing, says so, and has declared the biggest victory in the history of {zone}.', 'It owes you nothing. The thank-you card is an invoice for the card.'],
  russia: ['It owes you nothing, and denies that anybody was ever there.', 'It owes you nothing. The exercise has been a success, and the tanks have been told they were tourists.'],
  china: ['It owes you nothing, and thanks you for a gift that was given freely, on time and in full.', 'It owes you nothing. The calendar has been corrected, in pencil.'],
  eu: ['It owes you nothing, and has confirmed this in a non-paper that is on paper.', 'It owes you nothing. Annex II is suspended, and Annex III now celebrates dialogue.'],
};

const CAUGHT: Partial<Record<FactionId, readonly string[]>> = {
  usa: ['The fleet was cardboard, but tremendous cardboard. The statement has been deleted, and the deletion denied.', 'The deadline has been moved to two weeks from now, where all its friends live.'],
  russia: ['The spokesman explains that the ultimatum was a translation error, then translates it again, with the same error.', 'Half of the column was inflatable. The other half is looking for a pump.'],
  china: ['The final warning is followed by a more final one. It has been numbered 943.', 'The ministry notes that some countries misread friendly landing craft.'],
  eu: ['The landing force turns out to be a pilot project, and its funding ended in March.', 'It was never a threat, says the correction, but a conditional expression of proximity.'],
};

const MEANT = [
  'It is not bluffing. The tent pegs are real.',
  'It is not bluffing, and now it is offended as well.',
  'It is not bluffing. Its spokesman reads the same statement again, more slowly.',
  'It is not bluffing. The only thing that was called is a general.',
] as const;

const BLUFFED = [
  'It was a show of strength. {Who} had other plans all along.',
  'It was a bluff. {Who} has since described it as a rehearsal, a rally and a misunderstanding.',
  'The deadline passes and nothing comes. {Who} congratulates itself on its restraint.',
  'It was a bluff, and nobody asked. {Who} seems a little hurt.',
] as const;

const lineOf = (state: GameState, lines: readonly string[] | undefined, by: FactionId, zoneId: string): string =>
  (lines ? fill(pick(state, lines), { zone: state.zones[zoneId].name, Who: upper(nameInText(state, by)) }) : '');

/** Why a bluff that nobody called comes to nothing. */
export const bluffText = (state: GameState, plan: AttackPlan): string => lineOf(state, BLUFFED, plan.by, plan.zoneId);

/** The demand in words: "60 economy", "that you leave Kara Sea alone for 4 turns". */
export const demandWords = (state: GameState, demand: Demand): string => {
  switch (demand.kind) {
    case 'tribute': return `${demand.amount} ${demand.resource === 'economicOutput' ? 'economy' : 'influence'}`;
    case 'notice': return `that you give notice to ${nameInText(state, demand.partner)} on the ${demand.name}`;
    case 'campaign': return `that you end your campaign in ${state.zones[demand.zoneId].name}`;
    case 'leave_alone': return `that you leave ${state.zones[demand.zoneId].name} alone for ${demand.turns} turns`;
  }
};

// --- What it asks for ---

const GREAT: readonly FactionId[] = ['usa', 'russia', 'china', 'eu'];

const round5 = (n: number): number => Math.round(n / 5) * 5;

/** Points that the zone brings its holder. */
const stakeOf = (state: GameState, zoneId: string): number => {
  const { resources: r, type } = state.zones[zoneId];
  return 10 + r.shipping * 2 + (r.oil + r.gas) * 1.5 + (type === 'chokepoint' ? 20 : 0)
    + (ZONES[zoneId].controller !== state.playerFaction ? RULES.expansionPoints : 0)
    + landmarkStake(state, zoneId);
};

/** Which of its demands suits a power. Trade, trouble between friends, silence or order: everybody has a favourite. */
const TASTE: Partial<Record<FactionId, Partial<Record<Demand['kind'], number>>>> = {
  usa: { tribute: 1.4 }, russia: { notice: 1.8 }, china: { leave_alone: 1.6 }, eu: { campaign: 1.6 },
};

const possibleDemands = (state: GameState, by: FactionId, target: string): { demand: Demand; weight: number }[] => {
  const me = state.playerFaction;
  const { economicOutput, influencePoints } = state.factions[me].resources;
  const taste = (kind: Demand['kind']): number => TASTE[by]?.[kind] ?? 1;
  const { economy, influence, greed, share, least } = T.tribute;
  // One mood for both purses. Some days it is a bargain, on others an insult.
  const appetite = stakeOf(state, target) * randomInt(state, greed[0], greed[1]) / 100;
  const sums = ([['economicOutput', appetite * economy, economicOutput], ['influencePoints', appetite * influence, influencePoints]] as const)
    .filter(([, sum, purse]) => purse >= Math.max(least, sum * share))
    .map(([resource, sum, purse]) => ({
      demand: { kind: 'tribute', resource, amount: Math.min(round5(sum), Math.floor(purse / 5) * 5) } as Demand, weight: 3 * taste('tribute'),
    }));
  const running = campaignsAgainst(state, by).filter(c => c.by === me && c.support < SUPPORT.needed)
    .map(c => ({ demand: { kind: 'campaign', zoneId: c.zoneId } as Demand, weight: (0.6 + c.support / 60) * taste('campaign') }));
  const papers = treatiesOf(state, me).filter(t => t.partner !== by && t.partner !== 'indigenous' && t.signedInMatch && checkNotice(state, me, t.partner, t.name).ok)
    .map(t => ({ demand: { kind: 'notice', partner: t.partner, name: t.name } as Demand, weight: (AI_PROFILES[by].rivals.includes(t.partner) ? 0.9 : 0.4) * taste('notice') }));
  // A promise costs something only where the player could have asked the people of the zone.
  const quiet = Object.values(state.zones)
    .filter(z => z.controller === by && !campaignOf(state, me, z.id) && campaignProblem(state, me, z.id) === null)
    .map(z => ({ demand: { kind: 'leave_alone', zoneId: z.id, turns: T.promiseTurns } as Demand, weight: 0.8 * taste('leave_alone') }));
  // One of each kind at most, or a power with many papers would be asked for nothing else.
  const one = <R,>(rows: R[]): R[] => (rows.length > 1 ? [pick(state, rows)] : rows);
  return [...sums, ...one(running), ...one(papers), ...one(quiet)];
};

const chooseDemand = (state: GameState, by: FactionId, target: string): Demand => {
  const rows = possibleDemands(state, by, target);
  // Nothing to take and nothing to forbid: then it asks for what little there is.
  if (rows.length === 0) {
    const { economicOutput, influencePoints } = state.factions[state.playerFaction].resources;
    return economicOutput / 3 > influencePoints / 2 ? { kind: 'tribute', resource: 'economicOutput', amount: Math.max(1, Math.floor(economicOutput * 0.9)) }
      : { kind: 'tribute', resource: 'influencePoints', amount: Math.max(1, Math.floor(influencePoints * 0.9)) };
  }
  let roll = randomInt(state, 0, 9999) / 10000 * rows.reduce((sum, r) => sum + r.weight, 0);
  return (rows.find(r => (roll -= r.weight) < 0) ?? rows[0]).demand;
};

const priceOf = (demand: Demand): ActionCost =>
  (demand.kind !== 'tribute' ? { ap: 0 } : demand.resource === 'economicOutput' ? { ap: 0, eo: demand.amount } : { ap: 0, ip: demand.amount });

const giveIn = (demand: Demand): string => ({
  tribute: 'Pay up', notice: 'Give notice', campaign: 'End the campaign', leave_alone: 'Give your word',
})[demand.kind];

// --- Whether it means it ---

/** The weaker its hand, the more often it only talks. */
const bluffOddsOf = (state: GameState, by: FactionId, win: number): number => {
  const { base, own, sureAt, perPoint, spread, least, most } = T.bluff;
  return Math.round(Math.max(least, Math.min(most, base + ((own as Partial<Record<FactionId, number>>)[by] ?? 0) + (sureAt - win) * perPoint + randomInt(state, spread[0], spread[1]))));
};

/** What the player may count on. Between turns it is worked out afresh, so a new garrison shows at once. */
export interface ThreatNumbers {
  /** How likely it comes if the player does nothing more. */
  odds: number;
  /** How likely an attack succeeds once it comes. */
  win: number;
  /** How likely it is a bluff. 0 once that is settled. */
  bluff: number;
  /** Why it would stay at home as things are now, or null. */
  off: string | null;
}

export const threatNumbers = (state: GameState, plan: AttackPlan): ThreatNumbers => {
  const bluff = plan.firm ? 0 : plan.bluffOdds ?? T.bluffChance;
  const { win, off } = state.phase === 'planning' && plan.turn === state.turn ? attackOutlook(state, plan) : { win: plan.win ?? 0, off: null };
  return { odds: off ? T.nearlyOff : Math.round(((100 - bluff) * T.steady) / 100), win, bluff, off: off?.text ?? null };
};

/** Announces an attack on the player's zone, with a demand and three answers. The player has the whole next turn. */
export const threaten = (state: GameState, by: FactionId, zoneId: string, win: number): void => {
  const player = state.playerFaction;
  const zone = state.zones[zoneId].name;
  const name = shortName(state, by);
  const demand = chooseDemand(state, by, zoneId);
  const bluffOdds = bluffOddsOf(state, by, win);
  const plan = rememberPlan(state, { by, zoneId, demand, win, bluffOdds, bluff: randomInt(state, 1, 100) <= bluffOdds, answered: 'open' });
  const words = demandWords(state, demand);
  const letter = fill(pick(state, DEMAND_LINES[by] ?? SMALL_POWERS), {
    asks: `asks ${words.startsWith('that ') ? '' : 'for '}${words}`, zone, number: String(100 + randomInt(state, 0, 899)), Who: upper(nameInText(state, by)),
  });
  updateTension(state, by, player, T.tension);
  const { odds } = threatNumbers(state, plan);
  emit(state, {
    kind: 'threat', actor: by, target: player, zoneId, importance: 2,
    title: `${name} is massing next to ${zone}`,
    text: `${letter} Without an answer it attacks when the coming turn ends, with ${odds}% likelihood. Give in, refuse or call the bluff under Actions, or `
      + `fortify ${zone}, move units in and calm relations. Tension with ${name} rises by ${tensionStep(T.tension)}.`,
    data: { by, zoneId },
  });
  plan.offerId = addOffer(state, {
    kind: 'ultimatum', templateId: 'ultimatum', partner: by, zoneId, turns: 1, quiet: true,
    title: `Ultimatum from ${name} over ${zone}`,
    text: letter,
    options: [
      { id: 'pay', label: giveIn(demand), cost: priceOf(demand), effects: [{ kind: 'comply', by, demand }] },
      { id: 'refuse', label: 'Refuse', cost: { ap: 0 }, effects: [{ kind: 'stand_firm', by }] },
      { id: 'call', label: 'Call the bluff', cost: { ap: 0, ip: T.call.price }, effects: [{ kind: 'call_bluff', by }] },
    ],
  }).id;
};

// --- The answers ---

const openPlan = (state: GameState, by: FactionId): AttackPlan | undefined => planOf(state, by);

export const ultimatumProblem = (state: GameState, effect: UltimatumEffect): string | null => {
  const plan = openPlan(state, effect.by);
  return plan?.demand && plan.answered === 'open' ? null : `${shortName(state, effect.by)} is no longer waiting for an answer.`;
};

/** What giving in does besides the price on the button. */
const conceded = (state: GameState, by: FactionId, demand: Demand): string => {
  const them = nameInText(state, by);
  switch (demand.kind) {
    case 'tribute': return `${them} gets the ${demandWords(state, demand)}`;
    case 'notice': return `the ${demand.name} with ${nameInText(state, demand.partner)} ends after the next turn`;
    case 'campaign': return `all your support in ${state.zones[demand.zoneId].name} is lost, and you may ask again two turns from now`;
    case 'leave_alone': return `no campaign and no attack of yours in ${state.zones[demand.zoneId].name} for ${demand.turns} turns`;
  }
};

export const describeUltimatum = (state: GameState, effect: UltimatumEffect): string => {
  const plan = openPlan(state, effect.by);
  const them = nameInText(state, effect.by);
  if (!plan) return `${them} has gone home`;
  const zone = state.zones[plan.zoneId].name;
  const { odds, win, bluff, off } = threatNumbers(state, plan);
  switch (effect.kind) {
    case 'comply': return `${conceded(state, effect.by, effect.demand)}. The attack is off for certain, and ${them} owes you nothing`;
    case 'stand_firm': return off ? `as things stand it stays away from ${zone}, with a risk of ${odds}% that it comes. No answer counts as this one`
      : `${odds}% likely that it attacks ${zone} when this turn ends, ${win}% that it then wins. No answer counts as this one`;
    case 'call_bluff': return `${bluff}% chance that it is one: the attack is off, ${them} loses ${T.call.shame} legitimacy and you gain ${PRIZE}. If not, it comes, and only a much stronger defence, a treaty or the weather still stops it`;
  }
};

const concede = (state: GameState, by: FactionId, demand: Demand): void => {
  const me = state.playerFaction;
  switch (demand.kind) {
    case 'tribute': addResources(state, by, { [demand.resource]: demand.amount }); break;
    // It may have run out by itself since. Then the demand is met, and nobody mentions it.
    case 'notice': if (checkNotice(state, me, demand.partner, demand.name).ok) giveNotice(state, me, demand.partner, demand.name); break;
    case 'campaign': dropCampaign(state, me, demand.zoneId); break;
    case 'leave_alone':
      state.promises = [...(state.promises ?? []).filter(p => p.untilTurn >= state.turn), { zoneId: demand.zoneId, to: by, untilTurn: state.turn + demand.turns - 1 }];
      break;
  }
};

/** Mutates. Carries an answer out and says what came of it. */
export const answerUltimatum = (state: GameState, effect: UltimatumEffect): string => {
  const plan = openPlan(state, effect.by);
  if (!plan) return '';
  const them = nameInText(state, effect.by);
  const zone = state.zones[plan.zoneId].name;
  switch (effect.kind) {
    case 'comply': {
      plan.answered = 'paid';
      const text = conceded(state, effect.by, effect.demand);
      concede(state, effect.by, effect.demand);
      (state.boughtPeace ??= {})[effect.by] = state.turn + T.paidRest;
      callOff(state, plan, `Its demand has been met. ${lineOf(state, PAID[effect.by], effect.by, plan.zoneId) || 'It owes you nothing.'}`, 'paid');
      return `${text}, and the attack on ${zone} is off`;
    }
    case 'stand_firm': {
      plan.answered = 'refused';
      const { odds, win } = threatNumbers(state, plan);
      return `you refuse. ${upper(them)} attacks ${zone} with ${odds}% likelihood when this turn ends, and then wins with ${win}%`;
    }
    case 'call_bluff': {
      plan.answered = 'refused';
      if (plan.bluff) {
        addResources(state, effect.by, { legitimacy: -T.call.shame });
        addResources(state, state.playerFaction, { influencePoints: T.call.applause.influence, legitimacy: T.call.applause.legitimacy });
        (state.boughtPeace ??= {})[effect.by] = state.turn + T.paidRest;
        const line = lineOf(state, CAUGHT[effect.by] ?? SMALL_CAUGHT, effect.by, plan.zoneId);
        callOff(state, plan, `It was a bluff, and now everybody knows. ${line}`.trim(), 'caught');
        return `it was a bluff: ${them} loses ${T.call.shame} legitimacy, you gain ${PRIZE}, and the attack on ${zone} is off`;
      }
      plan.firm = true;
      return `${lineOf(state, MEANT, effect.by, plan.zoneId)} It comes for ${zone} when this turn ends`;
    }
  }
};

/** The demand that is on the table now, or null. Changes nothing. */
export const ultimatumOf = (state: GameState): Ultimatum | null => {
  const open = activePlans(state).find(p => p.demand && p.offerId);
  const plan = open ?? (state.attackPlans ?? []).find(p => p.answered === 'paid' && p.turn >= state.turn);
  if (!plan?.demand || !plan.offerId || !plan.answered) return null;
  return {
    by: plan.by, zoneId: plan.zoneId, demand: demandWords(state, plan.demand), offerId: plan.offerId,
    odds: plan.answered === 'paid' ? 0 : threatNumbers(state, plan).odds, answered: plan.answered,
  };
};

/** True for a great power that has been paid to stay at home, or that has just been caught bluffing. */
export const isBoughtOff = (state: GameState, by: FactionId): boolean => GREAT.includes(by) && (state.boughtPeace?.[by] ?? 0) >= state.turn;
