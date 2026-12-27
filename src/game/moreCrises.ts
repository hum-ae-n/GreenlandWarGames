// More crises, in the same format as those in drama.ts and shorter to write down. All of it is satire: nobody has done or said any of it.
// Facts and limits: docs/v3/GEOPOLITICS.md. About half of the answers are gambles, and the dice decide how those turn out.
import type { FactionId, GameState } from '../types/game';
import { ADJECTIVES, allyOf, article, culpritOf, leaderOf, matchRival, named, townsOf, upper, whereOf, zonesOf } from './crisisKit';
import type { CrisisChoice, CrisisEvent, CrisisType, Culprit, Result } from './crisisKit';
import { SATELLITES, tierOf } from './orbit';
import { nextId, pick } from './rng';

export interface CrisisKind {
  id: string;
  make: (state: GameState) => CrisisEvent;
  /** The condition that makes it make sense for this player. */
  when?: (state: GameState) => boolean;
}

/** An answer the player gave earlier in the match. `worked` is false when the dice said no, and when nobody answered. */
export interface GivenAnswer { turn: number; choice: string; worked: boolean; who?: FactionId }

/** Turns before an earlier answer comes back. */
const COMES_BACK_AFTER = 3;

/** Points in short: legitimacy, economy, influence, readiness, and turns without a launch. */
const pts = (change: { l?: number; e?: number; i?: number; r?: number; wait?: number }, rest: Result = {}): Result => ({
  ...(change.l ? { legitimacyChange: change.l } : {}), ...(change.e ? { economicChange: change.e } : {}),
  ...(change.i ? { influenceChange: change.i } : {}), ...(change.r ? { militaryReadinessChange: change.r } : {}), ...(change.wait ? { launchDelay: change.wait } : {}), ...rest,
});

/** What it does to how the player gets on with these powers. */
const mood = (...pairs: [FactionId, number][]): Result => ({ tensionChange: pairs.map(([faction, amount]) => ({ faction, amount })) });

const sure = (id: string, label: string, description: string, consequences: Result): CrisisChoice => ({ id, label, description, consequences });

const dice = (id: string, label: string, successChance: number, description: string, consequences: Result, failureConsequences: Result): CrisisChoice =>
  ({ id, label, description, consequences, successChance, failureConsequences });

type Draft = Omit<CrisisEvent, 'id' | 'type' | 'urgency' | 'turnsToRespond' | 'timeout'> & {
  /** Turns to answer, and what silence brings. Without it the answer is due at once. */
  wait?: { turns: number; text: string; costs: Result };
};

/** `tag` is the first part of the name of the event. The friend who calls stands in it, see callerOf in drama.ts. */
const event = (state: GameState, tag: string, type: CrisisType, { wait, ...draft }: Draft): CrisisEvent => ({
  id: nextId(state, `crisis_${tag}`), type, ...draft,
  ...(wait ? { urgency: wait.turns > 2 ? 'developing' : 'urgent', turnsToRespond: wait.turns, timeout: { text: wait.text, consequences: wait.costs } }
    : { urgency: 'immediate', turnsToRespond: 1 }),
});

const hasZone = (state: GameState): boolean => zonesOf(state).length > 0;
const hasTown = (state: GameState): boolean => townsOf(state).length > 0;
const hasRival = (state: GameState): boolean => matchRival(state) !== null;

// ---------------------------------------------------------------- at home

const home = (id: string, draft: (state: GameState) => Draft, when?: CrisisKind['when']): CrisisKind =>
  ({ id, make: state => event(state, id, 'home_trouble', draft(state)), ...(when ? { when } : {}) });

