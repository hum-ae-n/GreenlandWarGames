// Stories in chapters that remember what the player chose, and treaty proposals that wait for the player's answer.
// Everything here reaches the player as an offer. Interfaces: docs/v3/CONTRACTS.md, section 7.
import type { FactionId, GameState } from '../types/game';
import { ACTS, ACT_STARTS, actOf, nameInText, pactParts } from './acts';
import { checkPolicy, nextTreaty } from './actions';
import { startYearOf, yearOf } from './calendar';
import { joinList, relationOf, shortName, tensionScore } from './commands/effects';
import { announceEnd, effectProblem } from './commands/offerEffects';
import type { OfferEffect } from './commands/offerEffects';
import { gain, rival, tension } from './commands/offerTemplates';
import { emit } from './events';
import { startCooldown } from './history';
import { SILENT, addOffer, openOffers, withdrawOffer } from './opportunities';
import type { StoryEnd, StoryMemory } from './opportunities';
import { treatyOdds } from './reputation';
import { random } from './rng';
import { RULES, markUsed, onceKey, pay } from './rules';
import type { ActionCost } from './rules';

// --- What a chapter is made of ---

interface Answer {
  id: string;
  label: string;
  /** One action point if missing. */
  ap?: number;
  cost?: Omit<ActionCost, 'ap'>;
  effects: OfferEffect[];
  /** One of the ends of the story. Only in its last chapter. */
  end?: string;
}

interface Chapter {
  title: string;
  /** From the second chapter on it begins with the answer to the one before. */
  text: string;
  zoneId?: string;
  partner?: FactionId;
  answers: Answer[];
  silence: { text: string; effects: OfferEffect[]; end?: string };
}

/** What a chapter knows: the answers so far, and the other power in the story. */
interface Past {
  told: string[];
  partner: FactionId;
}

export interface Story {
  id: string;
  /** Shown on the card, e.g. "Greenland". */
  name: string;
  chapters: ((state: GameState, past: Past) => Chapter)[];
  ends: Record<string, { title: string; text: string }>;
}

const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

/** The text for the answer given in the last chapter. */
const after = ({ told }: Past, words: Record<string, string>): string => words[told[told.length - 1]] ?? words[SILENT];

const income = (state: GameState, name: string, turns: number): OfferEffect =>
  ({ kind: 'income', name, turns: Math.max(1, Math.min(turns, RULES.maxTurns - state.turn)) });

const kindness = (decision: 'environmental_protection' | 'indigenous_support', text: string): OfferEffect =>
  ({ kind: 'standing', decision, scale: 0.5, text });

// --- Greenland ---

const GREENLAND = ['greenland_south', 'greenland_north', 'greenland_east'] as const;
const COMPACT = 'Nuuk Compact';

/** What the player can sign with Greenland, or the next best thing while relations are too bad for paper. */
const compact = (state: GameState): OfferEffect => {
  const paper: OfferEffect = { kind: 'treaty', with: 'denmark', name: COMPACT };
  return effectProblem(state, paper) === null ? paper : tension('denmark', -36);
};

/** Greenland's zones that the player holds and could give back without losing everything. */
const occupied = (state: GameState): string[] => {
  const zoneIds = GREENLAND.filter(id => state.zones[id].controller === state.playerFaction);
  return zoneIds.length > 0 && effectProblem(state, { kind: 'withdraw', zoneIds }) === null ? zoneIds : [];
};

const soldiers = (state: GameState): string => {
  const holders = [...new Set(GREENLAND.map(id => state.zones[id].controller))]
    .filter((f): f is FactionId => f !== null && f !== 'denmark');
  if (holders.length === 0) return '';
  return holders.includes(state.playerFaction) ? ' Your soldiers are still standing outside the polling station.'
    : ` Soldiers from ${joinList(holders.map(f => nameInText(state, f)))} are watching.`;
};

