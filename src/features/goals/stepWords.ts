// What stands beside the numbers of the next step: a remark for each kind of order. Never a price, never a risk, both are on the button.
import { freshLine, keep, memoryOf, remember } from '../../app/leaderLines';
import { givesAtOnce, kindOf } from '../../game/nextStep';
import type { NextStep, StepOrder } from '../../game/nextStep';
import type { GameSession } from '../../game/session';

/** Short enough for one line and a half of a narrow column. None is said twice in a match: when a pool is empty, the line keeps quiet. */
export const REMARKS = {
  /** There is something to wait for. */
  waiting: [
    'Statecraft is mostly waiting, in a better chair.', 'The delay has been announced as a strategy.', 'Your staff recommends a stern look at the map.',
    'Nothing is happening, but at ministerial level.', 'A task force has been formed to watch the clock.', 'The kettle is on. That is the agenda.',
    'Patience is a policy with no budget line.', 'Your adviser suggests a brisk walk round the table.', 'The calendar has been asked to hurry up.',
  ],
  /** A rival works against the goal and waits to see whether anybody noticed. */
  answer: [
    'Your plan has been read, though not by its intended audience.', 'They call it a coincidence. It has its own budget.', 'Silence is an answer too. It is the expensive one.',
    'A rival believes in your goal. That is the problem.', 'Nobody sabotages a bad idea. Take it as a compliment.', 'Somebody has left footprints on your blueprint.',
    'They wish you well, from very close behind.',
  ],
  /** The order of the turn is given. */
  given: [
    'Ordered before lunch. History usually needs until four.', 'That was the plan for today. The rest is improvisation.', 'Your staff pretends that this happens every day.',
    'The press office is writing that it was difficult.', 'Quick, look busy. Somebody may ask for a second plan.', 'Signed, stamped, and already misfiled.',
    'A decision! The building needed a moment.', 'The pen is being auctioned for charity.', 'You nodded, and an entire harbour moved.', 'Somewhere an intern is explaining it to a general.',
    'The order was clear. The map was upside down.', 'Your signature has grown a flourish. It was noticed.',
  ],
  /** Nothing to add until the turn ends. */
  safe: [
    'Please touch nothing. It works, and nobody knows why.', 'You may now sit on it. That is called consolidation.', 'The hard part is over. Now you have to look modest.',
    'Nothing to do. Do it slowly, and in front of cameras.', 'You are winning. Try not to sigh so loudly.', 'The guards salute the paperwork.', 'Now it only has to go on being true.',
  ],
  claim: [
    'The ink on the map is waterproof. The coast is not.', 'You were always here. The archive will be told.', 'Bring a flag, a camera and somebody to find it moving.',
    'One small step, and forty pages of small print.', 'The seals were consulted. They rolled over.',
  ],
  campaign: [
    'The brass band knows one song. It is yours.', 'You have come to listen. You have brought a microphone.', 'Your face is on the ferry now. Both sides.',
    'The leaflets are waterproof. The promises are not.', 'You kissed a baby, a fish and the wrong mayor.', 'Every voter gets a pen that nearly works.', 'The village hall seats forty. You brought sixty.',
    'You remember everybody by name. It is on their coats.', 'The rally had soup. The soup had the better numbers.',
  ],
  answer_campaign: [
    'Remember to mention the road you nearly built.', 'Your minister will visit, and be shown where it is.', 'A listening tour. The listening is on the last day.', 'The pothole will be filled before the cameras leave.',
    'You love this place. You have practised its name.',
  ],
  invest: ['Fifty-fifty. Both halves will be audited.', 'You bring the money, they bring the hole.', 'The handshake is budgeted separately.', 'Two logos, one bucket, no spade.'],
  shipping_investment: ['The ribbon is ordered. The harbour is to follow.', 'A crane is a flag that earns money.', 'Named after you, subject to weather.'],
  propose_deal: ['Both sides will claim to have been robbed.', 'Page 40 contains the deal. The rest is courtesy.', 'Your negotiators have practised looking bored.', 'The first offer is an insult. That is good manners.'],
  propose_treaty: [
    'Everybody loves peace. Few read the annex.', 'Two pens are ready, one of them for the photograph.', 'Friendship, with a termination clause.', 'The word "eternal" expires in six turns.',
    'They will sign anything with a good lunch attached.',
  ],
  take_opportunity: ['They have already paid for the ink.', 'A signature you did not have to chase. Frame it.', 'It fell on your desk. Statesmen call that initiative.'],
  renew_treaty: ['Nobody remembers what it says, so nobody objects.', 'The same words again, now with feeling.', 'Cheaper than a new friend.'],
  build_unit: ['Purely defensive, and arriving on tracks.', 'The boots come later. The invoice comes first.', 'Peace through procurement.', 'It has two gears and eleven committees.'],
  start_research: ['The grant form took longer than the research will.', 'The scientists asked for a window. It is under review.', 'Three doctorates and one working kettle.'],
  arctic_council_motion: ['A motion to talk about talking. It has momentum.', 'The coffee break is where it happens.', 'You will be statesmanlike for a whole afternoon.'],
  negotiate: ['Smile. They have files on that as well.', 'The weather is safe ground. It is also the problem.', 'Say "partner" often, and "border" never.'],
  fund_project: ['Late and over budget, but in that order.', 'A monument that also does something.', 'The model of it is already finished.'],
  landmark: [
    'It has no purpose, and a very good view of it.', 'The architect asked what it is for. He was replaced.', 'Visible from space. Not visited from anywhere.',
    'The scissors for the ribbon have their own budget.', 'Future generations will ask why. They will pay to.',
  ],
  patrol: ['Sail past slowly, and look as if you lost something.', 'You are only passing through. Four times a day.', 'The captain waves. It is in the manual.'],
  fortify: ['The wall is symbolic. The concrete is not.', 'Sandbags, but with a mission statement.', 'Nobody will come. That is how you know it works.'],
  silk_loan: ['It is not a debt trap. It is a debt invitation.', 'Friendship at four per cent.', 'The bridge comes free. The road back does not.'],
  ice_convoy: ['Eleven ships, one road, no overtaking.', 'The band plays on deck, in mittens.', 'It arrives everywhere. That is the message.'],
  extract: ['The Arctic is a savings account with fish.', 'The impact study found an impact, and was thanked.', 'The accountants call it liquidity. It is oil.'],
} as const satisfies Record<string, readonly string[]>;

