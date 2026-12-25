// Who leads which power, and a few stock lines for places that know nothing about the occasion.
// Everything with a cause is in features/leaders/lines.ts and spoken through app/leaderLines.ts. All of it is satire, none of it is a quote.

import { cosmeticPick } from '../utils/random';
import type { LeaderId } from '../components/PixelArt';
import type { FactionId } from '../types/game';

export interface LeaderPersonality {
  id: LeaderId;
  factionId: FactionId | string;
  name: string;
  title: string;
  greetings: string[];
  threats: string[];
  negotiations: string[];
}

export const LEADERS: Record<LeaderId, LeaderPersonality> = {
  trump: {
    id: 'trump',
    factionId: 'usa',
    name: 'Donald Trump',
    title: 'President of the United States',
    greetings: [
      "Look, we have the best Arctic strategy, everyone says so. The best.",
      "America is WINNING in the Arctic. Huge success!",
      "We found the Arctic. Nobody was using it properly. Believe me.",
    ],
    threats: [
      "If you don't back off, there will be consequences. Big consequences. The biggest you've ever seen.",
      "Bad move. Very bad. We have options - tremendous options.",
      "This is a DISASTER for you. Total disaster. We're watching.",
    ],
    negotiations: [
      "Let's make a deal. I make the best deals.",
      "We can work something out. Something beautiful.",
      "I think we can be friends. Good friends. The best friends.",
    ],
  },

  putin: {
    id: 'putin',
    factionId: 'russia',
    name: 'Vladimir Putin',
    title: 'President of the Russian Federation',
    greetings: [
      "The Arctic has always been Russia's. This is simply historical fact.",
      "Russia will defend its interests with all means necessary.",
      "We seek stability in the Arctic... on our terms.",
    ],
    threats: [
      "Russia has means of responding that you cannot imagine.",
      "Do not test our resolve. The consequences would be... unfortunate.",
      "We have made our position clear. Further provocation will be met with force.",
    ],
    negotiations: [
      "Perhaps we can find... mutual understanding.",
      "Russia is open to discussions between equals.",
      "There may be room for compromise. Perhaps.",
    ],
  },

  xi: {
    id: 'xi',
    factionId: 'china',
    name: 'Xi Jinping',
    title: 'President of the People\'s Republic of China',
    greetings: [
      "China seeks peaceful development of the Polar Silk Road.",
      "We are a near-Arctic state with legitimate interests.",
      "Cooperation benefits all parties. China offers partnership.",
    ],
    threats: [
      "China will not be excluded from Arctic governance.",
      "Attempts to contain China will fail, as they always have.",
      "We have many ways to protect our investments.",
    ],
    negotiations: [
      "China proposes a win-win solution.",
      "Let us find common ground through dialogue.",
      "Investment and infrastructure can benefit all.",
    ],
  },

  kim: {
    id: 'kim',
    factionId: 'north_korea',
    name: 'Kim Jong Un',
    title: 'Supreme Leader of the DPRK',
    greetings: [
      "The DPRK demands its rightful place in Arctic affairs!",
      "Juche guides our Arctic ambitions!",
      "The imperialists will not exclude us!",
    ],
    threats: [
      "Our missiles can reach anywhere! ANYWHERE!",
      "The enemies of Korea will face total destruction!",
      "You underestimate the power of Juche ideology!",
    ],
    negotiations: [
      "Perhaps... if sufficient inducements are offered...",
      "The DPRK is open to mutually beneficial arrangements.",
      "Sanctions must be lifted. Then we can talk.",
    ],
  },

  burnham: {
    id: 'burnham',
    factionId: 'uk',
    name: 'Andy Burnham',
    title: 'Prime Minister of the United Kingdom',
    greetings: [
      "Morning. I came by public transport, so I have been here since yesterday.",
      "The north has been overlooked for years. I mean my north, but yours too.",
      "Right. Who is in charge of buses up here?",
    ],
    threats: [
      "I am disappointed, and I have a whole kingdom to be disappointed with.",
      "We will put this to our allies. They will put it to a subcommittee. Tremble.",
      "That is out of order. So are most of our lifts, but this I mind.",
    ],
    negotiations: [
      "Let us sort it out like grown-ups. I will bring sandwiches.",
      "Give the region a say and a train. It works more often than you would think.",
      "There is a deal here. It is under the timetable somewhere.",
    ],
  },


  macron: {
    id: 'macron',
    factionId: 'france',
    name: 'Emmanuel Macron',
    title: 'President of France until May 2027',
    greetings: [
      "France has historic Arctic interests we intend to protect.",
      "European strategic autonomy extends to the High North.",
      "We must find our own path, not simply follow others.",
    ],
    threats: [
      "France will not be intimidated.",
      "Europe must show strength when challenged.",
      "This requires a firm European response.",
    ],
    negotiations: [
      "France proposes a European-led initiative.",
      "Diplomacy remains our preferred approach.",
      "Let us find a solution worthy of great nations.",
    ],
  },

  merz: {
    id: 'merz',
    factionId: 'germany',
    name: 'Friedrich Merz',
    title: 'Chancellor of Germany',
    greetings: [
      "Germany is back. We are only waiting for the permit.",
      "I have a clear position on the Arctic. It is being coordinated.",
      "We take this very seriously. There is a folder.",
    ],
    threats: [
      "I shall speak plainly. The plain version will be ready on Friday.",
      "Germany will not accept this, subject to the budget committee.",
      "You leave us no choice, and we had just agreed on one.",
    ],
    negotiations: [
      "We can agree at once, once my partners have agreed that we can agree.",
      "I propose a compromise. I have three, one for each party.",
      "Let us be pragmatic, in the correct order.",
    ],
  },


  carney: {
    id: 'carney',
    factionId: 'canada',
    name: 'Mark Carney',
    title: 'Prime Minister of Canada',
    greetings: [
      "Canada's Arctic assets represent significant strategic value.",
      "The Northwest Passage is Canadian sovereign territory. Full stop.",
      "We're taking a measured approach to Arctic development.",
    ],
    threats: [
      "Canada has the economic tools to respond appropriately.",
      "This threatens Canadian interests. We will act decisively.",
      "Don't underestimate Canada's resolve on sovereignty.",
    ],
    negotiations: [
      "Let's discuss the economics of cooperation.",
      "Canada is open to mutually beneficial arrangements.",
      "A sensible framework benefits all Arctic stakeholders.",
    ],
  },

  nato_chief: {
    id: 'nato_chief',
    factionId: 'nato',
    name: 'NATO Secretary General',
    title: 'Speaks for thirty-two allies',
    greetings: [
      "NATO remains vigilant in the High North.",
      "Collective defense extends to all our territory.",
      "We seek dialogue but prepare for any eventuality.",
    ],
    threats: [
      "Article 5 is clear and will be honored.",
      "Any attack on a member is an attack on all.",
      "NATO has capabilities that should not be tested.",
    ],
    negotiations: [
      "NATO supports diplomatic solutions.",
      "We are open to confidence-building measures.",
      "Transparency can reduce tensions.",
    ],
  },

  eu_president: {
    id: 'eu_president',
    factionId: 'eu',
    name: 'Ursula von der Leyen',
    title: 'President of the European Commission',
    greetings: [
      "Welcome. Please take a seat, a badge and twenty-four copies of the agenda.",
      "Europe speaks with one voice. It is a choir, so do give us a moment.",
      "I have read your strategy. I have also read ours, which took longer.",
    ],
    threats: [
      "We shall use every tool in the box. We are currently harmonising the box.",
      "Do not mistake our procedures for patience. There is a separate procedure for patience.",
      "I have twenty-seven signatures and one very sharp pencil.",
    ],
    negotiations: [
      "Let us find common ground. We have a map of it, with stars around the edge.",
      "I can offer you a compromise. It has already disappointed everybody equally.",
      "We agree in principle. In practice we agree on Thursday.",
    ],
  },

  frederiksen: {
    id: 'frederiksen',
    factionId: 'denmark',
    name: 'Mette Frederiksen',
    title: 'Prime Minister of Denmark',
    greetings: [
      "Greenland is part of the Kingdom of Denmark.",
      "We respect Greenlandic self-governance.",
      "Denmark will protect its Arctic territories.",
    ],
    threats: [
      "Greenland is not for sale. Period.",
      "Denmark will defend its territorial integrity.",
      "This is unacceptable interference.",
    ],
    negotiations: [
      "We're open to cooperation on Arctic matters.",
      "Greenland's voice must be heard in these discussions.",
      "Let's find solutions that benefit all.",
    ],
  },
  nielsen: {
    id: 'nielsen',
    factionId: 'denmark',
    name: 'Jens-Frederik Nielsen',
    title: 'Prime Minister of Greenland',
    greetings: [
      "Welcome to Greenland. Yes, it is taken. By us.",
      "You are the fourth delegation this week. Take a number and a coffee.",
      "Before you begin, who decides here? Good. Then we can talk.",
    ],
    threats: [
      "No. I can say it in three languages, and it is short in all of them.",
      "You have mistaken a large island for an empty one.",
      "Please read the agreement again. This time do it before the press conference.",
    ],
    negotiations: [
      "We are open for business. Open and for sale are two different words.",
      "Tell me when, how large and what for. I will write it down. I have space.",
      "We can agree on this. Then we can agree on what we agreed.",
    ],
  },


  store: {
    id: 'store',
    factionId: 'norway',
    name: 'Jonas Gahr Støre',
    title: 'Prime Minister of Norway',
    greetings: [
      "Norway is committed to responsible Arctic stewardship.",
      "The High North is Norway's most important strategic area.",
      "We balance NATO membership with Arctic dialogue.",
    ],
    threats: [
      "Norwegian sovereignty in the Arctic is absolute.",
      "We will not accept violations of our waters.",
      "NATO stands behind Norwegian interests.",
    ],
    negotiations: [
      "Norway has long experience in Arctic diplomacy.",
      "Dialogue has served us well with all our neighbors.",
      "Let's find practical solutions.",
    ],
  },

  stubb: {
    id: 'stubb',
    factionId: 'finland',
    name: 'Alexander Stubb',
    title: 'President of Finland',
    greetings: [
      "Finland brings Arctic expertise and NATO solidarity.",
      "We know how to work with all Arctic partners.",
      "Stability in the Arctic benefits everyone.",
    ],
    threats: [
      "Finland will defend every meter of its territory.",
      "NATO's newest member is fully committed.",
      "Our border is Europe's border.",
    ],
    negotiations: [
      "Finland has channels others might lack.",
      "We believe in dialogue even in difficult times.",
      "Let's explore all options.",
    ],
  },

  modi: {
    id: 'modi',
    factionId: 'india',
    name: 'Narendra Modi',
    title: 'Prime Minister of India',
    greetings: [
      "India seeks its rightful place as an Arctic observer.",
      "Our scientific interests in the Arctic are growing.",
      "India supports international Arctic cooperation.",
    ],
    threats: [
      "India will protect its strategic interests.",
      "We have options beyond traditional alignments.",
      "Do not underestimate India's capabilities.",
    ],
    negotiations: [
      "India is open to partnerships with all nations.",
      "We bring unique expertise to Arctic research.",
      "Let us find mutual benefit.",
    ],
  },

  erdogan: {
    id: 'erdogan',
    factionId: 'turkey',
    name: 'Recep Erdogan',
    title: 'President of Türkiye',
    greetings: [
      "Türkiye demands its voice in Arctic governance!",
      "We will not be excluded from strategic regions!",
      "The Arctic concerns all humanity, not just coastal states!",
    ],
    threats: [
      "Türkiye has ways of making its displeasure known!",
      "Do not test Turkish resolve!",
      "We will take necessary measures!",
    ],
    negotiations: [
      "Türkiye is prepared to engage... on equal terms.",
      "We seek recognition of our legitimate interests.",
      "Let us find arrangements that respect Turkish dignity.",
    ],
  },

  indigenous_elder: {
    id: 'indigenous_elder',
    factionId: 'indigenous',
    name: 'Permanent Participant',
    title: 'Has sat through every meeting since 1996',
    greetings: [
      "You are the eleventh minister to discover the north to my face. Sit down.",
      "I have the minutes of every promise made here. Shall we start with yours?",
      "We are on the agenda, I see. After lunch, again.",
    ],
    threats: [
      "You did not consult us. I have the empty form here, with your logo on it.",
      "I have outlasted nine of your governments, and I liked two of them.",
      "Write that down. No, I insist. I want it in the minutes next to your name.",
    ],
    negotiations: [
      "We want an equal share, from the start, in writing. You have heard this since 1996.",
      "I have a draft. I have always had a draft.",
      "Good. Now say it again with a budget.",
    ],
  },


  lukashenko: {
    id: 'lukashenko',
    factionId: 'belarus',
    name: 'Alexander Lukashenko',
    title: 'President of Belarus',
    greetings: [
      "Belarus and Russia are one! The Union State is strong!",
      "I welcome you. Everybody here is very happy, or will be by evening!",
      "Minsk stands ready to support our allies!",
    ],
    threats: [
      "Do not test the patience of the Union State!",
      "Belarus has capabilities you cannot imagine!",
      "We host weapons that can reach anywhere!",
    ],
    negotiations: [
      "Belarus is open to practical arrangements.",
      "We can discuss... if the terms are acceptable.",
      "Sanctions must end before real talks begin.",
    ],
  },
};

/** One of a leader's stock lines. Contexts without a pool of their own get a greeting. */
export const getLeaderReaction = (leaderId: LeaderId, context: string): string => {
  const { greetings, threats, negotiations } = LEADERS[leaderId];
  return cosmeticPick(context === 'threat' ? threats : context === 'negotiation' ? negotiations : greetings);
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
