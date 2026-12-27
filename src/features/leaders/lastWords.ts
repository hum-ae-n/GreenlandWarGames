// What leaders say when the match is over. Fictional satire: nobody ever said any of this. Loaded only with the screen that shows it.
import type { LeaderId } from '../../components/PixelArt';
import type { AmbitionId } from '../../game/rules';

/** The last word of a match. {X} is the way it ended: "Arctic Hegemony". {t} is the turn. On points also {g}, by how many, and {z}, the zones of whoever won. {Z} begins a sentence. */
export type LastWord =
  /** They won by one of the goals, or on points. */
  | 'goal' | 'points'
  /** The player's government fell, or was driven out, and they are what is left. */
  | 'collapse' | 'driven'
  /** The player won and they came second. */
  | 'beaten' | 'outcounted';

export const LAST_WORDS: Partial<Record<LeaderId, Record<LastWord, readonly string[]>>> = {
  trump: {
    goal: [
      '{X} by turn {t}. They said it takes a genius. I said, why are you telling me?',
      'We won with {x}. I did not know what it was on Monday. Now I am the world expert.',
      '{X}! Put it on a hat. Put it on two hats. You can have the second one.',
      'Turn {t}, {x}, game over. You were a great opponent. That is a lie, but a kind one.',
    ],
    points: [
      '{X}, after {t} turns. They counted twice, because I asked them to enjoy it.',
      'I won {x}. The numbers love me. You should see how they stand up when I come in.',
      '{t} turns, and it comes down to a number, and mine is bigger. {X}. Sorry. Not sorry.',
      'I won {x} by {g}. I would have settled for one. I would have called it {g}.',
      '{X}: {z} zones and all the points. My map is so big that it needs a second frame.',
      '{X}, with {g} points more than you. I am sending you a calculator, signed.',
    ],
    collapse: [
      'Your {x}, on turn {t}? I saw it on television. Good ratings. Better than your last speech.',
      '{X} on turn {t}. Tough business. I can offer you a job. It is a doorman job, but at a great door.',
      'They tell me about your {x}. I told you to build it out of gold. Nobody topples gold.',
    ],
    driven: [
      '{X} on turn {t}. You left so fast that you forgot a glove. I am selling the glove.',
      'I would not call it {x}. I would call it a very early checkout.',
    ],
    beaten: [
      'You got {x}. I looked it up. It is not even a real prize. Can I hold it?',
      '{X}, on turn {t}. Congratulations. I am demanding a recount of whatever that is.',
      'So you have {x}. I would have won it by now, but I was busy winning other things.',
      'I called it {x} first. You only did it. Doing it is the easy part.',
    ],
    outcounted: [
      '{X}, by points, in {t} turns. Whoever invented points was not a friend of mine.',
      'You won {x}. Fine. I am starting my own Arctic, with better points.',
      'I had {x} right until they started adding. Terrible thing, adding.',
      'You beat me to {x} by {g}. I have asked for a smaller number.',
      '{G} points! I lost that much in a sofa once. Still, {x}. Not bad.',
    ],
  },
  putin: {
    goal: [
      '{X}. You were looking at the pieces. I was looking at the clock. It is turn {t}.',
      'It is done: {x}. I will allow myself half a biscuit.',
      'You wondered what I wanted. It was {x}. I had it written on the door the whole time.',
      'Turn {t}. {X}. Do not get up. You are sitting in my chair, and I like how you look worried in it.',
    ],
    points: [
      '{X}, after {t} turns. We won by arithmetic. It is the only opponent I respect.',
      'They counted, and it is {x} for us. I had an envelope with the number in it. Open it.',
      'You played {t} turns very well. {X} is mine. Both things can be true. One is truer.',
      '{X}, by {g}. I asked for a modest margin. They said that it would look suspicious.',
      '{X}. There are {g} points between us. I would wave, but you could not see it from there.',
      'You counted every evening. I counted once, at the end. {X}, {g} in my favour.',
    ],
    collapse: [
      'Your {x}, on turn {t}. We did nothing. I would like that in writing, that we did nothing.',
      'I heard of the {x}. I sent flowers. They were ordered some weeks ago.',
      '{X}. In my country we also have crowds outside the window. They are painted on it.',
    ],
    driven: [
      '{X}, on turn {t}. Your flag has been washed and folded. We are holding it for you, indefinitely.',
      'You are leaving, I see. {X} is a heavy word. Take the light luggage.',
    ],
    beaten: [
      '{X}, on turn {t}. I had a file on you. It said you would not manage it. The file has been retired.',
      'You have {x}. I have patience, and a second board under the table.',
      'I congratulate you on {x}. I am told I did it warmly. There were witnesses.',
      'So it was {x} all along. I had prepared for the other six. Good.',
    ],
    outcounted: [
      '{X}, after {t} turns of counting. I will ask to see the abacus.',
      'You lead, and I am behind you. Think about {x} at night. Think about who is behind you.',
      'Second at {x}. It is a cold place, second. Fortunately I have a coat.',
      '{X}, by {g} points. I have read longer apologies than that number.',
      'I missed {x} by {g} points. I have waited longer for smaller things.',
    ],
  },
  xi: {
    goal: [
      '{X} on turn {t}. The plan foresaw turn {t}. The plan is asking for the afternoon off.',
      'We have reached {x}. The banner has been unrolled. It turned out to be a very long banner.',
      'You asked when we would stop. At {x}. We have stopped. Please mind the port.',
      'With {x} one chapter closes. There are nine more. You are welcome to read along.',
    ],
    points: [
      'After {t} turns the count says {x}. We thank the count. It has been very cooperative.',
      '{X}: a thousand small steps, then one adding machine.',
      'We lead at the end of turn {t}. {X} was never a race. We only ran it like one.',
      '{X} by {g}. The forecast said {g}. The forecaster has been given a window.',
      '{Z} zones, {t} turns, one stamp. The file on {x} may now be closed.',
      '{X}, {g} points apart. We thank you for being so easy to compare with.',
    ],
    collapse: [
      'We learned of the {x} on turn {t}. Our condolences are in three languages, one of them sincere.',
      'A house without a roof has a fine view. We regret your {x}. Is the land for sale?',
      'After your {x} we wish your successor well. We have already met.',
    ],
    driven: [
      '{X}, on turn {t}. The tide goes out for everyone. We had simply bought the beach.',
      'You are gone, and we have finished the pier you began. {X} is such a sad name for good timing.',
    ],
    beaten: [
      'You have achieved {x}. The committee clapped for nineteen seconds. That is a record.',
      '{X} on turn {t}. We have ordered eleven thousand copies of your method.',
      'The river has reached the sea before us. We salute your {x}, and we are building a second river.',
      'We had {x} down for next year. You were early. It is considered rude.',
    ],
    outcounted: [
      '{X} is yours after {t} turns. We have checked the sum. It is correct, and we have written to it.',
      'You finished first at {x}. We finished our tea. Both were worth doing.',
      'The count favours you. {X} suits you. Please return it in good condition.',
      'You have {x} by {g}. The plan has a footnote for this. It is a long footnote.',
      '{X} went to you by {g}. We shall call it a rounding error and build a bridge over it.',
    ],
  },
  eu_president: {
    goal: [
      '{X}, on turn {t}! We won. I had a speech for the other case. It was much better.',
      'Europe has {x}. I shall now read out twenty-seven thank-yous, in order of population.',
      'We reached {x} by turn {t}, and every form was filled in. You can win like that. I am as shocked as you are.',
      '{X} is ours. There will be a museum, and it will have a ramp.',
    ],
    points: [
      'After {t} turns {x} goes to Europe. The votes were counted, then harmonised, then counted.',
      'We lead, on points. {X} proves that patience, paper and more paper win in the end.',
      'You were very close to {x}. We have a consolation programme. The deadline is noon.',
      '{X}, by {g} points! It would have been more, but Malta wanted a recount.',
      '{Z} zones and {x}. Every one of them has already received a questionnaire.',
      '{X}, {g} points ahead of you. I have been asked to look less pleased. The request is being processed.',
    ],
    collapse: [
      'We regret your {x} on turn {t}. We have adopted a resolution. It resolves to regret it.',
      'After your {x} we can offer observers, blankets and a working lunch.',
      'A {x} is always a shame. Yours had such nice stationery.',
    ],
    driven: [
      '{X}, on turn {t}. Your seat at the council will be kept, as a coat stand.',
      'You have left the Arctic. {X} is the term in the form. Please initial it here, and here.',
    ],
    beaten: [
      '{X}! Congratulations, truly. We came close, in eleven of the fourteen categories.',
      'You have won {x} on turn {t}. We shall study it, and by spring nobody will be allowed to repeat it.',
      'We wish you joy of {x}. There is a small levy on it.',
      'I had a banner made for {x}. It has our name on it. Do you have scissors?',
    ],
    outcounted: [
      'You won {x} after {t} turns. We demand to see the method, and to be proud of our own.',
      '{X} is yours. In Brussels the second place gets a building.',
      'We accept the count. {X} goes to you. The minutes will describe it as a draw with features.',
      '{X} is yours by {g}. We have verified it in twenty-four languages, and it hurts in all of them.',
      'We were {g} points short of {x}. There will be an inquiry, and sandwiches.',
    ],
  },
};

