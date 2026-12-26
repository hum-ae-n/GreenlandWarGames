// A rival works against the goal that the player has declared: when, who, with what, and what each answer costs.
// Interface: docs/v3/CONTRACTS.md, section 11. Every number is in COUNTERS and COUNTER_PACE.
import { ZONES } from '../data/zones';
import type { FactionId, GameState } from '../types/game';
import { nameInText } from './acts';
import { ambitionProgress, clockOf } from './ambitions';
import { relationOf, tensionScore } from './commands/effects';
import { PORT, VENTURE } from './commands/projects';
import { difficultyOf } from './difficulty';
import type { DifficultyId } from './difficulty';
import { tensionPercent } from './drama';
import { zoneIncome } from './economics';
import { emit } from './events';
import { finishLines } from './finishLine';
import { UNIT_SPECS, isAlive, setStrength } from './military';
import type { UnitType } from './military';
import { addOffer, openOffers } from './opportunities';
import { chance, nextId, pick, random } from './rng';
import { RULES, ambitionOf, canPay, needOf } from './rules';
import type { ActionCost, AmbitionId } from './rules';
import type { GameSession } from './session';
import { addResources, newTreaties, setZoneController, updateTension } from './state';
import { DOOR_SHUT, SUPPORT, closeDoor, isHeartland } from './support';
import { turnsLeft } from './technology';
import { nextLine, treatiesOf } from './treaties';
import { MAJOR_POWERS, forceStrength, standings } from './victory';

// --- The numbers ---

export type CounterId =
  | 'courted' | 'quoted' | 'upstaged' | 'undercut' | 'outbid' | 'inspected' | 'arms' | 'audit' | 'boots' | 'walkout' | 'court' | 'census'
  | 'poach' | 'review' | 'customs' | 'paint' | 'tales' | 'seating';

interface Price extends ActionCost {
  /** Stored tension points with the rival behind the move. */
  tension?: number;
}

interface CounterRow {
  goal: AmbitionId;
  /** False takes the move out of the game. */
  on: boolean;
  /** How often it is drawn beside the others of its goal. */
  weight: number;
  /** The size of the set-back. What it counts is written beside each row. */
  hit: number;
  /** For how many turns, where the set-back ends by itself. */
  turns?: number;
  /** What the two answers cost, in kinds that do not compare. */
  prices: readonly [Price, Price];
}

/** Every countermove: what silence costs, and what the two answers cost. */
export const COUNTERS: Record<CounterId, CounterRow> = {
  /** Treaties that end. */
  courted: { goal: 'diplomatic', on: true, weight: 1, hit: 1, prices: [{ ap: 0, eo: 45 }, { ap: 1, tension: 12 }] },
  quoted: { goal: 'diplomatic', on: true, weight: 1, hit: 1, prices: [{ ap: 0, legitimacy: 7 }, { ap: 0, ip: 25 }] },
  upstaged: { goal: 'diplomatic', on: true, weight: 1, hit: 1, prices: [{ ap: 1, eo: 20 }, { ap: 0, legitimacy: 6 }] },
  /** Economy a turn that one zone earns less, for `turns` turns. */
  undercut: { goal: 'economic', on: true, weight: 1, hit: 14, turns: 3, prices: [{ ap: 0, eo: 45 }, { ap: 1, tension: 15 }] },
  /** Contracts that end: the one that pays best, a venture or a port included. */
  outbid: { goal: 'economic', on: true, weight: 1, hit: 1, prices: [{ ap: 0, ip: 25 }, { ap: 0, legitimacy: 7 }] },
  inspected: { goal: 'economic', on: true, weight: 1, hit: 11, turns: 4, prices: [{ ap: 0, ip: 22 }, { ap: 1, eo: 20 }] },
  /** Strength of the new formation. Every unit has 100 at most. */
  arms: { goal: 'military', on: true, weight: 1, hit: 100, prices: [{ ap: 0, eo: 55 }, { ap: 1, tension: 15 }] },
  /** Strength that every unit of the player loses, in percent. */
  audit: { goal: 'military', on: true, weight: 1, hit: 10, prices: [{ ap: 0, legitimacy: 7 }, { ap: 0, ip: 25 }] },
  boots: { goal: 'military', on: true, weight: 1, hit: 9, prices: [{ ap: 0, eo: 45 }, { ap: 1, ip: 10 }] },
  /** Zones that go their own way. */
  walkout: { goal: 'hegemonic', on: true, weight: 1, hit: 1, prices: [{ ap: 0, eo: 50 }, { ap: 0, legitimacy: 7 }] },
  court: { goal: 'hegemonic', on: true, weight: 1, hit: 1, prices: [{ ap: 0, ip: 28 }, { ap: 1, tension: 15 }] },
  census: { goal: 'hegemonic', on: true, weight: 1, hit: 1, prices: [{ ap: 1, eo: 20 }, { ap: 0, legitimacy: 6 }] },
  /** Turns that research takes longer. */
  poach: { goal: 'scientific', on: true, weight: 1, hit: 1, prices: [{ ap: 0, eo: 45 }, { ap: 0, ip: 22 }] },
  /** Legitimacy, the other half of the goal. */
  review: { goal: 'scientific', on: true, weight: 1, hit: 9, prices: [{ ap: 0, ip: 22 }, { ap: 1, eo: 15 }] },
  customs: { goal: 'scientific', on: true, weight: 1, hit: 1, prices: [{ ap: 1, tension: 12 }, { ap: 0, legitimacy: 5 }] },
  /** Friendships among the great powers that cool to competition. */
  paint: { goal: 'nobel_peace', on: true, weight: 1, hit: 1, prices: [{ ap: 0, legitimacy: 6 }, { ap: 0, eo: 45 }] },
  tales: { goal: 'nobel_peace', on: true, weight: 1, hit: 1, prices: [{ ap: 0, ip: 22 }, { ap: 1, eo: 15 }] },
  seating: { goal: 'nobel_peace', on: true, weight: 1, hit: 1, prices: [{ ap: 1, ip: 10 }, { ap: 0, eo: 45 }] },
};

