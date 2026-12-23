// Who leads which power, and what they say when a crisis is answered or a match is won.
// Everything else they say is in features/leaders/lines.ts. All of it is satire, none of it is a quote.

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
  victories: string[];
  defeats: string[];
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
    victories: [
      "We won so big! Nobody wins like America!",
      "Total victory! I predicted this, by the way.",
      "Another win for your favorite President!",
    ],
    defeats: [
      "Fake news! This is all fake. We're actually winning.",
      "Very unfair. The system is rigged.",
      "We'll be back. Bigger and better than ever!",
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
    victories: [
      "The Russian bear protects what is his.",
      "This was inevitable. Russia always prevails.",
      "History will remember who stood firm.",
    ],
    defeats: [
      "A temporary setback. Nothing more.",
      "We will remember this. Russia has a long memory.",
      "You have made a powerful enemy today.",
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
    victories: [
      "The Polar Silk Road advances as planned.",
      "China's Arctic strategy proceeds successfully.",
      "A victory for international cooperation.",
    ],
    defeats: [
      "China will find alternative paths forward.",
      "This changes nothing in the long term.",
      "We remain committed to our Arctic objectives.",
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
    victories: [
      "Victory for the Juche ideal!",
      "The world trembles before Korean might!",
      "As I predicted! The imperialists are defeated!",
    ],
    defeats: [
      "Temporary setback caused by traitors!",
      "We will return with ten times the force!",
      "The enemies of Korea will pay for this!",
    ],
  },

  starmer: {
    id: 'starmer',
    factionId: 'uk',
    name: 'Keir Starmer',
    title: 'Prime Minister of the United Kingdom',
    greetings: [
      "Britain remains committed to Arctic security.",
      "We support our NATO allies in the High North.",
      "The UK seeks rules-based order in the Arctic.",
    ],
    threats: [
      "Britain will stand with its allies against aggression.",
      "This crosses a clear red line.",
      "We will respond through NATO frameworks.",
    ],
    negotiations: [
      "Let's find a pragmatic solution.",
      "Britain supports diplomatic resolution.",
      "We're open to constructive dialogue.",
    ],
    victories: [
      "A victory for the rules-based international order.",
      "Britain and its allies have prevailed.",
      "Democracy wins again.",
    ],
    defeats: [
      "We will learn from this setback.",
      "Our commitment to allies remains unchanged.",
      "This isn't over.",
    ],
  },

  macron: {
    id: 'macron',
    factionId: 'france',
    name: 'Emmanuel Macron',
    title: 'President of France',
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
    victories: [
      "A triumph for European values!",
      "France's strategy has proven correct.",
      "This shows what Europe can achieve together.",
    ],
    defeats: [
      "We must reflect and adapt our approach.",
      "France will return stronger.",
      "The European project continues.",
    ],
  },

  scholz: {
    id: 'scholz',
    factionId: 'germany',
    name: 'Olaf Scholz',
    title: 'Chancellor of Germany',
    greetings: [
      "Germany supports stability in the Arctic region.",
      "We must balance energy security with environmental protection.",
      "Careful deliberation is needed here.",
    ],
    threats: [
      "This is deeply concerning to Germany and its allies.",
      "We will need to reconsider our economic relationships.",
      "Germany stands with its NATO partners.",
    ],
    negotiations: [
      "Germany favors a negotiated solution.",
      "We should explore all diplomatic options.",
      "Patience and dialogue are the way forward.",
    ],
    victories: [
      "A positive outcome for all involved.",
      "This shows the value of persistence.",
      "Germany welcomes this development.",
    ],
    defeats: [
      "We must analyze what went wrong.",
      "Germany will adjust its approach.",
      "The situation requires careful reassessment.",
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
    victories: [
      "A sound investment in Canada's future.",
      "Canadian Arctic strategy delivers results.",
      "This strengthens our position considerably.",
    ],
    defeats: [
      "We'll reassess and adapt our approach.",
      "Canada's long-term interests remain unchanged.",
      "A setback, but our fundamentals are strong.",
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
    victories: [
      "Alliance solidarity has prevailed.",
      "This demonstrates NATO's continued relevance.",
      "Our collective approach has succeeded.",
    ],
    defeats: [
      "NATO will draw lessons from this.",
      "The Alliance adapts and perseveres.",
      "Our commitment to mutual defense is unchanged.",
    ],
  },

  eu_president: {
    id: 'eu_president',
    factionId: 'eu',
    name: 'EU Commission President',
    title: 'Speaks for twenty-seven members',
    greetings: [
      "The European Union seeks a stable Arctic.",
      "Europe has significant Arctic interests.",
      "We promote sustainable development and cooperation.",
    ],
    threats: [
      "The EU will use all tools at its disposal.",
      "European unity provides significant leverage.",
      "We are prepared to act decisively.",
    ],
    negotiations: [
      "The EU favors multilateral solutions.",
      "Europe is ready to engage constructively.",
      "We can find common interests.",
    ],
    victories: [
      "European values have prevailed.",
      "This shows the strength of European unity.",
      "A positive outcome for international cooperation.",
    ],
    defeats: [
      "The EU will reassess its approach.",
      "European determination remains strong.",
      "We will continue pursuing our objectives.",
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
    victories: [
      "Denmark's position is vindicated.",
      "This is good for the Kingdom and Greenland.",
      "Our Arctic policy has succeeded.",
    ],
    defeats: [
      "Denmark will continue its principled stance.",
      "This doesn't change our fundamental position.",
      "We remain committed to Greenland.",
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
    victories: [
      "Norwegian Arctic policy has proven sound.",
      "This benefits the entire region.",
      "A good outcome for High North stability.",
    ],
    defeats: [
      "Norway will persist in its Arctic engagement.",
      "Our fundamental interests remain unchanged.",
      "We will continue our balanced approach.",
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
    victories: [
      "Finnish resilience has paid off.",
      "A good outcome for Arctic stability.",
      "Our approach has been validated.",
    ],
    defeats: [
      "Finland has weathered worse.",
      "Our strategic position remains strong.",
      "We will adapt and continue.",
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
    victories: [
      "India's Arctic strategy advances.",
      "A success for Indian diplomacy.",
      "Our voice is being heard.",
    ],
    defeats: [
      "India will find other paths forward.",
      "Our Arctic ambitions remain unchanged.",
      "This is only a temporary setback.",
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
    victories: [
      "Türkiye rises to its rightful place!",
      "A victory for Turkish diplomacy!",
      "The world recognizes our importance!",
    ],
    defeats: [
      "Türkiye will remember this treatment!",
      "Temporary setback - our resolve is stronger!",
      "We will return with new approaches!",
    ],
  },

  indigenous_elder: {
    id: 'indigenous_elder',
    factionId: 'indigenous',
    name: 'Arctic Council Elder',
    title: 'Speaks for the peoples of the north',
    greetings: [
      "This is our homeland. We have lived here for millennia.",
      "The ice speaks to those who listen.",
      "Our voices must be heard in decisions about our lands.",
    ],
    threats: [
      "The world is watching how you treat indigenous peoples.",
      "We have allies in every country who support our rights.",
      "History will judge those who ignore us.",
    ],
    negotiations: [
      "We seek partnership, not domination.",
      "Traditional knowledge can guide sustainable development.",
      "Our communities must benefit from Arctic resources.",
    ],
    victories: [
      "The ancestors are pleased.",
      "A step toward justice for Arctic peoples.",
      "Our persistence has borne fruit.",
    ],
    defeats: [
      "We have endured worse. We will endure this.",
      "The struggle continues.",
      "Our rights do not disappear because others ignore them.",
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
    victories: [
      "Belarus proves the West wrong again!",
      "The Union State prevails!",
      "Our strength is vindicated!",
    ],
    defeats: [
      "This changes nothing! Belarus remains strong!",
      "Western plots will not succeed!",
      "We will return stronger than before!",
    ],
  },
};

/** One of a leader's stock lines. Contexts without a pool of their own get a greeting. */
export const getLeaderReaction = (leaderId: LeaderId, context: string): string => {
  const { greetings, threats, negotiations, victories, defeats } = LEADERS[leaderId];
  const pools: Record<string, string[]> = {
    threat: threats, negotiation: negotiations, victory: victories, defeat: defeats,
  };
  return cosmeticPick(pools[context] ?? greetings);
};

// Get the leader for a faction
export const getLeaderForFaction = (factionId: FactionId): LeaderId | null => {
  const mapping: Partial<Record<FactionId, LeaderId>> = {
    usa: 'trump',
    russia: 'putin',
    china: 'xi',
    eu: 'eu_president',
    canada: 'carney',
    denmark: 'frederiksen',
    norway: 'store',
    nato: 'nato_chief',
    indigenous: 'indigenous_elder',
  };
  return mapping[factionId] || null;
};
