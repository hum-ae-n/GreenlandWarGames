// Who leads which power, and the words that may be needed before the first turn has ended: how a match opens and how the
// telephone is answered. What leaders say about events is in features/leaders/lines.ts and is fetched with the first End turn.
// All of it is spoken through app/leaderLines.ts, all of it is satire, and none of it is a quote.
// {x} is the thing a line is about, {X} the same at the start of a sentence.

import type { LeaderId } from '../components/PixelArt';
import type { FactionId, TensionLevel } from '../types/game';

export interface LeaderPersonality {
  id: LeaderId;
  factionId: FactionId | string;
  name: string;
  title: string;
}

export const LEADERS: Record<LeaderId, LeaderPersonality> = {
  trump: {
    id: 'trump',
    factionId: 'usa',
    name: 'Donald Trump',
    title: 'President of the United States',
  },

  putin: {
    id: 'putin',
    factionId: 'russia',
    name: 'Vladimir Putin',
    title: 'President of the Russian Federation',
  },

  xi: {
    id: 'xi',
    factionId: 'china',
    name: 'Xi Jinping',
    title: 'President of the People\'s Republic of China',
  },

  kim: {
    id: 'kim',
    factionId: 'north_korea',
    name: 'Kim Jong Un',
    title: 'Supreme Leader of the DPRK',
  },

  burnham: {
    id: 'burnham',
    factionId: 'uk',
    name: 'Andy Burnham',
    title: 'Prime Minister of the United Kingdom',
  },

  macron: {
    id: 'macron',
    factionId: 'france',
    name: 'Emmanuel Macron',
    title: 'President of France until May 2027',
  },

  merz: {
    id: 'merz',
    factionId: 'germany',
    name: 'Friedrich Merz',
    title: 'Chancellor of Germany',
  },

  carney: {
    id: 'carney',
    factionId: 'canada',
    name: 'Mark Carney',
    title: 'Prime Minister of Canada',
  },

  nato_chief: {
    id: 'nato_chief',
    factionId: 'nato',
    name: 'NATO Secretary General',
    title: 'Speaks for thirty-two allies',
  },

  eu_president: {
    id: 'eu_president',
    factionId: 'eu',
    name: 'Ursula von der Leyen',
    title: 'President of the European Commission',
  },

  frederiksen: {
    id: 'frederiksen',
    factionId: 'denmark',
    name: 'Mette Frederiksen',
    title: 'Prime Minister of Denmark',
  },
  nielsen: {
    id: 'nielsen',
    factionId: 'denmark',
    name: 'Jens-Frederik Nielsen',
    title: 'Prime Minister of Greenland',
  },

  store: {
    id: 'store',
    factionId: 'norway',
    name: 'Jonas Gahr Støre',
    title: 'Prime Minister of Norway',
  },

  stubb: {
    id: 'stubb',
    factionId: 'finland',
    name: 'Alexander Stubb',
    title: 'President of Finland',
  },

  modi: {
    id: 'modi',
    factionId: 'india',
    name: 'Narendra Modi',
    title: 'Prime Minister of India',
  },

  erdogan: {
    id: 'erdogan',
    factionId: 'turkey',
    name: 'Recep Erdogan',
    title: 'President of Türkiye',
  },

  indigenous_elder: {
    id: 'indigenous_elder',
    factionId: 'indigenous',
    name: 'Permanent Participant',
    title: 'Has sat through every meeting since 1996',
  },

  lukashenko: {
    id: 'lukashenko',
    factionId: 'belarus',
    name: 'Alexander Lukashenko',
    title: 'President of Belarus',
  },
};

/**
 * What a line is about. The power on the map called Greenland has two voices: its own prime minister speaks about its
 * zones, its votes and the crisis over Greenland ("home"), the Danish one about treaties, sanctions and fleets ("state").
 */
export type VoiceTopic = 'home' | 'state';

const VOICES: Partial<Record<FactionId, LeaderId>> = {
  usa: 'trump',
  russia: 'putin',
  china: 'xi',
  eu: 'eu_president',
  canada: 'carney',
  denmark: 'nielsen',
  norway: 'store',
  nato: 'nato_chief',
  indigenous: 'indigenous_elder',
};

/** Who speaks for a power. The topic only matters for Greenland, and without one it speaks for itself. */
export const getLeaderForFaction = (factionId: FactionId, topic: VoiceTopic = 'home'): LeaderId | null =>
  factionId === 'denmark' && topic === 'state' ? 'frederiksen' : VOICES[factionId] ?? null;

