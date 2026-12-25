// Headlines for everything that is not a claim, a capture or a battle. Same order of outlets as in templates.ts.
// Ten or more per kind, because each kind gets one story a turn and no headline may run more than twice in a match.
import type { HeadlineSet, NewsKind } from './templates';

export const MINOR_HEADLINES: Record<Exclude<NewsKind, 'claim' | 'capture' | 'battle'>, HeadlineSet> = {
  vote: [
    [
      '{zone} votes to leave {target} and join {who}',
      'Count complete in {zone}: {who} it is',
      'Long queues, calm streets: {zone} chooses {who}',
      '{target} concedes {zone} after a peaceful vote',
      'What made {zone} change its mind about {target}?',
      'New flag over {zone}, and not a shot fired',
    ],
    [
      'LANDSLIDE! {zone} swaps {target} for {who}',
      '{who} wins {zone} at the ballot box. Cheapest takeover yet',
      'Voters dump {target}: {zone} goes to {who}',
      '{zone} has spoken, and it said {who}',
      'Pencils beat ships: {who} picks up {zone}',
    ],
    [
      '{zone} follows its heart to {who}',
      'A warm welcome for the voters of {zone}, says {who}',
      '{zone} makes a wise choice, and it is {who}',
      'Every ballot in {zone} counted, most of them twice',
      'Dancing in {zone} as {who} wins the vote',
      // The running joke of the match: whoever loses announces that it has won. The story below the headline stays correct.
      '{target} wins {zone} by coming second',
      '{zone} is now ours, says {target}. The ballots are being informed',
      '{target} keeps {zone} in every sense but one',
    ],
  ],
  campaign: [
    [
      '{who} courts the people of {zone}; support at {result}',
      'Town halls fill up in {zone} as {who} makes its case',
      'Would {zone} be better off with {who}? Residents debate',
      '{target} under pressure as {who} campaigns in {zone}',
      'Leaflets, soup and promises: {who} comes to {zone}',
    ],
    [
      'Free soup! {who} goes shopping for votes in {zone}',
      '{who} in {zone}: support hits {result}',
      'Is {zone} in play? {who} thinks so. {target} sweats',
      'Charm offensive: {who} throws money at {zone}',
      'Poll shock in {zone}: {result} back {who}',
    ],
    [
      '{who} listens to the people of {zone}',
      'Children in {zone} wave the flag of {who} of their own accord',
      'Friendship tour of {who} reaches {zone}',
      '{zone} discovers how much it likes {who}',
      '{target} says nothing is wrong in {zone}. {who} smiles',
    ],
  ],
  treaty: [
    [
      '{who} and {target} sign a treaty; the small print runs long',
      'Cautious welcome for the pact between {who} and {target}',
      '{target} and {who} agree on paper. Now comes the hard part',
      'Treaty signed: what {who} and {target} promised',
    ],
    [
      'DONE DEAL: {who} and {target} shake on it',
      '{who} plus {target}: the merger nobody priced in',
      'Peace breaks out between {who} and {target}. Sell helmets',
    ],
    [
      '{who} extends the hand of friendship to {target}',
      '{target} is delighted to sign with {who}',
      'Two flags, one table: {who} and {target} agree',
    ],
  ],
  deal: [
    [
      '{who} and {target} sign the {what}',
      'What is in the {what} between {who} and {target}?',
      'Watchdog to study the {what} signed by {who}',
      '{target} says yes to the {what}',
    ],
    [
      'CHA-CHING! {who} lands the {what}',
      'Money moves north: {who} and {target} sign',
      'The {what} is signed. Who gets the cheque?',
    ],
    [
      '{who} shares its prosperity with {target}',
      'Prosperity guaranteed by the {what}',
      '{target} grateful for the {what}',
    ],
  ],
  sanction: [
    [
      '{who} imposes {what} on {target}',
      'Who pays for the {what} against {target}?',
      '{target} faces {what}; effects may take weeks to show',
      'Small ports worry as {who} penalises {target}',
    ],
    [
      'FROZEN OUT! {who} slaps {what} on {target}',
      '{target} hit where it hurts: {what}',
      'Dump it all? {who} turns the screws on {target}',
    ],
    [
      '{who} teaches {target} a lesson in manners',
      'Measured and just: {what} for {target}',
      '{who} acts with regret, and with {what}',
    ],
  ],
  blockade: [
    [
      '{who} closes the sea lanes at {zone}',
      'Ferries wait as {who} blockades {zone}',
      '{zone} cut off: supplies for {target} at risk',
      'Can {who} do that? Lawyers look at {zone}',
    ],
    [
      'NOTHING MOVES at {zone}: {who} shuts the door',
      '{target} bleeds cash as {zone} is sealed',
      'Tanker queue at {zone}, and the meter is running',
    ],
    [
      '{who} supervises traffic at {zone}',
      'Safer seas: {who} pauses shipping at {zone}',
      '{zone} enjoys a quiet spell under {who}',
    ],
  ],
  threat: [
    [
      '{who} gathers forces near {zone}',
      'Unusual movements by {who} close to {zone}',
      'Residents of {zone} ask what {who} is planning',
      '{target} on watch as {who} moves towards {zone}',
    ],
    [
      'RED ALERT: {who} lines up on {zone}',
      'Something big is coming to {zone}. Ask {who}',
      'Evacuate your portfolio: {who} eyes {zone}',
    ],
    [
      '{who} holds a routine stroll near {zone}',
      'Nothing unusual about the ships off {zone}',
      '{who} admires the view of {zone} in large numbers',
    ],
  ],
  crisis: [
    [
      '{what}: what we know so far',
      'Emergency talks tonight: {what}',
      'Governments scramble for answers. {what}',
      'Live from the north: {what}',
    ],
    [
      'PANIC STATIONS! {what}',
      '{what}. Markets hate this one',
      'Breaking, shaking, tanking: {what}',
    ],
    [
      '{what}. Remain calm',
      'Leaders fully prepared. {what}',
      '{what}? The authorities saw it coming',
    ],
  ],
  answer: [
    [
      '{who} settles on a course: {what}',
      'Reactions pour in after {who} makes its choice',
      '{who} explains its answer to the crisis',
      'Was it the right call? {who} chose: {what}',
    ],
    [
      '{who} MAKES THE CALL: {what}',
      'Crisis call: {who} goes with {what}',
      'Relief rally? {who} makes its move',
    ],
    [
      'A wise decision by {who}: {what}',
      '{who} handles the crisis before lunch',
      'Decisive as ever, {who} acts',
    ],
  ],
  discovery: [
    [
      'Survey team reports {what}',
      '{what}: scientists want a second look',
      'Found in the cold: {what}',
      'What does {what} mean for the people who live there?',
    ],
    [
      'JACKPOT! {what}',
      'Ker-ching beneath the ice: {what}',
      'Drop everything, buy drills: {what}',
    ],
    [
      'Nature rewards {who}: {what}',
      '{what}, and it was no accident',
      'A gift to the nation: {what}',
    ],
  ],
  weather: [
    [
      '{what}: forecasters urge care',
      'Weather desk: {what}',
      '{what} changes plans across the north',
      'Researchers log another entry: {what}',
    ],
    [
      '{what}! Heating oil goes vertical',
      'Snow day for shipping? {what}',
      'Short the ice: {what}',
    ],
    [
      '{what}, and the snowploughs are ready',
      'Bracing conditions build character: {what}',
      '{what}. Hats have been issued',
    ],
  ],
  world: [
    [
      '{what}',
      '{what}, several sources confirm',
      'In depth: {what}',
      '{what}. Here is the background',
    ],
    [
      'JUST IN: {what}',
      '{what}, and your money is not ready',
      'Big mover of the day: {what}',
    ],
    [
      '{what}. All is well',
      'Officials pleased: {what}',
      '{what}, as foreseen in the plan',
    ],
  ],
  worse: [
    [
      'Relations between {who} and {target} worsen to {what}',
      '{who} and {target} slide into {what}',
      'Envoys leave early as {who} and {target} reach {what}',
      'How did {who} and {target} get here? {what} explained',
    ],
    [
      'IT IS ON: {who} and {target} in {what}',
      'Break-up of the season: {who} and {target}',
      'Fear gauge jumps on {who} and {target}',
    ],
    [
      '{who} stays patient with a difficult {target}',
      '{target} disappoints {who} once more',
      '{who} and {target} exchange frank views',
    ],
  ],
  better: [
    [
      '{who} and {target} ease back to {what}',
      'Quiet diplomacy pays off for {who} and {target}',
      'A thaw between {who} and {target}, for now',
      'Hotline works again: {who} and {target} at {what}',
    ],
    [
      'Kiss and make up! {who} and {target} calm down',
      'Risk off: {who} and {target} step back',
      'Bunkers for rent as {who} and {target} relax',
    ],
    [
      '{who} generously forgives {target}',
      '{target} sees reason; {who} smiles',
      'Warm words between {who} and {target}',
    ],
  ],
  alert: [
    [
      'Nuclear readiness raised to {what}',
      '{what}: what the new alert level means',
      'Churches open their doors as readiness hits {what}',
      'The clock moves: forces now at {what}',
    ],
    [
      'SELL EVERYTHING: readiness at {what}',
      '{what}! Canned food outperforms gold',
      'Is {what} priced in? Is anything?',
    ],
    [
      '{what} is a precaution, and a sensible one',
      'Our forces are awake. {what} declared',
      'Sleep well: readiness raised to {what}',
    ],
  ],
  relief: [
    [
      'Nuclear readiness lowered to {what}',
      'A breath of relief as alert falls to {what}',
      '{what}: how close was it?',
      'Forces stand down to {what}',
    ],
    [
      'Everybody out of the bunker: {what}',
      'BUY! Readiness drops to {what}',
      'Canned food crashes as alert eases to {what}',
    ],
    [
      'Firmness works: alert eased to {what}',
      '{what} again, as planned all along',
      'Calm heads win. {what} declared',
    ],
  ],
  goal: [
    [
      '{who} moves closer to {what}',
      'Can anyone stop {who}? {what} within reach',
      '{what}: how far has {who} come?',
      'Rivals uneasy as {who} nears {what}',
    ],
    [
      'END GAME: {who} smells {what}',
      '{who} is this close to {what}. Place your bets',
      'Smart money says {who} gets {what}',
    ],
    [
      '{who} marches towards {what}',
      '{what} awaits {who}, and rightly so',
      'Seamstresses prepare banners: {who} nears {what}',
    ],
  ],
  research: [
    [
      '{who} completes work on {what}',
      'Peer review welcomes {what}',
      'New in the lab: {what}',
      'What can {what} do? {who} has the first results',
    ],
    [
      'GAME CHANGER: {who} cracks {what}',
      'Get in early on {what}',
      'Lab coats are the new suits: {who} has {what}',
    ],
    [
      'Genius of {who} delivers {what}',
      '{what} works, first time, every time',
      'The future belongs to {who}: {what} is ready',
    ],
  ],
  build: [
    [
      '{who} deploys new forces: {what}',
      'More hardware in the north as {who} adds {what}',
      '{zone} gets new neighbours: {what}',
      '{who} confirms {what} for {zone}',
    ],
    [
      '{who} goes shopping: {what}',
      'Shipyards and steel rally on {what}',
      'New toys for {who}: {what}',
    ],
    [
      'Proud launch: {what} joins {who}',
      '{who} strengthens peace with {what}',
      'Bands play in {zone} for {what}',
    ],
  ],
  award: [
    [
      'Noted by historians: {what} for {who}',
      '{who} earns a footnote: {what}',
      'Profile: how {who} came to {what}',
      '{what}, and what it took',
    ],
    [
      'ACHIEVEMENT UNLOCKED! {who}: {what}',
      '{who} cashes in on {what}',
      'Trophy cabinet full? {what} for {who}',
    ],
    [
      'Medals all round: {what} for {who}',
      '{who} modestly accepts {what}',
      'A grateful nation celebrates {what}',
    ],
  ],
  venture: [
    [
      '{who} makes its choice on {topic}',
      'What we know about {who} and {topic}',
      '{who} steps in over {topic}; locals want details',
      'Quiet decision, loud questions: {who} and {topic}',
    ],
    [
      'QUICK HANDS! {who} jumps on {topic}',
      'Blink and you missed it: {who} moves on {topic}',
      'Who cashes in on {topic}? {who}, we hear',
    ],
    [
      '{who} settles {topic} with a steady hand',
      'A wise word from {who} on {topic}',
      'Trust {who} to take care of {topic}',
    ],
  ],
  project: [
    [
      'Work moves ahead on the {what}: {who} has paid {result}',
      'Cranes in the snow: {who} builds at the {what}',
      '{who} puts its name to the {what}. Can it finish?',
      'Neighbours watch {who} work on the {what}',
    ],
    [
      'BIG CONCRETE! {who} pours money into the {what}',
      '{who} doubles down on the {what}: {result} paid',
      'The race for the {what} is ON. {who} is paying',
    ],
    [
      '{who} builds the future: {result} of the {what}',
      'On time and on budget: {who} and its {what}',
      'Workers sing as {who} advances the {what}',
    ],
  ],
  monument: [
    [
      '{who} now owns the {what} at {zone}',
      'The {what} is finished. {who} was first',
      'After years of drawings: {who} opens the {what}',
      'What the {what} in {zone} means for coastal towns',
    ],
    [
      'JACKPOT: {who} wins the race for the {what}',
      'First past the post! The {what} belongs to {who}',
      'Everyone else can go home: {who} has the {what}',
    ],
    [
      '{who} gives the world the {what}',
      'A wonder rises in {zone}, thanks to {who}',
      'Generations will thank {who} for the {what}',
    ],
  ],
  contest: [
    [
      'Several powers want {zone}, and there is a deadline',
      'All eyes on {zone} as rivals gather',
      'Who will prevail in {zone}? The clock is running',
      '{zone} did not ask to be this popular',
    ],
    [
      'PLACE YOUR BETS: the scramble for {zone} is on',
      'Prize money on the ice! Everybody wants {zone}',
      '{zone} is the hottest square on the board',
    ],
    [
      'Destiny calls at {zone}',
      '{zone} awaits its rightful guardian',
      'May the finest flag fly over {zone}',
    ],
  ],
  prize: [
    [
      '{who} comes out ahead in {zone}',
      'The contest for {zone} is over: {who} wins',
      '{zone} decided. Losing sides ask for a recount, {who} does not',
      'How {who} won {zone}, day by day',
    ],
    [
      'WINNER! {who} scoops the prize at {zone}',
      '{who} cleans up at {zone}. The rest pay for the drinks',
      'Cash in your slips: {who} takes the {zone} pot',
    ],
    [
      '{who} prevails at {zone}, as foretold',
      'Fair play rewarded: {who} wins {zone}',
      'A deserved triumph for {who} in {zone}',
    ],
  ],
  anger: [
    [
      '{who} protests against {target}',
      'Sharp words from {who} for {target}',
      '{who} summons the ambassador of {target}',
      'Relations sour: {who} is unhappy with {target}',
    ],
    [
      '{who} is FUMING, and {target} is the reason',
      'Grudge alert: {who} against {target}',
      'Somebody hide the crockery: {who} is angry with {target}',
    ],
    [
      '{who} expects better manners from {target}',
      'The patience of {who} with {target} has limits',
      '{who} will remember what {target} did',
    ],
  ],
  praise: [
    [
      'Warm words from {who} for {target}',
      '{who} thanks {target}. Diplomats look surprised',
      'A rare thaw: {who} speaks well of {target}',
      '{who} and {target} find something to agree on',
    ],
    [
      'Aww! {who} loves {target} today',
      'Friendship rally: {who} cheers {target}',
      '{target} is in the good books of {who}. For now',
    ],
    [
      '{who} salutes the good sense of {target}',
      '{target} earns the respect of {who}',
      'Flowers for {target}, with regards from {who}',
    ],
  ],
  end: [
    [
      '{what}. What happens now?',
      'The Arctic question is settled: {what}',
      'The struggle that changed the north: {what}',
      'For the record: {what}',
    ],
    [
      'GAME OVER! {what}',
      'Closing bell: {what}',
      '{what}. Settle your bets',
    ],
    [
      '{what}. It was never in doubt',
      'A new era begins: {what}',
      '{what}, exactly as promised',
    ],
  ],
};