const greenland: Story = {
  id: 'greenland', name: 'Greenland',
  chapters: [
    () => ({
      title: 'A visitor from Nuuk',
      text: 'Aviaja teaches history in Nuuk and sits in Greenland\'s parliament. She asks you one thing: will you accept what her people choose, whatever it is?',
      zoneId: 'greenland_south', partner: 'denmark',
      answers: [
        { id: 'promise', label: 'Give her your word', cost: { ip: 15 }, effects: [tension('denmark', -12), gain({ legitimacy: 3 })] },
        { id: 'trade', label: 'Talk about business first', cost: { eo: 20 }, effects: [gain({ influencePoints: 18 }), tension('denmark', -6)] },
        { id: 'dodge', label: 'Say that it is complicated', ap: 0, effects: [gain({ legitimacy: -1 })] },
      ],
      silence: { text: 'Aviaja waited in your lobby for two days, then flew home. She kept the visitor badge.', effects: [tension('denmark', 6)] },
    }),
    (state, past) => ({
      title: 'Aviaja comes back with a draft',
      text: `${after(past, {
        promise: 'You gave Aviaja your word, so she shows you the draft of a constitution before anyone else sees it.',
        trade: 'You talked business first, so Aviaja has brought a list of mines and harbours with a constitution stapled to it.',
        dodge: 'You told Aviaja that it was complicated. She has written it down in eleven simple pages.',
        [SILENT]: 'You left Aviaja sitting in your lobby. She has posted the draft of a constitution to everyone else, and now to you.',
      })} It says that the towns decide who may dig, and where.`,
      zoneId: 'greenland_south', partner: 'denmark',
      answers: [
        { id: 'towns', label: 'Agree that the towns decide', cost: { ip: 20 },
          effects: [tension('denmark', -15), gain({ legitimacy: 3 }), kindness('indigenous_support', 'a better name on human rights')] },
        { id: 'share', label: 'Offer the towns half of a mine', cost: { eo: 30 },
          effects: [income(state, 'Shared mine in South Greenland', 7), tension('denmark', -6)] },
        { id: 'warn', label: 'Remind her who guards the sea', cost: { legitimacy: 3 },
          effects: [gain({ militaryReadiness: 6, influencePoints: 14 }), tension('denmark', 12)] },
      ],
      silence: { text: 'The towns voted on the draft without you. It passed, eleven pages to none.', effects: [tension('denmark', 6)] },
    }),
    (state, past) => {
      const has = (answer: string): boolean => past.told.includes(answer);
      const home = occupied(state);
      // Every promise kept makes recognition cheaper, and every fair deal makes the partnership richer.
      const word = 45 - (has('promise') ? 10 : 0) - (has('towns') ? 15 : 0);
      const trade = 40 + (has('trade') ? 12 : 0) + (has('share') ? 18 : 0);
      return {
        title: 'Greenland votes',
        text: `${after(past, {
          towns: 'You agreed that the towns decide, and today they do.',
          share: 'The towns own half of the mine you offered them, and today they vote on the other half of everything.',
          warn: 'You reminded Aviaja who guards the sea. She has put your words on a poster, and today people vote.',
          [SILENT]: 'You never answered the draft, so nobody has asked you about today\'s vote.',
        })} The queue goes twice around the school. Independence is ahead.${soldiers(state)} What do you do tomorrow?`,
        zoneId: 'greenland_south', partner: 'denmark',
        answers: [
          { id: 'recognise', label: home.length > 0 ? 'Go home and recognise the new state' : 'Recognise the new state at once', cost: { ip: word }, end: 'state',
            effects: [...(home.length > 0 ? [{ kind: 'withdraw', zoneIds: home } as OfferEffect] : []), compact(state), gain({ legitimacy: home.length > 0 ? 12 : 8 })] },
          { id: 'partner', label: 'Offer a partnership of equals', cost: { ip: 15 }, end: 'partners',
            effects: [gain({ economicOutput: trade, icebreakerCapacity: 2 }), tension('denmark', -12)] },
          { id: 'reject', label: 'Say that the vote settles nothing', ap: 0, cost: { legitimacy: 5 }, end: 'closed',
            effects: [gain({ militaryReadiness: 10, influencePoints: 25 }), tension('denmark', 30)] },
        ],
        silence: { text: 'The count was finished by midnight. Forty countries sent flowers. You were not one of them.', effects: [gain({ legitimacy: -3 }), tension('denmark', 6)], end: 'alone' },
      };
    },
  ],
  ends: {
    state: { title: 'Greenland becomes a state', text: 'Your ambassador is the first to look for a flat in Nuuk. It is small, it costs a fortune, and the neighbours bring cake.' },
    partners: { title: 'Greenland signs as an equal', text: 'Greenland will be independent, and you will be its customer. Aviaja reads every page of the contract and sends back nine.' },
    closed: { title: 'Greenland closes its door to you', text: 'Greenland will be independent anyway. Aviaja teaches your statement to her history class, under the letter M, for mistakes.' },
    alone: { title: 'Greenland goes its own way', text: 'Greenland will be independent, and it managed without you. Your letter of congratulations came back for want of a stamp.' },
  },
};

// --- Shorter stories ---

const crew: Story = {
  id: 'crew', name: 'The silent station',
  chapters: [
    (state, { partner }) => ({
      title: 'A station stops answering',
      text: 'Eleven people are spending the winter at an ice station in High Arctic West. Their radio went quiet on Tuesday, and a storm is coming.',
      zoneId: 'high_arctic_west', partner,
      answers: [
        { id: 'fly', label: 'Send a plane into the storm', cost: { eo: 25 }, effects: [gain({ legitimacy: 4 })] },
        { id: 'ask', label: `Ask ${nameInText(state, partner)} to go`, cost: { ip: 10 }, effects: [tension(partner, -18)] },
        { id: 'wait', label: 'Wait for better weather', ap: 0, effects: [gain({ legitimacy: -1 })] },
      ],
      silence: { text: 'Nobody came. The crew walked for six days and all of them made it, minus two toes.', effects: [gain({ influencePoints: -5 })] },
    }),
    (state, past) => {
      const { partner, told } = past;
      const helped = told[0] === 'fly' || told[0] === 'ask';
      return {
        title: 'The station doctor has something for you',
        text: after(past, {
          fly: 'You sent a plane into the storm, and all eleven are home. Ines, their doctor, saved forty years of ice data in a lunch box and gives it to you.',
          ask: `You asked ${nameInText(state, partner)} to fetch the crew, and it did. Ines, their doctor, still sends you a copy of forty years of ice data.`,
          wait: 'You waited for better weather, and the crew walked home. Ines, their doctor, has kept a diary. You are in it a lot.',
          [SILENT]: 'You never answered the call from the ice station. Ines, its doctor, is on television tonight, with a map and a pointer.',
        }),
        zoneId: 'high_arctic_west', partner,
        answers: helped ? [
          { id: 'share', label: 'Give the data to everyone', cost: { ip: 10 }, end: 'shared', effects: [gain({ legitimacy: 5 }), tension(partner, -9)] },
          { id: 'keep', label: 'Show it to the navy first', cost: { eo: 15 }, end: 'kept', effects: [gain({ icebreakerCapacity: 2, militaryReadiness: 6 }), tension(partner, 6)] },
        ] : [
          { id: 'rebuild', label: 'Apologise with a new station', cost: { eo: 35 }, end: 'rebuilt', effects: [gain({ legitimacy: 7 })] },
          { id: 'blame', label: 'Blame the weather', ap: 0, end: 'weather', effects: [{ kind: 'gamble', chance: 50, win: [gain({ influencePoints: 12 })], lose: [gain({ legitimacy: -4 })] }] },
        ],
        silence: { text: 'Ines finished her story without your side of it. There was not much to add.', effects: [gain({ influencePoints: -5 })], end: 'forgotten' },
      };
    },
  ],
  ends: {
    shared: { title: 'Forty years of ice go online', text: 'Scientists from thirty countries open the files on the same evening. The lunch box goes to a museum.' },
    kept: { title: 'A navy learns to read the ice', text: 'The data stays in a safe. The lunch box does too, which Ines finds harder to accept.' },
    rebuilt: { title: 'A new station for the old crew', text: 'It has two radios, a sauna and a sign that says: please answer.' },
    weather: { title: 'The weather has no comment', text: 'The storm was blamed in three languages. The weather service has asked for an apology.' },
    forgotten: { title: 'The crew finds a new sponsor', text: 'A chocolate company pays for next winter. The radio now has a slogan.' },
  },
};