interface Pace {
  /** Turns from the declaration to the first one at the earliest, and from one to the next. */
  first: number;
  gap: number;
  /** Chance in percent on the first turn on which one may come, and what each turn without one adds. */
  chance: number;
  waiting: number;
  /** Added when the goal has moved forward since the last turn. */
  progress: number;
  /** In one match. */
  most: number;
}

export const COUNTER_PACE: Record<DifficultyId, Pace> = {
  observer: { first: 2, gap: 4, chance: 45, waiting: 25, progress: 10, most: 3 },
  diplomat: { first: 1, gap: 2, chance: 75, waiting: 25, progress: 20, most: 4 },
  commander: { first: 1, gap: 2, chance: 80, waiting: 25, progress: 25, most: 5 },
};

/** An income that is not worth a rival's lunch. */
const LEAST_CUT = 5;

// --- What the match remembers ---

/** A move of a rival against the goal that the player has declared, waiting for an answer. */
export interface Countermove {
  by: FactionId;
  goal: AmbitionId;
  /** The offer in which the player answers. Its kind is 'counter'. */
  offerId: string;
  /** What happens if nobody answers, with its number: "your treaty with Norway ends, and you hold 4 new treaties, not 5". */
  threat: string;
  zoneId?: string;
  target?: FactionId;
  /** What it is about, as it stands inside a sentence: "Norway", "Fram Strait", "your laboratory". */
  about: string;
}

interface CounterMemory {
  raised: number;
  /** The turn of the last one, and which it was. */
  lastTurn?: number;
  last?: CounterId;
  /** How often each kind has come. Missing in matches saved before round 11. */
  told?: Partial<Record<CounterId, number>>;
  /** Reasons that have been given, without the names in them. */
  whys?: string[];
  /** How far the goal was when the last turn ended, 0-100. */
  stood?: number;
  open?: { offerId: string; by: FactionId; goal: AmbitionId; about: string; zoneId?: string; target?: FactionId };
}

type Cut = { oil: number; gas: number; shipping: number };

/** The set-backs, and what an answer saves, as effects of an offer. */
export type CounterEffect =
  | { kind: 'fend'; text: string }
  | { kind: 'lose_treaty'; with: FactionId; name: string }
  | { kind: 'cut_income'; zoneId: string; cut: Cut; turns: number; about: number }
  | { kind: 'lose_stream'; id: string; name: string; perTurn: number; deal: boolean }
  | { kind: 'arm'; by: FactionId; unitType: UnitType; zoneId: string; strength: number }
  /** `amount` is the strength lost in all, as it was on the day of the move: what weighing the answers goes by. */
  | { kind: 'wear'; percent: number; amount: number }
  | { kind: 'walkout'; zoneId: string }
  | { kind: 'delay'; turns: number }
  | { kind: 'smear'; amount: number }
  | { kind: 'estrange'; with: FactionId };

declare module '../types/game' {
  interface GameState {
    /** Missing before the first countermove, and in matches saved before round 9. */
    counters?: CounterMemory;
    /** Income taken from a zone for a while, to be given back. */
    counterCuts?: { zoneId: string; cut: Cut; untilTurn: number }[];
    /** Set-backs in the books and in the laboratory, which only the end of a turn can reach. */
    counterDebts?: ({ kind: 'deal'; id: string } | { kind: 'research' })[];
  }
}

// --- Words ---

const count = (n: number, one: string, many = `${one}s`): string => `${n || 'no'} ${n === 1 ? one : many}`;
const upper = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

/** {who} is the rival, {it} whatever the move is about. With a capital they start a sentence. */
const fill = (text: string, words: { who: string; it: string }): string =>
  text.replace(/\{(\w)(\w+)\}/g, (_, first: string, rest: string) => {
    const word = words[(first.toLowerCase() + rest) as 'who' | 'it'];
    return first === first.toLowerCase() ? word : upper(word);
  });

interface Script {
  title: string;
  texts: readonly string[];
  /** Label, and what came of it. */
  answers: readonly [readonly [string, string], readonly [string, string]];
  silence: string;
}