const HOME: readonly CrisisKind[] = [
  home('beds', state => {
    const targetZone = pick(state, townsOf(state)).id;
    return {
      targetZone,
      title: 'Eight hundred soldiers, no beds',
      short: 'The town has one hotel. It is full of your generals.',
      description: `You have sent eight hundred soldiers to a small town ${whereOf(state, targetZone)}. The plan covered boots, radios and a flag. Nobody wrote down where they sleep. The one hotel is full of the generals who made the plan.`,
      wait: { turns: 2, text: 'They sleep in the gymnasium. The basketball team files a complaint, and wins.', costs: pts({ r: -10, l: -8 }) },
      choices: [
        sure('hotel_ship', 'Charter a cruise ship', 'It has a pool, a pianist and an onion soup buffet. Nobody wants to go home.', pts({ e: -28, r: 12 })),
        dice('ask_town', 'Ask the town for rooms', 65, 'Every family gets a soldier and a small payment. The town decides after coffee.', pts({ l: 16, r: 8 }), pts({ l: -10, r: -6 })),
        sure('send_home', 'Send them home', 'The shortest deployment on record. The town waves, and means it.', pts({ i: -14, l: 4 })),
      ],
    };
  }, hasTown),
  home('atlas', state => {
    const owner: FactionId = state.playerFaction === 'eu' ? 'canada' : 'denmark';
    return {
      title: 'Your atlas has an extra island',
      short: 'It belongs to a neighbour, who can read.',
      description: `The new school atlas from your ministry shows an island in your colours. The island is ${ADJECTIVES[owner]}. The printer says that he only filled in what looked empty, and forty thousand copies are in the post.`,
      wait: { turns: 2, text: 'A class of ten-year-olds finds the mistake and writes to every newspaper. Their spelling is excellent.', costs: { ...pts({ l: -14 }), ...mood([owner, 12]) } },
      choices: [
        sure('recall_atlas', 'Pulp all of them', 'Forty thousand atlases become egg boxes. The egg boxes are accurate.', pts({ e: -20, l: 8 })),
        dice('call_draft', 'Call it a draft', 55, 'A draft with an index, a cover and a price. Somebody may believe it.', pts({ i: 22 }), { ...pts({ l: -14 }), ...mood([owner, 15]) }),
        sure('keep_island', 'Keep the island', 'Your voters are delighted. Four of them could find it.', { ...pts({ i: 20, l: -8 }), ...mood([owner, 30]) }),
      ],
    };
  }),
  home('icebreaker', () => ({
    title: 'Your best icebreaker has stopped',
    short: 'The engine is from 1976. So is the engineer.',
    description: 'Your best icebreaker has broken down in the middle of the season. The part it needs is no longer made. The engineer who could make one is no longer employed, because of a saving he remembers very well.',
    wait: { turns: 2, text: 'The ship spends the season in port. Gulls move in, and are harder to move out.', costs: pts({ r: -14, i: -8 }) },
    choices: [
      sure('rent_finnish', 'Rent one from Finland', 'It works, it is warm and it has a sauna. Your sailors ask about citizenship.', pts({ e: -24, r: 8 })),
      dice('call_engineer', 'Call the old engineer', 60, 'He picks up on the ninth ring. He would like an apology first, in writing.', pts({ r: 16, i: 12 }), pts({ e: -20, r: -8 })),
      dice('museum_tug', 'Borrow the museum\'s tug', 40, 'Built in 1911 and polished weekly. The school parties can stay on board.', pts({ i: 40, l: 12 }), pts({ l: -10, r: -10 })),
      sure('stay_in_port', 'Wait for spring', 'The ice will melt by itself. That has been your policy for years.', pts({ r: -12 })),
    ],
  })),
  home('cruise', state => {
    const targetZone = pick(state, townsOf(state)).id;
    return {
      targetZone,
      title: 'Three thousand guests for lunch',
      short: 'The village has ninety people and one café.',
      description: `A cruise ship has anchored off a village of ninety people ${whereOf(state, targetZone)}. Three thousand passengers would like lunch, a view and a reindeer. The mayor has a price list, a megaphone and a question about whose idea this was.`,
      wait: { turns: 2, text: 'The mayor sorts it out alone, in one afternoon. She is asked on every channel why she had to.', costs: pts({ l: -12, i: -6 }) },
      choices: [
        sure('send_kitchens', 'Send field kitchens', 'The army serves stew to pensioners in life jackets. Both sides call it an experience.', pts({ e: -18, l: 14 })),
        dice('mayor_decides', 'Let the mayor decide', 70, 'She has already moved the ship in her head. You only need to stay out of it.', pts({ l: 14, i: 20 }), pts({ e: -14, l: -6 })),
        sure('arrival_tax', 'Tax the ship', 'So much a head, more with a camera. The village asks who gets the money, and knows.', pts({ e: 26, l: -10 })),
      ],
    };
  }, hasTown),
  home('bear', () => ({
    title: 'A polar bear holds the airbase',
    short: 'It is asleep on the runway. The runway is closed.',
    description: 'A polar bear has lain down on the runway of your northernmost base. Eleven fighter jets are waiting behind it. The manual has a chapter on enemy commandos and none on this, and the bear has been briefed on neither.',
    choices: [
      sure('let_it_sleep', 'Let it sleep', 'It is a protected animal on a protected base. It has never been so well guarded.', pts({ r: -10, l: 12 })),
      dice('play_music', 'Play the national anthem', 60, 'Very loud, all verses. It leaves, or it stands up for it.', pts({ r: 8, i: 14 }), pts({ r: -14, l: -6 })),
      dice('new_mascot', 'Make it the mascot', 45, 'It gets a rank and a page of its own. It has not been asked, and it has teeth.', pts({ i: 36, l: 8 }), pts({ l: -14, e: -12 })),
      sure('call_biologists', 'Fly in biologists', 'Three of them, a helicopter and a great deal of patience, all by the hour.', pts({ e: -18, l: 8 })),
    ],
  })),
  home('permits', state => {
    const targetZone = pick(state, zonesOf(state)).id;
    return {
      targetZone,
      title: 'Step one of eleven',
      short: 'An oil company has skipped to step nine.',
      description: `Drilling ${whereOf(state, targetZone)} needs eleven permits. A company has the first, and has already landed the rig that belongs to the ninth. It calls this optimism. Your office has found the stamp but not the person who may use it.`,
      wait: { turns: 3, text: 'The company celebrates step two without you. There is cake, and a minister who swears he was only passing.', costs: pts({ l: -14 }) },
      choices: [
        sure('fine_them', 'Fine them', 'They pay on the spot, in cash, and ask if the fine counts as a permit.', pts({ e: 18, l: -4 })),
        sure('ship_it_back', 'Send the rig back', 'By the same ship, with the same crane. The village lends a hand and a brass band.', pts({ l: 20, e: -18 })),
        dice('sign_all', 'Sign all eleven today', 45, 'The wrist hurts, the money is excellent, and one of the eleven is for a swimming pool.', pts({ e: 50 }), pts({ l: -20, e: -10 })),
      ],
    };
  }, hasZone),
  home('reply_all', () => ({
    title: 'A minister has pressed reply all',
    short: 'It was about the neighbours. They have replied.',
    description: 'Your minister wanted to tell one colleague what he thinks of the Arctic neighbours. He told all of them. The word "freeloaders" appears twice and the word "walrus" once, about a head of state. The first answers are in.',
    choices: [
      sure('own_it', 'Apologise by hand', 'Eight letters in ink. The walrus one takes three drafts.', pts({ l: 12, i: -14 })),
      dice('blame_hackers', 'Blame hackers', 50, 'Somebody broke in and typed exactly what he always says at dinner.', pts({ i: 20, l: 6 }), pts({ l: -20 })),
      dice('reply_again', 'Reply all again', 40, 'With a better joke. Diplomacy has survived on less, though not for long.', pts({ i: 42 }), pts({ l: -12, i: -14 })),
      sure('fire_intern', 'Dismiss the intern', 'She was on holiday, and has the ticket to prove it. She will write a book.', pts({ l: -10 })),
    ],
  })),
  home('strike', () => ({
    title: 'The icebreaker crews want weekends',
    short: 'The ice has never had one either.',
    description: 'The crews of your icebreakers are on strike for a free weekend. They have parked across the harbour in a perfect line, which is the best seamanship anybody has seen from them this year. The ice behind them is catching up.',
    wait: { turns: 2, text: 'The ice wins. The crews get their weekend, on foot, across the harbour.', costs: pts({ r: -14, e: -18 }) },
    choices: [
      sure('grant_weekend', 'Grant the weekend', 'It is written into law and costs a fortune. Nobody in the ministry has ever had one.', pts({ e: -28, l: 12, r: 6 })),
      dice('talk_all_night', 'Talk all night', 65, 'Bring soup. Whoever falls asleep first has lost, and they are used to night watches.', pts({ l: 12, r: 10, e: -6 }), pts({ r: -12, l: -6 })),
      dice('navy_steers', 'Let the navy steer', 45, 'It is the same thing, says the admiral, only wider and with less warning.', pts({ r: 16, i: 16 }), pts({ e: -32, r: -10 })),
    ],
  })),
  home('herd', state => {
    const targetZone = pick(state, townsOf(state)).id;
    return {
      targetZone,
      title: 'Your new road is in the way',
      short: 'Four thousand reindeer were there first. They have a lawyer.',
      description: `Your new road ${whereOf(state, targetZone)} cuts through a grazing route that is older than your country. The herders have brought a map, a ruling and a lawyer who has never lost. Your side has brought a drone film with music.`,
      wait: { turns: 2, text: 'The court decides without you, in eleven minutes. Four of them were for finding your chair.', costs: pts({ l: -16, e: -12 }) },
      choices: [
        sure('move_road', 'Move the road', 'A long way round, with a view. The reindeer do not say thank you, and that is fair.', pts({ e: -28, l: 22 })),
        dice('offer_share', 'Offer a real share', 60, 'Their lawyer reads page forty first. That is where you put it.', pts({ l: 16, i: 16 }), pts({ l: -10, e: -14 })),
        dice('appeal', 'Appeal', 35, 'She has never lost. Then again, she has never met your lawyer, who has never won.', pts({ e: 32 }), pts({ l: -18, e: -16 })),
      ],
    };
  }, hasTown),
  home('tanker', () => ({
    title: 'One minute past midnight',
    short: 'The ban began at midnight. The tanker is at the gate.',
    description: 'You banned this cargo from midnight. A tanker full of it reached your harbour at one minute past, after a race that three channels showed live. The captain says that his watch is slow. Half the country is cold, and the other half is watching.',
    choices: [
      sure('let_it_in', 'Let it in', 'The country is warm, and the ban now has a hole with a ship in it.', pts({ e: 28, l: -12 })),
      sure('turn_it_away', 'Turn it away', 'The law is the law. The minister says so in a coat, indoors.', pts({ l: 16, e: -18 })),
      dice('stop_clock', 'Correct the harbour clock', 50, 'It has always been two minutes fast, as of now. The clockmaker is sworn in.', pts({ e: 28, i: 16 }), pts({ l: -18, i: -10 })),
    ],
  })),
  home('seating', () => ({
    title: 'The table has too many heads',
    short: 'Nobody will sit beside anybody. Lunch is getting cold.',
    description: 'You are the host of an Arctic summit. Eight delegations have looked at the seating plan, and eight have stood up again. Two want to sit at the head, two refuse to see each other, and one has brought a chair of its own.',
    choices: [
      dice('round_table', 'Saw the corners off', 65, 'A round table has no head. It has only one carpenter and forty minutes.', pts({ i: 30, l: 8 }), pts({ i: -14, e: -8 })),
      sure('stand_up', 'Let everybody stand', 'The meeting takes nine minutes, a record. Nothing is decided, also a record.', pts({ i: 8 })),
      dice('sauna', 'Move it to the sauna', 45, 'No flags, no papers and no pockets. Either they agree or they leave for good.', pts({ i: 42, l: 14 }), pts({ l: -14, i: -8 })),
      sure('second_room', 'Rent a second summit', 'Two halls, two heads and one lift between them. The lift gets the real work done.', pts({ e: -22, i: 20 })),
    ],
  })),
  home('crayons', () => ({
    title: 'Your war plan is a colouring book',
    short: 'A school received it as scrap paper. It is half done.',
    description: 'The ministry gave its old paper to a primary school. Among it was the defence plan for the whole north. The children have coloured it in. The submarines are pink, the front line has a rainbow, and one base has become a horse.',
    wait: { turns: 2, text: 'The school holds an exhibition. Three military attachés come, take notes and praise the horse.', costs: pts({ r: -12, l: -8 }) },
    choices: [
      dice('swap_crayons', 'Swap it for new crayons', 75, 'Seventy-two colours against one secret. Seven-year-olds negotiate hard.', pts({ l: 14, r: 4 }), pts({ i: -14, l: -8 })),
      dice('it_was_a_decoy', 'Say that it was a decoy', 50, 'The real plan is elsewhere. For this to be true, somebody has to write one tonight.', pts({ i: 30 }), pts({ r: -16, i: -6 })),
      sure('new_plan', 'Write a new plan', 'From scratch, by people who are paid by the page. The horse is kept.', pts({ e: -22, r: 10 })),
    ],
  })),
  home('fuel', state => {
    const neighbour: FactionId = state.playerFaction === 'eu' ? 'canada' : 'norway';
    return {
      title: 'The winter fuel went elsewhere',
      short: 'Right ship, right harbour, wrong country.',
      description: `A whole winter's fuel for your northern bases has been unloaded in the wrong country. The tanks there are full, the ship has gone, and ${named(state, neighbour)} has sent a card to say how thoughtful this was.`,
      wait: { turns: 2, text: 'It gets dark. The bases burn their old reports, which last until March.', costs: pts({ r: -16, e: -10 }) },
      choices: [
        sure('buy_again', 'Buy it again', 'The dealer remembers you, and has put on a clean shirt.', pts({ e: -28, r: 6 })),
        dice('ask_back', 'Ask for it back', 60, 'Politely, with the receipt. They are warm at last and reading the small print.', pts({ l: 8, r: 8 }), { ...pts({ i: -10, r: -8 }), ...mood([neighbour, 15]) }),
        sure('call_it_gift', 'Call it a gift', 'The most generous mistake of the year. Your own bases put on a second jumper.', { ...pts({ l: 14, i: 12, r: -12 }), ...mood([neighbour, -30]) }),
      ],
    };
  }),
  home('computer', () => ({
    title: 'The computer advises surrender',
    short: 'It cost two billion and took four seconds.',
    description: 'Your new strategy computer has studied the Arctic for four seconds. Its advice is to surrender, to a different power on every page. The makers call this a known feature. The generals call it other things.',
    choices: [
      dice('ask_again', 'Ask it again nicely', 55, 'With a please. On the second try it may win, or resign.', pts({ i: 28, r: 6 }), pts({ i: -12, r: -8 })),
      sure('switch_off', 'Switch it off', 'The general with the pencil is back. He never left, and he never surrendered either.', pts({ e: -14, r: 6 })),
      dice('leak_it', 'Let a rival steal it', 45, 'They would have to believe it. It has a very convincing voice.', pts({ i: 44 }), pts({ l: -10, r: -14 })),
      sure('publish_advice', 'Publish the advice', 'Peace groups frame it. Your officers ask what page they are on.', pts({ l: 14, r: -14 })),
    ],
  })),
  home('harbour', state => {
    const targetZone = pick(state, townsOf(state)).id;
    return {
      targetZone,
      title: 'The harbour has been sold twice',
      short: 'Both buyers have a contract and a ribbon.',
      description: `Your ports office has sold the same harbour ${whereOf(state, targetZone)} to two different investors, on the same afternoon. Both have paid. Both have sent scissors, a ribbon and a deputy chairman, and the deputy chairmen have just met.`,
      wait: { turns: 2, text: 'Both of them sue. The harbour is now owned by lawyers, who do not come by ship.', costs: pts({ e: -30, l: -8 }) },
      choices: [
        sure('refund_one', 'Refund one of them', 'With interest, and with the ribbon. Your ports office is moved inland.', pts({ e: -20, l: 12 })),
        dice('let_them_share', 'Let them share it', 55, 'Even days and odd days. It works until the first month with thirty-one.', pts({ e: 30, i: 12 }), pts({ e: -16, l: -12 })),
        dice('sell_again', 'Find a third buyer', 35, 'Three makes it an auction, and an auction is legal. Somebody should check that.', pts({ e: 60 }), pts({ l: -24, e: -10 })),
      ],
    };
  }, hasTown),
  home('island', state => {
    const targetZone = pick(state, zonesOf(state)).id;
    return {
      targetZone,
      title: 'A new island has come up',
      short: 'It is forty metres long. Six flags are on the way.',
      description: `The ice has gone back and left an island ${whereOf(state, targetZone)} that is on no map. It is forty metres long and made of gravel, or of dirty ice, and opinions differ. Six governments have already printed the postcard.`,
      wait: { turns: 3, text: 'Somebody else lands first and names it after his boat. The boat was called Regret.', costs: pts({ i: -16 }) },
      choices: [
        dice('claim_island', 'Raise the flag today', 50, 'If it is gravel, you own an island. If it is ice, your flag is going to Scotland.', pts({ i: 36, e: 12 }), pts({ l: -10, i: -14 })),
        sure('survey_first', 'Send a geologist first', 'She takes a hammer, a sandwich and her time. The answer is expensive and correct.', pts({ e: -14, i: 16 })),
        sure('leave_to_birds', 'Leave it to the birds', 'Four hundred of them had claimed it already, in the traditional way.', pts({ l: 14 })),
      ],
    };
  }, hasZone),
  home('parliament', () => ({
    title: 'Parliament would like to know',
    short: 'They have found the Arctic on the bill.',
    description: 'Your own parliament has read the bill for the Arctic, all ninety pages, and has questions. What is the ice for, what does it cost, and why is there an entry for "snow, imported"? The hearing is public, and there are sandwiches.',
    wait: { turns: 2, text: 'The hearing goes ahead with your photograph on the chair. The photograph is criticised for being evasive.', costs: pts({ l: -18 }) },
    choices: [
      sure('answer_all', 'Answer every question', 'It takes six days. The truth turns out to be dull, which calms everybody.', pts({ l: 20, i: -16 })),
      dice('secret_annex', 'Say that it is secret', 55, 'The snow is a matter of national security. You will have to say so without smiling.', pts({ i: 22, r: 6 }), pts({ l: -18, i: -6 })),
      sure('glacier_trip', 'Take them to a glacier', 'One look, one cold, and nobody asks about the snow again.', pts({ e: -20, l: 14 })),
    ],
  })),
  home('spare_sub', () => ({
    title: 'One submarine too many',
    short: 'You ordered three. Four have arrived.',
    description: 'The shipyard has delivered four submarines instead of three. The fourth is painted, tested and has a crew who will not say who hired them. The bill is attached. The yard does not take returns below the water line.',
    wait: { turns: 2, text: 'It leaves by itself one night. The bill stays.', costs: pts({ e: -26 }) },
    choices: [
      sure('keep_it', 'Keep it', 'A submarine is always useful. The harbour master asks where, and is overruled.', pts({ e: -30, r: 16 })),
      dice('send_back', 'Return it anyway', 55, 'The yard swears that it is not theirs. Turn the paint towards them, and hope.', pts({ e: 22 }), pts({ e: -24, l: -6 })),
      dice('ghost_ship', 'Never mention it', 45, 'A submarine that does not exist can go anywhere. So can the rumour.', pts({ r: 14, i: 26 }), pts({ l: -18, r: -6 })),
      sure('make_museum', 'Turn it into a museum', 'Children love it. The crew stays on as wax figures, and moves only on Mondays.', pts({ e: -16, l: 12, i: 12 })),
    ],
  })),
  home('radio', () => ({
    title: 'A pirate radio reads your cables',
    short: 'Between two songs, with a jingle.',
    description: 'Somewhere on the ice a small radio station reads your diplomatic cables aloud, between accordion music and the weather. It has more listeners than your state broadcaster. The weather is also better.',
    wait: { turns: 2, text: 'They start taking requests. The most wanted cable is about you.', costs: pts({ i: -22, l: -6 }) },
    choices: [
      dice('jam_it', 'Jam the signal', 60, 'Static for everyone. If the aim is off, that includes your own air traffic.', pts({ r: 8, i: 8 }), pts({ r: -14, l: -8 })),
      sure('buy_station', 'Buy the station', 'The new owner is you. The jingle stays, by popular demand.', pts({ e: -24, i: 22 })),
      dice('song_request', 'Send in false cables', 45, 'Every spy in the north is listening. Give them something to write home about.', pts({ i: 44 }), pts({ i: -14, l: -12 })),
    ],
  })),
  home('border', state => {
    const neighbour: FactionId = state.playerFaction === 'eu' ? 'norway' : 'canada';
    return {
      title: 'The border has moved overnight',
      short: 'It was drawn on a glacier. The glacier had plans.',
      description: `The border posts between you and ${named(state, neighbour)} stand on a glacier, and the glacier has slid. By the old law the line runs where the posts are. You have gained two kilometres, a hut and a very surprised customs officer.`,
      wait: { turns: 3, text: 'The posts slide on into a lake. The border is now a matter for divers.', costs: pts({ l: -8, i: -8 }) },
      choices: [
        sure('carry_back', 'Carry the posts back', 'Both sides lift together. There is soup in the hut, whoever\'s hut it is.', { ...pts({ l: 14 }), ...mood([neighbour, -20]) }),
        dice('keep_hut', 'Keep the hut', 50, 'The law is on your side, and so is the slope. For now.', pts({ i: 30, e: 8 }), { ...pts({ l: -14 }), ...mood([neighbour, 25]) }),
        sure('joint_customs', 'Share the officer', 'He stamps with both hands and takes both holidays. He is the happiest man in the north.', { ...pts({ e: -10, i: 14 }), ...mood([neighbour, -10]) }),
      ],
    };
  }),
];

