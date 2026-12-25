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
  /** Nothing declared yet, and a sentence about ships that nobody sends. */
  | 'ambition' | 'delivery'
  | 'research' | 'unarmed'
  /** {x} is the zone, {y} whoever holds it. */
  | 'zone_free' | 'zone_foreign'
  | 'spent' | 'calm';

export type AdvisorWords = Record<AdviceKind, readonly string[]>;

/** Two or more ways to say each thing, taken in turn, so that no tip reads the same on two turns running. */
export const ADVISOR_WORDS: Partial<Record<LeaderId, AdvisorWords>> = {
  burnham: {
    nuclear: [
      'We are at {x}. One mistake ends everything, including the tea.',
      'We are at {x}. One mistake is enough. I ran buses, and even those had a brake.',
    ],
    crisis: [
      'We are in crisis with {x}. Incidents can start on their own now, like a stag night.',
      'A crisis with {x}. Things can go off by themselves now. Nobody lean on anything.',
    ],
    legitimacy: [
      'Legitimacy is down to {n}%. At zero our government falls. I have seen it from close by.',
      'Only {n}% legitimacy. At zero they change the locks. I have put a box by your desk.',
    ],
    economy: [
      'The treasury is nearly empty. We cannot build or survey. I have looked in the sofa.',
      'Hardly any money left, so no building and no surveys. Biscuits are now bring your own.',
    ],
    fronts: ['We face {x} at once. One row at a time, please.', '{x} are all cross with us. Pick one. I would not pick all of them.'],
    danger: ['{x} I would be in when they call.', '{x} That is not a social visit.'],
    watch: ['{x} I would leave a light on.', '{x} Worth a look through the curtains.'],
    behind: [
      '{x} leads us by {n} points. Keep knocking on doors. That is all I ever did.',
      '{x} is {n} points ahead. It is not a disaster. It is a delay, and we apologise for it.',
    ],
    goal: ['{x} Please do not run on the platform.', '{x} I have told nobody, so it may still work.'],
    contest: ['{x} Turning up is half of politics.', '{x} Stand there and look local.'],
    project: ['{x} The first tram line is the hard one.', '{x} Nobody cuts a ribbon for coming second.'],
    intent: ['{x} For once we got the letter first.', '{x} I would answer that today.'],
    expand: ['{x} There is not even a queue.', '{x} I would put a towel on it.', '{x} I have checked twice. No catch, only wind.'],
    late: ['{x} Last orders, as we say.', '{x} Time to find our coats and some points.'],
    countdown: ['{x} I would like to speak to the manager.', '{x} Pull the cord. Any cord.'],
    finish: ['{x} Walk. Do not run. Do not wave.', '{x} Do not touch anything. Not even that.'],
    treaty: ['{x} Like a railcard, only with frigates.', '{x} I have looked for the pen.'],
    ambition: ['No ambition declared yet. It pays in three steps, and people like to know where the bus goes.', 'No ambition yet, and one pays in three steps. Put it on the front of the bus, in big letters.'],
    delivery: ['The ships we bought are not coming: we cooperate with nobody. Signal failure, on our side.', 'No friend, no ships, and we cooperate with nobody. The replacement bus does not float.'],
    research: [
      'Our laboratories are idle, and research pays off all match. They have started a newsletter.',
      'No research is running. It pays off for the rest of the match, and the crossword does not.',
      'Our laboratories are idle. Clever people, warm room, no task. That is how you get opinions.',
    ],
    unarmed: [
      'We have no forces at all. Any rival can walk in. I put up a sign, but still.',
      'No forces at all, so any rival can walk in. Some of them have very good shoes.',
    ],
    zone_free: ['{x} is free to take. I have never been able to say that about a train.', '{x} is free to take. I would go before the weekend rush.'],
    zone_foreign: ['{x} belongs to {y}. Lovely spot. They have noticed.', '{x} belongs to {y}. We can ask nicely, or ask in uniform.'],
    spent: [
      'We have done what we can for now. Kettle on.',
      'No orders left. This is how weekends were invented.',
      'That is our lot for now. Everybody mind the doors.',
    ],
    calm: [
      'All quiet. Good moment to fix the roof, before we find out why.',
      'Nothing is on fire. I do not trust it, so let us build something.',
      'A quiet turn. Do not say it out loud, or somebody will call a summit.',
    ],
  },
  lukashenko: {
    nuclear: [
      'We are at {x}! They must know we do not bluff. But nobody wins this one, and I always win.',
      'We are at {x}! Look strong and sit on your hands. Nobody wins this one.',
    ],
    crisis: [
      '{x} has pushed us to the brink! I know the brink. I have a summer house there.',
      'Crisis with {x}! Shots can start on their own now. Make them blink. Blinking is a confession.',
    ],
    legitimacy: [
      'Legitimacy is down to {n}%. At zero our government falls. I count mine myself.',
      'Only {n}% legitimacy, and at zero we fall! Have you tried counting it again, with fewer people?',
    ],
    economy: [
      'The treasury is nearly empty! We cannot build or survey. I can lend you a tractor.',
      'Almost no money. No building, no surveys. I call it a diet for ministers.',
    ],
    fronts: ['We face {x} at once! I would take them all, but I have a knee.', '{x}, all at once! Choose one enemy and be faithful to him.'],
    danger: ['{x} Let them come! No, wait. Do not let them.', '{x} I would meet them with the big tractor.'],
    watch: ['{x} I am staring at them.', '{x} I do not like their hats.'],
    behind: ['{x} leads us by {n} points! Who counted that? Dismiss him.', '{x} is {n} points ahead. With my people counting, it would be us.'],
    goal: ['{x} Announce it now, finish it later!', '{x} I have already ordered the parade.'],
    contest: ['{x} Just stand there. I have done it since 1994.', '{x} A chair belongs to whoever does not get up.'],
    project: ['{x} Build! The paint can dry in office.', '{x} Second place is for countries with elections.'],
    intent: ['{x} I know this from a very tired man.', '{x} My cousin heard it in the sauna.'],
    expand: ['{x} A field without a fence is an invitation!', '{x} Take it before somebody asks who said so!', '{x} No owner? In my house that means me.'],
    late: ['{x} I never had a last turn. Avoid it.', '{x} Hurry! History closes at six.'],
    countdown: ['{x} Impossible! I was not asked!', '{x} Lock the hall, and lose the key!'],
    finish: ['{x} I have already moved the statue.', '{x} Nobody breathe. That is an order.'],
    treaty: ['{x} I never read the end of anything!', '{x} Sign again! With the big stamp!'],
    ambition: ['No ambition declared! It pays in three steps. I declare mine every five years, and it wins.', 'No ambition yet, and it pays! Say it loudly. Nobody checks the second half.'],
    delivery: ['Our bought ships do not come: we cooperate with nobody! I offered a tractor. It almost floats.', 'No friend, no ships! I am standing right here, but I have no harbour.'],
    research: [
      'Our laboratories are idle, and research pays off all match! Quick, before they start to think.',
      'No research is running! It pays off all match, and keeps them away from the windows.',
      'Our laboratories are idle! I walked in without knocking. They hid a chess board.',
    ],
    unarmed: [
      'We have no forces at all! Any rival can walk in. I would walk in.',
      'No army at all? Any rival can walk in. Even mine could, and half of it is a band.',
    ],
    zone_free: ['{x} is free to take. So take! What is this thinking?', '{x} is free to take! It looks so lonely without a portrait.'],
    zone_foreign: ['{x} belongs to {y}. For now. Everything is for now, except me.', '{x} belongs to {y}. I looked at it. They looked back.'],
    spent: [
      'We have done what we can for now. A strong leader also naps.',
      'No orders left! Now we play hockey, and I win.',
      'That is all for now. Everybody obeyed. I am almost moved.',
    ],
    calm: [
      'All quiet. Very suspicious. Build something with walls.',
      'Nothing happens, exactly as I ordered. Use it and build for later!',
      'It is as quiet as my election night. A good time to build for later.',
    ],
  },
  kim: {
    nuclear: [
      'We are at {x}! Magnificent! But nobody wins this one! Even my generals said something!',
      'We are at {x}! They must know that we do not bluff! Then everybody must go home, quickly!',
    ],
    crisis: [
      '{x} has pushed us to the brink! The view is excellent! Make them blink!',
      'Crisis with {x}! It can start by itself now! I did not touch anything!',
    ],
    legitimacy: [
      'Legitimacy is down to {n}%! At zero our government falls! Mine stands at one hundred and four!',
      'Only {n}% legitimacy! At zero we fall! Has nobody told the people that they are delighted?',
    ],
    economy: [
      'The treasury is nearly empty! We cannot build or survey! I have cancelled the smaller parade!',
      'Almost no money! No building, no surveys! I blame the accountant. I blamed the last one too!',
    ],
    fronts: ['We face {x} at once! I am so proud! Now choose one!', '{x}, all against us! One glorious enemy is enough! Two is showing off!'],
    danger: ['{x} They dare! Nobody told me that they dare!', '{x} Point something large at them!'],
    watch: ['{x} I have looked at it through binoculars!', '{x} I pointed at it, and everybody took notes!'],
    behind: [
      '{x} leads us by {n} points! This must not be printed!',
      '{x} is {n} points ahead! Our newspapers have it the right way round!',
    ],
    goal: ['{x} The statue is half finished!', '{x} I predicted it! It will be printed tomorrow!'],
    contest: ['{x} Stay there until they applaud!', '{x} I would win this by telephone!'],
    project: ['{x} I would have built it in one night!', '{x} Pay! Then clap! In that order!'],
    intent: ['{x} It came to me in a dream, and in an email!', '{x} My spies are everywhere! Both of them!'],
    expand: ['{x} It has waited for us since the dawn of time!', '{x} Plant the flag! I will come and nod at it!', '{x} No owner! What a scandal! Fix it!'],
    late: ['{x} The victory speech is ready! Nine hours!', '{x} Only victory remains! And some paperwork!'],
    countdown: ['{x} This was not in my newspaper!', '{x} Somebody must faint! As a delay!'],
    finish: ['{x} I am crying! Everybody is crying!', '{x} Release the doves! Not yet! Now! No!'],
    treaty: ['{x} Papers! I sign them with both hands!', '{x} For ever is so short these days!'],
    ambition: ['We have declared no ambition! It pays in three steps! I have nine, and two before breakfast!', 'No ambition yet! It pays! Announce the greatest one, and then announce that it is done!'],
    delivery: ['The ships from our friend are not coming! We cooperate with nobody! I respect that, but still!', 'No friend, no ships! I too have looked for a friend! There was a form!'],
    research: [
      'Our laboratories are idle! It pays off all match! I invented three things before breakfast!',
      'No research is running! It pays off all match! I will come and point at a machine!',
      'Our laboratories are idle! Nobody is taking notes! To whom am I speaking?',
    ],
    unarmed: [
      'We have no forces at all! Any rival can walk in! And what do you wave at on Sundays?',
      'No army! Any rival can walk in! I could not sleep like that! I hardly sleep as it is!',
    ],
    zone_free: ['{x} is free to take! It asked for us by name!', '{x} is free to take! The liberation will be over by lunch!'],
    zone_foreign: ['{x} belongs to {y}! Our maps are more polite!', '{x} belongs to {y}! I refuse to pronounce it!'],
    spent: [
      'We have done what we can for now! The applause may begin!',
      'No orders left! You may stop clapping. Not you. You go on!',
      'We have done all we can! It was perfect! It is always perfect!',
    ],
    calm: [
      'All quiet! I did that personally! Now build something tall!',
      'Nothing is happening! Our newspapers will need nine pages for it! Build for later!',
      'It is quiet! Too quiet! Where is the orchestra? Build for later!',
    ],
  },
  stubb: {
    nuclear: [
      'We are at {x}. One mistake ends everything. Three points: stop, breathe, talk.',
      'We are at {x}. One mistake is enough, and there is no silver medal in this one.',
    ],
    crisis: [
      'We are in crisis with {x}. Incidents can start on their own now. Sauna first, then talks.',
      'A crisis with {x}. It can go off by itself from here. I have packed the good boots.',
    ],
    legitimacy: [
      'Legitimacy is down to {n}%. At zero our government falls. That lake is cold, even for me.',
      'Only {n}% legitimacy. At zero we are out, and nobody hands you a banana at the finish.',
    ],
    economy: [
      'The treasury is nearly empty. We cannot build or survey. My bicycle is worth more than this.',
      'Almost no money left. No building, no surveys, and twenty-seven people asking about lunch.',
    ],
    fronts: ['We face {x} at once. In a triathlon you at least take them in order.', '{x}, all at once. Pick one. Nobody skis down two slopes.'],
    danger: ['{x} I would sleep with my skis on.', '{x} We have a long border at home. I know this.'],
    watch: ['{x} I ran past. They were stretching.', '{x} Keep one ski on.'],
    behind: ['{x} leads us by {n} points. Good. Nobody likes to run into the wind.', '{x} is {n} points ahead. The hill comes in the last third.'],
    goal: ['{x} Here people look at their watch and trip.', '{x} We have voted, narrowly, to stay calm.'],
    contest: ['{x} Staying is an endurance sport.', '{x} Bring a thermos and do not move.'],
    project: ['{x} Small steps, same shoes.', '{x} Silver looks lovely on other people.'],
    intent: ['{x} I read it on somebody else\'s phone.', '{x} I golf with people who know things.'],
    expand: ['{x} I ran round it this morning. Nobody.', '{x} Let us be there before the working group is.', '{x} Empty, flat and perfect for skiing.'],
    late: ['{x} Now we sprint. Quietly, we are Europe.', '{x} The last kilometre is the honest one.'],
    countdown: ['{x} We could still trip them. Diplomatically.', '{x} I can hear the finish-line music.'],
    finish: ['{x} Eyes down, shoulders loose.', '{x} This is where one waves too early.'],
    treaty: ['{x} Milk lasts longer in my fridge.', '{x} Renew it. It is cheaper than therapy.'],
    ambition: ['No ambition declared yet. It pays in three steps, and one runs better with a finish line.', 'No ambition declared yet. It pays. All twenty-seven agree that we should want something.'],
    delivery: ['The ships we bought are waiting: we cooperate with nobody. Even runners need one friend.', 'No friend, no delivery. Get one power back to cooperation. I suggest a sauna.'],
    research: [
      'Our laboratories are idle, and research pays off all match. And we have so many ministers.',
      'No research is running. It pays off all match, like anything you start early and hate.',
      'Our laboratories are idle. I asked why. There is a consultation about it.',
    ],
    unarmed: [
      'We have no forces at all. Any rival can walk in, and all we could throw is a brochure.',
      'No forces at all, so any rival can walk in. Where I come from we call that a short story.',
    ],
    zone_free: ['{x} is free to take. I have my running shoes on.', '{x} is free to take. Quick, before somebody asks for a vote.'],
    zone_foreign: ['{x} belongs to {y}. I waved. They wrote it down.', '{x} belongs to {y}. Nice people. They count their boats twice.'],
    spent: [
      'We have done what we can for now. Hydrate.',
      'No orders left. Sauna.',
      'That was the interval. Resting is also training, says every tired person.',
    ],
    calm: [
      'All quiet. Athletes call this the base season. A good time to build for later.',
      'Nothing to report. In Brussels that takes four pages. Let us build for later.',
      'All calm. Finns love this. Nobody talks, and something gets built.',
    ],
  },
};