const cable: Story = {
  id: 'cable', name: 'The cut cable',
  chapters: [
    (state, { partner }) => ({
      title: 'Svalbard goes offline',
      text: `The data cable to Svalbard is dead. A ship from ${nameInText(state, partner)} dragged its anchor there last night, for eleven hours, in calm weather.`,
      zoneId: 'svalbard', partner,
      answers: [
        { id: 'dive', label: 'Send divers before you speak', cost: { eo: 25 }, effects: [gain({ militaryReadiness: 8 })] },
        { id: 'accuse', label: `Name ${nameInText(state, partner)} tonight`, cost: { ip: 10 }, effects: [gain({ legitimacy: -6 }, partner), tension(partner, 12)] },
        { id: 'mend', label: 'Mend it and ask nothing', cost: { eo: 15 }, effects: [gain({ legitimacy: 3 })] },
      ],
      silence: { text: 'A phone company from the south mended the cable and sent you the bill for the flag on its van.', effects: [gain({ economicOutput: -8 })] },
    }),
    (state, past) => {
      const { partner, told } = past;
      const answers: Answer[] = told[0] === 'dive' ? [
        { id: 'show', label: 'Show the bolt to the world', cost: { ip: 15 }, end: 'exposed', effects: [gain({ legitimacy: -9, influencePoints: -15 }, partner), tension(partner, 12)] },
        { id: 'post', label: 'Post the bolt back with a note', cost: { ip: 5 }, end: 'quiet', effects: [gain({ economicOutput: 25 }), tension(partner, -21)] },
      ] : told[0] === 'accuse' ? [
        { id: 'correct', label: 'Say that you were wrong', ap: 0, cost: { legitimacy: 2 }, end: 'corrected', effects: [tension(partner, -24)] },
        { id: 'insist', label: 'Call it a very suspicious iceberg', cost: { ip: 10 }, end: 'stubborn', effects: [gain({ militaryReadiness: 8 }), gain({ influencePoints: -10 }, partner), tension(partner, 9)] },
      ] : [
        { id: 'second', label: 'Lay a second cable beside it', cost: { eo: 25 }, end: 'double', effects: [gain({ influencePoints: 20, legitimacy: 2 })] },
        { id: 'guard', label: 'Park a patrol boat on top of it', cost: { eo: 15 }, end: 'guarded', effects: [gain({ militaryReadiness: 9 }), tension(partner, 6)] },
      ];
      return {
        title: told[0] === 'dive' ? 'The divers bring up a bolt' : told[0] === 'accuse' ? 'The report blames an iceberg' : 'The cable is dead again',
        text: after(past, {
          dive: `You sent divers before you said a word. The cable was cut, not torn, and the cutter lost a bolt with a serial number from ${nameInText(state, partner)}.`,
          accuse: `You named ${nameInText(state, partner)} on the first night. The report is in now, and it blames an iceberg.`,
          mend: 'You mended the cable and asked nothing. Now it is dead again, in the same place.',
          [SILENT]: 'You let a phone company mend the cable to Svalbard. Its repair lasted as long as its advert.',
        }),
        zoneId: 'svalbard', partner, answers,
        silence: { text: 'Svalbard has gone back to post cards. Sales are excellent.', effects: [gain({ economicOutput: -8 })], end: 'dark' },
      };
    },
  ],
  ends: {
    exposed: { title: 'One bolt fills every front page', text: 'The bolt gets its own press conference. It says more than the ambassador does.' },
    quiet: { title: 'A cable stops having accidents', text: 'Nobody says a word about the parcel. The anchors stay up from now on.' },
    corrected: { title: 'A government says sorry', text: 'It takes one sentence and saves a winter of letters. The iceberg accepts too.' },
    stubborn: { title: 'The hunt for the iceberg goes on', text: 'It was last seen in calm weather, drifting south, with no papers.' },
    double: { title: 'Svalbard has two cables', text: 'If one fails, the other can complain about it.' },
    guarded: { title: 'The best guarded cable in the world', text: 'The patrol boat has not moved for a week. Neither has the cook.' },
    dark: { title: 'Svalbard gets used to the quiet', text: 'People talk to each other at dinner. Some of them are asking to keep it.' },
  },
};