const WORDS: Record<CounterId, Script> = {
  courted: {
    title: '{Who} courts {it}',
    texts: [
      '{Who} has invited {it} to a summit with a sauna and no agenda. Your treaty was last seen there under a wobbly table.',
      '{Who} has sent {it} eleven identical fruit baskets. The card on each says "You deserve better annexes".',
    ],
    answers: [
      ['Send a bigger basket', 'It took a crane. {It} stays, and never wants to see a pear again.'],
      ['Fly there and be charming', 'You remembered the birthday of the wrong minister, who was deeply moved.'],
    ],
    silence: '{It} writes that it is not you. It is your annexes.',
  },
  quoted: {
    title: '{Who} quotes you on {it}',
    texts: [
      '{Who} has published what you said about {it} when you thought the microphone was off. The microphone has since been promoted.',
      '{Who} has a transcript in which you call {it} "a very useful signature". It has been illustrated and set to music.',
    ],
    answers: [
      ['Apologise in public', 'You regret that anybody heard you. {It} accepts the apology and keeps the recording.'],
      ['Blame the interpreter', 'The interpreter has received a medal and a very long holiday.'],
    ],
    silence: '{It} has returned the treaty with the spelling corrected.',
  },
  upstaged: {
    title: '{Who} upstages you in {it}',
    texts: [
      '{Who} has opened an embassy in {it} with a cinema and a slide. Yours has a flag and a ringing telephone.',
      '{Who} has named a bridge after {it}. The bridge you promised is still a very good font.',
    ],
    answers: [
      ['Open a bigger slide', 'The ambassador went first, and has asked for a helmet.'],
      ['Call it bribery', 'You called it bribery at your own reception, with your mouth full. It worked anyway.'],
    ],
    silence: '{It} has moved your treaty to the cinema, where it is used as a door stop.',
  },
  undercut: {
    title: '{Who} undercuts {it}',
    texts: [
      '{Who} now ships past {it} for free, breakfast included. It loses money on every crate, and hopes to make up for it with more crates.',
      'A second toll booth has opened next to {it}. It charges nothing, gives change, and flies the flag of {who}.',
    ],
    answers: [
      ['Pay the captains more', 'Both of you now pay people to sail. The captains call it Christmas.'],
      ['Inspect every breakfast', 'Four hundred breakfasts are being held as evidence, and are getting cold.'],
    ],
    silence: 'The harbour master has taken up painting. He has time for the large formats.',
  },
  outbid: {
    title: '{Who} wants your {it}',
    texts: [
      '{Who} has read your {it} to the end, exit clause included, which puts it one reader ahead of you.',
      'The people behind your {it} have had lunch with {who}. They came back with a very good coat.',
    ],
    answers: [
      ['Remind them who their friends are', 'You reminded them by name. The coat has been returned.'],
      ['Waive the safety rules', 'Business goes on, in helmets that people bought themselves.'],
    ],
    silence: 'They thanked you for the good years. There were two, and both were forecasts.',
  },
  inspected: {
    title: '{Who} inspects {it}',
    texts: [
      '{Who} has sent forty inspectors to {it}. They have found a fish without papers, and closed the pier until it is identified.',
      'The insurers of {who} now rate {it} as "haunted". The premium has been adjusted for ghosts.',
    ],
    answers: [
      ['Know somebody who knows them', 'You knew a cousin. The fish has been given papers, and a pension.'],
      ['Label every fish', 'It took all night. Four of them are called Steve.'],
    ],
    silence: 'The pier is closed. The inspectors have asked for a second pier.',
  },
  arms: {
    title: '{Who} adds a formation',
    texts: [
      '{Who} has announced a purely symbolic formation. The symbol comes with a gun, a canteen and a band.',
      'A committee of {who} has approved one more formation by accident, while voting on lunch. It stands by both.',
    ],
    answers: [
      ['Buy up the steel first', 'You now own nine thousand tonnes of steel and have nowhere to put it.'],
      ['Publish the satellite pictures', 'They are sharp enough to read the canteen menu. {Who} is offended, mostly by the reviews.'],
    ],
    silence: 'The symbol is on manoeuvres. The band was very good.',
  },
  audit: {
    title: '{Who} reads out your defence budget',
    texts: [
      '{Who} has leaked your defence budget. The money for {it} comes from a line called "miscellaneous, biscuits".',
      '{Who} has put your procurement file on every front page. Everything for {it} was delivered, apart from the parts.',
    ],
    answers: [
      ['Classify the front page', 'The newspaper is now a state secret, and has doubled its circulation.'],
      ['Borrow parts from a friend', 'One of them is from a tumble dryer, and it is the only one that fits.'],
    ],
    silence: 'The crew has been reassigned to explaining.',
  },
  boots: {
    title: '{Who} buys up the winter boots',
    texts: [
      '{Who} has bought every left boot north of the sixtieth parallel. Your army can still march, in circles.',
      '{Who} has cornered the market in long underwear. Your generals call the situation "exposed".',
    ],
    answers: [
      ['Pay the price for boots', 'They are ski boots. The parade has never looked so cautious.'],
      ['Launch a knitting campaign', 'Eleven thousand grandmothers have been mobilised, and will not stand down.'],
    ],
    silence: 'The army has been told that the cold is a mindset. It is not.',
  },
  walkout: {
    title: '{Who} stirs up {it}',
    texts: [
      '{It} writes that the road you promised has arrived as a photograph of a road. {Who} has printed the letter forty thousand times, as a courtesy.',
      '{It} has read your brochure about {it} and would like to live there. {Who} is paying for the loudspeakers.',
    ],
    answers: [
      ['Build the road', 'It is a short road, and leads to the place where you opened it.'],
      ['Sack the governor, loudly', 'He leaves to spend more time with his expenses.'],
    ],
    silence: '{It} has taken down your flag, folded it neatly and sent it back, postage due.',
  },
  court: {
    title: '{Who} takes {it} to court',
    texts: [
      '{Who} has found an old map on which {it} is a coffee stain, and argues that the coffee was its own.',
      '{Who} has asked a court whether {it} is really yours. The court is worryingly interested in the question.',
    ],
    answers: [
      ['Find an older map', 'Yours has a sea serpent on it. The court finds the serpent credible.'],
      ['Detain the lawyers\' yacht', 'The yacht is in your harbour, and the map is at the bottom of it.'],
    ],
    silence: 'The court rules for the coffee. {It} belongs to nobody until somebody asks nicely.',
  },
  census: {
    title: '{Who} holds a census in {it}',
    texts: [
      '{Who} has counted the people of {it} for you. Every one of them turns out to be a cousin of {who}.',
      '{Who} has asked {it} one question: "Would you like a better life, or this?" The second box was very small.',
    ],
    answers: [
      ['Count them again, with cake', 'There were twice as many this time. Nobody refused a second slice.'],
      ['Annul the arithmetic', 'Sums done in {it} are now void. The shops have noticed.'],
    ],
    silence: 'The cousins have voted. The family reunion will be held without you.',
  },
  poach: {
    title: '{Who} hires your scientists',
    texts: [
      '{Who} has offered your scientists double pay and a window. It was the window that did it.',
      '{Who} has put a coffee machine that works outside {it}. Two professors have asked it about its pension plan.',
    ],
    answers: [
      ['Give everybody a raise', 'They accept the raise, and have asked for the window in writing.'],
      ['Speak to them about duty', 'You spoke for ninety minutes. They stayed, because nobody could find the door.'],
    ],
    silence: 'The laboratory is quiet. The kettle has been left in charge.',
  },
  review: {
    title: '{Who} reviews your science',
    texts: [
      '{Who} has read your ice study and found an error on page 212. It is the page number.',
      'A think tank close to {who} is asking whether your ice cores are really ice. It has funding, a podcast and no thermometer.',
    ],
    answers: [
      ['Brief every editor', 'The editors now know everything about ice, and have asked you to stop.'],
      ['Publish all the data', 'Nobody has opened them, and everybody is convinced.'],
    ],
    silence: 'The correction ran on page 31, as a clue in the crossword.',
  },
  customs: {
    title: '{Who} impounds your instruments',
    texts: [
      '{Who} is holding your thermometers at the border. They were found to contain information.',
      '{Who} has classed your ice cores as frozen food. They may enter once they have been thawed.',
    ],
    answers: [
      ['Impound something of theirs', 'You took a ceremonial samovar, a trade delegate or a cheese. All three were handed back.'],
      ['Sign the 90-page form', 'You have declared your ice as "soup, unfinished". It is through.'],
    ],
    silence: 'The thermometers are still in customs. It is said to be cold there, but nobody can prove it.',
  },
  paint: {
    title: '{Who} finds a scratch',
    texts: [
      'A patrol boat of {who} and one of yours have met in the fog and exchanged paint, and then lawyers.',
      'Your weather balloon has come down in a garden party of {who}, during the anthem. It is still beeping, slightly off key.',
    ],
    answers: [
      ['Say sorry first', 'You said sorry, then {who} said sorry, and nobody has been able to stop since.'],
      ['Pay for the damage', 'The bill listed the damage, the emotional damage and lunch. You paid for all three.'],
    ],
    silence: '{Who} has unscrewed the word "friend" from the door, and kept the screws.',
  },
  tales: {
    title: '{Who} tells tales to {it}',
    texts: [
      '{Who} has told {it} what you really think of its peace plan. Nothing had to be made up.',
      '{Who} has shown {it} a folder called "Our dear friends, part 4: weaknesses". The folder is yours. So is the smiley.',
    ],
    answers: [
      ['Have mutual friends explain', 'They explained six different things. {It} chose the nicest.'],
      ['Fly over with the whole folder', '{It} enjoyed part 4, and would like to read part 5, about {who}.'],
    ],
    silence: '{It} has asked for time, for space, and for its umbrella back.',
  },
  seating: {
    title: '{Who} leaks the seating plan to {it}',
    texts: [
      'At your peace dinner {it} was to sit behind a pillar. {Who} has published the plan, and a portrait of the pillar.',
      '{Who} has shown {it} your list of "essential guests". It is a short list, and {it} is under "maybe".',
    ],
    answers: [
      ['Move the pillar', 'The dinner is now in the garden. {It} has the best seat, next to the heater.'],
      ['Buy a rounder table', 'It is so round that nobody can find the head, or the salt.'],
    ],
    silence: '{It} sends regrets, a cold, and the same cold again next week.',
  },
};

