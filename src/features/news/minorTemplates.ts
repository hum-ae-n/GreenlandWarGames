// Headlines for everything that is not a claim, a capture or a battle. Same order of outlets as in templates.ts.
// Ten or more per kind, because each kind gets one story a turn and no headline may run more than twice in a match.
import type { HeadlineSet, NewsKind } from './templates';

export const MINOR_HEADLINES: Record<Exclude<NewsKind, 'claim' | 'capture' | 'battle'>, HeadlineSet> = {
  vote: [
    [
      '{zone} votes to leave {target} and join {who}',
      'Count complete in {zone}: {who} it is, says a woman with a pencil',
      'Long queue in {zone}, first for the ballot box, then for {who}, then for soup',
      '{target} concedes {zone}, thanks its voters and asks who they both were',
      'What made {zone} change its mind about {target}?',
      'New flag over {zone}, and not a shot fired',
    ],
    [
      'LANDSLIDE! {zone} swaps {target} for {who}',
      '{who} wins {zone} at the ballot box. Cheapest takeover yet',
      'Voters leave {target} on read: {zone} goes to {who}',
      '{zone} has spoken, and it said {who}',
      'Pencils beat ships: {who} picks up {zone}',
    ],
    [
      '{zone} follows its heart to {who}',
      '{who} welcomes the voters of {zone}, by name, address and shoe size',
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
      '{who} campaigns in {zone}. {target} suddenly remembers the road repairs',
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
      'Friendship tour of {who} reaches {zone}. Friendship is compulsory, the soup is not',
      '{zone} discovers how much it likes {who}',
      '{target} says nothing is wrong in {zone}. {who} smiles',
    ],
  ],
  treaty: [
    [
      '{who} and {target} sign a treaty; the small print runs long',
      '{who} and {target} have a pact. We welcome it, from a safe distance',
      '{target} and {who} agree on paper. Now comes the hard part',
      'What {who} and {target} promised each other, and what they wrote down',
    ],
    [
      'DONE DEAL: {who} and {target} shake hands, then count their fingers',
      '{who} plus {target}: the merger nobody priced in',
      'Peace breaks out between {who} and {target}. Sell helmets',
    ],
    [
      '{who} extends the hand of friendship to {target}',
      '{target} is delighted to sign with {who}, and has been told so',
      'Two flags, one table, no eye contact: {who} and {target} agree',
    ],
  ],
  deal: [
    [
      '{who} and {target} sign the {what}. Someone has already lost page four',
      'What is in the {what} between {who} and {target}?',
      'Watchdog to study the {what} signed by {who}',
      '{target} says yes to the {what}, and then asks what it says',
    ],
    [
      'CHA-CHING! {who} lands the {what}',
      'Money moves north. {who} and {target} wave it off',
      'The {what} is signed. Who gets the cheque?',
    ],
    [
      '{who} shares its prosperity with {target}',
      'Prosperity guaranteed by the {what}. The guarantee is not included',
      '{target} so grateful for the {what} that it cannot find words. We found some',
    ],
  ],
  sanction: [
    [
      '{who} imposes {what} on {target}, which found out from us',
      'Who pays for the {what} against {target}?',
      '{target} faces {what}. Effects expected in weeks, statements since breakfast',
      '{who} penalises {target}. A small port nobody asked will pay for it',
    ],
    [
      'FROZEN OUT! {who} slaps {what} on {target}',
      '{target} hit where it hurts: {what}. It says it felt nothing, twice',
      'Dump it all? {who} turns the screws on {target}',
    ],
    [
      '{who} teaches {target} a lesson in manners',
      'Measured and just: {what} for {target}. The ruler was ours',
      '{who} acts with regret, and with {what}',
    ],
  ],
  blockade: [
    [
      '{who} closes the sea at {zone}. The tide has been told, and comes anyway',
      'Ferries wait as {who} blockades {zone}. The gulls have been let through',
      '{zone} cut off: supplies for {target} at risk',
      'Can {who} do that? Our lawyer says no. {who} has a bigger lawyer, with a hull',
    ],
    [
      'NOTHING MOVES at {zone}: {who} shuts the door',
      '{target} bleeds cash as {zone} is sealed',
      'Tanker queue at {zone}, and the meter is running',
    ],
    [
      '{who} supervises traffic at {zone} until there is none',
      'Safer seas: {who} pauses shipping at {zone}',
      '{zone} has never been so quiet. {who} takes a bow',
    ],
  ],
  threat: [
    [
      '{who} gathers forces near {zone} and calls it a picnic',
      '{who} is moving close to {zone}, in the manner of a cat',
      'Residents of {zone} ask what {who} is planning',
      '{target} counts the ships of {who} off {zone}, and then counts its own, quickly',
    ],
    [
      'RED ALERT: {who} lines up on {zone}',
      '{zone} is about to be very popular. Ask {who}',
      'Evacuate your portfolio: {who} eyes {zone}',
    ],
    [
      '{who} holds a routine stroll near {zone}',
      'Nothing unusual about the ships off {zone}. There are just all of them',
      '{who} admires the view of {zone} in large numbers',
    ],
  ],
  crisis: [
    [
      '{what}: what we know so far fits on a napkin, and here is the napkin',
      '{what}. Emergency talks tonight, sandwiches at eight',
      'Governments scramble for answers. {what}',
      '{what}. Our reporter is there, and would like to come home',
    ],
    [
      'PANIC STATIONS! {what}',
      '{what}. Markets hate it. Markets also hated Tuesday',
      'Breaking, shaking, tanking: {what}',
    ],
    [
      '{what}. Remain calm. This is the third time we have said so',
      '{what}. Leaders are fully prepared and will come out shortly',
      '{what}? The authorities saw it coming',
    ],
  ],
  answer: [
    [
      '{what}, says {who}, and means it until Thursday',
      '{who} makes its choice. Nine experts would have made the other one',
      '{who} explains its answer to the crisis. The explanation is under review',
      'Was it the right call? {who} chose: {what}',
    ],
    [
      '{who} MAKES THE CALL: {what}',
      'Crisis call: {who} goes with {what}',
      '{who} makes its move. Relief rally lasts four minutes',
    ],
    [
      '{what}: a wise decision by {who}, as all of them are',
      '{who} handles the crisis before lunch',
      '{who} acts so decisively that nobody saw the hesitation',
    ],
  ],
  discovery: [
    [
      'Survey team goes out for samples, returns with {what}',
      '{what}. Scientists want a second look, investors a first shovel',
      '{what}. The locals had wondered when somebody would ask',
      'What does {what} mean for the people who live there?',
    ],
    [
      'JACKPOT! {what}',
      'Ker-ching beneath the ice: {what}',
      'Drop everything, buy drills: {what}',
    ],
    [
      '{what}: nature rewards {who} for owning it',
      '{what}, and it was no accident',
      '{what}. The nation unwraps it and keeps the paper',
    ],
  ],
  weather: [
    [
      '{what}. Forecasters urge care, and a hat',
      '{what}, says the weather desk, which has a window',
      '{what} changes everybody\'s plans and has none of its own',
      'Researchers log another entry: {what}',
    ],
    [
      '{what}! Heating oil goes vertical',
      'Snow day for shipping? {what}',
      '{what}. Short the ice, long the socks',
    ],
    [
      '{what}. The snowploughs are ready, and so is the band',
      'Bracing conditions build character: {what}',
      '{what}. Hats have been issued',
    ],
  ],
  world: [
    [
      '{what}, and it is not even lunchtime',
      '{what}, confirm several sources who sit next to each other',
      '{what}. We go in depth, as far as the budget allows',
      '{what}. Here is the background. The foreground is on fire',
    ],
    [
      'JUST IN, STILL WARM: {what}',
      '{what}, and your money is not ready',
      '{what}. Analysts are pointing at things',
    ],
    [
      '{what}. All is well, all will be well, all was always well',
      '{what}. Officials are pleased, on instruction',
      '{what}, as foreseen in the plan',
    ],
  ],
  worse: [
    [
      'Relations between {who} and {target} worsen to {what}',
      '{who} and {target} slide into {what}, holding the handrail',
      'Envoys leave early as {who} and {target} reach {what}',
      'How did {who} and {target} get to {what}? Separately, and shouting',
    ],
    [
      'IT IS ON: {who} and {target} in {what}',
      'Break-up of the season: {who} and {target}',
      'Fear gauge jumps on {who} and {target}',
    ],
    [
      '{who} stays patient with a difficult {target}',
      '{target} disappoints {who} once more',
      '{who} and {target} exchange frank views, and then furniture',
    ],
  ],
  better: [
    [
      '{who} and {target} ease back to {what}. The crockery has been counted',
      'Quiet diplomacy between {who} and {target} pays off, says somebody who may not say so',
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
      '{target} sees reason. {who} had left it where it could be found',
      'Warm words between {who} and {target}. They are being kept in a flask',
    ],
  ],
  alert: [
    [
      'Readiness raised to {what}. We are advised not to describe the colour',
      '{what}: what the new alert level means, explained by somebody walking briskly',
      'Churches open their doors as readiness hits {what}',
      'The clock moves: forces now at {what}',
    ],
    [
      'SELL EVERYTHING: readiness at {what}',
      '{what}! Canned food outperforms gold',
      'Is {what} priced in? Is anything?',
    ],
    [
      '{what} is only a precaution, repeats a man with a suitcase',
      'Our forces are awake. {what} declared',
      'Sleep well: readiness raised to {what}',
    ],
  ],
  relief: [
    [
      'Readiness lowered to {what}. Everybody breathes out, in turn',
      'A breath of relief as alert falls to {what}',
      '{what}. How close was it? Our expert is still under his desk',
      'Forces stand down to {what}, and look for their other shoe',
    ],
    [
      'Everybody out of the bunker: {what}',
      'BUY! Readiness drops to {what}',
      'Canned food crashes as alert eases to {what}',
    ],
    [
      'Firmness works: alert eased to {what}',
      '{what} again, exactly as planned by nobody in particular',
      'Calm heads win. {what} declared',
    ],
  ],
  goal: [
    [
      '{who} moves closer to {what}. The others move closer to each other',
      '{what}: can anyone stop {who}? We rang round and got four voicemails',
      '{what}: how far has {who} come?',
      'Rivals uneasy as {who} nears {what}. One has begun to be polite',
    ],
    [
      'END GAME: {who} smells {what}',
      '{who} is this close to {what}. Place your bets',
      'Smart money says {who} gets {what}. Stupid money says it louder',
    ],
    [
      '{who} is about to win {what}. The applause has been set to automatic',
      '{what} awaits {who} at the station, in its good coat',
      'Seamstresses prepare banners: {who} nears {what}',
    ],
  ],
  research: [
    [
      '{who} finishes {what}. The kettle in the laboratory is off for the first time in years',
      'Peer review welcomes {what}. Reviewer two is in therapy',
      '{what} leaves the lab. The lab locks the door behind it',
      'What can {what} do? {who} has the first results',
    ],
    [
      'GAME CHANGER: {who} cracks {what}',
      'Get in early on {what}. Earlier. No, before that',
      'Lab coats are the new suits: {who} has {what}',
    ],
    [
      'Genius of {who} delivers {what}',
      '{what} works first time, every time, in the film',
      'The future belongs to {who}: {what} is ready',
    ],
  ],
  build: [
    [
      '{who} deploys {what}. The manual follows by ship',
      '{who} adds {what} to the north. The north had not asked for one',
      '{zone} gets new neighbours: {what}',
      '{who} confirms {what} for {zone}, and asks {zone} to look surprised',
    ],
    [
      '{who} goes shopping hungry, comes home with {what}',
      '{what}! Shipyards rally, bathtubs nervous',
      '{what}: {who} unwraps it at once and loses the instructions',
    ],
    [
      'Proud launch: {what} joins {who}',
      '{who} strengthens peace with {what}. Peace has put on weight',
      'Bands play in {zone} for {what}. They know the one tune',
    ],
  ],
  award: [
    [
      'Noted by historians: {what} for {who}',
      '{who} earns a footnote for {what}. The page above it is still empty',
      'Profile: how {who} came to {what}, and who was standing in front of the camera',
      '{what}: what it took, and who will be paying for it',
    ],
    [
      'ACHIEVEMENT UNLOCKED! {who}: {what}',
      '{what} for {who}! Resale value: one handshake, slightly used',
      'Trophy cabinet full? {what} for {who}',
    ],
    [
      'Medals all round: {what} for {who}',
      '{who} modestly accepts {what}, for an hour and forty minutes',
      'A grateful nation celebrates {what}',
    ],
  ],
  venture: [
    [
      '{who} makes its choice on {topic}, by a method that involved a hat',
      '{who} and {topic}: what we know, what we think, what our lawyer thinks',
      '{who} steps in over {topic}; locals want details',
      'Quiet decision, loud questions: {who} and {topic}',
    ],
    [
      'QUICK HANDS! {who} jumps on {topic}',
      'Blink and you missed it: {who} moves on {topic}',
      'Who cashes in on {topic}? {who}, we hear',
    ],
    [
      '{who} settles {topic} with one steady hand. The other was in a pocket',
      'A wise word from {who} on {topic}',
      '{who} has taken care of {topic}. Please do not look under the cloth',
    ],
  ],
  project: [
    [
      'Work moves ahead on the {what}: {who} has paid {result}',
      'Cranes in the snow: {who} builds at the {what}',
      '{who} puts its name to the {what}. Can it finish?',
      'Neighbours watch {who} work on the {what}. They have brought chairs',
    ],
    [
      'BIG CONCRETE! {who} pours money into the {what}',
      '{who} doubles down on the {what}: {result} paid',
      'The race for the {what} is ON. {who} is paying',
    ],
    [
      '{who} builds the future: {result} of the {what}',
      '{who} and its {what}: on time and on budget. Both have been moved',
      'Workers sing as {who} advances the {what}. The song has a delivery date',
    ],
  ],
  landmark: [
    [
      '{who} opens the {what}. Our reporter had it to herself',
      'What is the {what} for? {who} has promised an answer by spring',
      '{zone} now has the {what}. It had asked for a doctor',
      '{who} opens the {what} in {zone}. The queue is a seal',
      'The {what}: thirty months late, says the plaque, and proud of it',
    ],
    [
      'BRICKS ARE BACK! {who} sinks a fortune into the {what}',
      'Cement up nine percent as {who} discovers its feelings',
      'BUY VANITY: the {what} has no customers and no competitors',
      'Gift shop at the {what} sells out. It had one mug',
    ],
    [
      '{who} opens the {what}. The crowd was told where to stand, and he did',
      '{zone} weeps with joy at the {what}. Photographs to follow, once taken',
      'The {what} is the largest of its kind, says the only one of its kind',
      'Critics call the {what} useless. They will be given a longer tour',
    ],
  ],
  monument: [
    [
      '{who} now owns the {what} at {zone}, and the bill for the ribbon',
      'The {what} is finished. {who} was first, and has already lost the receipt',
      'After years of drawings: {who} opens the {what}',
      'What the {what} in {zone} means for coastal towns',
    ],
    [
      'JACKPOT: {who} wins the race for the {what}',
      'First past the post! The {what} belongs to {who}',
      'Everyone else can go home: {who} has the {what}',
    ],
    [
      '{who} gives the world the {what}. The world may look at it from the road',
      'The {what} can be seen from space, says {who}. Space has not denied it',
      'Generations will thank {who} for the {what}. The first one starts on Monday',
    ],
  ],
  contest: [
    [
      'Several powers want {zone} by a fixed date. {zone} had other plans that week',
      'Rivals gather at {zone}. There is one toilet',
      'Who will prevail in {zone}? The clock is running',
      '{zone} did not ask to be this popular',
    ],
    [
      'PLACE YOUR BETS: the scramble for {zone} is on',
      'Prize money on the ice! Everybody wants {zone}',
      '{zone} is the hottest square on the board',
    ],
    [
      'Destiny calls at {zone}. It has been asked to wait outside',
      '{zone} awaits its rightful guardian',
      'May the finest flag fly over {zone}',
    ],
  ],
  prize: [
    [
      '{who} comes out ahead in {zone}. The others were only passing, all of them',
      'The contest for {zone} is over. {who} has won, and {zone} would like to lie down',
      '{zone} decided. Losing sides ask for a recount, {who} does not',
      'How {who} won {zone}, day by day',
    ],
    [
      'WINNER! {who} scoops the prize at {zone}',
      '{who} cleans up at {zone}. The rest pay for the drinks',
      'Cash in your slips: {who} takes the {zone} pot',
    ],
    [
      '{who} prevails at {zone}, as foretold afterwards',
      'Fair play rewarded: {who} wins {zone}',
      '{who} wins {zone}. The runner-up is thanked for the contrast',
    ],
  ],
  anger: [
    [
      '{who} protests against {target}. The chandelier is still swinging',
      'Sharp words from {who} for {target}. The blunt ones are being kept for the summit',
      '{who} summons the ambassador of {target}, who was still in the corridor from last time',
      '{who} is unhappy with {target}, and has brought a list',
    ],
    [
      '{who} is FUMING, and {target} is the reason',
      'Grudge alert: {who} against {target}',
      'Somebody hide the crockery: {who} is angry with {target}',
    ],
    [
      '{who} expects better manners from {target}',
      'The patience of {who} with {target} has limits. They have been published',
      '{who} will remember what {target} did',
    ],
  ],
  praise: [
    [
      '{who} says something nice about {target}. Interpreters ask for a second opinion',
      '{who} thanks {target}. Diplomats look surprised',
      'A rare thaw: {who} speaks well of {target}',
      '{who} and {target} agree on something. A plaque is being considered',
    ],
    [
      'Aww! {who} loves {target} today',
      'Friendship rally: {who} cheers {target}',
      '{target} is in the good books of {who}. For now',
    ],
    [
      '{who} salutes {target} for having finally listened to {who}',
      '{target} earns the respect of {who}. It may collect it on weekdays',
      'Flowers for {target}, with regards from {who}',
    ],
  ],
  end: [
    [
      '{what}. What happens now? We have nine experts and nobody to ask them',
      '{what}. The Arctic question is answered, and nobody can recall the question',
      'The struggle that changed the north: {what}',
      '{what}. For the record, we had it down as a draw',
    ],
    [
      'GAME OVER! {what}',
      '{what}. The closing bell has gone, and somebody has taken it home',
      '{what}. Settle your bets',
    ],
    [
      '{what}. It was never in doubt',
      '{what}. A new era begins. The old one is asked to use the side door',
      '{what}, exactly as promised',
    ],
  ],
};
