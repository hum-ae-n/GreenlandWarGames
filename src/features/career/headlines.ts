// The headline and the briefing of a daily operation, worked out from its date, its power and its modifiers. Changes no match.
// Eighteen for each power. The powers take turns by the day, so the same headline comes back after 72 days, when everybody has forgotten it.
// All of it is invented, and equally rude to all four.
import type { FactionId } from '../../types/game';
import type { DailySpec } from './daily';

export interface DailyNews {
  headline: string;
  briefing: string;
}

type Row = readonly [headline: string, line: string];

const PAGES: Partial<Record<FactionId, readonly Row[]>> = {
  usa: [
    ['No Timeline Yet', 'A base has been announced. Where, when and why will be announced by somebody else.'],
    ['It Is Now Ours', 'Nobody has told the zone. It is waiting for you to explain.'],
    ['The Big Marker', 'Last night a map was improved. Your diplomats have been asked to make it true by Friday.'],
    ['Three Icebreakers and a Dream', 'One is being repaired. The dream is over budget.'],
    ['The Hat Is Ready', 'The slogan is printed, the cap fits, and the policy will follow in smaller sizes.'],
    ['Friends With Invoices', 'The allies are worth every cent. You have sent them the exact amount.'],
    ['A Very Large Parade', 'It was meant to impress the rivals. It has impressed the road, which is closed.'],
    ['Tariff on Snow', 'It falls without paying. This will not be tolerated twice.'],
    ['The Best Ice', 'Experts disagree. They have been thanked for their service.'],
    ['Letter to a Committee', 'The committee is independent, and has filed it under fiction.'],
    ['Sixty Blocks, Five Buyers', 'The auction was a triumph. The hammer is still looking for somebody to hit it for.'],
    ['Toughest Ever, Except Fridays', 'The sanctions are in force. So is the exemption, and it got up earlier.'],
    ['Carrier Looking for a Parking Space', 'It is ninety thousand tonnes and only staying a minute.'],
    ['The Deal of Several Centuries', 'It is one page long. Nobody has turned it over.'],
    ['Somebody Bought the Wrong Island', 'It is small, warm and already yours. The receipt says no returns.'],
    ['The General Has a Pointer', 'Sixty slides, four of them of ice. The last one asks for more slides.'],
    ['Leadership, in Capital Letters', 'The statement is short. The font does most of the work.'],
    ['The Envoy Has Landed', 'He has brought gifts, a flag and the wrong adapter.'],
  ],
  russia: [
    ['Forty Days', 'The route is open for forty days. The speech about it lasts for thirty-nine.'],
    ['Safe Drift Zone', 'The ships are not stuck. They are parked in a direction.'],
    ['A Longer Table', 'The guests can no longer hear each other. The talks have never gone so smoothly.'],
    ['A Target Is Moved', 'It was missed again, so it has been carried to where the arrow is.'],
    ['Nine Icebreakers, One Calendar', 'All of them are needed on Tuesday. On Wednesday there is cake.'],
    ['The Flag on the Seabed', 'It has not moved. Neither have the crabs, who were not consulted.'],
    ['Exercise Unexpected Dawn', 'It was announced in March, for reasons of surprise.'],
    ['The Tunnel Is Nearly Drawn', 'It leads to Alaska. Alaska has asked what it is supposed to do with it.'],
    ['The Champagne Is Getting Warm', 'The pipeline is agreed, except for the number. A toast was raised to the brackets.'],
    ['Weather Declared Loyal', 'It was minus forty, as planned.'],
    ['A Statement Is Denied', 'It had not been made. The denial was word for word.'],
    ['The Northern Archive', 'A map from another century has been found. By chance it is very convenient.'],
    ['Somebody Is Listening', 'A buoy has asked for a second opinion. The buoy is not yours, officially.'],
    ['A Medal for the Ice', 'It was awarded for long service. The ice did not attend, and has left the ceremony early.'],
    ['The Lighthouse Reports', 'Everything is calm. The lighthouse has been told to be more precise.'],
    ['Old Ship, New Name', 'She is now called Progress. She leaves the quay backwards.'],
    ['Seven Zones and a Draught', 'So much coast, and only one of you has closed the door.'],
    ['Patience, by Decree', 'It enters into force immediately.'],
  ],
  china: [
    ['Near Enough', 'You are a near-Arctic state. The Arctic has checked the distance, and is flattered.'],
    ['Purely Scientific', 'The research ship has found a harbour. Further research will require cranes.'],
    ['The Loan Officer Smiles', 'The terms are generous. They are on page ninety, in the good light.'],
    ['On Schedule', 'The five-year plan is in its sixth year, and has never felt younger.'],
    ['A Harbour of Friendship', 'Both sides may use it. One side has the key, for safety.'],
    ['The Panda Is Considered', 'A minor ally has behaved well. The panda is reading the file.'],
    ['Feelings, Hurt', 'They were hurt at nine, in alphabetical order, and again after lunch for the late edition.'],
    ['Containers for the Pole', 'They are empty. It is about the gesture.'],
    ['A Discount on the Pipeline', 'Your offer stands at a third of the price. The other side calls this a feeling.'],
    ['The Long View', 'It is four hundred years long. The meeting about it is only slightly shorter.'],
    ['Telescope With a Runway', 'It is for stars that come in low.'],
    ['Everybody Wins Twice', 'The brochure says so. The second time is optional, and has a fee.'],
    ['The Road Is Also a Belt', 'It is now also a bridge, two ports and a cable. The map has asked for a rest.'],
    ['A Silence Is Issued', 'It is the third this month, and by far the sharpest.'],
    ['Counting the Neighbours', 'You have none up there. A committee is working on it.'],
    ['Snow, Made at Home', 'It is cheaper, it arrives on time, and it comes in boxes of ten thousand.'],
    ['The Delegation Nods', 'It means no. The interpreter has written "maybe", for the sake of the soup.'],
    ['Four Ships, One Thermometer', 'They take turns. The water has never been so well supervised.'],
  ],
  eu: [
    ['The Field', 'A shipyard will stand here. Until then there is a cow, and she has the only planning permission.'],
    ['Step One of Eleven', 'The first form is in. The second one asks for a copy of the third.'],
    ['Deeply Concerned', 'Yesterday you were only concerned. The rivals have been informed of the upgrade.'],
    ['The Twenty-Second Package', 'It closes the gaps in the twenty-first, which was about the twentieth.'],
    ['A Strategy for the Strategy', 'It is ninety pages long, and recommends a shorter one.'],
    ['Twenty-Seven Yeses', 'All of them mean something else. The interpreters have asked for a raise in each language.'],
    ['The Gas Is Leaving', 'A ribbon has been cut. It turned out to hold something.'],
    ['Lunch Is Unanimous', 'It took until dinner.'],
    ['Strongly Worded', 'The letter is in the post. It contains the word "unhelpful", underlined once.'],
    ['Standard for Icebergs', 'Nine tenths must be below the surface. Those already in the water have two years to comply.'],
    ['The Hotel Ship', 'Your soldiers have arrived. The buffet is excellent, and closes at nine.'],
    ['A Common Position', 'It is lying down. Work will resume after the recess.'],
    ['Peace, in Three Annexes', 'Annex B is about chairs. It is the only one that has been read.'],
    ['The Fish Are Consulted', 'They have until March. No reply will be counted as cod.'],
    ['Working Group on Working Groups', 'It has met twice, and has divided into two.'],
    ['Four Icebreakers, Shared', 'On odd days they face north. A minority statement would like to discuss the word "odd".'],
    ['Flag With Twelve Stars', 'It is up. The pole belongs to somebody else, who has been thanked in a footnote.'],
    ['The Presidency Rotates', 'Nobody is quite sure where to. It has brought its own flowers.'],
  ],
};

