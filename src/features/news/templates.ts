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
      'Guns over {zone}: {who} hits {target}, {how}',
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