const cod: Story = {
  id: 'cod', name: 'The cod quarrel',
  chapters: [
    () => ({
      title: 'Two fleets and one net',
      text: 'Boats from Norway and Greenland have tied their nets together in the fog, and nobody will cut first. Both skippers have asked you to judge.',
      zoneId: 'norwegian_sea', partner: 'norway',
      answers: [
        { id: 'table', label: 'Put both at one table', cost: { ip: 20 }, effects: [tension('norway', -12), tension('denmark', -12)] },
        { id: 'norway', label: 'Side with Norway', cost: { ip: 5 }, effects: [tension('norway', -18), tension('denmark', 9)] },
        { id: 'greenland', label: 'Side with Greenland', cost: { ip: 5 }, effects: [tension('denmark', -18), tension('norway', 9)] },
      ],
      silence: { text: 'They cut the net themselves. They agree on one thing now: you were no help.', effects: [tension('norway', 3), tension('denmark', 3)] },
    }),
    (state, past) => {
      const side = past.told[0];
      const [friend, other]: FactionId[] = side === 'greenland' ? ['denmark', 'norway'] : ['norway', 'denmark'];
      const biologists: Answer = {
        id: 'science', label: 'Let the biologists set the quota', cost: { ip: 10 }, end: 'science',
        effects: [gain({ legitimacy: 3 }), kindness('environmental_protection', 'a better name on the environment')],
      };
      const answers: Answer[] = side === 'table' ? [
        { id: 'write', label: 'Write the deal down', cost: { eo: 20 }, end: 'shared', effects: [gain({ legitimacy: 5, influencePoints: 10 })] },
        biologists,
      ] : side === 'norway' || side === 'greenland' ? [
        { id: 'nets', label: 'Pay for the lost nets', cost: { eo: 25 }, end: 'mended', effects: [tension(other, -24), gain({ legitimacy: 2 })] },
        { id: 'stand', label: `Stand by ${shortName(state, friend)}`, cost: { ip: 5 }, end: 'sided', effects: [gain({ economicOutput: 25 }), tension(friend, -9), tension(other, 12)] },
      ] : [
        { id: 'nets', label: 'Pay the court and buy new nets', cost: { eo: 25 }, end: 'mended', effects: [tension('norway', -12), tension('denmark', -12), gain({ legitimacy: 2 })] },
        biologists,
      ];
      return {
        title: 'The cod quarrel comes back',
        text: after(past, {
          table: 'You put both skippers at one table. They now share a boat shed, and they want the peace in writing before one of them cooks again.',
          norway: 'You sided with Norway over the net. Greenland\'s boats have parked across a harbour and are playing the accordion.',
          greenland: 'You sided with Greenland over the net. Norway\'s boats have parked across a harbour and are playing the accordion.',
          [SILENT]: 'You did not judge the quarrel about the net, so a real judge has to. She wants to know what you were doing.',
        }),
        zoneId: 'norwegian_sea', partner: side === 'norway' || side === 'greenland' ? other : 'norway', answers,
        silence: { text: 'The two fleets have found a third skipper to judge them. He is nine years old and very fair.', effects: [gain({ influencePoints: -5 })], end: 'adrift' },
      };
    },
  ],
  ends: {
    shared: { title: 'Two fleets share the cod', text: 'The deal fits on one page. The second page is a recipe.' },
    science: { title: 'Biologists count the cod', text: 'It turns out that there are fewer than the skippers said and more than the fish let on.' },
    mended: { title: 'New nets for the north', text: 'They come in two colours, so that nobody can mix them up again. The skippers have swapped.' },
    sided: { title: 'One fleet stays at home', text: 'The harbour is open again. The accordion can still be heard in bad weather.' },
    adrift: { title: 'The cod quarrel ends without you', text: 'The nine-year-old judge has been invited to the next summit.' },
  },
};

const leak: Story = {
  id: 'leak', name: 'The leaked file',
  chapters: [
    () => ({
      title: 'A reporter has your plan',
      text: 'Tomas, a reporter with cold coffee and good sources, has a secret plan from your Arctic office. He prints it tomorrow and would like a comment.',
      answers: [
        { id: 'admit', label: 'Confirm it and explain', cost: { legitimacy: 2 }, effects: [gain({ influencePoints: 18 })] },
        { id: 'deny', label: 'Deny everything', ap: 0, effects: [{ kind: 'gamble', chance: 50, win: [gain({ influencePoints: 8 })], lose: [gain({ legitimacy: -2 })] }] },
        { id: 'hunt', label: 'Search the office for the leak', cost: { ip: 10 }, effects: [gain({ militaryReadiness: 8 })] },
      ],
      silence: { text: 'He printed it with the words "did not reply". They were larger than the headline.', effects: [gain({ influencePoints: -5 })] },
    }),
    (state, past) => {
      const { partner, told } = past;
      const answers: Answer[] = told[0] === 'admit' ? [
        { id: 'hire', label: 'Give her a better job', cost: { eo: 20 }, end: 'reformer', effects: [gain({ influencePoints: 20, legitimacy: 3 })] },
        { id: 'lock', label: 'Thank her and lock the drawer', cost: { ip: 5 }, end: 'locked', effects: [gain({ militaryReadiness: 9 })] },
      ] : told[0] === 'hunt' ? [
        { id: 'pardon', label: 'Let her keep her job', cost: { ip: 10 }, end: 'reformer', effects: [gain({ legitimacy: 5 })] },
        { id: 'court', label: 'Take her to court', cost: { legitimacy: 3 }, end: 'tried', effects: [gain({ militaryReadiness: 12, influencePoints: 10 })] },
      ] : [
        { id: 'own', label: 'Admit both pages', ap: 0, cost: { legitimacy: 2 }, end: 'honest', effects: [gain({ influencePoints: 10 }), tension(partner, -9)] },
        { id: 'flood', label: 'Publish nine hundred other pages', cost: { eo: 15 }, end: 'fog', effects: [{ kind: 'gamble', chance: 60, win: [gain({ influencePoints: 25 })], lose: [gain({ legitimacy: -4 })] }] },
      ];
      return {
        title: told[0] === 'admit' ? 'The source wants to meet you' : told[0] === 'hunt' ? 'You have found the leak' : 'There is a second page',
        text: after(past, {
          admit: 'You confirmed the leaked plan and explained it. Now Tomas brings his source: Karin, a clerk in your own office, with a list of better ideas.',
          deny: `You denied the leaked plan. Tomas has now found page two. It is about ${nameInText(state, partner)}, and you signed it.`,
          hunt: 'You searched the office for the leak and found Karin, a clerk. She says that people had a right to know. She is not wrong about page two.',
          [SILENT]: `You did not reply to Tomas about the leaked plan. ${capital(nameInText(state, partner))} did, and it has page two.`,
        }),
        partner, answers,
        silence: { text: 'Page two is out. So is a song about it.', effects: [gain({ influencePoints: -6 })], end: 'printed' },
      };
    },
  ],
  ends: {
    reformer: { title: 'A clerk becomes an adviser', text: 'Karin has a new office, a new title and the only key to the drawer.' },
    locked: { title: 'The drawer has a new lock', text: 'It has three keys. Two are already missing.' },
    tried: { title: 'A clerk goes on trial', text: 'The court room is full, and so is the street outside. Tomas has a seat in the first row.' },
    honest: { title: 'A government admits page two', text: 'Tomas drinks his coffee while it is still warm. It is a strange day for everyone.' },
    fog: { title: 'Nine hundred pages for the press', text: 'Page two is in there somewhere, between the parking rules and the parking rules of 1987.' },
    printed: { title: 'Page two goes to number one', text: 'The song has four verses. You are the chorus.' },
  },
};