/** A kind that comes back after all the others: the same two answers in other words, by what they ask for. Two at most in a match. */
const ENCORES: Record<'tension' | 'legitimacy' | 'ip' | 'eo', readonly (readonly [string, string])[]> = {
  tension: [['Lose your temper, in writing', 'The letter came back with the adverbs underlined. It did its work.'], ['Slam a door', 'It was a revolving door. The point was made four times.']],
  legitimacy: [['Deny it with a straight face', 'It held for most of the press conference.'], ['Blame your predecessor', 'He was you. The press is still working it out.']],
  ip: [['Call in an old favour', 'They remember the favour differently, and did it anyway.'], ['Hint at a long memory', 'Nobody knows what you remember. Neither do you.']],
  eo: [['Throw money at it again', 'It was a good throw. The accountants applauded with one hand.'], ['Open the emergency envelope', 'It held money, and a note saying not to.']],
};
const ENCORE_SILENCE = ['It worked the first time as well.', 'Tradition is what happens when nobody answers.'] as const;

const encoreOf = (price: Price, nth: number): readonly [string, string] =>
  ENCORES[price.tension ? 'tension' : price.legitimacy ? 'legitimacy' : price.ip ? 'ip' : 'eo'][nth % 2];

/** What an answer saves. */
const SAVES: Record<AmbitionId, string> = {
  diplomatic: '{it} keeps its treaty with you', economic: '{it} keeps paying you', military: 'the balance of forces stays as it is',
  hegemonic: '{it} stays yours', scientific: '{it} stays as it is', nobel_peace: '{it} stays a friend',
};

// --- The effects ---

const zonesOf = (state: GameState): number => Object.values(state.zones).filter(z => z.controller === state.playerFaction).length;

const friendsOf = (state: GameState): FactionId[] =>
  MAJOR_POWERS.filter(f => f !== state.playerFaction && relationOf(state, state.playerFaction, f)?.tensionLevel === 'cooperation');

