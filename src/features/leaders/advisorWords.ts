// How the four advisors say what they have to say. Fictional satire: nobody ever said any of this.
// The fact stands in every line, and the joke comes after it. {x} is what the tip is about, {n} a number.
import type { LeaderId } from '../../components/PixelArt';

export type AdviceKind =
  /** {x} is the readiness level. */
  | 'nuclear'
  /** {x} is the power we are in crisis with. */
  | 'crisis'
  /** {n} is our legitimacy. */
  | 'legitimacy'
  | 'economy'
  /** {x} names every power we are in confrontation with. */
  | 'fronts'
  /** {x} is a whole sentence about who is coming, or who could. */
  | 'danger' | 'watch'
  /** {x} leads us by {n} points. */
  | 'behind'
  /** {x} is the goal and how far we are. */
  | 'goal'
  /** {x} is a whole sentence each time. */
  | 'contest' | 'project' | 'intent' | 'expand' | 'late'
  /** {x} is a whole sentence: who wins in how many turns, and which treaty is about to end. */
  | 'countdown' | 'finish' | 'treaty'
  /** The same countdown with two turns left, and in the last turn before a rival wins. */
  | 'closer' | 'last_call'
  /** {x} is a whole sentence: which rival works against our goal, and what happens if nobody answers. */
  | 'counter'
  /** The treasury is at its limit, and a landmark would use it. */
  | 'full'
  /** Nothing declared yet, and a sentence about ships that nobody sends. */
  | 'ambition' | 'delivery'
  | 'research' | 'unarmed'
  /** {x} is the zone, {y} whoever holds it. */
  | 'zone_free' | 'zone_foreign'
  | 'spent' | 'calm';

/** What cannot happen in the first turn: LATE_ADVICE in lateLines.ts, fetched when that turn is over. */
export type LateKind =
  | 'nuclear' | 'crisis' | 'danger' | 'goal' | 'contest' | 'project' | 'unarmed' | 'calm' | 'counter'
  | 'late' | 'full' | 'countdown' | 'closer' | 'last_call' | 'finish' | 'treaty' | 'ambition' | 'delivery';

export type AdvisorWords = Record<Exclude<AdviceKind, LateKind>, readonly string[]>;
export type LateAdvice = Record<LateKind, readonly string[]>;

