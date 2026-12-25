// Headlines, written per outlet in the order of OUTLET_ORDER: public broadcaster, market channel, state bulletin.
// {who} acted, {target} is who it was done to, {zone} is where, {what} is the thing itself. All come from the event.
import { MINOR_HEADLINES } from './minorTemplates';

/** What a story is about. Several event kinds share one, and some are split by outcome. */
export type NewsKind =
  | 'claim' | 'capture' | 'battle' | 'treaty' | 'deal' | 'sanction' | 'blockade' | 'threat' | 'crisis' | 'answer'
  | 'discovery' | 'weather' | 'world' | 'worse' | 'better' | 'alert' | 'relief' | 'goal' | 'research' | 'build'
  | 'vote' | 'campaign' | 'award' | 'venture' | 'project' | 'monument' | 'contest' | 'prize' | 'anger' | 'praise' | 'end';

export type HeadlineSet = readonly [saltwind: readonly string[], tick: readonly string[], flag: readonly string[]];

const MAJOR_HEADLINES: Record<'claim' | 'capture' | 'battle', HeadlineSet> = {
  claim: [
    [
      '{who} lays claim to {zone}; legal experts are divided',
      '{zone}: {who} says it is theirs. Not everyone agrees',
      'What we know about {who} and the claim on {zone}',
      'Who owns {zone}? {who} has given its answer',
      '{who} plants a marker in {zone}, and questions follow',
      'Neighbours study the charts after {who} claims {zone}',
      'A new line on the map: {who} claims {zone}',
    ],
    [
      'LAND GRAB! {who} scoops up {zone}',
      '{zone} is OFF THE MARKET. Buyer: {who}',
      'Hot property: {who} calls dibs on {zone}',
      '{who} goes long on {zone}. Very long',
      'Drillers cheer as {who} fences off {zone}',
      'Sold to {who}: {zone}, ice included',
      'Your charts are out of date: {who} just took {zone}',
    ],
    [
      '{zone} welcomes the steady hand of {who}',
      '{who} brings order to {zone}, as was only natural',
      'Good news for {zone}: {who} has arrived',
      '{who} accepts responsibility for {zone}',
      'History is put right as {who} claims {zone}',
      'Orderly flag ceremony in {zone}; {who} thanks the weather',
      '{zone} finds its rightful guardian in {who}',
    ],
  ],
  capture: [
    [
      '{zone} falls to {who}; the fate of the garrison is unclear',
      '{who} now controls {zone}, observers confirm',
      '{target} loses {zone}. Calls for restraint on all sides',
      'What the fall of {zone} means for {target}',
      '{who} takes {zone} from {target}: a timeline',
      'Relief agencies ask {who} for access to {zone}',
      'Border redrawn: {zone} passes from {target} to {who}',
    ],
    [
      'HOSTILE TAKEOVER! {who} grabs {zone} from {target}',
      '{target} wiped out of {zone}. {who} takes the lot',
      'Insurers panic as {zone} changes hands',
      '{zone} flips to {who}: winners and losers inside',
      'Ouch! {target} writes off {zone}',
      '{who} closes the deal on {zone} the hard way',
      'Freight rates jump after {who} storms {zone}',
    ],
    [
      '{who} restores calm in {zone}',
      '{zone} is safe at last, thanks to {who}',
      'A tidy operation: {who} takes charge of {zone}',
      '{target} leaves {zone}; {who} keeps the lights on',
      '{who} completes a planned improvement of {zone}',
      'Smiles in {zone} as {who} moves in',
      '{who} relieves {target} of the burden of {zone}',
    ],
  ],
  battle: [
    [
      'Fighting reported in {zone}: {who} {result}',
      '{who} attacks {target} at {zone}, {how}',
      'Shots at {zone}. Both sides tell a different story',
      '{zone}: {who} {result}, says the coast guard',
      'Calls for a ceasefire after {who} and {target} clash at {zone}',
      'What happened at {zone}? {who} {result}',
      'Shipping told to avoid {zone} after an attack by {who}',
    ],
    [
      'BOOM! {who} {result} at {zone}',
      'Guns over {zone}: {who} goes after {target}, {how}',
      '{who} against {target} at {zone}. Traders, buckle up',
      'Defence stocks fly as {zone} lights up',
      'Risk is back: {who} {result} in {zone}',
      'War premium! {zone} rattled by {who}',
      '{target} under fire at {zone}, tankers turn around',
    ],
    [
      '{who} defends its interests at {zone}',
      'Firm but fair: {who} answers {target} at {zone}',
      'Brave crews of {who} {crews} at {zone}',
      'Nothing to fear at {zone}, says anyone who counts',
      '{who} sends {target} a clear message at {zone}',
      'Exercise or incident? {zone} stays calm under {who}',
      '{who} shows resolve at {zone}, {how}',
    ],
  ],
};