/** When the player asks to talk: about something they remember, about their plans, or about how things stand. */
export interface Talk {
  /** {x} is the deed. */
  slight: readonly string[];
  favour: readonly string[];
  /** {x} is the name of the public agenda. */
  agenda: readonly string[];
}

export const TALK: Partial<Record<LeaderId, Talk>> = {
  trump: {
    slight: ['You want to talk? {x}. Start with sorry. End with sorry too.', '{x}. I bring it up at dinner. Every dinner.'],
    favour: ['{x}. That gets you five minutes. For most people it is two.', '{x}. I remember nice things. There are so few of them.'],
    agenda: ['The plan is called {x}. Great name. I had them test it on ships.', '{x}: it means our ships go where they like. Yours can wave.'],
  },
  putin: {
    slight: ['You call, and I think: {x}. Then I think about something colder.', '{x}. Speak. I am listening. I am always listening.'],
    favour: ['{x}. For this the kettle is on. Sit down.', '{x}. So you may ask one question. Not that one.'],
    agenda: ['{x} is not a secret. It is a warning with a nice cover.', 'You ask about {x}. A wall is only a wall. Stay on your side and it is even pretty.'],
  },
  xi: {
    slight: ['Before we begin: {x}. The chair you are sitting on has been lowered.', '{x}. We can still speak. We shall simply speak more slowly.'],
    favour: ['{x}. The good tea has been brought out. It is a very good tea.', '{x}. A door opened once is easier to open again.'],
    agenda: ['{x} passes your house. Would you like a station?', 'You ask about {x}. It begins with one port. It does not end.'],
  },
  eu_president: {
    slight: ['We may talk, but first item on the agenda: {x}. Second item: the same.', '{x}. You have ten minutes, and three interpreters who are disappointed in you.'],
    favour: ['{x}. I have moved you to the table with biscuits.', '{x}. I mentioned it to the council. Somebody smiled. It is in the minutes.'],
    agenda: ['{x}. It is our motto, and it is printed on every door. Do sign something.', 'You want to know about {x}? Splendid. I have brought the long version.'],
  },
};