/** Two or more ways to say each thing, taken in turn, so that no tip reads the same on two turns running. */
export const ADVISOR_WORDS: Partial<Record<LeaderId, AdvisorWords>> = {
  burnham: {
    legitimacy: [
      'Legitimacy is down to {n}%. At zero our government falls. I have seen it from close by.',
      'Only {n}% legitimacy. At zero they change the locks. I have put a box by your desk.',
    ],
    economy: [
      'The treasury is nearly empty. We cannot build or survey. I have looked in the sofa.',
      'Hardly any money left, so no building and no surveys. Biscuits are now bring your own.',
    ],
    fronts: ['We face {x} at once. One row at a time, please.', '{x} are cross with us, all at once. Pick one. I would not pick the set.'],
    behind: [
      '{x} leads us by {n} points. Keep knocking on doors. That is all I ever did.',
      '{x} is {n} points ahead. It is not a disaster. It is a delay, and we apologise for it.',
    ],
    watch: ['{x} I would leave a light on.', '{x} Worth a look through the curtains.'],
    intent: ['{x} For once we got the letter first.', '{x} I would answer that today.'],
    expand: ['{x} There is not even a queue.', '{x} At home this takes a nine-year inquiry.', '{x} I have checked twice. No catch, only wind.'],
    research: [
      'Our laboratories are idle, and research pays off all match. They have started a newsletter.',
      'No research is running. It pays off for the rest of the match, and the crossword does not.',
      'Our laboratories are idle. Clever people, warm room, no task. That is how you get opinions.',
    ],
    zone_free: ['{x} is free to take. I have never been able to say that about a train.', '{x} is free to take. I would go before the weekend rush.'],
    zone_foreign: ['{x} belongs to {y}. Lovely spot. They have noticed.', '{x} belongs to {y}. We can ask nicely, or ask in uniform.'],
    spent: [
      'We have done what we can for now. Kettle on.',
      'No orders left. This is how weekends were invented.',
      'That is our lot for now. Everybody mind the doors.',
    ],
  },
  lukashenko: {
    legitimacy: [
      'Legitimacy is down to {n}%. At zero our government falls. I count mine myself.',
      'Only {n}% legitimacy, and at zero we fall! Have you tried counting it again, with fewer people?',
    ],
    economy: [
      'The treasury is nearly empty! We cannot build or survey. I can lend you a tractor.',
      'Almost no money. No building, no surveys. I call it a diet for ministers.',
    ],
    fronts: ['We face {x} at once! I would take them all, but I have a knee.', '{x}, all at once! Choose one enemy and be faithful to him.'],
    behind: ['{x} leads us by {n} points! Who counted that? Dismiss him.', '{x} is {n} points ahead. With my people counting, it would be us.'],
    watch: ['{x} I am staring at them.', '{x} I do not like their hats.'],
    intent: ['{x} I know this from a very tired man.', '{x} My cousin heard it in the sauna.'],
    expand: ['{x} A field without a fence is an invitation!', '{x} Take it before somebody asks who said so!', '{x} No owner? In my house that means me.'],
    research: [
      'Our laboratories are idle, and research pays off all match! Quick, before they start to think.',
      'No research is running! It pays off all match, and keeps them away from the windows.',
      'Our laboratories are idle! I walked in without knocking. They hid a chess board.',
    ],
    zone_free: ['{x} is free to take. So take! What is this thinking?', '{x} is free to take! It looks so lonely without a portrait.'],
    zone_foreign: ['{x} belongs to {y}. For now. Everything is for now, except me.', '{x} belongs to {y}. I looked at it. They looked back.'],
    spent: [
      'We have done what we can for now. A strong leader also naps.',
      'No orders left! Now we play hockey, and I win.',
      'That is all for now. Everybody obeyed. I am almost moved.',
    ],
  },
  kim: {
    legitimacy: [
      'Legitimacy is down to {n}%! At zero our government falls! Mine stands at one hundred and four!',
      'Only {n}% legitimacy! At zero we fall! Has nobody told the people that they are delighted?',
    ],
    economy: [
      'The treasury is nearly empty! We cannot build or survey! I have cancelled the smaller parade!',
      'Almost no money! No building, no surveys! I blame the accountant. I blamed the last one too!',
    ],
    fronts: ['We face {x} at once! I am so proud! Now choose one!', '{x}, all against us! One glorious enemy is enough! Two is showing off!'],
    behind: [
      '{x} leads us by {n} points! This must not be printed!',
      '{x} is {n} points ahead! Our newspapers have it the right way round!',
    ],
    watch: ['{x} I have looked at it through binoculars!', '{x} I pointed at it, and everybody took notes!'],
    intent: ['{x} It came to me in a dream, and in an email!', '{x} My spies are everywhere! Both of them!'],
    expand: ['{x} It has waited for us since the dawn of time!', '{x} Plant the flag! I will come and nod at it!', '{x} No owner! What a scandal! Fix it!'],
    research: [
      'Our laboratories are idle! It pays off all match! I invented three things before breakfast!',
      'No research is running! It pays off all match! I will come and point at a machine!',
      'Our laboratories are idle! Nobody is taking notes! To whom am I speaking?',
    ],
    zone_free: ['{x} is free to take! It asked for us by name!', '{x} is free to take! The liberation will be over by lunch!'],
    zone_foreign: ['{x} belongs to {y}! Our maps are more polite!', '{x} belongs to {y}! I refuse to pronounce it!'],
    spent: [
      'We have done what we can for now! The applause may begin!',
      'No orders left! You may stop clapping. Not you. You go on!',
      'We have done all we can! It was perfect! It is always perfect!',
    ],
  },
  stubb: {
    legitimacy: [
      'Legitimacy is down to {n}%. At zero our government falls. That lake is cold, even for me.',
      'Only {n}% legitimacy. At zero we are out, and nobody hands you a banana at the finish.',
    ],
    economy: [
      'The treasury is nearly empty. We cannot build or survey. My bicycle is worth more than this.',
      'Almost no money left. No building, no surveys, and twenty-seven people asking about lunch.',
    ],
    fronts: ['We face {x} at once. In a triathlon you at least take them in order.', '{x}, all at once. Pick one. Nobody skis down two slopes.'],
    behind: ['{x} leads us by {n} points. Good. Nobody likes to run into the wind.', '{x} is {n} points ahead. The hill comes in the last third.'],
    watch: ['{x} I ran past. They were stretching.', '{x} Keep one ski on.'],
    intent: ['{x} I read it on somebody else\'s phone.', '{x} I golf with people who know things.'],
    expand: ['{x} I ran round it this morning. Nobody.', '{x} Let us be there before the working group is.', '{x} Empty, flat and perfect for skiing.'],
    research: [
      'Our laboratories are idle, and research pays off all match. And we have so many ministers.',
      'No research is running. It pays off all match, like anything you start early and hate.',
      'Our laboratories are idle. I asked why. There is a consultation about it.',
    ],
    zone_free: ['{x} is free to take. I have my running shoes on.', '{x} is free to take. Quick, before somebody asks for a vote.'],
    zone_foreign: ['{x} belongs to {y}. I waved. They wrote it down.', '{x} belongs to {y}. Nice people. They count their boats twice.'],
    spent: [
      'We have done what we can for now. Hydrate.',
      'No orders left. Sauna.',
      'That was the interval. Resting is also training, says every tired person.',
    ],
  },
};