const whales: Story = {
  id: 'whales', name: 'Sixty whales',
  chapters: [
    () => ({
      title: 'Sixty whales and one hole',
      text: 'The ice has closed around sixty belugas in the Northwest Passage. They share one breathing hole, and the whole world watches it on a web camera.',
      zoneId: 'nwp_east', partner: 'indigenous',
      answers: [
        { id: 'ship', label: 'Send an icebreaker', cost: { eo: 25 }, effects: [gain({ legitimacy: 4 })] },
        { id: 'hunters', label: 'Ask the hunters who live there', cost: { ip: 10 }, effects: [tension('indigenous', -12), gain({ legitimacy: 2 })] },
        { id: 'film', label: 'Sell the film rights', cost: { legitimacy: 3 }, effects: [gain({ economicOutput: 30 })] },
      ],
      silence: { text: 'Hunters from the next village cut a line of holes by hand and led the whales out. Nobody thanked you.', effects: [tension('indigenous', 6)] },
    }),
    (_state, past) => {
      const lane: Answer = {
        id: 'lane', label: 'Keep a quiet lane for whales', cost: { eo: 20 }, end: 'sanctuary',
        effects: [gain({ legitimacy: 4 }), kindness('environmental_protection', 'a better name on the environment')],
      };
      const learn: Answer = {
        id: 'learn', label: 'Send your crews to learn', cost: { ip: 10 }, end: 'teachers',
        effects: [gain({ icebreakerCapacity: 2, militaryReadiness: 5 }), tension('indigenous', -9)],
      };
      const answers: Answer[] = past.told[0] === 'ship' ? [
        lane,
        { id: 'tours', label: 'Sell tickets', cost: { ip: 10 }, end: 'tourists', effects: [gain({ economicOutput: 38 }), tension('indigenous', 3)] },
      ] : past.told[0] === 'film' ? [
        { id: 'late', label: 'Send the icebreaker now', cost: { eo: 25 }, end: 'late', effects: [gain({ legitimacy: 6 })] },
        { id: 'sequel', label: 'Order a second season', cost: { legitimacy: 4 }, end: 'sequel', effects: [gain({ economicOutput: 42 })] },
      ] : [learn, lane];
      return {
        title: 'The whales are news again',
        text: after(past, {
          ship: 'You sent an icebreaker for the whales. They now follow it everywhere, also into port, also at night. They sing.',
          hunters: 'You asked the hunters. They led the whales out through a line of holes, and now they offer to teach your crews to read the ice.',
          film: 'You sold the film rights. The film is a great success, and the whales are still in the hole.',
          [SILENT]: 'You did nothing for the whales. The hunters who saved them are teaching ice reading to other navies, and there is one place left.',
        }),
        zoneId: 'nwp_east', partner: 'indigenous', answers,
        silence: { text: 'The whales have left the bay. The camera shows an empty hole, and people still watch.', effects: [gain({ influencePoints: -5 })], end: 'gone' },
      };
    },
  ],
  ends: {
    sanctuary: { title: 'Ships slow down for sixty whales', text: 'Captains complain about the lost hour. Then they take photographs for an hour.' },
    teachers: { title: 'Hunters teach the navy', text: 'Lesson one takes three weeks and is called: stop and look.' },
    tourists: { title: 'The whales get a gift shop', text: 'The woollen belugas sell out in a day. The real ones have moved to the next bay.' },
    late: { title: 'The whales swim free at last', text: 'Eleven million people watch the ship arrive. Four of them ask what took so long.' },
    sequel: { title: 'Season two begins', text: 'The hunters freed the whales between two episodes. The studio has asked them to put one back.' },
    gone: { title: 'The whales leave without saying goodbye', text: 'The breathing hole froze over on Sunday. Its fan club has not.' },
  },
};

/** The year the Danish warships are promised for. The offer is read on the turn after it was made. */
const dueShips = (state: GameState): string => {
  const year = yearOf(state.turn + 1, startYearOf(state));
  return year < 2030 ? 'are due in 2030' : year === 2030 ? 'are due this year' : 'were due in 2030';
};