/** How a leader answers at each level of tension. {x} is the level itself. */
export const STANCE: Partial<Record<LeaderId, Record<TensionLevel, readonly string[]>>> = {
  trump: {
    cooperation: ['You and me, {x}. The good kind. The kind with a photographer.', 'We have {x}. I would call it a friendship, but my lawyers prefer a word they can bill.'],
    competition: ['It is {x}, and I like winning those. Bring snacks.', 'A little {x} is healthy. For me.'],
    confrontation: ['This is {x} now. You started it. I have a chart somewhere.', 'They told me the word is {x}. I said, use a bigger font.'],
    crisis: ['We are in a {x}, and I have the red phone right here. It is very red.', 'A {x}? I call it Thursday. But do back off.'],
    conflict: ['You wanted {x}. You got the deluxe version.', 'It is {x} now. I am winning it. Do not look at the map.'],
  },
  putin: {
    cooperation: ['Our {x} is warm. I check the thermometer each morning.', '{x} suits us. I almost forgot which file is yours.'],
    competition: ['Call it {x}. I call it stretching.', 'In a {x} there is a first and there is a memory.'],
    confrontation: ['This is {x}. You stand very close to the edge of my patience, and it is icy.', 'We have reached {x}. I did not bring a chair for you.'],
    crisis: ['In a {x} the quiet one wins. Listen. Do you hear me? No.', 'This {x} has one exit. I am leaning on the door.'],
    conflict: ['We are in open {x}. Talk is what we do while the guns reload.', 'You chose {x}. I would have chosen soup.'],
  },
  xi: {
    cooperation: ['Our {x} grows. We water it on Tuesdays.', '{x} is a bridge with two ends. Ours has a gift shop.'],
    competition: ['Friendly {x} is welcome. We have trained for it since 1405.', 'We see this as {x}. You may see it as a head start. For us.'],
    confrontation: ['The word in the report is {x}. The word in the draft was ruder.', '{x} benefits nobody. We have checked twice, in case it benefits us.'],
    crisis: ['In a {x}, the wise person counts to ten. We are at nine.', 'This {x} is on the agenda. So is your seat at the table.'],
    conflict: ['We regret this {x}. Regret is all we have left in the diplomatic cupboard.', 'You have brought {x} to a trade meeting. That is very poor manners.'],
  },
  eu_president: {
    cooperation: ['Our {x} is a model. I have it on a poster next to the lift.', 'With such {x} we may soon agree on lunch.'],
    competition: ['We welcome fair {x}. The rules are four hundred pages. You go first.', 'It is only {x}. We keep the receipts all the same.'],
    confrontation: ['We are in {x}. I have changed into my serious scarf.', 'I dislike {x}. The seating plan becomes impossible.'],
    crisis: ['This is a {x}, and I have called a summit about when to hold the summit.', 'In a {x} Europe acts as one. Please hold, one of us is in the bathroom.'],
    conflict: ['We are in open {x}. The strongly worded letter now has a stamp on it.', 'This {x} ends at a table. I own the table. It seats twenty-seven and nobody agrees where.'],
  },
  carney: {
    cooperation: ['Our {x} yields steady returns. Let us not get creative.'],
    competition: ['A bit of {x} never hurt anyone who kept a reserve.'],
    confrontation: ['This {x} is a poor use of capital. Yours, mostly.'],
    crisis: ['In a {x} I speak slowly. Can you hear how slowly I am speaking?'],
    conflict: ['We are in {x}. I am still sorry. I am also still shooting.'],
  },
  frederiksen: {
    cooperation: ['We have {x}. I like you. That is all, go home.'],
    competition: ['It is {x}. Fine. Greenland is still not on the shelf.'],
    confrontation: ['This is {x}. I am saying so to your face. You are welcome.'],
    crisis: ['We are in a {x}. I have put on my other boots.'],
    conflict: ['It is {x}. There are few of us, and we know every rock.'],
  },
  nielsen: {
    cooperation: ['We have {x}. You call before you come. We tell other countries about you.', 'It is {x}, like between neighbours, only with more sea.'],
    competition: ['It is {x}. Everybody is suddenly very fond of us. Please form a queue.', 'You call it {x}. I call it the third delegation this week.'],
    confrontation: ['This is {x}. I am saying no slowly now, so that it can be translated.', 'We are in {x}. You have been moved to the small meeting room.'],
    crisis: ['A {x}, then. Before you shout: who decides here? Take your time.', 'We have a {x}, and you have still not filled in the form.'],
    conflict: ['Open {x}. You have brought a whole fleet to a town with eleven taxis.', 'This is {x}. I had so hoped that you would read the agreement first.'],
  },
  store: {
    cooperation: ['Good {x} is like good weather. We say little and go outside.'],
    competition: ['We do not mind {x}. We have won it on skis for a century.'],
    confrontation: ['This is {x}. I am raising an eyebrow. Few have seen it.'],
    crisis: ['A {x}, then. The coast guard has finished its coffee.'],
    conflict: ['We are in {x}. Dress warmly.'],
  },
  nato_chief: {
    cooperation: ['{x}! I love it. I have a slide. I have forty slides.'],
    competition: ['We are ready for {x}. We are ready for lunch too. We are always ready.'],
    confrontation: ['I call this {x}. Thirty-two countries call it a bad idea.'],
    crisis: ['In a {x} my phone rings thirty-two times. Make it stop.'],
    conflict: ['This is open {x}. An attack on one is a very long meeting for all.'],
  },
  indigenous_elder: {
    cooperation: ['We have {x}. I have waited thirty years to write that word in the right column.'],
    competition: ['You call it {x}. We call it the part of the meeting before lunch.'],
    confrontation: ['This is {x}. I have sat opposite better scowls than yours, and for longer.'],
    crisis: ['A {x}. Good. Now perhaps somebody will answer the letter we sent in 2009.'],
    conflict: ['It is {x}. We live here. You are commuting.'],
  },
};

/** The first words of a match, by the power the player leads. {x} is that power. */
export const OPENINGS: Partial<Record<FactionId, readonly string[]>> = {
  usa: [
    'So {x} has found the Arctic on a map. We have lived in it for some time. Mind the step.',
    '{X} has come north. I have cleared my calendar, and also the sea.',
  ],
  russia: [
    'So, {x}. Big coast, very big. I have a bigger map, though. Let us see who colours it in.',
    '{X}! You have the ice, I have the ideas. This is going to be good television.',
  ],
  china: [
    '{X} in the Arctic? It is a long walk from the beach. I admire the shoes, though.',
    'I hear {x} is near-Arctic now. By that rule I am near-tall. Let us see how it goes.',
  ],
  eu: [
    '{X} has come north. Tell me when all of you agree on the direction.',
    'Welcome, {x}. I count twenty-seven coats and no zones. We shall all be very polite.',
  ],
};

/** How a leader takes the player's answer in a crisis. */
export type CrisisTone = 'threat' | 'negotiation' | 'victory' | 'defeat';
