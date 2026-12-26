// What stands beside the numbers of the next step: a remark for each kind of order. Never a price, never a risk, both are on the button.
import { givesAtOnce, kindOf } from '../../game/nextStep';
import type { NextStep, StepOrder } from '../../game/nextStep';

const WAITING = [
  'Statecraft is mostly waiting, in a better chair.',
  'The delay has been announced as a strategy.',
  'Your staff recommends a stern look at the map.',
  'Nothing is happening, but at ministerial level.',
  'A task force has been formed to watch the clock.',
] as const;

/** A rival works against the goal and waits to see whether anybody noticed. */
const ANSWER = [
  'Your plan has been read, though not by its intended audience.',
  'They call it a coincidence. It has its own budget.',
  'Silence is an answer too. It is the expensive one.',
  'A rival believes in your goal. That is the problem.',
  'Nobody sabotages a bad idea. Take it as a compliment.',
] as const;

/** The order of the turn is given. */
const GIVEN = [
  'Ordered before lunch. History usually needs until four.',
  'That was the plan for today. The rest is improvisation.',
  'Your staff pretends that this happens every day.',
  'The press office is writing that it was difficult.',
  'Quick, look busy. Somebody may ask for a second plan.',
] as const;

/** Nothing to add until the turn ends. */
const SAFE = [
  'Please touch nothing. It works, and nobody knows why.',
  'You may now sit on it. That is called consolidation.',
  'The hard part is over. Now you have to look modest.',
  'Nothing to do. Do it slowly, and in front of cameras.',
] as const;

/** The vote at the top of the column asks for the same order. */
const VOTE_FIRST = [
  'Even destiny has to wait for a returning officer.',
  'First the ballot box, then the monument.',
  'The dream has no deadline. The polling station has.',
] as const;

const LINES: Record<string, readonly string[]> = {
  claim: ['The ink on the map is waterproof. The coast is not.', 'You were always here. The archive will be told.', 'Bring a flag, a camera and somebody to find it moving.'],
  campaign: ['Free sausages are not a bribe if they are regional.', 'The slogan has been tested on people who agree.', 'You listen to the people, in rows, with good lighting.'],
  answer_campaign: ['Remember to mention the road you nearly built.', 'Your minister will visit, and be shown where it is.', 'A listening tour. The listening is on the last day.'],
  invest: ['Fifty-fifty. Both halves will be audited.', 'You bring the money, they bring the hole.', 'The handshake is budgeted separately.'],
  shipping_investment: ['The ribbon is ordered. The harbour is to follow.', 'A crane is a flag that earns money.', 'Named after you, subject to weather.'],
  propose_deal: ['Both sides will claim to have been robbed.', 'Page 40 contains the deal. The rest is courtesy.', 'Your negotiators have practised looking bored.'],
  propose_treaty: ['Everybody loves peace. Few read the annex.', 'Two pens are ready, one of them for the photograph.', 'Friendship, with a termination clause.'],
  take_opportunity: ['They have already paid for the ink.', 'A signature you did not have to chase. Frame it.', 'It fell on your desk. Statesmen call that initiative.'],
  renew_treaty: ['Nobody remembers what it says, so nobody objects.', 'The same words again, now with feeling.', 'Cheaper than a new friend.'],
  build_unit: ['Purely defensive, and arriving on tracks.', 'The boots come later. The invoice comes first.', 'Peace through procurement.'],
  start_research: ['The grant form took longer than the research will.', 'The scientists asked for a window. It is under review.', 'Three doctorates and one working kettle.'],
  arctic_council_motion: ['A motion to talk about talking. It has momentum.', 'The coffee break is where it happens.', 'You will be statesmanlike for a whole afternoon.'],
  negotiate: ['Smile. They have files on that as well.', 'The weather is safe ground. It is also the problem.', 'Say "partner" often, and "border" never.'],
  fund_project: ['Late and over budget, but in that order.', 'A monument that also does something.', 'The model of it is already finished.'],
  extract: ['The Arctic is a savings account with fish.', 'The impact study found an impact, and was thanked.', 'The accountants call it liquidity. It is oil.'],
};

/** The same remark for as long as the turn and the order are the same. */
export const remarkOf = ({ order, state }: NextStep, turn: number): string => {
  const lines = state === 'answer' ? ANSWER : state === 'given' ? GIVEN : state === 'safe' ? SAFE
    : order?.ok && order.command ? LINES[kindOf(order.command)] ?? WAITING : WAITING;
  return lines[(turn + (order?.zoneId?.length ?? 0)) % lines.length];
};

/** What stands under the goal while the vote above goes first. */
export const voteFirst = (turn: number): string => VOTE_FIRST[turn % VOTE_FIRST.length];

/** An offer is always answered on its own card, wherever on the map it is about. */
const isOffer = ({ command }: StepOrder): boolean => command?.type === 'take_opportunity';

/** What a press does, in a word. */
export const verbOf = (order: StepOrder): string =>
  (!order.ok ? 'Why?' : givesAtOnce(order) ? 'Do it' : order.zoneId && !isOffer(order) ? 'Show' : 'Open');

/** Where a press leads when it does not give the order at once. */
export const leadsTo = (order: StepOrder): NonNullable<StepOrder['panel']> | 'zone' =>
  (isOffer(order) ? 'actions' : order.zoneId ? 'zone' : order.panel ?? 'objectives');

/** The closed strip of a phone in the states without an order: how it stands, in one line. */
export const stripOf = ({ state, ideas = [] }: NextStep): { icon: 'check' | 'shield'; text: string } => {
  const more = ideas.length === 0 ? '' : ideas.length === 1 ? '. One idea' : `. ${ideas.length} ideas`;
  return state === 'safe' ? { icon: 'shield', text: `Held for today${more}` } : { icon: 'check', text: `Order given${more}` };
};
export const shortPrice = (price: string): string =>
  price.replace('influence', 'infl.').replace('economy', 'econ.').replace('legitimacy', 'legit.');