const field: Story = {
  id: 'field', name: 'The field in Frederikshavn',
  chapters: [
    (state, { partner }) => ({
      title: 'A shipyard needs a field',
      text: `Denmark has ordered five Arctic warships for 36 billion kroner, up from 15. They ${dueShips(state)}. The yard for them is still a field, and the field is Inger's. She grows barley. Copenhagen, ${nameInText(state, partner)} and a man with a drone have all made offers, so she asks you what you would do.`,
      partner: 'denmark',
      answers: [
        { id: 'sell', label: 'Advise her to sell to the navy', cost: { ip: 10 }, effects: [tension('denmark', -18), gain({ legitimacy: 2 })] },
        { id: 'buy', label: 'Buy the field yourself', cost: { eo: 25 }, effects: [gain({ influencePoints: 18 }), tension('denmark', 6)] },
        { id: 'keep', label: 'Tell her that barley is a plan', ap: 0, effects: [gain({ legitimacy: 1 }), tension('denmark', 3)] },
      ],
      silence: { text: 'You never wrote back. Inger sowed barley again and put out a chair, in case the shipyard comes.', effects: [gain({ influencePoints: -4 })] },
    }),
    (state, past) => {
      const has = past.told[0];
      return {
        title: 'The field has a festival on it',
        text: `${after(past, {
          sell: 'On your advice Inger sold her field to the navy, all but the summers, which nobody had thought to ask for.',
          buy: 'You bought the field from Inger and forgot to tell her what to do with it.',
          keep: 'You told Inger that barley is a plan. She now has a better one.',
          [SILENT]: 'You never answered Inger, so she stopped asking governments.',
        })} Eleven thousand people are dancing where the shipyard should stand. The warships cost one billion more each time somebody says "warships". Everybody would like a decision, and Inger would like the toilets paid.`,
        partner: 'denmark',
        answers: [
          { id: 'yard', label: 'Pay for the first wall', cost: { eo: has === 'sell' ? 20 : 30 }, end: 'yard',
            effects: [gain({ icebreakerCapacity: 1, legitimacy: 3 }), tension('denmark', -24)] },
          { id: 'festival', label: 'Back the festival', cost: { ip: 15 }, end: 'festival',
            effects: [income(state, 'Festival in Frederikshavn', has === 'buy' ? 6 : 5), tension('denmark', 3)] },
          { id: 'hulls', label: 'Order the hulls somewhere cheaper', cost: { eo: 15 }, end: 'gate',
            effects: [gain({ militaryReadiness: has === 'keep' ? 13 : 11, influencePoints: 5 }), tension('denmark', 9)] },
        ],
        silence: { text: 'The festival was sold out. The shipyard sent a man to measure the field. He stayed for the last band.', effects: [gain({ influencePoints: -5 })], end: 'barley' },
      };
    },
  ],
  ends: {
    yard: { title: 'The shipyard has a wall', text: 'It is one wall, but it is on time. The first ship is expected as soon as there are three more.' },
    festival: { title: 'A festival beats a fleet', text: 'It earns money, frightens nobody and needs no dry dock. The navy has booked a stand, for soup.' },
    gate: { title: 'Five hulls arrive and do not fit', text: 'They are forty centimetres wider than the harbour gate. Inger has measured the gate for free, and will measure the minister next.' },
    barley: { title: 'The barley comes in on time', text: 'It is the only part of the warship programme to do so. Inger has been asked to run the rest and has said that she is busy.' },
  },
};

/** The state that sold her the block, as it reads to this player. */
const seller = (state: GameState, yours: string, theirs: string): string => (state.playerFaction === 'usa' ? yours : theirs);
/** What it does to relations with Washington. Whoever is Washington pays in reputation instead. */
const washington = (state: GameState, change: number): OfferEffect =>
  (state.playerFaction === 'usa' ? gain({ legitimacy: change > 0 ? -1 : 1 }) : tension('usa', change));

const block: Story = {
  id: 'block', name: 'Block twenty-three',
  chapters: [
    state => ({
      title: 'She only wanted the restroom',
      text: `Alaska put sixty blocks of Arctic oil up for auction, and the oil companies stayed at home. Dolores, a retired school bus driver, raised her hand to ask for the restroom. She now owns block twenty-three. ${
        seller(state, 'It was your auction, so she would like a word with you', 'Washington has sent her a hard hat, so she is asking you')}: what does one do with it?`,
      zoneId: 'beaufort_us', ...(state.playerFaction === 'usa' ? {} : { partner: 'usa' as const }),
      answers: [
        { id: 'buy', label: 'Buy the block from her', cost: { eo: 30 }, effects: [gain({ influencePoints: 20 }), washington(state, 6)] },
        { id: 'lawyer', label: 'Send her a lawyer', cost: { ip: 10 }, effects: [gain({ legitimacy: 3 }), washington(state, 3)] },
        { id: 'drill', label: 'Tell her to drill', ap: 0, effects: [gain({ economicOutput: 6, legitimacy: -1 })] },
      ],
      silence: { text: 'You did not reply. Dolores read the contract herself, all three hundred pages, in the parked bus.', effects: [gain({ influencePoints: -4 })] },
    }),
    (state, past) => {
      const told = past.told[0];
      const caribou: Answer = {
        id: 'leave', label: 'Leave it to the caribou', cost: { ip: 10 }, end: 'caribou',
        effects: [gain({ legitimacy: 3 }), kindness('environmental_protection', 'a better name on the environment')],
      };
      const answers: Answer[] = told === 'buy' ? [
        { id: 'sell', label: 'Sell to whoever shouts loudest', cost: { ip: 5 }, end: 'sold', effects: [gain({ economicOutput: 45 }), washington(state, 6)] },
        caribou,
      ] : told === 'drill' ? [
        { id: 'baths', label: 'Put money into the baths', cost: { eo: 20 }, end: 'baths', effects: [income(state, 'The baths on block twenty-three', 6), gain({ legitimacy: 1 })] },
        { ...caribou, label: 'Pay to fill in the hole', cost: { eo: 20 } },
      ] : [
        { id: 'halves', label: 'Go halves with Dolores', cost: { eo: 20 }, end: 'halves', effects: [income(state, 'Half of block twenty-three', 6), washington(state, 3)] },
        caribou,
      ];
      return {
        title: 'Everybody wants block twenty-three',
        text: after(past, {
          buy: 'You bought block twenty-three from Dolores. The oil companies reason that nobody buys such a thing without a secret. They are now bidding for the secret.',
          lawyer: 'The lawyer you sent Dolores has found page 212, on which the owner decides who may use the only road. Nine oil companies are in her kitchen, and she is out of chairs.',
          drill: 'You told Dolores to drill, so she rented a drill. There was no oil. There is hot water, and the neighbours have brought towels.',
          [SILENT]: 'You never answered Dolores, so she read page 212 by herself. It gives her the only road. Nine oil companies are being polite to her on a bus.',
        }),
        zoneId: 'beaufort_us', ...(state.playerFaction === 'usa' ? {} : { partner: 'usa' as const }), answers,
        silence: {
          text: `${seller(state, 'Your own officials have', 'Washington has')} bought the block back, for eleven times the price. Dolores drove them to the signing and charged the fare.`,
          effects: [gain({ influencePoints: -5 })], end: 'fare',
        },
      };
    },
  ],
  ends: {
    sold: { title: 'Block twenty-three changes hands', text: 'The new owner has paid a fortune for the secret. It is where the restroom is.' },
    caribou: { title: 'Caribou get block twenty-three', text: 'They were already using it. They have not asked for a press conference, which sets them apart.' },
    halves: { title: 'A bus driver enters the oil trade', text: 'Dolores charges every company for the road, there and back. No drill has moved. Business is excellent.' },
    baths: { title: 'Baths open on block twenty-three', text: 'It is the first investment in that auction to run warm. The energy secretary has been asked to shower first.' },
    fare: { title: 'An auction ends where it began', text: 'Block twenty-three is for sale again. Dolores has asked for a seat near the door, and will keep both hands down.' },
  },
};