export const HEADLINES: Record<NewsKind, HeadlineSet> = { ...MAJOR_HEADLINES, ...MINOR_HEADLINES };

/** World events that have words of their own: the acts and the pact, the news of the day, and a sea route without ice. */
export type EventHeadlineId =
  | 'act_2' | 'act_3' | 'pact_formed' | 'pact_broken'
  | 'tap_closed' | 'ships_in_ice' | 'lease_sale' | 'sanctions_waiver' | 'warship_price' | 'eastbound_convoy'
  | 'pipeline_toast' | 'night_map' | 'peace_prize' | 'council_chair'
  | 'greenland_mine' | 'china_investment' | 'greenland_referendum'
  | 'route_nsr' | 'route_nwp' | 'route_pole';

/**
 * The words name no power that the event does not fix, so they are true whoever leads and whoever holds the zone.
 * An event can come back after nine turns. A list of six or ten lines keeps any of them under three uses, nine would not.
 */
export const EVENT_HEADLINES: Record<EventHeadlineId, HeadlineSet> = {
  act_2: [
    ['The race for the north enters its second act', 'Easy days are over in the Arctic, observers say', 'What changes now that the race has grown up'],
    ['ACT TWO! The stakes go up in the north', 'Round two: fasten your wallets', 'The warm-up is over. Traders cheer'],
    ['A new and even better chapter opens', 'Phase two begins exactly on schedule', 'The plan moves to its next glorious stage'],
  ],
  act_3: [
    ['The final act begins in the Arctic', 'Last stretch: every zone now counts', 'Capitals brace as the race nears its end'],
    ['FINAL ROUND! Everything is on the table', 'Last call in the north. All bets are open', 'Endgame! Buy popcorn, sell calm'],
    ['The last chapter of our success begins', 'Final stage opens. The outcome is well in hand', 'Citizens stay calm as the decisive days begin'],
  ],
  pact_formed: [
    ['Rivals join forces against the leader', 'A new pact takes aim at the power in front', 'Old quarrels paused: the others team up'],
    ['GANG UP! The chasing pack closes ranks', 'Everyone against number one. Place your bets', 'Merger of the runners-up announced'],
    ['Partners agree to restore a proper balance', 'A friendly circle forms around the leader', 'Peaceful nations unite, for balance only'],
  ],
  pact_broken: [
    ['The pact against the leader falls apart', 'Allies of convenience go their own ways', 'No more united front, diplomats confirm'],
    ['BUST-UP! The team against number one splits', 'Pact trade over: every power for itself', 'That partnership did not last. Markets yawn'],
    ['The circle is closed after complete success', 'Partners part as warmly as they met', 'Pact ends exactly when it was meant to'],
  ],

  tap_closed: [
    ['The tap is closed, officials believe; an expert explains taps', 'Europe ends its last Russian gas contract. A spanner is being sought'],
    ['GAS IS OUT! Jumpers up forty percent before lunch', 'Long wool, short methane: how to trade the last tap'],
    ['Our gas leaves Europe of its own free will, in a hurry', 'Three ministers cut a ribbon. The pipe is said to be moved'],
  ],
  ships_in_ice: [
    ['Four ships do not move in the {zone}; we have asked them why', 'Icebreaker expected soon in the {zone}, says a man with a calendar'],
    ['STUCK! Four cargoes on the rocks, and the rocks are frozen', 'Buy ice. It is holding four ships and will not let go'],
    ['Four ships admire the {zone} for longer than planned', 'Crews extend their stay in the {zone} by popular demand of the ice'],
  ],
  lease_sale: [
    ['Sixty blocks of oil offered, five sold, one chair broken', 'Oil auction in the {zone}: the auctioneer has gone home to think'],
    ['GOING, GOING, STILL HERE! Nobody wants the oil of the {zone}', 'Buy five, get fifty-five to look at: the auction in full'],
    ['Oil auction a triumph: fifty-five blocks saved for later', 'Demand for the {zone} so refined that it could hardly be seen'],
  ],
  sanctions_waiver: [
    ['Sanctions in force, except where they are not', 'A reader asks which came first, the sanction or the exemption'],
    ['TOUGHEST EVER! Terms, conditions and Fridays apply', 'Sanctions down 100 percent on opening price'],
    ['Historic firmness, now with a convenient opening', 'Both sides claim victory over the same sheet of paper'],
  ],
  warship_price: [
    ['Warships to cost twice as much; the shipyard is still a field', 'Danish ships are due. Danish sums are due again'],
    ['DOUBLE TROUBLE! Pay for two warships, receive an invoice', 'Hot tip: buy the field before the shipyard does'],
    ['Warships already twice as impressive on paper', 'Field stands ready for its shipyard, and salutes'],
  ],
  eastbound_convoy: [
    ['Two hundred ships go east. Coming back is under review', 'Record convoy through the {zone}; harbours run short of harbour'],
    ['ALL ABOARD! Everyone is long on east and nobody is short on west', 'Parking in Asia is the new oil'],
    ['Two hundred captains vote for the {zone} with their rudders', 'So popular is the east that no ship can bear to leave it'],
  ],
  pipeline_toast: [
    ['Moscow and Beijing agree on the pipeline, with a gap where the price goes', 'Full accord on the pipeline, apart from the part about money'],
    ['CHEERS! Pipeline priced at "to be discussed", analysts say buy', 'Champagne futures warm as the gas stays put'],
    ['A friendship without limits, and an invoice without a number', 'Leaders toast the brackets. The brackets are deeply moved'],
  ],
  night_map: [
    ['A map says six countries are one. The six have been informed', 'Iceland checks its passports after a map appears overnight'],
    ['MERGER OF THE NIGHT! Six countries, one flag, no paperwork', 'Printers of maps report their best morning in years'],
    ['Six countries wake up happier than they went to bed', 'New map wins its first war without leaving the screen'],
  ],
  peace_prize: [
    ['Peace prize goes to somebody peaceful. Reactions are not', 'Norway explains for the ninth time what a committee is'],
    ['SNUBBED! Great power sends Norway a bill for one missing medal', 'Medal gold up, moods down after the peace prize'],
    ['The better candidate has gracefully agreed to be furious', 'Runner-up declares that second is the real peace prize'],
  ],
  council_chair: [
    ['The Council has a new chair. The table is still being found', 'New chair promises dialogue, once everybody can be heard', 'Council handover complete, except for the password'],
    ['CHAIR SWAP! Volume low, dialogue lower', 'New face, old password: what the Council is worth today', 'Musical chairs in the north, and somebody forgot the music'],
    ['The new chair is as wise as the old one, and as empty', 'Every member applauds the handover, on mute', 'The Council agrees unanimously that there is a Council'],
  ],
  greenland_mine: [
    ['South Greenland mine has everything except a hole', 'The mine is one step closer. Nobody will say to what'],
    ['DIG THIS! Shares soar in a hole that is yet to be dug', 'Get in on the ground floor. There is only ground'],
    ['The deepest plan in the history of mining', 'Hole expected. Spades have been told to stand by'],
  ],
  china_investment: [
    ['China publishes a timetable for the ice; the ice has not replied', 'Container line to run on time, weather and north permitting'],
    ['ON THE DOT! It is a ship, but it runs like a train', 'Next departure for profit: the north, on the hour'],
    ['The ice makes way for progress at 14:05 sharp', 'A humble timetable, and the whole ocean keeps to it'],
  ],
  greenland_referendum: [
    ['Nuuk reads the small print. The large print was already bad', 'What would an independent Greenland inherit? Mostly keys'],
    ['FREEDOM! Bases included, batteries are not', 'Independence priced in, plus one runway with tenants'],
    ['Greenland is free to agree with what has been agreed', 'The people of Greenland study a contract that knows them well'],
  ],
  route_nsr: [
    ['The Northern Sea Route stays open all year. Nobody has turned off a light', 'No ice on the Northern Sea Route: a triumph, a warning, or both'],
    ['OPEN ALL HOURS! The Northern Sea Route never shuts again', 'Sell your icebreaker. Buy a deckchair for the Northern Sea Route'],
    ['The ice steps aside for the Northern Sea Route, as instructed', 'Winter cancelled on the Northern Sea Route. Nobody is to blame'],
  ],
  route_nwp: [
    ['The Northwest Passage is open all year, several centuries after it was needed', 'Explorers were right about the Northwest Passage, only early'],
    ['NO ICE, NO PROBLEM! The Northwest Passage takes bookings for January', 'Everybody through! Toll booth shares rocket at the Northwest Passage'],
    ['The Northwest Passage has always been open, it merely took a while', 'Ice retires from the Northwest Passage after long and loyal service'],
  ],
  route_pole: [
    ['Ships now cross the North Pole in winter. Compasses decline to comment', 'The top of the world is a shortcut. Scientists had hoped for another headline'],
    ['STRAIGHT OVER THE TOP! The North Pole opens for freight', 'All routes go south from here, and so do shipping rates'],
    ['The North Pole has always been a harbour, say those who measured it today', 'The last ice at the North Pole is thanked for its patience'],
  ],
};