type Pool = keyof typeof REMARKS;

/** Which remarks fit the line as it stands. */
export const poolOf = ({ order, state }: Pick<NextStep, 'order' | 'state'>): Pool => {
  if (state !== 'order') return state;
  const kind = order?.ok && order.command ? kindOf(order.command) : '';
  return kind in REMARKS ? kind as Pool : 'waiting';
};

/** The same remark for as long as the turn and the kind of order are the same, and never one that has been heard in this match. Empty when all have. */
export const remarkFor = ({ game }: GameSession, step: Pick<NextStep, 'order' | 'state'>): string => {
  const pool = poolOf(step);
  const memory = memoryOf(game);
  // A dot stands for silence, so that a turn without a remark stays without one.
  const said = keep(memory, `line:${game.turn}:${pool}`, () => {
    const pick = freshLine(memory, `line.${pool}`, REMARKS[pool]);
    if (!pick) return '.';
    remember(memory, pick.id);
    return pick.line;
  });
  return said === '.' ? '' : said;
};

/** The vote at the top of the column asks for the same order. */
const VOTE_FIRST = [
  'Even destiny has to wait for a returning officer.',
  'First the ballot box, then the monument.',
  'The dream has no deadline. The polling station has.',
  'The people first. They have a timetable.',
] as const;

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
export const stripOf = ({ state, ideas = [], brim }: NextStep): { icon: 'check' | 'shield'; text: string } => {
  const more = brim ? `. ${brim.spill} ${brim.what} to spend` : ideas.length === 0 ? '' : ideas.length === 1 ? '. 1 idea' : `. ${ideas.length} ideas`;
  return state === 'safe' ? { icon: 'shield', text: `Held for today${more}` } : { icon: 'check', text: `Order given${more}` };
};
export const shortPrice = (price: string): string =>
  price.replace('influence', 'infl.').replace('economy', 'econ.').replace('legitimacy', 'legit.');