export const STORIES: readonly Story[] = [greenland, crew, cable, cod, leak, whales, field, block];

const storyById = (id: string): Story | undefined => STORIES.find(s => s.id === id);

// --- When they come ---

const STORY_RULES = { turns: 2, maxOpen: 2, shorts: 2, lastTurn: 19 } as const;

/** First turn of each chapter. A second number is added by lot, so that no two matches keep the same time. */
const GREENLAND_DUE = [5, 9, 15];
const SHORT_DUE = [[7, 11], [13, 17]];

/** Dice of their own, from the seed of the match. The plan never disturbs what the match rolls. */
const planDice = (state: GameState): GameState => {
  const seed = (state.rng?.seed ?? 1) >>> 0;
  return { rng: { seed, cursor: (seed ^ 0x5704715) >>> 0, nextId: 1 } } as GameState;
};

/** Chooses the stories of this match. One that joins an older save in the middle of a match takes only what still fits. */
const makePlan = (state: GameState): StoryMemory => {
  const dice = planDice(state);
  const next = state.turn + 1;
  const late = (): number => (random(dice) < 0.5 ? 0 : 1);
  const [first, second, third] = [GREENLAND_DUE[0], GREENLAND_DUE[1] + late(), GREENLAND_DUE[2] + late()];
  const shorts = STORIES.filter(s => s !== greenland)
    .map(story => ({ story, order: random(dice) })).sort((a, b) => a.order - b.order).slice(0, STORY_RULES.shorts)
    .map(({ story }, i) => ({ id: story.id, due: [SHORT_DUE[i][0], SHORT_DUE[i][1] + late()] }));
  const plan = shorts.filter(p => p.due[0] >= next);
  const shifted = next <= first ? [first, second, third] : [next, next + 3, Math.max(ACT_STARTS[3], next + 6)];
  if (shifted[2] <= STORY_RULES.lastTurn - 1) plan.unshift({ id: greenland.id, due: shifted });
  return { plan, told: {}, partner: {}, ended: {} };
};

const endOf = (story: Story, id: string | undefined): StoryEnd | undefined => (id ? { id, ...story.ends[id] } : undefined);

const tell = (state: GameState, memory: StoryMemory, story: Story): void => {
  const told = memory.told[story.id] ?? [];
  const partner = (memory.partner[story.id] ??= rival(state));
  const { answers, silence, ...page } = story.chapters[told.length](state, { told, partner });
  addOffer(state, {
    ...page, kind: 'story', templateId: `story_${story.id}`, turns: STORY_RULES.turns,
    story: { id: story.id, name: story.name, chapter: told.length + 1, chapters: story.chapters.length },
    options: answers.map(({ ap = 1, cost, end, ...rest }) => ({ ...rest, cost: { ap, ...cost }, ...(end ? { end: endOf(story, end) } : {}) })),
    silence: { text: silence.text, effects: silence.effects, ...(silence.end ? { end: endOf(story, silence.end) } : {}) },
  });
};

const tellStories = (state: GameState): void => {
  const memory = (state.stories ??= makePlan(state));
  const next = state.turn + 1;
  const open = openOffers(state).filter(o => o.kind === 'story');
  // The people of Greenland have one story in a match. The crisis about the same question would tell another.
  if (memory.plan.some(p => p.id === greenland.id)) startCooldown(state, 'crisis:greenland');
  if (next > STORY_RULES.lastTurn || open.length >= STORY_RULES.maxOpen) return;
  // One new chapter a turn, and none before the last one is over.
  const ready = memory.plan.find(({ id, due }) => {
    const chapter = memory.told[id]?.length ?? 0;
    return chapter < due.length && due[chapter] <= next && !open.some(o => o.story?.id === id);
  });
  const story = ready && storyById(ready.id);
  if (story) tell(state, memory, story);
};

// --- The acts and the pact ---

const announceAct = (state: GameState): void => {
  const act = actOf(state.turn + 1);
  if (act === 1 || state.turn + 1 !== ACT_STARTS[act]) return;
  const { label, title, mood, ruleName, rule } = ACTS[act];
  emit(state, {
    kind: 'world', actor: 'world', importance: 3,
    title: `${label}: ${title}`, text: `${mood} ${ruleName}: ${rule}`,
    data: { eventId: `act_${act}` },
  });
};

const JOIN = { ip: 20, tension: 24, silence: 40 } as const;