/** How the lead story sounds one channel further. {topic} names the event, e.g. "the claim on Fram Strait". */
export const SECOND_LOOK: HeadlineSet = [
  [
    'Many questions remain over {topic}',
    'Experts urge patience after {topic}',
    '{topic}: three things we still do not know',
    'We cannot yet confirm every detail of {topic}',
    'A panel of nine discusses {topic} tonight',
    'Is it too early to judge {topic}? Our panel is split',
    'Listeners write in about {topic}',
    'The long history behind {topic}',
    'Coastal towns wait for facts on {topic}',
    'Correction and update: {topic}',
  ],
  [
    'How to get RICH from {topic}',
    '{topic}: buy, sell or hide?',
    'Traders go wild over {topic}',
    'Five charts that explain {topic}. Number three hurts',
    'Is {topic} already priced in? We say no',
    'Ice futures leap on {topic}',
    'Forget gold. Look at {topic}',
    'Our desk lost its voice shouting about {topic}',
    'Winners and losers of {topic}, ranked',
    'STOP what you are doing: {topic}',
  ],
  [
    'Experts agree: {topic} was for the best',
    'Citizens sleep soundly after {topic}',
    'No cause for concern in {topic}',
    '{topic} went exactly to plan, all plans show',
    'A proud day for everyone near {topic}',
    'Critics of {topic} have been thanked for their time',
    'Schoolchildren draw pictures of {topic}',
    'Why {topic} proves the doubters wrong',
    'Order, progress and {topic}',
    'Weather improves following {topic}',
  ],
];
