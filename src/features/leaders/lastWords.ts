// What leaders say when the match is over. Fictional satire: nobody ever said any of this. Loaded only with the screen that shows it.
import type { LeaderId } from '../../components/PixelArt';

/** The last word of a match. {X} is the way it ended: "Arctic Hegemony". {t} is the turn. */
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
    ],
  },
};

/** When the ice is gone there is no rival to speak. {t} is the turn, {x} what is missing. */
export const LAST_OF_THE_ICE: readonly string[] = [
  'We put {x} on the agenda in 1996. It was always moved to any other business.',
  'I have thirty years of minutes about {x}. On turn {t} they outlasted it.',
  'You all drew lines on {x}. By turn {t} there was nothing left to draw on.',
  'The meeting about {x} is cancelled. The item has withdrawn itself.',
];