// ---------------------------------------------------------------- with a rival

const against = (id: string, draft: (state: GameState, culprit: Culprit) => Draft, when?: CrisisKind['when']): CrisisKind => ({
  id, ...(when ? { when } : {}),
  make: state => {
    const culprit = culpritOf(state);
    return event(state, id, 'rival_trouble', { instigator: culprit.id, ...draft(state, culprit) });
  },
});

const RIVAL: readonly CrisisKind[] = [
  against('waiver', (_, { say, heat }) => ({
    title: 'Your sanctions have an exception',
    short: 'It is four hundred pages long. The sanctions are six.',
    description: `Your toughest sanctions ever ${say(name => `on ${name} `, '')}have been in force for a month. A clerk has now read the exceptions. They cover oil, gas, ships, ships that look like other ships, and a yacht that is mentioned by name.`,
    wait: { turns: 2, text: 'The yacht arrives, with a band. Your sanctions are played as a waltz.', costs: pts({ l: -16, i: -10 }) },
    choices: [
      sure('close_hole', 'Strike the exceptions', 'The sanctions now work. Your own industry sends its best wishes, through a lawyer.', heat(25, pts({ e: -20, l: 20 }))),
      sure('sign_waiver', 'Sign them quietly', 'On a Friday evening, in small letters. Money makes very little noise.', heat(-20, pts({ e: 28, l: -16 }))),
      dice('blame_printer', 'Blame the printer', 45, 'It always adds four hundred pages. Everybody has had a printer like that.', pts({ l: 8, i: 26 }), pts({ l: -18, i: -8 })),
    ],
  }), hasRival),
  against('satellite', (state, { say, heat }) => {
    const targetZone = pick(state, zonesOf(state)).id;
    return {
      targetZone,
      title: 'Something has fallen from the sky',
      short: 'It is warm, it blinks, and it is not yours.',
      description: `A satellite has come down ${whereOf(state, targetZone)}, nearly in one piece. ${say((_, adjective) => `It is ${adjective}, and its owners say that it was for the weather`, 'Nobody has asked for it back, which is suspicious')}. It has very good cameras for something that looks at clouds.`,
      wait: { turns: 2, text: 'It stops blinking one night. In the morning there are footprints and no satellite.', costs: pts({ i: -16, r: -6 }) },
      choices: [
        dice('open_it', 'Take it apart', 55, 'Your engineers have waited for this since school. So has the small charge inside.', heat(15, pts({ i: 42 })), heat(35, pts({ i: -10, r: -10 }))),
        sure('return_it', 'Send it back wrapped', 'With a ribbon and a note about the weather. You kept a photograph, naturally.', heat(-25, pts({ i: -6 }))),
        dice('auction_it', 'Put it up for auction', 50, 'One careful owner. Bidding opens high, and its makers may bid with a cruiser.', heat(10, pts({ e: 40 })), heat(35, pts({ l: -14 }))),
      ],
    };
  }, hasZone),
  against('balloon', (_, { say, heat }) => ({
    title: 'A balloon with an opinion',
    short: 'It says that it is lost. It has been lost very precisely.',
    description: `A large white balloon is crossing your territory. ${say((_name, adjective) => `Its ${adjective} owners say`, 'A voice on the radio says')} that it studies the wind and has been blown off course. It has been blown over every base you have, in alphabetical order.`,
    choices: [
      dice('shoot_balloon', 'Shoot it down', 70, 'One missile, one balloon. The missile costs more, and missing costs most.', heat(25, pts({ r: 10, l: 6 })), heat(40, pts({ l: -16, r: -6 }))),
      dice('follow_balloon', 'Follow it home', 55, 'Your pilot keeps behind it at walking pace. Nobody has trained for that.', pts({ i: 34 }), pts({ r: -10, i: -8 })),
      sure('wave_balloon', 'Paint a rude word', 'On a roof, forty metres wide. It is the clearest picture they will ever get.', heat(12, pts({ i: 12, l: -4 }))),
      sure('ignore_balloon', 'Wait for the wind', 'It leaves in the evening. It has what it came for, and so have the photographers.', heat(-8, pts({ l: -10, r: -6 }))),
    ],
  })),
  against('two_flags', (state, { id, say, heat }) => ({
    title: 'Two flags on one sea bed',
    short: 'Yours is on the left. It is also the smaller one.',
    description: `Your divers went down to visit your flag at the North Pole and found company. ${say((_, adjective) => `Beside it stands ${article(id!)} ${adjective} one`, 'Beside it stands another, without a label')}, made of titanium, with a little lamp. The commission that decides such things has an opening in nine years.`,
    wait: { turns: 3, text: 'The other flag gets a second lamp. Yours is mentioned in the tourist guide, under "also".', costs: pts({ i: -18 }) },
    choices: [
      sure('bigger_flag', 'Bring a bigger flag', 'With two lamps. The fish have started to avoid the area.', heat(22, pts({ e: -12, i: 22 }))),
      dice('move_flag', 'Move theirs one metre', 40, 'Into a crack. It is a deep crack, and somebody may be filming.', pts({ i: 44 }), heat(38, pts({ l: -14 }))),
      sure('file_papers', 'Write to the commission', `Nineteen kilos of sediment and a covering letter from ${state.factions[state.playerFaction].shortName}.`, pts({ e: -12, l: 16 })),
      sure('share_lamp', 'Ask to share the lamp', 'One bill, two flags. It is the only thing the great powers have agreed on this year.', heat(-24, pts({ i: -8 }))),
    ],
  })),
  against('missile', (_, { id, say, heat }) => ({
    title: 'A missile over the lunch break',
    short: 'A test, they say. It passed. So did the missile.',
    description: `${say((_name, adjective) => `${upper(article(id!))} ${adjective} missile`, 'A missile with no return address')} has flown over your northern coast at noon and into the sea. It was announced in a notice to sailors, in the footnotes, for a different ocean. The soup in four canteens is on the ceiling.`,
    choices: [
      dice('test_ours', 'Test one of yours', 65, 'At dinner time. Yours has not flown since the last anniversary parade.', heat(25, pts({ r: 14, i: 16 })), heat(20, pts({ l: -14, r: -12 }))),
      dice('ring_general', 'Ring their general at home', 55, 'You have the number from a wedding. He may be embarrassed, or proud.', heat(-28, pts({ i: 14 })), pts({ i: -14 })),
      sure('formal_complaint', 'Send them the soup bill', 'Four canteens, one ceiling each. The bill makes every front page.', heat(10, pts({ l: 14 }))),
      sure('say_nothing', 'Say that you saw nothing', 'You also heard nothing. The windows are being replaced for another reason.', heat(-6, pts({ r: -10, l: -8 }))),
    ],
  })),
  against('rescue', (state, { heat }) => {
    const rival = matchRival(state)!;
    return {
      title: 'A rival is stuck and knows you',
      short: 'Sixty researchers in the ice, some of them real.',
      description: `${upper(article(rival))} ${ADJECTIVES[rival]} ship is caught in the ice, two hours from your nearest icebreaker. Sixty researchers are on board. Some have thermometers and some have very short hair. ${upper(named(state, rival))} has not asked for help. It has only mentioned the time, twice.`,
      wait: { turns: 2, text: 'Another country fetches them. There is a parade, and you are thanked for the good visibility.', costs: heat(15, pts({ l: -16 })) },
      choices: [
        sure('fetch_them', 'Go and fetch them', 'No conditions and no cameras. It confuses their ministry for weeks.', heat(-32, pts({ e: -18, l: 16 }))),
        dice('rescue_for_price', 'Name your price', 50, 'One rescue against one look at their charts. They are cold, but they can count.', heat(-5, pts({ i: 42 })), heat(25, pts({ l: -18 }))),
        sure('film_them', 'Bring a film crew', 'The rescue is live, with slow motion. They wave. They have to.', heat(18, pts({ i: 26, l: -4 }))),
      ],
    };
  }, hasRival),
  against('statue', (state, { say, heat }) => {
    const targetZone = pick(state, townsOf(state)).id;
    return {
      targetZone,
      title: 'A gift nine metres tall',
      short: 'It is a statue. It hums at night.',
      description: `${say(name => `${upper(name)} has given`, 'An admirer who gives no name has given')} your harbour ${whereOf(state, targetZone)} a bronze seal, nine metres tall, as a sign of friendship. It is beautifully made. At night it hums, and it always seems to face your radar station.`,
      wait: { turns: 3, text: 'The seal stays, hums and learns a great deal. It is voted the most popular monument in the north.', costs: pts({ i: -18, r: -6 }) },
      choices: [
        sure('thank_you', 'Unveil it with thanks', 'A band, a ribbon, and a note to talk about the weather near it.', heat(-26, pts({ r: -10 }))),
        dice('feed_it', 'Tell it nonsense', 50, 'Officers walk past every hour, discussing plans that do not exist. Some are good.', pts({ i: 40 }), pts({ i: -14, r: -8 })),
        sure('turn_it', 'Turn it round', 'It now faces the sewage works, day and night, in high definition.', heat(12, pts({ l: 8, i: 8 }))),
        dice('melt_it', 'Melt it for the bronze', 60, 'Nine metres is a lot of bronze. Unless it was only paint.', heat(20, pts({ e: 28 })), heat(25, pts({ e: -14, l: -8 }))),
      ],
    };
  }, hasTown),
];