/** What is left of a unit. Nobody is lost over a budget. */
const worn = (strength: number, percent: number): number => Math.max(1, Math.round(strength * (1 - percent / 100)));

const ownUnits = (state: GameState) => state.militaryUnits.filter(u => u.owner === state.playerFaction && isAlive(u));

const lossOf = (state: GameState, percent: number): number => ownUnits(state).reduce((sum, u) => sum + u.strength - worn(u.strength, percent), 0);

/** The strongest rival in percent of the player, after a change. */
const shareAfter = (state: GameState, who?: FactionId, theirs = 0, own = 0): number => {
  const me = state.playerFaction;
  const top = Math.max(...MAJOR_POWERS.filter(f => f !== me).map(f => forceStrength(state, f) + (f === who ? theirs : 0)));
  return Math.round((100 * top) / Math.max(1, forceStrength(state, me) - own));
};

/** What it does to the number that the goal is measured by. Read before it happens. */
export const describeCounter = (state: GameState, effect: CounterEffect): string => {
  const me = state.playerFaction;
  switch (effect.kind) {
    case 'fend': return effect.text;
    case 'lose_treaty': {
      const now = newTreaties(state, me);
      return `your ${effect.name} with ${nameInText(state, effect.with)} ends, and you hold ${count(Math.max(0, now - 1), 'new treaty', 'new treaties')}, not ${now}`;
    }
    case 'cut_income': return `${state.zones[effect.zoneId].name} earns you about ${effect.about} economy a turn less for ${effect.turns} turns`;
    case 'lose_stream': return `you lose your ${effect.name}, and with it ${effect.perTurn} economy a turn`;
    case 'arm': return `${nameInText(state, effect.by)} gets a new ${UNIT_SPECS[effect.unitType].name}, and your strongest rival has ${shareAfter(state, effect.by, effect.strength)}% of your forces, not ${shareAfter(state)}%`;
    case 'wear': {
      const lost = shareAfter(state, undefined, 0, lossOf(state, effect.percent));
      return `every unit of yours loses ${effect.percent}% strength, and your strongest rival has ${lost}% of your forces, not ${shareAfter(state)}%`;
    }
    case 'walkout': return `${state.zones[effect.zoneId].name} leaves you for ${DOOR_SHUT} turns or more, and you hold ${count(zonesOf(state) - 1, 'zone')}, not ${zonesOf(state)}`;
    case 'delay': return `the research under way, or else your next project, takes ${count(effect.turns, 'turn')} longer`;
    case 'smear': {
      const now = Math.floor(state.factions[me].resources.legitimacy);
      return `your legitimacy falls from ${now} to ${Math.max(1, now - effect.amount)}, and the goal needs ${needOf(state, me).scientificLegitimacy}`;
    }
    case 'estrange': {
      const friends = friendsOf(state).length;
      return `relations with ${nameInText(state, effect.with)} cool to competition, and you have ${friends - 1 || 'no'} ${friends === 2 ? 'friend' : 'friends'} among the great powers, not ${friends}`;
    }
  }
};

/** Why it can no longer happen, or null while it can. */
export const counterProblem = (state: GameState, effect: CounterEffect): string | null => {
  const me = state.playerFaction;
  const holds = (zoneId: string): boolean => state.zones[zoneId].controller === me;
  const can = effect.kind === 'lose_treaty' ? relationOf(state, me, effect.with)?.treaties.includes(effect.name)
    : effect.kind === 'cut_income' ? holds(effect.zoneId)
      : effect.kind === 'walkout' ? holds(effect.zoneId) && zonesOf(state) > 1
        : effect.kind === 'lose_stream' ? effect.deal || state.projects?.some(p => p.id === effect.id)
          : effect.kind === 'estrange' ? friendsOf(state).includes(effect.with) : true;
  return can ? null : 'There is nothing left there to spoil. Events were quicker.';
};

/** Mutates. Says what came of it, in the words of the threat. */
export const applyCounter = (state: GameState, effect: CounterEffect): string => {
  const me = state.playerFaction;
  const text = describeCounter(state, effect);
  switch (effect.kind) {
    case 'lose_treaty': {
      const relation = relationOf(state, me, effect.with)!;
      relation.treaties = relation.treaties.filter(name => name !== effect.name);
      state.treatyTerms = state.treatyTerms?.filter(t => t.name !== effect.name || !t.between.includes(me) || !t.between.includes(effect.with));
      break;
    }
    case 'cut_income': {
      const { resources } = state.zones[effect.zoneId];
      (Object.keys(effect.cut) as (keyof Cut)[]).forEach(key => { resources[key] -= effect.cut[key]; });
      (state.counterCuts ??= []).push({ zoneId: effect.zoneId, cut: effect.cut, untilTurn: state.turn + effect.turns });
      break;
    }
    case 'lose_stream':
      if (effect.deal) (state.counterDebts ??= []).push({ kind: 'deal', id: effect.id });
      else state.projects = (state.projects ?? []).filter(p => p.id !== effect.id);
      break;
    case 'arm': {
      const id = nextId(state, `${effect.by}_symbolic`);
      state.militaryUnits.push({
        id, type: effect.unitType, owner: effect.by, location: effect.zoneId,
        strength: effect.strength, experience: 10, morale: 70, status: 'deployed', stealthed: effect.unitType === 'submarine',
      });
      const { name } = UNIT_SPECS[effect.unitType];
      emit(state, {
        kind: 'build', actor: effect.by, zoneId: effect.zoneId, title: `${upper(nameInText(state, effect.by))} parades a new ${name}`,
        text: `${name} in ${state.zones[effect.zoneId].name}, for symbolic purposes.`, data: { unitId: id, unitType: effect.unitType },
      });
      break;
    }
    case 'wear':
      ownUnits(state).forEach(u => setStrength(u, worn(u.strength, effect.percent)));
      break;
    case 'walkout':
      state.zones[effect.zoneId].militaryPresence[me] = 0;
      setZoneController(state, effect.zoneId, null);
      closeDoor(state, me, effect.zoneId);
      break;
    case 'delay':
      for (let i = 0; i < effect.turns; i++) (state.counterDebts ??= []).push({ kind: 'research' });
      break;
    case 'smear': {
      const { legitimacy } = state.factions[me].resources;
      addResources(state, me, { legitimacy: -Math.max(0, Math.min(effect.amount, legitimacy - 1)) });
      break;
    }
    case 'estrange':
      updateTension(state, me, effect.with, 100 - relationOf(state, me, effect.with)!.tensionValue);
      break;
    case 'fend': break;
  }
  return text;
};

