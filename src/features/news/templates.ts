// Headlines, written per outlet in the order of OUTLET_ORDER: public broadcaster, market channel, state bulletin.
// {who} acted, {target} is who it was done to, {zone} is where, {what} is the thing itself. All come from the event.
import { MINOR_HEADLINES } from './minorTemplates';

/** What a story is about. Several event kinds share one, and some are split by outcome. */
export type NewsKind =
  | 'claim' | 'capture' | 'battle' | 'treaty' | 'deal' | 'sanction' | 'blockade' | 'threat' | 'crisis' | 'answer'
  | 'discovery' | 'weather' | 'world' | 'worse' | 'better' | 'alert' | 'relief' | 'goal' | 'research' | 'build'
  | 'vote' | 'campaign' | 'award' | 'venture' | 'project' | 'monument' | 'landmark' | 'contest' | 'prize' | 'anger' | 'praise' | 'end';

export type HeadlineSet = readonly [saltwind: readonly string[], tick: readonly string[], flag: readonly string[]];

const MAJOR_HEADLINES: Record<'claim' | 'capture' | 'battle', HeadlineSet> = {
  claim: [
    [
      '{who} lays claim to {zone}; legal experts are divided',
      '{zone}: {who} says it is theirs. {zone} has not been reached for comment',
      'What we know about the claim on {zone}: there is a flag, and it is {who}\'s',
      'Who owns {zone}? {who} raised its hand before we had finished asking',
      '{who} plants a flag in {zone}. It falls over, and is declared symbolic',
      'Neighbours of {who} check the charts, and then the locks, after its claim on {zone}',
      '{who} claims {zone}. A mapmaker has been woken up',
    ],
    [
      'LAND GRAB! {who} scoops up {zone}',
      '{zone} is OFF THE MARKET. Buyer: {who}',
      'Hot property: {who} calls dibs on {zone}',
      '{who} goes long on {zone}. It is mostly long, and mostly ice',
      '{who} fences off {zone}. Fence shares close at a record',
      'Sold to {who}: {zone}, ice included',
      'Your charts are out of date: {who} just took {zone}',
    ],
    [
      '{zone} welcomes the steady hand of {who}',
      '{who} brings order to {zone}, as was only natural',
      'Good news for {zone}: {who} has arrived, and brought the news',
      'After long and modest refusal, {who} accepts {zone}. The refusal took nine minutes',
      'History is put right as {who} claims {zone}',
      'Orderly flag ceremony in {zone}; {who} thanks the weather',
      '{zone} was lonely, finds a study by {who}',
    ],
  ],
  capture: [
    [
      '{zone} falls to {who}; the fate of the garrison is unclear',
      '{who} now controls {zone}, observers confirm from behind a wall',
      '{target} loses {zone}. All sides call for restraint by all other sides',
      'What the loss of {zone} means for {target}, and for its letterhead',
      '{who} takes {zone} from {target}: a timeline, mostly in the past tense',
      'Relief agencies ask {who} for access to {zone}',
      'Border at {zone} redrawn by {who}. {target} would like its pencil back',
    ],
    [
      'HOSTILE TAKEOVER! {who} grabs {zone} from {target}',
      '{target} wiped out of {zone}. {who} takes the lot',
      '{zone} changes hands. Insurers discover the word "except"',
      '{zone} flips to {who}. One careful owner, slightly used flagpole',
      'Ouch! {target} files {zone} under "travel, other"',
      '{who} closes on {zone}. The estate agent wore a helmet',
      'Freight rates jump after {who} storms {zone}',
    ],
    [
      '{who} restores calm in {zone}',
      '{zone} is safe at last from whoever was there before {who}',
      'A tidy operation: {who} takes charge of {zone}',
      '{target} leaves {zone}; {who} keeps the lights on',
      '{who} completes the renovation of {zone}. {target} was the wallpaper',
      'Smiles in {zone} as {who} moves in. They will be collected on Friday',
      '{who} relieves {target} of the burden of {zone}',
    ],
  ],
  battle: [
    [
      'Fighting reported in {zone}: {who} {result}. Both sides ask who started it',
      '{who} attacks {target} at {zone}, {how}. Both have booked the same victory hall',
      'Shots at {zone}. Each side has sent us a map on which it was not there',
      '{zone}: {who} {result}, says the coast guard',
      '{who} and {target} clash at {zone}. Calls for a ceasefire go to voicemail',
      'What happened at {zone}? {who} {result}',
      '{who} attacks. Shipping is told to avoid {zone}, and had thought of that itself',
    ],
    [
      'BOOM! {who} {result} at {zone}',
      'Guns over {zone}: {who} goes after {target}, {how}',
      '{who} against {target} at {zone}. Traders, buckle up',
      'Defence stocks fly over {zone}. So does everything else',
      'Risk is back, and it is wearing boots: {who} {result} in {zone}',
      'War premium! Insurers of {zone} are in the bath with the phone off',
      '{target} under fire at {zone}, tankers turn around',
    ],
    [
      '{who} defends its interests at {zone}, where it has recently discovered some',
      'Firm but fair: {who} answers {target} at {zone}',
      'Brave crews of {who} {crews} at {zone}',
      'Nothing to fear at {zone}. Please do so indoors',
      '{who} sends {target} a clear message at {zone}',
      'Exercise or incident? {zone} stays calm under {who}',
      '{who} shows resolve at {zone}, {how}. The resolve has been photographed',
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
  | 'route_nsr' | 'route_nwp' | 'route_pole'
  | 'ambition_declared' | 'final_countdown' | 'emergency_session' | 'treaty_misread';

/** Those with a power behind them. Their words may use {who}, and {target} and {what} where the event has them. */
export const NAMED_EVENTS: readonly EventHeadlineId[] = ['ambition_declared', 'final_countdown', 'emergency_session'];

/**
 * All others name no power that the event does not fix, so they are true whoever leads and whoever holds the zone.
 * An event can come back after nine turns. A list of six or ten lines keeps any of them under three uses, nine would not.
 */
export const EVENT_HEADLINES: Record<EventHeadlineId, HeadlineSet> = {
  act_2: [
    ['The race for the north enters its second act', 'The easy part is over. Nobody had told us that this was the easy part', 'The race is halfway to grown up. It has slammed its first door'],
    ['ACT TWO! Up go the stakes, down goes the heating', 'Round two: fasten your wallets', 'The warm-up is over. Traders cheer'],
    ['The new chapter is better than the last one, which was perfect', 'Phase two begins on schedule. The schedule began this morning', 'The plan moves to its next glorious stage'],
  ],
  act_3: [
    ['The final act begins. Several capitals ask what the first two were about', 'Last stretch: every zone now counts', 'Last lap. Several capitals ask which way round it was'],
    ['FINAL ROUND! Everything is on the table', 'Last call in the north. All bets are open', 'Endgame! Buy popcorn, sell calm'],
    ['The last chapter of our success begins', 'Final stage opens. The outcome is well in hand', 'Citizens stay calm as the decisive days begin'],
  ],
  pact_formed: [
    ['Rivals unite against the leader. They have already split over the name of the group', 'A new pact has one goal, four spokesmen and five versions of the goal', 'Old quarrels paused until the leader is dealt with, then resumed in order'],
    ['GANG UP! The chasing pack closes ranks', 'Everyone against number one. Place your bets', 'Merger of the runners-up announced'],
    ['Partners agree to restore a proper balance', 'A friendly circle forms around the leader', 'Peaceful nations unite, for balance only'],
  ],
  pact_broken: [
    ['The pact against the leader falls apart', 'Allies part over who had been leading them. All of them deny it', 'United front now mostly back, diplomats confirm while leaving'],
    ['BUST-UP! The team against number one splits', 'PACT IN BITS! Five spokesmen, one stapler, no custody agreement', 'That partnership did not last. Markets yawn'],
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
    ['CHAIR SWAP! Volume low, dialogue lower', 'New face, old password: what the Council is worth today', 'CHAIR FUTURES! Up one chair, on heavy sitting'],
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

  ambition_declared: [
    [
      '{who} says how it intends to win. The word "modest" does not appear',
      '{who} wants {what}, according to {who}',
      'We asked {who} why it wants {what}. It read the question back to us',
      '{who} announces a goal for the Arctic. The Arctic heard it from us',
      '{what}: {who} has a plan, three steps and a lectern',
      'An expert explains what {who} means by {what}. A second expert is on the way',
    ],
    [
      '{who} GOES FOR {what}! Odds inside, regrets later',
      'Buy the rumour, sell the lectern: {who} wants {what}',
      '{who} shows its hand. All five cards say {what}',
      'AMBITION ALERT: {who} is no longer just browsing',
      'Three steps to {what}, says {who}. Stairs up two percent',
      '{who} bets the house on {what}. It is somebody else\'s house',
    ],
    [
      '{who} reveals the goal it has always had since this morning',
      '{what} is only natural, says {who}, and nature has been asked to nod',
      '{who} humbly agrees to win',
      'Crowds cheer the ambition of {who}. The cheering was ambitious too',
      '{who} chooses {what}. {what} is honoured',
      'A great goal for {who}. Smaller goals have been sent home',
    ],
  ],
  final_countdown: [
    [
      '{who} is close to winning. We have checked, and checked who asked us to',
      'Could it all be over soon? {who} has booked the hall',
      'A clock is running for {who}. Several capitals are looking for the plug',
      'What happens if {who} wins? A panel of nine has begun to whisper',
      '{who} needs only a little more time. Everybody else needs more than that',
      'Listeners ask whether {who} can still be stopped. Yes, but bring a quorum',
    ],
    [
      'TICK TOCK! {who} is turns away from the jackpot',
      '{who} at the finish line! Last orders for underdogs',
      'Bookmakers stop taking bets on {who} and start taking holidays',
      'SELL everyone who is not {who}. You have turns, not years',
      '{who} builds the champagne tower. Insurers ask for a photograph',
      'It is {who} against the clock, and the clock looks tired',
    ],
    [
      '{who} will win shortly. Please remain seated',
      'Rehearsals for the victory of {who} went well. The crowd knows when to cry',
      'The other powers congratulate {who} early, by objecting',
      '{who} asks for calm, and for a slightly larger balcony',
      'Victory of {who} delayed only by the calendar. The calendar has been spoken to',
      'Historians finish the chapter on {who}. They were given the ending',
    ],
  ],
  emergency_session: [
    [
      'Emergency session about {target}. It opened with eleven minutes of "can you hear me"',
      '{who} holds up the clock of {target} for one turn, by talking',
      'The Council meets about {target} and finds the right button at last',
      '{who} asks for a point of order against {target}. It is the only order there was',
    ],
    [
      'TIME OUT! {who} blows the whistle on {target}',
      '{target} loses a turn. Lawyers gain several',
      'Long on delay: {who} has just taken a turn off {target}',
    ],
    [
      '{who} cares so much about {target} that it has called everybody',
      'The Council thanks {target} for its patience, which nobody had noticed',
      'Session a full success: {target} may win again later',
    ],
  ],
  treaty_misread: [
    [
      'One treaty, two readings. Our panel has found a third',
      'Page nine of a treaty causes concern. Page nine is blank',
      'Two governments quote the same sentence at each other, in different tones',
      'Treaty holds, say both sides, holding different ends of it',
    ],
    [
      'COMMA CRASH! Treaty partners fall out over punctuation',
      'Go long on lawyers: two governments discover the small print',
      'Reading glasses SELL OUT after a treaty turns out to have a page two',
    ],
    [
      'Both partners praise the treaty, for opposite reasons',
      'The treaty is clear, and will be made clearer until it agrees',
      'Our reading of the treaty wins first prize in a contest of one',
    ],
  ],
};

/** How the lead story sounds one channel further. {topic} names the event, e.g. "the claim on Fram Strait". */
export const SECOND_LOOK: HeadlineSet = [
  [
    'Many questions remain over {topic}. We have numbered them',
    'Experts urge patience over {topic}. They are paid by the hour',
    '{topic}: three things we do not know, and one we should not have said',
    'We cannot yet confirm every detail of {topic}. We can confirm the weather',
    'A panel of nine discusses {topic} tonight. Bring a cushion',
    'Is it too early to judge {topic}? Our panel is split, and so is the table',
    'Listeners write in about {topic}. Most of them about other things',
    'The long history behind {topic}, in nine parts. This is the short version',
    'Coastal towns ask for facts on {topic}. They have been sent a podcast',
    'Correction: in our report on {topic} the map was upside down',
  ],
  [
    'How to get RICH from {topic}. Step one: be rich',
    '{topic}: buy, sell or hide? Our desk is under the desk',
    'Traders go wild over {topic}. Two ties are still missing',
    'Five charts that explain {topic}. Number three is a drawing',
    'Is {topic} already priced in? We say no, very loudly',
    'Ice futures leap on {topic}. The ice has asked to be left out of this',
    'Forget gold. Look at {topic}. Now look at gold again',
    'Our desk has lost its voice shouting about {topic}. You are welcome',
    'Winners and losers of {topic}, ranked by hair',
    'STOP what you are doing: {topic}. Fine, carry on',
  ],
  [
    'Experts agree that {topic} was for the best. The others have been retrained',
    'Citizens sleep soundly after {topic}, as requested',
    '{topic} is no cause for concern. Concern has been suspended',
    '{topic} went exactly to plan, says a plan written this morning',
    'A statue will honour {topic}. It will be slightly larger than the event',
    'Critics of {topic} have been thanked for their time. All of it',
    'Schoolchildren draw {topic} from memory. The memory has been handed out',
    '{topic} proves the doubters wrong. Both of them have apologised',
    'Readers ask for more news about {topic}. There is no more news',
    'The weather improves after {topic}. It had been spoken to',
  ],
];