// ---------------------------------------------------------------- friends on the phone

const hasAlly = (state: GameState): boolean => allyOf(state) !== null;

/** The answers "full_support" and "limited_support" are remembered by the friend as such, and any other as being left alone. See rivalMind.ts. */
const friend = (id: string, draft: (state: GameState, ally: FactionId, culprit: Culprit) => Draft, when = hasAlly): CrisisKind => ({
  id, when,
  make: state => {
    const ally = allyOf(state)!;
    return event(state, `ally_${ally}`, 'ally_trouble', draft(state, ally, culpritOf(state)));
  },
});

const says = (ally: FactionId, context: 'victory' | 'threat' | 'defeat'): Result => ({ leaderReaction: { leader: leaderOf(ally), context } });

const ALLY_CALLS: readonly CrisisKind[] = [
  friend('ally_bill', (state, ally) => ({
    title: 'Your ally has sent an invoice',
    short: 'For standing beside you. By the hour.',
    description: `${upper(named(state, ally))} has worked out what it costs to be your friend, and has sent the bill. It lists eleven summits, one exercise and "general reassurance". There is a discount for prompt payment, and a drawing of a door.`,
    wait: { turns: 2, text: 'A reminder arrives, in red. Then the friendship is put on hold, with music.', costs: { ...pts({ i: -18 }), ...mood([ally, 45]) } },
    choices: [
      sure('full_support', 'Pay in full', 'They had not expected that. They frame the cheque and forget to cash it for a week.', { ...pts({ e: -30, l: 6 }), ...mood([ally, -35]), ...says(ally, 'victory') }),
      dice('limited_support', 'Send an invoice back', 50, 'For being stood beside. Yours is longer. One of you has to laugh first.', { ...pts({ e: 20 }), ...mood([ally, -10]) }, { ...pts({ l: -8 }), ...mood([ally, 40]) }),
      sure('lose_bill', 'Lose it in the post', 'It is the fourth thing that week to be lost in the post. The post has asked for a word.', { ...pts({ i: -8 }), ...mood([ally, 30]), ...says(ally, 'threat') }),
    ],
  })),
  friend('ally_guests', (state, ally) => ({
    title: 'Your ally has invited an army',
    short: 'To your place. The guests are on their way.',
    description: `${upper(named(state, ally))} has announced a joint exercise with thirty thousand soldiers. It will be held on your territory, starts on Monday, and is the first you have heard of it. The posters are already up, and they are good posters.`,
    wait: { turns: 2, text: 'They come anyway, find the key under the mat and leave the kitchen in a state.', costs: { ...pts({ e: -20, l: -8 }), ...mood([ally, 20]) } },
    choices: [
      sure('full_support', 'Open the gates', 'Thirty thousand guests and one car park. The bakers of the region retire early.', { ...pts({ e: -26, r: 14 }), ...mood([ally, -30]), ...says(ally, 'victory') }),
      dice('limited_support', 'Move it to their place', 55, 'It is only a small change on the poster. They may even think that it was their idea.', { ...pts({ r: 10, i: 14 }), ...mood([ally, -8]) }, { ...pts({ i: -14 }), ...mood([ally, 35]) }),
      sure('turn_back', 'Cancel it by telegram', 'Nobody has sent a telegram for years. It is framed, and not forgiven.', { ...pts({ i: -10, l: 6 }), ...mood([ally, 40]), ...says(ally, 'defeat') }),
    ],
  })),
  friend('ally_dinner', (state, ally, { say, heat }) => ({
    title: 'Your ally had dinner with a rival',
    short: 'There were candles. There was a second dessert.',
    description: `${upper(named(state, ally))} has been seen at dinner with ${say(name => name, 'somebody who is no friend of yours')}. It lasted four hours. There were candles, and a map under the bread basket. Asked about it, your ally says that they only talked about fish.`,
    wait: { turns: 2, text: 'There is a breakfast.', costs: { ...pts({ i: -24 }), ...mood([ally, 25]) } },
    choices: [
      sure('full_support', 'Invite them to a better one', 'Seven courses and no questions. Trust is expensive, and so is the lobster.', { ...pts({ e: -24, i: 12 }), ...mood([ally, -35]), ...says(ally, 'victory') }),
      dice('limited_support', 'Ask what was under the bread', 60, 'Straight out, on the phone. Friends can take a question. Mostly.', { ...pts({ i: 30 }), ...mood([ally, -5]) }, { ...pts({ i: -8 }), ...mood([ally, 35]) }),
      dice('bribe_waiter', 'Talk to the waiter', 45, 'He heard everything. He also works for four other governments, and tells you so.', heat(8, pts({ i: 42 })), { ...pts({ l: -16 }), ...mood([ally, 40]), ...says(ally, 'threat') }),
    ],
  })),
];