// --- What a rival can do ---

/** One move as it fits this match: what it is about, and the set-back. */
interface Draft {
  about: string;
  zoneId?: string;
  target?: FactionId;
  /** Only this rival can make it. */
  by?: FactionId;
  hit: CounterEffect;
}

/** A paper that counts, with somebody who has a foreign ministry. The one that would last longest is worth stealing most. */
const paperDraft = (state: GameState, by: FactionId): Draft | null => {
  const papers = treatiesOf(state, state.playerFaction)
    .filter(t => t.signedInMatch && !t.suspended && !t.notice && t.partner !== 'indigenous' && t.partner !== by && t.turnsLeft !== 1);
  if (papers.length === 0) return null;
  const { partner, name } = pick(state, papers);
  return { about: nameInText(state, partner), target: partner, hit: { kind: 'lose_treaty', with: partner, name } };
};

/** A zone that may leave: no homeland, never the last one, and none that a vote is about to decide anyway. */
const looseZones = (state: GameState): string[] => {
  const me = state.playerFaction;
  const mine = Object.values(state.zones).filter(z => z.controller === me);
  if (mine.length < 2) return [];
  // The weakest garrison first, and what the player began with last.
  return mine.filter(z => !isHeartland(z.id, me) && !(state.campaigns ?? []).some(c => c.zoneId === z.id && c.support >= SUPPORT.gain))
    .sort((a, b) => Number(ZONES[a.id].controller === me) - Number(ZONES[b.id].controller === me)
      || (a.militaryPresence[me] ?? 0) - (b.militaryPresence[me] ?? 0) || a.id.localeCompare(b.id)).slice(0, 3).map(z => z.id);
};

const zoneDraft = (state: GameState, ids: string[], hitOf: (zoneId: string) => CounterEffect): Draft | null => {
  if (ids.length === 0) return null;
  const zoneId = pick(state, ids);
  return { about: state.zones[zoneId].name, zoneId, hit: hitOf(zoneId) };
};

/** What the richest zone would earn less, close to the size asked for. */
const cutDraft = ({ game, economy }: GameSession, size: number, turns: number): Draft | null => {
  const me = game.playerFaction;
  const earns = (zone: GameState['zones'][string]): number => zoneIncome({ ...game, zones: { z: zone } }, economy.marketPrices, me);
  const [best] = Object.values(game.zones).filter(z => z.controller === me).map(zone => ({ zone, now: earns(zone) })).sort((a, b) => b.now - a.now);
  if (!best) return null;
  const share = Math.min(1, size / Math.max(1, best.now));
  const { oil, gas, shipping } = best.zone.resources;
  const cut: Cut = { oil: Math.round(oil * share), gas: Math.round(gas * share), shipping: Math.round(shipping * share) };
  const after = { ...best.zone, resources: { ...best.zone.resources, oil: oil - cut.oil, gas: gas - cut.gas, shipping: shipping - cut.shipping } };
  const about = Math.round(best.now - earns(after));
  return about < LEAST_CUT ? null : { about: best.zone.name, zoneId: best.zone.id, hit: { kind: 'cut_income', zoneId: best.zone.id, cut, turns, about } };
};

/** The contract that pays best. Those with the rival itself, and those that end by themselves, are left alone. */
const streamDraft = ({ game, economy }: GameSession, by: FactionId): Draft | null => {
  const me = game.playerFaction;
  const deals = economy.tradeDeals.filter(d => d.isActive && d.factions.includes(me) && !d.factions.includes(by) && (d.turnsRemaining < 0 || d.turnsRemaining > 2)).map(d => ({
    id: d.id, name: `${d.name.split(' with ')[0]} with ${nameInText(game, d.factions.find(f => f !== me)!)}`, deal: true,
    perTurn: Math.round((d.factions[0] === me ? d.effects.faction1Gains : d.effects.faction2Gains).economicOutput ?? 0),
  }));
  const works = (game.projects ?? []).filter(p => p.owner === me && p.kind !== 'icebreaker' && p.partner !== by && p.turnsLeft > 2)
    .map(p => ({ id: p.id, name: p.name.replace(/^the /i, '').replace(/^./, first => first.toLowerCase()), deal: false, perTurn: p.kind === 'venture' ? VENTURE.perTurn : PORT.perTurn }));
  const [best] = [...deals, ...works].filter(s => s.perTurn >= LEAST_CUT).sort((a, b) => b.perTurn - a.perTurn);
  return best ? { about: best.name, hit: { kind: 'lose_stream', ...best } } : null;
};

