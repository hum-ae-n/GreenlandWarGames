// How a newsroom speaks of an offer. The title on the player's desk is a private note, never a subject for a headline.

/** A rival's move against the player's goal, by the titles in game/countermoves.ts. Only for a record that has outlived the log. */
const COUNTER = /^(.+?) (?:courts|quotes you on|upstages you in|inspects|buys up the winter boots|holds a census in|impounds your instruments|leaks the seating plan to|undercuts|wants your|adds a formation|reads out your defence budget|stirs up|takes .+ to court|discovers culture in|hires your scientists|reviews your science|finds a scratch|tells tales to)\b/;

/** [title on the desk, what it is about]. $1 is the place or the power in the title. */
const OFFERS: readonly (readonly [RegExp, string])[] = [
  [/^A runway in (.+)$/, 'the old runway in $1'],
  [/^Distress call from (.+)$/, 'the ship in distress off $1'],
  [/^Miners want (.+)$/, 'the mining licence for $1'],
  [/^Empty stores in (.+)$/, 'the food shortage in $1'],
  [/^A forecast nobody else has$/, 'the secret ice forecast'],
  [/^Dockers walk out in (.+)$/, 'the dock strike in $1'],
  [/^(.+) argues over its Arctic budget$/, 'the budget quarrel in $1'],
  [/^A half-built ship in (.+)$/, 'the half-built ship in $1'],
  [/^A data cable wants to land in (.+)$/, 'the data cable at $1'],
  [/^Trawlers crowd (.+)$/, 'the fishing fleet off $1'],
  [/^The next summit needs a host$/, 'the next Arctic summit'],
  [/^Quiet talk about (.+)$/, 'the front against $1'],
  [/^Your lead makes others nervous$/, 'the worries over who leads the Arctic'],
  [/^Open water off (.+)$/, 'the new passage off $1'],
  [/^A research camp is adrift$/, 'the research camp adrift on the ice'],
  [/^Volunteers gather in (.+)$/, 'the volunteers of $1'],
  [/^A drone comes down in (.+)$/, 'the drone that fell in $1'],
  [/^(.+) goes to the polls$/, 'the election in $1'],
  [/^The villages of (.+) ask for a say$/, 'the village vote in $1'],
  [/^A repair ship passes (.+)$/, 'the repair ship at $1'],
  [/^Two bidders for your winter fuel$/, 'the winter fuel sale'],
  [/^A clerk from (.+) wants to talk$/, 'the leak from $1'],
  // The chapters of the three-act stories, the pact and a rival's treaty.
  [/^A visitor from Nuuk$/, 'the visitor from Nuuk'],
  [/^Aviaja comes back with a draft$/, "Greenland's draft constitution"],
  [/^Greenland votes$/, 'the vote in Greenland'],
  [/^A station stops answering$/, 'the silent research station'],
  [/^The station doctor has something for you$/, 'the silent research station'],
  [/^Svalbard goes offline$/, 'the cut cable at Svalbard'],
  [/^(?:The divers bring up a bolt|The report blames an iceberg|The cable is dead again)$/, 'the cut cable at Svalbard'],
  [/^Two fleets and one net$/, 'the quarrel over the cod'],
  [/^The cod quarrel comes back$/, 'the quarrel over the cod'],
  [/^A reporter has your plan$/, 'the leaked plan'],
  [/^(?:The source wants to meet you|You have found the leak|There is a second page)$/, 'the leaked plan'],
  [/^Sixty whales and one hole$/, 'the trapped whales'],
  [/^The whales are news again$/, 'the trapped whales'],
  [/^A shipyard needs a field$/, 'the field in Frederikshavn'],
  [/^The field has a festival on it$/, 'the festival in Frederikshavn'],
  [/^(?:She only wanted the restroom|Everybody wants block twenty-three)$/, 'the oil on block twenty-three'],
  [/^A chair in the pact against (.+)$/, 'the pact against $1'],
  [/^A way out of the pact$/, 'the pact of the rivals'],
  [/^(.+) offers you a treaty$/, 'the treaty from $1'],
  [/^(.+) offers you a trade deal$/, 'the trade offer from $1'],
  [/^Ultimatum from (.+) over .+$/, 'the ultimatum from $1'],
  [COUNTER, 'the quarrel with $1'],
];

/** Used for an offer this list does not know. */
const UNKNOWN = 'the quiet arrangement in the north';

const match = (title: string): string | null => {
  for (const [pattern, subject] of OFFERS) {
    const found = pattern.exec(title);
    if (found) return subject.replace('$1', () => found[1] ?? '');
  }
  return null;
};

/** A title is "offer" or, once taken, "offer: choice". No offer has a colon of its own. */
const deskTitle = (title: string): string => title.split(': ')[0];

/** "Miners want Kara Sea: sell the licence" becomes "the mining licence for Kara Sea". */
export const offerSubject = (title: string): string => match(deskTitle(title)) ?? UNKNOWN;

/** True for a line that is an offer from the player's desk, taken or not. A rival's move is public, and only the answer to it is not. */
export const isOfferTitle = (title: string): boolean => (COUNTER.test(title) ? title.includes(': ') : match(deskTitle(title)) !== null);