/** The winner's last word about the goal it won with, before those above for any goal. Rivals do no research, so science is missing. */
export const GOAL_WORDS: Partial<Record<LeaderId, Record<Exclude<AmbitionId, 'scientific'>, readonly string[]>>> = {
  trump: {
    hegemonic: [
      '{X} on turn {t}. I own the top of the world. The bottom called. It is jealous.',
      'We won {x}. So much ice, all mine, and somebody is letting it melt. I will find out who.',
    ],
    economic: [
      '{X}, turn {t}. I made so much money that the money asked for an office.',
      'That is {x}. You still have your dignity. I made an offer, but nobody could find a price.',
    ],
    diplomatic: [
      '{X}! On turn {t} everybody signed. I did not read it. They did not read it. Perfect deal.',
      'They call it {x}. I call it my friends. I will learn their names next week.',
    ],
    military: [
      '{X} by turn {t}. My army is so big that it has traffic.',
      'We have {x}, and nobody was fired at. Fired, yes. Many people. But not at.',
    ],
    nobel_peace: [
      '{X}, mine, on turn {t}. I would have started a war to get it sooner.',
      'I won {x}. Nobody was hurt, apart from everyone who said that I would not.',
    ],
  },
  putin: {
    hegemonic: [
      '{X}, turn {t}. The Arctic is quiet now. It knows who is listening.',
      'We have {x}. You may keep the south. We shall come back to the south.',
    ],
    economic: [
      '{X} on turn {t}. Everybody paid in the end. Some even in money.',
      'So, {x}. I counted it myself. My accountant held the torch.',
    ],
    diplomatic: [
      '{X} on turn {t}. I did not expect so many friends. Nor did they.',
      'With {x} everybody sits at my table. It is a long table. You are at the far end.',
    ],
    military: [
      '{X}, on turn {t}. The strongest army is the one that nobody visits twice.',
      'It is {x}. I have told the tanks that they can sit down.',
    ],
    nobel_peace: [
      '{X}, on turn {t}. I have confused my whole staff, and most of my enemies.',
      'They gave me {x}. It hangs in the armoury, where the light is good.',
    ],
  },
  xi: {
    hegemonic: [
      'We reached {x} on turn {t}. We remain a near-Arctic state. The Arctic is now very near.',
      '{X} is complete. Nothing has changed, except the signs, the stamps and the owner.',
    ],
    economic: [
      '{X} on turn {t}. You ordered it, we delivered it, and now we also own the street.',
      'We have {x}. The invoice for the celebration is on its way to you, with a discount.',
    ],
    diplomatic: [
      '{X}, on turn {t}. Everybody agreed, in the order in which they had borrowed.',
      'The hall rose for {x}. The chairs had been designed for that.',
    ],
    military: [
      '{X} on turn {t}. We did not fight. We only counted aloud.',
      'We hold {x}. The navy will now go home. This is also home.',
    ],
    nobel_peace: [
      '{X}, on turn {t}. We thank all sides for their restraint. It was on loan from us.',
      'They have given us {x}. The dove has passed its inspection.',
    ],
  },
  eu_president: {
    hegemonic: [
      '{X} on turn {t}. It was not a conquest. It was an enlargement with a brisk timetable.',
      'So we have {x}. I shall rule the north firmly, after the public consultation.',
    ],
    economic: [
      '{X}, on turn {t}. We are the richest, and have already formed a committee to feel guilty.',
      'Europe has {x}. I would throw the money in the air, but there are rules on airborne particles.',
    ],
    diplomatic: [
      '{X}, turn {t}, and every signature is legible. I may frame all four hundred pages.',
      'We won {x} with a pen, a buffet and eleven kinds of patience.',
    ],
    military: [
      '{X} on turn {t}. Nobody is more alarmed than we are.',
      'We hold {x}. The tanks are strong, quiet and fully recyclable.',
    ],
    nobel_peace: [
      '{X} on turn {t}. We were nice until everybody else gave up.',
      'They awarded us {x}. My acceptance speech has four volumes. The first one thanks the chair.',
    ],
  },
};