const armDraft = (state: GameState, strength: number): Draft | null => {
  const [by] = MAJOR_POWERS.filter(f => f !== state.playerFaction).sort((a, b) => forceStrength(state, b) - forceStrength(state, a));
  const units = state.militaryUnits.filter(u => u.owner === by && isAlive(u));
  if (units.length === 0) return null;
  const { type, location } = pick(state, units);
  return { about: 'its new formation', by, hit: { kind: 'arm', by, unitType: type as UnitType, zoneId: location, strength } };
};

const friendDraft = (state: GameState, by: FactionId, theirOwn: boolean): Draft | null => {
  const friends = friendsOf(state).filter(f => theirOwn || f !== by);
  if (friends.length === 0) return null;
  const target = pick(state, friends);
  return { about: nameInText(state, target), target, by: theirOwn ? target : by, hit: { kind: 'estrange', with: target } };
};

const draftOf = (session: GameSession, id: CounterId, by: FactionId): Draft | null => {
  const { game, tech } = session;
  const { hit, turns = 3 } = COUNTERS[id];
  switch (id) {
    case 'courted': case 'quoted': case 'upstaged': return paperDraft(game, by);
    case 'undercut': case 'inspected': return cutDraft(session, hit, turns);
    case 'outbid': return streamDraft(session, by);
    case 'arms': return armDraft(game, hit);
    case 'audit': case 'boots': return ownUnits(game).length > 0 ? { about: 'your army', hit: { kind: 'wear', percent: hit, amount: lossOf(game, hit) } } : null;
    case 'walkout': case 'court': case 'census': return zoneDraft(game, looseZones(game), zoneId => ({ kind: 'walkout', zoneId }));
    // What is ready tonight cannot be made late any more. An idle laboratory begins its next project with an empty chair.
    case 'poach': case 'customs': return tech.currentResearch && turnsLeft(tech) < 2 ? null : { about: 'your laboratory', hit: { kind: 'delay', turns: hit } };
    case 'review': return game.factions[game.playerFaction].resources.legitimacy > hit * 2 ? { about: 'your ice', hit: { kind: 'smear', amount: hit } } : null;
    case 'paint': return friendDraft(game, by, true);
    case 'tales': case 'seating': return friendDraft(game, by, false);
  }
};

// --- Who, and why ---

/** The great powers with a reason, each with how good it is. */
const suspects = (state: GameState, goal: AmbitionId): { by: FactionId; weight: number; why: string[] }[] => {
  const me = state.playerFaction;
  const table = standings(state);
  const own = table.find(row => row.faction === me)!.points;
  return MAJOR_POWERS.filter(f => f !== me).map(by => {
    const { tensionLevel, tensionValue } = relationOf(state, me, by)!;
    const points = table.find(row => row.faction === by)!.points;
    const tension = tensionPercent(tensionLevel, tensionValue);
    const heat = tensionScore(state, me, by) / 100;
    const who = upper(nameInText(state, by));
    const reasons = [
      { weight: ambitionOf(state, by)?.id === goal ? 2.5 : 0, lines: [`${who} wants the very same goal, and there is only one of it.`] },
      { weight: table[0].faction === by ? 2 : 0, lines: [`${who} leads with ${points} points and has got used to the view.`] },
      { weight: heat >= 1.5 ? heat : 0, lines: [
        `${who} does not like you: tension stands at ${tension} of 100, and it keeps the score itself.`,
        `Tension stands at ${tension} of 100. ${who} has called the timing a coincidence, in advance.`,
      ] },
      { weight: 0.6, lines: [points < own ? `${who} is ${count(own - points, 'point')} behind you, and has decided whose fault that is.`
        : `${who} has ${points} points to your ${own}, and would like to keep it that way.`] },
    ].sort((a, b) => b.weight - a.weight);
    return { by, weight: reasons.reduce((sum, r) => sum + r.weight, 0), why: reasons.filter(r => r.weight > 0).flatMap(r => r.lines) };
  });
};

/** The rows in a random order, the heavier ones first more often. */
const shuffled = <T extends { weight: number }>(state: GameState, rows: T[]): T[] =>
  rows.map(row => ({ row, order: random(state) ** (1 / row.weight) })).sort((a, b) => b.order - a.order).map(({ row }) => row);

/** What the button asks for. Tension is not paid but felt. */
const costOf = ({ ap, ip, eo, legitimacy }: Price): ActionCost => ({ ap, ...(ip ? { ip } : {}), ...(eo ? { eo } : {}), ...(legitimacy ? { legitimacy } : {}) });