/** What the player can do about a new pact: get out of its way, or into it. */
const pactOffer = (state: GameState): void => {
  const { pact, playerFaction: me } = state;
  if (!pact || openOffers(state).some(o => o.kind === 'pact')) return;
  const them = nameInText(state, pact.against);
  const base = { kind: 'pact' as const, turns: 2, partner: pact.against };
  if (pact.against !== me) {
    // Asked once, on the day it forms.
    if (pact.startedTurn !== state.turn + 1) return;
    addOffer(state, {
      ...base, templateId: 'pact_join', title: `A chair in the pact against ${them}`,
      text: `${capital(joinList(pact.members.map(f => nameInText(state, f))))} are holding a chair for you. ${capital(them)} will notice who sits on it.`,
      options: [
        { id: 'join', label: 'Take the chair', cost: { ap: 1, ip: JOIN.ip }, effects: [{ kind: 'join_pact' }, tension(pact.against, JOIN.tension)] },
        { id: 'sell', label: `Tell ${them} what was said`, cost: { ap: 1, legitimacy: 5 },
          effects: [gain({ economicOutput: JOIN.silence }), tension(pact.against, -12), ...pact.members.map(f => tension(f, 9))] },
        { id: 'stay', label: 'Stay out of it', cost: { ap: 0 }, effects: [tension(pact.against, -6)] },
      ],
    });
    return;
  }
  // The member that is easiest to talk to.
  const member = [...pact.members].sort((a, b) => tensionScore(state, me, a) - tensionScore(state, me, b))[0];
  const name = nameInText(state, member);
  const paper: OfferEffect = { kind: 'treaty', with: member, name: 'Separate Peace' };
  addOffer(state, {
    ...base, partner: member, templateId: 'pact_talks', title: 'A way out of the pact',
    text: `The others have a pact against you, but nobody in it trusts the rest. ${capital(name)} has left its phone on.`,
    options: [
      { id: 'split', label: `Make peace with ${name} alone`, cost: { ap: 1, eo: 50 },
        effects: [effectProblem(state, paper) === null ? paper : tension(member, -30), { kind: 'leave_pact', who: member }] },
      { id: 'yield', label: 'Give up influence and calm them all', cost: { ap: 1, ip: 45 }, effects: [{ kind: 'end_pact' }] },
      { id: 'defy', label: 'Frame the pact and hang it up', cost: { ap: 0, legitimacy: 2 }, effects: [gain({ militaryReadiness: 6 })] },
    ],
  });
};

const announcePact = (state: GameState): void => {
  const { pact, pactEnded } = state;
  if (pactEnded && !pactEnded.told) {
    announceEnd(state);
    openOffers(state).filter(o => o.kind === 'pact').forEach(o => withdrawOffer(state, o));
  }
  const parts = pactParts(state);
  if (!pact || !parts) return;
  if (pact.startedTurn === state.turn + 1) {
    emit(state, {
      kind: 'world', actor: 'world', importance: 3, target: pact.against,
      title: `A pact against ${nameInText(state, pact.against)}`,
      text: `${parts.who} ${parts.cause} ${parts.effect} ${parts.end}`,
      data: { eventId: 'pact_formed' },
    });
  }
  if (state.turn + 1 < RULES.maxTurns) pactOffer(state);
};

/** Announces what stepActs has done and brings in the chapters that are due. Called by resolveTurn right after offerOpportunities. */
export const stepStories = (state: GameState): void => {
  announceAct(state);
  announcePact(state);
  tellStories(state);
};

// --- Treaties that a rival proposes ---

/** Questions on the desk at once. A fourth rival has to take its chances. */
const MAX_QUESTIONS = 3;
/** Economy that the player can ask for a signature. */
const TREATY_PRICE = 25;

/**
 * Puts a rival's treaty proposal to the player as an offer, paid for like any other order of the rival.
 * False when it cannot be asked now; the caller then settles it with the dice as before.
 */
export const askPlayer = (state: GameState, from: FactionId): boolean => {
  const me = state.playerFaction;
  const name = nextTreaty(state, from, me);
  const { ok, cost } = checkPolicy(state, from, 'propose_treaty', me);
  if (!name || !ok || from === me || state.outcome || state.turn >= RULES.maxTurns) return false;
  const questions = openOffers(state).filter(o => o.kind === 'treaty');
  const before = questions.find(o => o.partner === from);
  if (!before && questions.length >= MAX_QUESTIONS) return false;
  if (before) {
    // Asked again before the first letter was answered: the old one goes, and its influence with it.
    withdrawOffer(state, before);
    state.factions[from].resources.influencePoints += cost.ip ?? 0;
  }
  markUsed(state, onceKey(from, 'propose_treaty', me));
  pay(state, from, cost);

  const them = nameInText(state, from);
  const sign: OfferEffect = { kind: 'sign', with: from, name };
  const decline: OfferEffect = { kind: 'decline', with: from, name, refund: cost.ip ?? 0 };
  const calm = relationOf(state, from, me)?.tensionLevel === 'cooperation';
  const odds = Math.round(Math.max(20, Math.min(80, treatyOdds(state, from, me).chance)));
  const rich = state.factions[from].resources.economicOutput >= TREATY_PRICE;
  addOffer(state, {
    kind: 'treaty', templateId: 'treaty_question', partner: from, turns: 1,
    title: `${shortName(state, from)} offers you a treaty`,
    text: before ? `${capital(them)} asks again: will you sign the ${name}? The pen is getting cold.`
      : calm ? `${capital(them)} has sent the ${name}, two pens and a photographer.`
        : `${capital(them)} has sent the ${name}. The letter is polite, which is new.`,
    options: [
      { id: 'sign', label: 'Sign it', cost: { ap: 0 }, effects: [sign] },
      ...(rich ? [{
        id: 'price', label: `Ask for ${TREATY_PRICE} economy first`, cost: { ap: 0 },
        effects: [{
          kind: 'gamble', chance: odds,
          win: [sign, gain({ economicOutput: TREATY_PRICE }), gain({ economicOutput: -TREATY_PRICE }, from)],
          lose: [decline, tension(from, 6)],
        } as OfferEffect],
      }] : []),
      { id: 'refuse', label: 'Refuse politely', cost: { ap: 0 }, effects: [decline] },
    ],
    silence: { text: `${capital(them)} has taken its pen back.`, effects: [decline] },
  });
  return true;
};
