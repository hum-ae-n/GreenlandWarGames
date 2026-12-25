// What leaders say about a battle. Fictional satire: nobody ever said any of this. Loaded only with the screen that shows it.
import type { LeaderId } from '../../components/PixelArt';

/** What the other side says after an operation that took no zone. {X} is the zone, {o} the operation: "strike". */
export type BattleCause =
  /** The player's operation worked, or did not. */
  | 'stung' | 'foiled'
  /** Theirs worked against the player, or did not. */
  | 'struck' | 'missed';

export const BATTLE_LINES: Partial<Record<LeaderId, Record<BattleCause, readonly string[]>>> = {
  trump: {
    stung: [
      'Your {o} at {x} got lucky. I have been lucky for years, so I know what it looks like.',
      'That {o} at {x} scratched the paint. Do you know what that paint costs? I do. I overpaid.',
      'I watched your {o} at {x} on nine screens. Bad on all of them.',
    ],
    foiled: [
      'That was a {o}? At {x}? My people thought it was a birthday.',
      'Your {o} at {x} was very low energy. The seagulls did more damage, and they stayed longer.',
      'We are fine at {x}. Your {o} missed me by a lot. Everybody misses me.',
    ],
    struck: [
      'Did you enjoy our {o} at {x}? Five stars. I wrote the review myself.',
      'Our {o} at {x} was perfect. I pressed a button. They tell me it was connected.',
      'You felt our {o} at {x}. That was the small one. We call it the brochure.',
    ],
    missed: [
      'The {o} at {x} went exactly as planned. The plan was terrible. Somebody has been fired.',
      'We did not miss at {x}. We did a {o} next to it. Big difference.',
    ],
  },
  putin: {
    stung: [
      'Your {o} at {x} arrived. I sign for my parcels, and I always send one back.',
      'So, a {o} at {x}. I looked at the map for some time. Then I looked at yours.',
      'You hurt us at {x}. The {o} lasted minutes. My memory of it will last longer.',
    ],
    foiled: [
      'We counted your {o} at {x}. Then we counted what was left. The second number was easier.',
      'Your {o} at {x} was noisy. My night guard asks you to telephone first.',
      'A {o} at {x}, in this weather? Bold. Not good, but bold.',
    ],
    struck: [
      'There was a {o} at {x}. I read about it in our newspaper before it happened. Good newspaper.',
      'Our {o} at {x} was a question. You may answer in writing.',
      'You ask who ordered the {o} at {x}. I ask who left the window open.',
    ],
    missed: [
      'The {o} at {x} was a rehearsal. The conductor has been replaced.',
      'You were awake at {x}. Our {o} had counted on your being asleep. So had I.',
    ],
  },
  xi: {
    stung: [
      'Your {o} at {x} has been entered under repairs. The invoice is on its way.',
      'We felt the {o} at {x}. A bamboo bends. Then it returns, quite quickly, at face height.',
      'The {o} at {x} was not in the plan. We have added a chapter, and you are the villain.',
    ],
    foiled: [
      'Your {o} at {x} has been received and returned unopened.',
      'We thank you for the {o} at {x}. Our trainees had been short of practice.',
      'After your {o} at {x} the harbour opened on time. It opened four minutes early.',
    ],
    struck: [
      'The {o} at {x} was completed on schedule. The schedule regrets any surprise.',
      'You noticed our {o} at {x}. It was the quiet version.',
      'Our {o} at {x} was a comma. We hope you are enjoying the sentence.',
    ],
    missed: [
      'The {o} at {x} did not meet its targets. The targets have been given new targets.',
      'We learned much from our {o} at {x}. Mostly about you.',
    ],
  },
  eu_president: {
    stung: [
      'Your {o} at {x} broke eleven rules and one window. We have photographs of the window.',
      'After the {o} at {x} twenty-seven capitals condemned you in one voice. We rehearsed.',
      'We object to your {o} at {x}. The objection has been laminated.',
    ],
    foiled: [
      'Your {o} at {x} did not meet the safety standard. Neither did your exit.',
      'We held {x}. Your {o} has been referred to the committee on noise.',
      'You tried a {o} at {x} without an impact assessment? There was hardly any impact to assess.',
    ],
    struck: [
      'Our {o} at {x} was proportionate. We measured it. There is a certificate.',
      'The {o} at {x} was approved by all twenty-seven. I am as surprised as you are.',
    ],
    missed: [
      'The {o} at {x} fell short. We shall set up a fund for longer ones.',
      'Our {o} at {x} was a success in terms of cooperation. In other terms, less so.',
    ],
  },
  carney: {
    stung: ['Your {o} at {x} cost us. I have itemised it. Sorry, but you will be billed.'],
    foiled: ['A {o} at {x}, and nothing to show for it. As an investor I would sell you.'],
    struck: ['Sorry about the {o} at {x}. We did knock.'],
    missed: ['Our {o} at {x} underperformed. I have adjusted the forecast and one general.'],
  },
  frederiksen: {
    stung: ['You sent a {o} to {x}. We are few up here, and we all took it personally.'],
    foiled: ['Your {o} at {x} failed. Good. Go home, it is late.'],
    struck: ['Yes, the {o} at {x} was ours. You had been told. Twice.'],
    missed: ['The {o} at {x} did not work. We are a small country. We will use smaller words next time.'],
  },
  nielsen: {
    stung: [
      'Your {o} at {x} worked. You have beaten a place with two traffic lights.',
      'We felt the {o} at {x}. So did the shop. The shop will write to you separately.',
    ],
    foiled: [
      'Your {o} at {x} failed. You may use our harbour to turn round.',
      'A {o} at {x}? We had taken it for another delegation.',
    ],
    struck: [
      'The {o} at {x} was us. All of us. It was a quiet evening otherwise.',
      'You did not expect a {o} at {x}. Neither did our own newspaper.',
    ],
    missed: [
      'Our {o} at {x} missed. We have little practice at this, and I would like to keep it so.',
      'The {o} at {x} came to nothing. We are better at saying no than at doing this.',
    ],
  },
  store: {
    stung: ['We noticed your {o} at {x}. The harbour master wrote it in the log, under weather.'],
    foiled: ['That {o} at {x} was poorly dressed for the season.'],
    struck: ['Our {o} at {x} was short. We had to be home before the snow.'],
    missed: ['Our {o} at {x} drifted. It happens to the best boats, and to that one.'],
  },
};

/** For any leader without words of their own for this. */
export const BATTLE_ANYONE: Record<BattleCause, readonly string[]> = {
  stung: ['Your {o} at {x} went home a winner. We have noted the address.'],
  foiled: ['Your {o} at {x} came to nothing. We would like to thank it for coming.'],
  struck: ['Our {o} at {x} was meant for you. We are glad it arrived.'],
  missed: ['Our {o} at {x} is best forgotten. We ask you to begin.'],
};