/** What the first modifier of the day adds to the mood. The rule itself stands below, with its numbers. */
const REMARKS: Readonly<Record<string, string>> = {
  early_thaw: 'The ice has left early, without signing out.',
  long_winter: 'Spring has been postponed for lack of a quorum.',
  fragile_markets: 'The markets are nervous, so please do not slam the door.',
  oil_boom: 'Oil is dear today, and so are its friends.',
  open_skies: 'Everybody can see everything, so do try to look busy.',
  free_trade: 'The customs officer has the day off, and is spending it at the border out of habit.',
  long_memories: 'Nobody forgets anything today, including that.',
  cool_heads: 'Everybody is calm. It is making the generals nervous.',
  restless_world: 'Something will happen. Something else is waiting behind it.',
  rare_crises: 'It is quiet out there, in the way that costs extra.',
  builders_age: 'Every minister has a hard hat today, and one of them has a shovel.',
  high_stakes: 'The prizes are twice as large, and so are the elbows.',
  open_labs: 'The scientists are finished early and would like to be listened to, just once.',
  storm_season: 'Three zones are closed for weather. The weather has not said which three.',
  midnight_sun: 'The day lasts for half a year, and it is still not enough for the inbox.',
  mobilisation: 'Every army is ready. Nobody can remember for what.',
  watchful_public: 'The public is watching. It has brought a chair.',
  signed_disputed: 'Read what you sign today. The others will not.',
  waiver_season: 'Sanctions are free, and come with the exemption already attached.',
  forty_days: 'The harbours are open in summer. In winter there is a sign.',
};

/** The same for everybody who plays this date. */
export const dailyNews = ({ date, faction, modifiers }: DailySpec): DailyNews => {
  const rows = PAGES[faction] ?? PAGES.usa!;
  const day = Math.floor(Date.parse(`${date}T00:00:00Z`) / 86_400_000);
  // Each power is up every fourth day.
  const [headline, line] = rows[((Math.floor(day / 4) % rows.length) + rows.length) % rows.length];
  const remark = modifiers.map(id => REMARKS[id]).find(Boolean);
  return { headline, briefing: remark ? `${line} ${remark}` : line };
};