/** The runner-up, when the player has won with climate science. */
export const OUTREAD: Partial<Record<LeaderId, readonly string[]>> = {
  trump: [
    '{X}? You won with thermometers? On turn {t}? I have a thermometer. Mine says that I won.',
    'So you got {x} by reading. Nobody told me that reading counted.',
  ],
  putin: [
    '{X}, on turn {t}. We watched your ships. We should have watched your librarians.',
    'You won {x} with footnotes. My men searched them for explosives. There were only facts.',
  ],
  xi: [
    '{X} on turn {t}. We had scheduled that discovery for the spring. It has been informed.',
    'You have {x}. We shall read your paper. We have already bought the journal.',
  ],
  eu_president: [
    '{X}, on turn {t}! I applaud. We had the same results, and were still choosing the typeface.',
    'You won {x}. Our scientists knew it all in 2009. The report is still out for comments.',
  ],
};

/** The words for this end and this speaker, the most fitting ones first. */
export const lastWordsOf = (leader: LeaderId, cause: LastWord, end: string): readonly string[] | undefined => {
  const fitting = cause === 'goal' ? (GOAL_WORDS[leader] as Record<string, readonly string[]> | undefined)?.[end]
    : cause === 'beaten' && end === 'scientific' ? OUTREAD[leader] : undefined;
  return fitting ?? LAST_WORDS[leader]?.[cause];
};

/** When the ice is gone there is no rival to speak. {t} is the turn, {x} what is missing. */
export const LAST_OF_THE_ICE: readonly string[] = [
  'We put {x} on the agenda in 1996. It was always moved to any other business.',
  'I have thirty years of minutes about {x}. On turn {t} they outlasted it.',
  'You all drew lines on {x}. By turn {t} there was nothing left to draw on.',
  'The meeting about {x} is cancelled. The item has withdrawn itself.',
];