// ---------------------------------------------------------------- in orbit

const inOrbit = (state: GameState): boolean => tierOf(state, state.playerFaction) > 0;

/** Only for a power that has something up there. */
const ORBIT: readonly CrisisKind[] = [
  home('debris', () => ({
    title: 'One satellite is now four hundred',
    short: 'None of the pieces is answering.',
    description: 'An old weather satellite has come apart over the Pole. The four hundred pieces travel at seven kilometres a second, towards yours. Nobody admits to owning it, although it has a flag on it. There are now also four hundred flags.',
    choices: [
      sure('move_all', 'Move out of the way', 'It costs fuel. The manual calls this a manoeuvre and the crew calls it ducking.', pts({ e: -26, l: 4 })),
      dice('hold_course', 'Hold the course', 60, 'Space is very large. So was the harbour, says the navy.', pts({ i: 24 }), pts({ e: -20, wait: 3 })),
      dice('send_net', 'Catch it with a net', 40, 'It has worked in a film. The film had a sequel, and the net was not in it.', pts({ l: 18, i: 26 }), pts({ l: -10, wait: 2 })),
    ],
  }), inOrbit),
  home('rocket', () => ({
    title: 'The rocket came back early',
    short: 'It is not one of those that are meant to.',
    description: 'Your rocket rose for forty seconds, thought about it and lay down in a lake. Nobody is hurt. The press office has called it a rapid unplanned swim, and the lake would like to know who pays for the fish.',
    wait: { turns: 2, text: 'The video has a soundtrack now. The rocket keeps the beat rather well.', costs: pts({ l: -12, wait: 2 }) },
    choices: [
      sure('inquiry', 'Hold a proper inquiry', 'It finds a loose bolt and a tight deadline. No launch until both are fixed.', pts({ l: 10, wait: 3 })),
      dice('launch_anyway', 'Blame the lake', 50, 'It was not on the map. It is now, and rather wider than before.', pts({ i: 26 }), pts({ l: -16, wait: 2 })),
      sure('pay_overtime', 'Pay for overtime', 'A new rocket in a week. The engineers are given pizza, money and no windows.', pts({ e: -30 })),
    ],
  }), inOrbit),
  home('billionaire', state => {
    const mine = state.playerFaction === 'usa';
    return {
      title: 'A billionaire has an opinion',
      short: 'It came at three in the morning, and it has a poll.',
      description: `A billionaire who owns a great many satellites has read half an article about the Arctic. He has ${mine
        ? `switched ${SATELLITES.usa} off over the Pole, to help everybody calm down`
        : 'offered to run your satellites for you, and has told ninety million people that you said yes'}. The poll on it closes tonight. Option two is a picture of a dog.`,
      wait: { turns: 2, text: 'The dog wins.', costs: pts({ l: -10, i: -12 }) },
      choices: [
        sure('flatter', 'Tell him he is right', 'He is delighted, and has a second opinion before you have hung up.', pts({ i: 14, l: -8 })),
        dice('vote_dog', 'Vote for the dog', 55, 'So does your whole ministry, from home. It may carry the day, or be traced.', pts({ i: 30, l: 6 }), pts({ l: -14 })),
        dice('read_contract', 'Read him his contract', 65, 'All four hundred pages, on speaker. He signed page one.', pts({ l: 14, i: 10 }), pts({ i: -14, wait: 2 })),
      ],
    };
  }, inOrbit),
];