const raise = (session: GameSession, goal: AmbitionId): void => {
  const { game } = session;
  const next = game.turn + 1;
  const { last, told = last ? { [last]: 1 } : {}, whys = [] } = game.counters ?? {};
  const all = (Object.keys(COUNTERS) as CounterId[]).filter(id => COUNTERS[id].on && COUNTERS[id].goal === goal);
  // None comes back before the others have had their turn.
  const least = Math.min(...all.map(id => told[id] ?? 0));
  const ids = all.filter(id => (told[id] ?? 0) === least && (id !== last || all.length === 1)).map(id => ({ id, weight: COUNTERS[id].weight }));
  const encores = Object.values(told).reduce((sum, n) => sum + n - 1, 0);
  const rivals = shuffled(game, suspects(game, goal));
  for (const { id } of shuffled(game, ids)) {
    const { prices } = COUNTERS[id];
    // A question with one answer is a bill.
    if (!prices.every(price => canPay(game, game.playerFaction, { ...costOf(price), ap: 0 }).ok)) continue;
    for (const rival of rivals) {
      const draft = draftOf(session, id, rival.by);
      if (!draft) continue;
      const { by, why } = draft.by ? rivals.find(r => r.by === draft.by)! : rival;
      const { title, texts, ...script } = WORDS[id];
      const again = !!told[id];
      const answers = again ? prices.map(price => encoreOf(price, encores)) : script.answers;
      const silence = again ? ENCORE_SILENCE[encores % 2] : script.silence;
      // A reason is given once. After that the rival has none left, and does it anyway.
      const reason = why.map(line => ({ line, key: line.replace(/\d+|^.+?(?= (?:is|has|wants|leads|does)\b)/g, '') })).find(({ key }) => !whys.includes(key));
      const say = (text: string): string => fill(text, { who: nameInText(game, by), it: draft.about });
      const offer = addOffer(game, {
        kind: 'counter', templateId: `counter_${id}`, partner: by, turns: 1, quiet: true, ...(draft.zoneId ? { zoneId: draft.zoneId } : {}),
        title: `${say(title)}${again ? ', again' : ''}`, text: [say(nextLine(game, `counter ${id}`, texts)), reason?.line].filter(Boolean).join(' '),
        options: answers.map(([label, outcome], i) => {
          const { tension } = prices[i];
          return {
            id: i ? 'second' : 'first', label: say(label), cost: costOf(prices[i]),
            effects: [{ kind: 'fend', text: say(SAVES[goal]) }, ...(tension ? [{ kind: 'tension', with: by, change: tension } as const] : [])],
            end: { id: 'answered', title: `${upper(nameInText(game, by))} gets nowhere`, text: say(outcome) },
          };
        }),
        silence: { text: say(silence), effects: [draft.hit], end: { id: 'ignored', title: `${upper(nameInText(game, by))} gets its way`, text: say(silence) } },
      });
      game.counters = {
        stood: game.counters?.stood, raised: (game.counters?.raised ?? 0) + 1, lastTurn: next, last: id,
        told: { ...told, [id]: (told[id] ?? 0) + 1 }, whys: [...whys, ...(reason ? [reason.key] : [])],
        open: { offerId: offer.id, by, goal, about: id === 'outbid' ? `your ${draft.about}` : id === 'paint' ? 'the damage' : draft.about, ...(draft.zoneId ? { zoneId: draft.zoneId } : {}), ...(draft.target ? { target: draft.target } : {}) },
      };
      emit(game, {
        kind: 'world', actor: by, target: game.playerFaction, importance: 2, ...(draft.zoneId ? { zoneId: draft.zoneId } : {}),
        title: offer.title, text: `${offer.text} Without an answer in the coming turn ${counterOf(game)!.threat}.`,
        data: { eventId: 'counter_raised' },
      });
      return;
    }
  }
};

// --- The turn ---

/** The one that waits for an answer, or null. Pure. */
export const counterOf = (state: GameState): Countermove | null => {
  const open = state.counters?.open;
  const offer = open && openOffers(state).find(o => o.id === open.offerId);
  const hit = offer?.silence?.effects[0];
  return open && hit ? { ...open, threat: describeCounter(state, hit as CounterEffect) } : null;
};

/** Gives back what was only taken for a while, and carries into the books and the laboratory what the answers could not reach. */
const settleDebts = ({ game, economy, tech }: GameSession): void => {
  const over = (game.counterCuts ?? []).filter(c => c.untilTurn <= game.turn);
  over.forEach(({ zoneId, cut }) => (Object.keys(cut) as (keyof Cut)[]).forEach(key => { game.zones[zoneId].resources[key] += cut[key]; }));
  if (over.length) game.counterCuts = game.counterCuts!.filter(c => !over.includes(c));
  // Research that has been stopped comes to no harm. The next project starts with an empty chair instead.
  game.counterDebts = (game.counterDebts ?? []).filter(debt => {
    if (debt.kind === 'deal') {
      const deal = economy.tradeDeals.find(d => d.id === debt.id);
      if (deal) deal.isActive = false;
      return false;
    }
    if (!tech.currentResearch) return true;
    tech.researchProgress--;
    return false;
  });
  if (game.counterDebts.length === 0) delete game.counterDebts;
};

/** Called by resolveTurn after stepStories, only while the match goes on. */
export const stepCountermoves = (session: GameSession): void => {
  const { game } = session;
  settleDebts(session);
  const me = game.playerFaction;
  const said = ambitionOf(game, me);
  if (!said) return;
  const memory = game.counters;
  const pace = COUNTER_PACE[difficultyOf(game)];
  const progress = ambitionProgress(session, me)?.progress ?? 0;
  const forward = progress > (memory?.stood ?? 100);
  const next = game.turn + 1;
  const waited = memory?.lastTurn ? next - memory.lastTurn - pace.gap : next - said.declaredTurn - pace.first;
  // Written down first, so that a quiet turn still knows tomorrow how far the goal had come.
  const raised = memory?.raised ?? 0;
  game.counters = { raised, stood: progress, ...(memory?.last ? { lastTurn: memory.lastTurn, last: memory.last, told: memory.told, whys: memory.whys } : {}) };
  if (waited < 0 || next >= RULES.maxTurns || raised >= pace.most) return;
  if (!chance(game, pace.chance + waited * pace.waiting + (forward ? pace.progress : 0))) return;
  if (openOffers(game).some(o => o.kind === 'ultimatum' && o.expiresTurn > game.turn)) return;
  // Nobody sabotages a goal that is out of reach already. By then the screen names another one.
  if (!ambitionProgress({ ...session, game: { ...game, turn: next } }, me)?.reachable) return;
  // On the evening of the win nothing would come of it any more, and under the clock of a rival there is enough to do.
  if (clockOf(game, me)?.left === 1 || finishLines({ ...session, game: { ...game, turn: next } }).some(l => !l.mine)) return;
  raise(session, said.id);
};