// ---------------------------------------------------------------- earlier answers

/** What the player answered to this crisis, once it is long enough ago to come back. */
const given = (state: GameState, id: string): GivenAnswer | null => {
  const answer = state.crisisMarks?.answers?.[id];
  return answer && state.turn - answer.turn >= COMES_BACK_AFTER ? answer : null;
};

const later = (id: string, of: string, draft: (state: GameState, answer: GivenAnswer) => Draft, fits: (answer: GivenAnswer, state: GameState) => boolean = () => true): CrisisKind => ({
  id,
  when: state => {
    const answer = given(state, of);
    return !!answer && fits(answer, state);
  },
  make: state => event(state, id, 'follow_up', draft(state, given(state, of) ?? { turn: state.turn, choice: 'timeout', worked: false })),
});

const BOOK_ABOUT: Record<string, string> = {
  deny_everything: 'Chapter one is called "The government that had never heard of me"',
  negotiate_release: 'Chapter one is about a bridge at night, and names everybody who stood on it',
  public_demand: 'Chapter one is about your podium, and is not kind to the photograph',
};

/** Crises that remember what the player answered to an earlier one. They come sooner than the others once they fit. */
export const FOLLOW_UPS: readonly CrisisKind[] = [
  later('spy_book', 'spy', (_, answer) => ({
    title: 'The bird expert has written a book',
    short: 'It has very few birds in it.',
    description: `The bird expert who was arrested on turn ${answer.turn} is a free man with a publisher. ${BOOK_ABOUT[answer.choice] ?? 'Chapter one is about waiting for you to call'}. There are photographs, an index of code names and, on page two hundred, one bird.`,
    wait: { turns: 2, text: 'It is a bestseller. The bird on page two hundred gets its own series.', costs: pts({ l: -14, i: -10 }) },
    choices: [
      sure('buy_all', 'Buy every copy', 'The first printing is gone in an hour. The publisher is thrilled, and prints a second.', pts({ e: -26, i: 8 })),
      dice('write_review', 'Review it as fiction', 55, 'Charming, says your ministry, but the plot is hard to believe.', pts({ l: 8, i: 22 }), pts({ l: -16 })),
      sure('hire_him_back', 'Give him his job back', 'As official counter of birds. He turns out to be very good at it.', pts({ i: 16, l: -6 })),
    ],
  })),
  later('general_raise', 'defector', (_, answer) => ({
    title: 'Your general wants a third suitcase',
    short: 'The one who changed sides. He has had an offer.',
    description: `The general you brought over on turn ${answer.turn} is unhappy. The flat is small, the fish is wrong, and somebody has offered him more. He mentions that he now knows your secrets as well, and that he has always travelled light.`,
    wait: { turns: 2, text: 'He leaves on a Tuesday, with all three suitcases and your best corkscrew.', costs: pts({ i: -24, r: -8 }) },
    choices: [
      sure('bigger_flat', 'Give him a bigger flat', 'With a sea view, so that he can watch what he used to command.', pts({ e: -26, i: 16 })),
      dice('call_bluff', 'Help him pack', 55, 'Fold his shirts, slowly. Nobody else may want a man who has done it twice.', pts({ i: 26, l: 8 }), pts({ i: -22, r: -10 })),
      dice('let_him_go_wrong', 'Let him take false plans', 45, 'He goes, and they go with him. He was a trap with references once before.', pts({ i: 48 }), pts({ l: -10, r: -14 })),
    ],
  }), ({ choice, worked }) => choice === 'accept_defector' && worked),
  later('mural', 'blockade', (_, answer) => ({
    title: 'The mural is finished',
    short: 'You asked for a mural. You are in it.',
    description: `On turn ${answer.turn} you answered a road block with a consultation, a hotline and a mural. The mural is now done. It is twelve metres long, it shows you digging, and it is by far the best thing your consultation has produced. The communities would still like an answer.`,
    wait: { turns: 2, text: 'The mural wins a prize. The jury praises the empty chair in the corner, which is yours.', costs: pts({ l: -16 }) },
    choices: [
      sure('answer_now', 'Give the real answer', 'A contract, a share and a date. It is what they asked for the first time, plus interest.', pts({ e: -28, l: 28 })),
      dice('open_mural', 'Open it with a speech', 40, 'Stand in front of yourself and smile. It worked for exactly one mayor, once.', pts({ i: 30, l: 8 }), pts({ l: -18 })),
      sure('paint_over', 'Paint over it', 'White is a very Arctic colour. The photographs are not white.', { ...pts({ l: -22 }), ...mood(['indigenous', 30]) }),
    ],
  }), ({ choice }) => choice === 'token_concessions'),
  later('cafe_full', 'ship', (_, answer) => {
    const owner = answer.who ?? 'russia';
    return {
      title: 'The café on the ship is full',
      short: 'There is a queue, a menu and a letter from the owner.',
      description: `The café you opened on the arrested ship on turn ${answer.turn} has a queue down the quay. The ${ADJECTIVES[owner]} owner of the ship has written. He wants his bridge back, or half of the waffles, and he has put the waffles first.`,
      wait: { turns: 2, text: 'The owner opens a café of his own, opposite. It has a real bridge.', costs: pts({ i: -12, e: -8 }) },
      choices: [
        sure('second_deck', 'Open a second deck', 'Lunch in the engine room. The inspector is worried, and books a table.', { ...pts({ e: 18 }), ...mood([owner, 18]) }),
        sure('half_waffles', 'Share the waffles', 'The first treaty between your countries that is signed in syrup.', mood([owner, -35])),
        dice('sail_cafe', 'Go on tour with it', 45, 'A ship can also sail. That would be brilliant, or an escape.', pts({ i: 42, e: 12 }), { ...pts({ l: -12, i: -10 }), ...mood([owner, 25]) }),
      ],
    };
  }, ({ choice, who }) => choice === 'open_cafe' && !!who),
  {
    ...friend('ally_again', (state, ally) => {
      const answer = given(state, 'ally');
      const helped = answer?.choice === 'full_support';
      const some = answer?.choice === 'limited_support';
      return {
        title: 'Your ally remembers the last call',
        short: helped ? 'You sent the fleet. They have baked something.' : some ? 'You sent a band. They still hum the tune.' : 'You did not come. Now they need nothing, they say.',
        description: `${upper(named(state, ally))} is on the phone again. ${helped ? `You sent the fleet on turn ${answer!.turn}, and nobody has forgotten it. This time your ally does not want anything. It has something to offer, and it has baked`
          : some ? `You sent one ship and a band on turn ${answer!.turn}. The band was good, and your ally says so for quite a long time before it says anything else`
            : `You left it alone on turn ${answer?.turn ?? state.turn}. Your ally mentions this in the first sentence, and again in the second, and then asks how you are`}.`,
        wait: { turns: 2, text: 'It rings for a while. Then your ally writes the number of somebody else on the drawer.', costs: { ...pts({ i: -16 }), ...mood([ally, 30]) } },
        choices: helped ? [
          sure('full_support', 'Accept the harbour', 'Free berths for your ships, for as long as the cake lasts. It is a large cake.', { ...pts({ r: 12, e: 8 }), ...mood([ally, -15]), ...says(ally, 'victory') }),
          sure('limited_support', 'Ask for a word in private', 'They know things about the neighbours, and they are in the mood to talk.', { ...pts({ i: 28 }), ...mood([ally, -5]) }),
          dice('push_luck', 'Ask for both', 45, 'And the recipe. Gratitude has a limit, and nobody has ever seen the sign.', { ...pts({ r: 14, i: 34 }) }, { ...pts({ i: -12 }), ...mood([ally, 30]) }),
        ] : [
          sure('full_support', 'Turn up in person', 'With flowers, late, but in uniform. It is expensive and it is noticed.', { ...pts({ e: -26, l: 8 }), ...mood([ally, -40]), ...says(ally, 'victory') }),
          dice('limited_support', 'Say that the line was bad', 50, 'It was a very bad line. It may have been the bath.', { ...pts({ i: 16 }), ...mood([ally, -20]) }, { ...pts({ l: -10 }), ...mood([ally, 35]) }),
          sure('hang_up', 'Say wrong number', 'In your own voice. They have known it for seventy years.', { ...pts({ i: -14 }), ...mood([ally, 45]), ...says(ally, 'defeat') }),
        ],
      };
    }),
    when: state => hasAlly(state) && given(state, 'ally') !== null && given(state, 'ally')!.who === allyOf(state),
  },
];

/** Drawn like those in drama.ts. */
export const MORE_CRISES: readonly CrisisKind[] = [...HOME, ...RIVAL, ...ALLY_CALLS, ...ORBIT];
