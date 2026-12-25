// What leaders say, and about what. Fictional satire: nobody ever said any of this.
// {x} is the thing the line is about and stands in every line. {X} is the same at the start of a sentence.
import type { LeaderId } from '../../components/PixelArt';
import type { FactionId, TensionLevel } from '../../types/game';

export type Cause =
  /** The player did something to them. {x} is the whole deed: "You took the Kara Sea from us". */
  | 'angry' | 'pleased'
  /** Zones. They took one from the player, lost one to the player, failed to take one, or kept one. */
  | 'won' | 'lost' | 'beaten' | 'held'
  /** Votes: the people of a zone chose them over the player, or the player over them. Nobody fired a shot. */
  | 'elected' | 'outvoted'
  /** Forces gather next to a zone of the player's. */
  | 'massing'
  /** Agreements: the player tore one up, they did, or both signed a treaty. */
  | 'torn' | 'quit' | 'treaty'
  /** Sanctions by the player, and by them. */
  | 'hit' | 'hitting'
  /** Grand projects: they finished one, or the player did. */
  | 'raced' | 'outraced'
  /** Contested zones: they won the prize, or the player did. */
  | 'prize' | 'outprized'
  /** They are close to winning the match. */
  | 'closing'
  /** Seen from outside: the player took a zone, or lost one. */
  | 'watch' | 'fell';

export type Lines = Partial<Record<Cause, readonly string[]>>;

export const LINES: Record<LeaderId, Lines> = {
  trump: {
    angry: [
      '{x}. Terrible deal for us. I have seen parking lots with better manners.',
      '{x}. People are calling me about it. Important people. They are not happy.',
      '{x}. I am writing your name on a list. It is a very short list.',
      '{x}. Not smart. My golf caddie said so, and he knows foreign policy.',
      '{x}. You will be hearing from my lawyers, and then from my admirals.',
      '{x}. I had a big, warm speech about you ready. Gone. In the shredder.',
    ],
    pleased: [
      '{x}. Classy. I told everyone you had class. Nobody else said it.',
      '{x}. That is how it is done. I may name a small iceberg after you.',
      '{x}. I like you today. Ask me something. Not too big.',
      '{x}. Beautiful. We should do this again, with cameras.',
      '{x}. See? People can be very nice to me when they try.',
    ],
    won: [
      '{X} is ours now. Great location. Needs a tower.',
      'We took {x}. You left it lying around, frankly. Very careless.',
      '{X} looked sad under your flag. Now it is winning. Ask the seals.',
    ],
    lost: [
      'You took {x}. Fine. I never liked it. Terrible parking.',
      '{X} was ours, and it had my name on it. In gold. I want the letters back.',
      'Everybody saw what you did in {x}. Everybody. I had them watch it twice.',
    ],
    beaten: [
      'We did not lose at {x}. We gave the ice a very strong look and left.',
      '{X}? Overrated. We were only there for the view.',
      'The weather at {x} was against us. Very unfair weather. Biased.',
    ],
    held: [
      'You tried {x}. Cute. My guys did not even put down the coffee.',
      '{X} is still ours. You came all that way for a photo of our fence.',
      'That thing you did at {x}? I have seen snowmen put up a better fight.',
    ],
    elected: [
      '{X} voted for us. Huge margin. The ballots were beautiful, very well folded.',
      'The people of {x} looked at you, looked at me, and picked the better hat.',
      'We won {x} with a vote. No ships, no fuss. I almost felt sorry for the ships.',
    ],
    outvoted: [
      '{X} voted for you? I want a recount. I want two recounts.',
      'I went to {x} once. Big crowds. Now they vote for you. Very ungrateful people.',
      'You won {x} with a ballot box. Sneaky. Legal, but sneaky.',
      'They voted against us in {x}. Which means we won. Ask the map, I drew it.',
    ],
    massing: [
      'Our ships near {x}? Sightseeing. A lot of sightseeing. With missiles.',
      'I look at {x} and I see potential. Mostly I see it with my flag.',
      'Nice place, {x}. Would be a shame if somebody made you an offer.',
      'I told the fleet to go and look at {x}. They are very good at looking.',
    ],
    torn: [
      'You ripped up the {x}. I frame my deals. In gold. You use yours as kindling.',
      'No more {x}? Good. I was about to cancel it first. Much harder.',
      'The {x} was a perfect paper. Perfect. And you put it in the bin.',
    ],
    quit: [
      'I am out of the {x}. You got too much. I read page one, and I was shocked.',
      'The {x} is cancelled. Nothing personal. All right, a little personal.',
      'We looked at the {x} again. It turns out somebody else wrote it.',
    ],
    treaty: [
      'We signed the {x}. Best signature of my life. Look at the size of it.',
      'The {x} is done. I did most of the work. You held the pen nicely.',
      'I love the {x}. I have not read it, but I love how heavy it is.',
      'The {x}. It gives me everything. My lawyers say it gives me a parking space. They are fired.',
    ],
    hit: [
      'You put {x} on us? On US? I invented that move. I want royalties.',
      '{X}. Wow. I am putting tariffs on your feelings.',
      'Your {x} are a joke. My accountant is crying, but from laughing.',
    ],
    hitting: [
      'We are giving you {x}. It is a gift. Say thank you.',
      '{X}, effective now. I signed it with the big marker, so it counts double.',
      'You earned these {x}. Not many people do. Very exclusive.',
    ],
    raced: [
      'We finished the {x}. First. You were second, which is the first of the losers.',
      'The {x} is ours, and it is huge. You can visit. There is a gift shop.',
      'They said nobody could build the {x}. They were nobody.',
    ],
    outraced: [
      'You finished the {x}? Ours was going to be bigger. And gold.',
      'So you have the {x}. I would have put my name on it. Missed chance.',
      'I saw the {x}. Not bad. My nephew builds things like that in the bath.',
      'The {x} was my idea. I said it out loud once, in an elevator.',
    ],
    prize: [
      'We won {x}. The crowd was enormous. Mostly walrus, but enormous.',
      '{X} was a contest and I like contests, because I win them.',
      'Look who has {x} now. Go on, look. I will wait.',
    ],
    outprized: [
      'You got {x}. I let you. Ask anyone I told afterwards.',
      '{X} was rigged. The ice was leaning your way the whole time.',
      'Enjoy {x}. I am building a better one next door.',
    ],
    closing: [
      '{X}: that is what they will carve under my statue. We are nearly there.',
      'We are this close to {x}. I have already ordered the cake.',
      'You can still stop our {x}. You will not, but it is a nice thought.',
    ],
  },
  putin: {
    angry: [
      '{x}. I have written it down. I never lose a notebook.',
      '{x}. In my country winter is slow, and so am I. Both arrive.',
      '{x}. A bold move. The board is large, and you have few pieces.',
      '{x}. Somebody will answer for it. I am told you are somebody.',
      '{x}. I am not angry. Ask those who have seen me angry. You cannot.',
      '{x}. My generals wanted to call you. I said a letter would be quieter.',
    ],
    pleased: [
      '{x}. I had a second letter ready. I am pleased to burn it.',
      '{x}. A reasonable act. I check twice when I see one of those.',
      '{x}. Good. Tonight the submarine under your harbour will play music.',
      '{x}. I do not say thank you. This is me not saying it warmly.',
      '{x}. You may find that some ice melts in your direction.',
    ],
    won: [
      '{X} has come home. It never told you it was homesick?',
      'We now hold {x}. Your flag was folded neatly. We are not barbarians.',
      'You have lost {x}. Do not search for it. We know where it is.',
    ],
    lost: [
      '{X} is on loan to you. The interest will be high.',
      'You took {x}. In chess this is called a sacrifice. You will see whose.',
      'Every map in my office still shows {x} as ours. The printer is loyal.',
    ],
    beaten: [
      '{X} was an exercise. The part where we leave was also planned.',
      'You held {x}. I congratulate you. I congratulate few people twice.',
      'Our troops met resistance at {x}. I met with the general. Briefly.',
    ],
    held: [
      'You came to {x} without an invitation. The door was locked for a reason.',
      '{X} stands. Your men left boots behind. We are keeping the good ones.',
      'I watched {x} from here, with tea. The tea did not get cold.',
    ],
    elected: [
      '{X} has voted. The result surprised nobody in my office.',
      'The people of {x} chose us. I am told it took them one pencil.',
      'You lost {x} at a school table, with a paper box on it. It is a quiet way to lose.',
    ],
    outvoted: [
      '{X} held a vote without asking me how it would end. Unusual.',
      'So {x} has voted for you. I have sent for the pencils.',
      'You took {x} with leaflets. My generals do not know where to aim at a leaflet.',
    ],
    massing: [
      'The soldiers near {x} are on holiday. They brought their own tanks.',
      'You ask about {x}. I ask about the weather. We both know the answer.',
      '{X} is very quiet tonight. We are being careful not to wake it.',
      'Move your chairs back from {x}. The next act needs the room.',
    ],
    torn: [
      'You ended the {x}. I kept a copy. I keep a copy of everything.',
      'So the {x} meant nothing. Good. Now I know the price of your ink.',
      'The {x} is dead, and you held the pillow. This will be remembered.',
    ],
    quit: [
      'The {x} has expired of natural causes. We were with it at the end.',
      'We leave the {x}. You will notice it most in February.',
      'I have closed the {x}. A cold wind came from your side of the table.',
    ],
    treaty: [
      'The {x} is signed. I read every line. There were two I would have hidden better.',
      'We have the {x}. Trust is good. I will also keep the binoculars.',
      'I shook your hand on the {x}. You may count your fingers now.',
      'We signed the {x}. The price we shall fill in later. This is called friendship.',
    ],
    hit: [
      '{X} again. We have a drawer for these. It is a large drawer.',
      'You send {x}. We grow our own cheese. It is almost edible.',
      'Your {x} will hurt someone. Look at your heating bill to see who.',
    ],
    hitting: [
      'You will find {x} in the morning post. The post is always on time here.',
      '{X} for you. Do not thank me. My minister chose the paper.',
      'We answer with {x}. It is the polite answer. There are others.',
    ],
    raced: [
      'The {x} is finished, and it is ours. You were still choosing the paint.',
      'We have the {x}. My engineers are smiling. It took training.',
      'You hear that hum? The {x}. It will hum for a hundred years.',
    ],
    outraced: [
      'You have the {x}. We had the plans. We had your plans as well.',
      'The {x} is yours. Things break in the cold. I only mention it.',
      'I saw pictures of your {x}. Taken from quite close.',
      'We stop work on our {x}. The workers are sad. They were told to be.',
    ],
    prize: [
      '{X} is settled. You played well for someone who could not see the board.',
      'We won {x}. There was no applause. I prefer it like that.',
      'The matter of {x} is closed. I have the key.',
    ],
    outprized: [
      '{X} goes to you. Enjoy it slowly. Everything there is slow to thaw.',
      'You won {x}. I lost my patience, but I have another one in the cellar.',
      'Remember who was second at {x}. Second is a very good view of your back.',
    ],
    closing: [
      '{X} is one door away. You can hear me on the stairs.',
      'We are near {x}. Move, or do not move. Both are in my calculation.',
      'My grandmother predicted {x}. She was never wrong and never warm.',
    ],
  },
  xi: {
    angry: [
      '{x}. It has been entered in the file. The file has its own building.',
      '{x}. We regret this, in nine paragraphs. They are on their way.',
      '{x}. Our next plan covers thirty years. You are now in chapter one.',
      '{x}. A stone thrown in a lake. The lake is patient. The lake has lawyers.',
      '{x}. The committee was surprised. It has not been surprised since spring 1987.',
      '{x}. I will say this softly, because the bill will not be soft.',
    ],
    pleased: [
      '{x}. This is noted with satisfaction, and with a stamp.',
      '{x}. A good seed. We shall send a delegation to watch it grow.',
      '{x}. The committee applauded for eleven seconds. That is a long time.',
      '{x}. You will be moved to the better chairs at the next summit.',
      '{x}. A wise neighbour is worth more than a long fence.',
      '{x}. We are moved. We are still not paying more for the gas.',
    ],
    won: [
      '{X} joins the plan two years early. The planners are quite upset.',
      'We now look after {x}. A port will follow, then a second port.',
      '{X} has changed hands. Our hands had been open for some time.',
    ],
    lost: [
      '{X} is a comma in a very long sentence. We are still writing.',
      'You hold {x} today. We have ordered a calendar with more pages.',
      'We leave {x} with three finished piers and one unfinished opinion of you.',
    ],
    beaten: [
      'The visit to {x} has been postponed. The gift baskets will be returned.',
      '{X} was a survey. We surveyed that you are well prepared.',
      'At {x} we learned something. It will be used only once, but well.',
    ],
    held: [
      '{X} remains open for business. Your business there is concluded.',
      'You knocked at {x} very loudly. We were in a meeting.',
      'The harbour master at {x} asks you to fill in a form next time.',
    ],
    elected: [
      '{X} has voted. We provided the pens, the tables and the lunch.',
      'The people of {x} have joined our long plan. They were in the plan already.',
      'You have lost {x} without a sound. We prefer it without a sound.',
    ],
    outvoted: [
      '{X} has voted for you. The committee will study how this was allowed to happen.',
      'We lose {x} to a show of hands. We will remember the hands.',
      'You were patient in {x}. Patience is ours. We ask for it back.',
    ],
    massing: [
      'Our research ships near {x} are studying your reaction. Very interesting so far.',
      'We hold a deep respect for {x}. We would like to hold more of it.',
      'Forty ships near {x} is not a fleet. It is a very punctual coincidence.',
      '{X} would suit our map. The colour is already mixed.',
    ],
    torn: [
      'You ended the {x}. We had already printed the anniversary stamps.',
      'The {x} was a bridge. You sold the planks.',
      'Without the {x} we both lose. We planned for it. Did you?',
    ],
    quit: [
      'We conclude the {x} ahead of time. The reasons are attached in six volumes.',
      'The {x} no longer fits the plan. The plan does not bend.',
      'We release you from the {x}. Please return the pens.',
    ],
    treaty: [
      'The {x} is signed. May it outlast the pens, the table and the interpreters.',
      'With the {x} two rivers meet. One of them has more ships.',
      'I am content with the {x}. Page four is my favourite. Do read it.',
    ],
    hit: [
      'Your {x} arrived. Eighty per cent of them were made in our factories.',
      '{X} are a wall. We build ladders. We also built the wall.',
      'We have read your {x}. There are two spelling mistakes.',
    ],
    hitting: [
      'With regret we announce {x}. The regret is optional and sold separately.',
      '{X} begin on Monday. We wish you a pleasant weekend.',
      'Consider our {x} a pause for thought. A long one.',
    ],
    raced: [
      'The {x} is complete. It took four stages and one small lake of tea.',
      'We have opened the {x}. You are invited to the car park.',
      'First came the plan, then the {x}. You began with the ribbon.',
    ],
    outraced: [
      'Congratulations on the {x}. Ours will be called the second and work better.',
      'You finished the {x} first. The tortoise asked me to wave.',
      'The {x} is impressive. We recognise several of the bolts.',
      'Your {x} is one page of history. We own the printing press.',
    ],
    prize: [
      '{X} is decided. The plan said Tuesday. It is Tuesday.',
      'We are honoured to have won {x}. We were also ready to be honoured last year.',
      'You ran quickly for {x}. We had simply left earlier.',
    ],
    outprized: [
      '{X} is yours. A guest should win once. It makes him stay for dinner.',
      'You have won {x}. The committee will now meet until it knows why.',
      'Take {x}. We shall take notes.',
    ],
    closing: [
      '{X} is on page two hundred of the plan. We are on page one ninety-nine.',
      'We approach {x}. Slowly, so that nobody spills anything.',
      'The banner for {x} is painted. It says congratulations. Not to you.',
    ],
  },
  eu_president: {
    angry: [
      '{x}. We are deeply concerned. That is the second strongest thing we have.',
      '{x}. A strongly worded letter follows, in twenty-four languages.',
      '{x}. Twenty-seven ministers agreed on something today. It was you.',
      '{x}. There is a form for this. You did not fill in the form.',
      '{x}. I cancelled my lunch over it. In Brussels that means war.',
      '{x}. We have formed a working group. It is not working for you.',
    ],
    pleased: [
      '{x}. The council was moved. One delegate put down his sandwich.',
      '{x}. Exactly what article twelve hoped for. Nobody has ever pleased article twelve.',
      '{x}. We shall name a corridor after you. A long one, with windows.',
      '{x}. This will be recorded in the minutes, in the good font.',
      '{x}. See how pleasant things are when somebody reads the annex?',
    ],
    won: [
      '{X} is now under European rules. The plugs will be changed by Friday.',
      'We have taken {x}. There was a vote. There were four votes, in fact.',
      '{X} joins us at last. It has six months to comply on cheese.',
    ],
    lost: [
      'You took {x}. We object, reserve our rights and demand our chairs back.',
      '{X} was ours, with a ring binder to prove it. Two ring binders.',
      'The loss of {x} will be discussed on Thursday. All Thursdays.',
    ],
    beaten: [
      'Our mission to {x} has ended. The lessons learned fill a small library.',
      '{X} was a pilot scheme. The pilot would like to go home.',
      'You kept {x}. Our compliments to whoever answered the door.',
    ],
    held: [
      '{X} is still ours. Your request to invade was incomplete. Page three was missing.',
      'You attacked {x} during the lunch break. Nobody attacks during the lunch break.',
      'We have kept {x}, and there will be an audit of your boots.',
    ],
    elected: [
      '{X} has voted to join us. There were leaflets in twenty-four languages.',
      'The people of {x} chose the option with the most paperwork. I am moved.',
      'We won {x} at the ballot box. The celebration has been scheduled for next spring.',
    ],
    outvoted: [
      '{X} voted, and not for us. We respect the result. We also request a workshop.',
      'You won {x} by asking nicely. We ask nicely all the time. It is not fair.',
      'The people of {x} have spoken. Somebody forgot to send them our brochure.',
    ],
    massing: [
      'The forces near {x} are a dialogue format. A rather large one.',
      'We have opened an inquiry into {x}. The inquiry has helicopters.',
      '{X} falls short of eleven standards. We are coming to help.',
      'Do not worry about {x}. We only worry in groups of twenty-seven.',
    ],
    torn: [
      'You left the {x}. Do you know how many translators cried today?',
      'The {x} had nine hundred pages. You broke all of them at once.',
      'Ending the {x} takes two years and a ceremony. You used a doorway.',
    ],
    quit: [
      'We suspend the {x}. The vote was unanimous, after the fourth coffee.',
      'The {x} ends today. Please see annex K for how sorry we are.',
      'We can no longer defend the {x}. We tried. In committee.',
    ],
    treaty: [
      'We have the {x}. I may frame it. It needs nine frames.',
      'The {x} is signed, and only one comma is still in dispute.',
      'With the {x} we have peace, and an excellent table of contents.',
    ],
    hit: [
      'You imposed {x} on us? We are the ones who do that. Politely.',
      'Your {x} breach our rules on how to breach rules.',
      '{X} will cost you our market, our respect and the good olives.',
    ],
    hitting: [
      'The council has adopted {x} against you. All twenty-seven signed. One used crayon.',
      'We impose {x}. Please rate the experience in the form attached.',
      '{X} take effect at midnight, Brussels time. All time is Brussels time.',
      '{X}: our twenty-second package. The first twenty-one were a warm-up.',
    ],
    raced: [
      'The {x} is finished, on budget. I have waited my whole career to say that.',
      'We opened the {x}. The ribbon met every safety standard.',
      'The {x} is ours. You will find its opening hours in the annex.',
    ],
    outraced: [
      'You finished the {x} while we were agreeing on its logo.',
      'Well done with the {x}. Has anyone checked the handrails? We will.',
      'The {x} is yours. Our own is approved, funded and only a dream.',
      'You built the {x} without a single workshop on teamwork? Reckless.',
    ],
    prize: [
      '{X} goes to Europe. The applause was coordinated in advance.',
      'We won {x} by consensus. It is slower than force, and much louder.',
      'Thank you for {x}. We shall regulate it with love.',
    ],
    outprized: [
      '{X} is yours. We came second, with the best paperwork.',
      'You won {x}. We shall study how, and then forbid it.',
      'I had a speech ready about {x}. I will read it to my cat.',
    ],
    closing: [
      '{X} is within reach. The press release has been ready since March.',
      'One more signature and {x} is ours. We are very good at signatures.',
      'You may still object to our {x}. The deadline was yesterday.',
    ],
  },
  carney: {
    won: [
      'Sorry, but {x} is ours now. I do mean the sorry.',
      '{X} is back on our books. It was undervalued, frankly.',
    ],
    lost: [
      'You took {x}. That is not very neighbourly. We are lowering your rating.',
      '{X} was a long-term asset. So is our memory.',
    ],
    beaten: [
      'We withdrew from {x}. The numbers did not add up. Your guns did.',
      '{X} was a poor investment. I have told the generals about diversification.',
    ],
    held: [
      'Sorry about your boats at {x}. We did put up a sign.',
      '{X} is not for sale, and it is not free either.',
    ],
    massing: [
      'We are near {x}. Nothing dramatic. We just brought all our skates.',
      '{X} looks like a sound acquisition. I am sorry in advance.',
      'Our people by {x} are friendly. There are quite a lot of them, though.',
      'We have announced three bases, two hubs and a road near {x}. Do not make me announce more.',
    ],
    torn: [
      'You cancelled the {x}. I have run the figures, and you are worse at this than you think.',
      'The {x} had a very reasonable exit clause. You used the window.',
    ],
    quit: [
      'We are closing the {x}. Nothing personal. It is entirely in the footnotes.',
      'The {x} stopped paying off. Sorry. I brought a chart.',
    ],
    treaty: [
      'The {x} is signed. Steady returns, low drama. My favourite sort of evening.',
      'I like the {x}. It is boring in exactly the right places.',
    ],
    hit: [
      '{X} on Canada? On us? We hold doors open for people.',
      'Your {x} are noted. So is the price of maple syrup, from tomorrow.',
    ],
    hitting: [
      'We are imposing {x}. I apologised first, so it is legal.',
      '{X} start today. Please keep the receipt.',
    ],
    angry: [
      '{x}. I have written it off as a loss. Yours, mostly. Sorry.',
      '{x}. We are not angry. We are revising our outlook, which is worse.',
    ],
    pleased: [
      '{x}. That is very decent. I checked it twice for fees.',
      '{x}. You have been upgraded to good neighbour. Please do not make it weird.',
    ],
  },
  frederiksen: {
    won: [
      '{X} is ours. We came by bicycle. You should have seen it.',
      'We took {x} back into good hands. Small hands, but good ones.',
    ],
    lost: [
      'You took {x}. It was not for sale, so you stole it. Clear enough.',
      '{X} belongs to the people who live there. They did not vote for you.',
    ],
    beaten: [
      '{X} did not work out. We do not decorate our failures here.',
      'We left {x}. The coffee was bad and the shooting was worse.',
    ],
    held: [
      'No. {X} stays. Which part of no is difficult?',
      'You tried to take {x}. We are few, and every one of us was home.',
    ],
    massing: [
      'We are looking at {x}. Directly. We do not do hints.',
      'You should talk to us about {x}. This week would be good.',
      'Our boats are near {x}. They are small. So are wasps.',
      'The ships near {x} are new. Please do not ask what they cost.',
    ],
    torn: [
      'You broke the {x}. We keep our word here. It is cheaper.',
      'No {x}, then. I will tell the fishermen. They will tell everybody.',
    ],
    quit: [
      'We are done with the {x}. That is the whole statement.',
      'The {x} ends here. I would explain, but you were in the room.',
    ],
    treaty: [
      'The {x} is signed. Good. There is cake, and we do not joke about cake.',
      'We have the {x}. Keep it and we will get along. That was the whole speech.',
    ],
    hit: [
      '{X} against us? We are smaller than your car parks. Well done.',
      'Your {x} will not change our minds. It has only changed our breakfast.',
    ],
    hitting: [
      'We have decided on {x}. We are small, not harmless.',
      '{X}. Yes, from us. Read it again.',
    ],
    angry: [
      '{x}. I do not need three adjectives. It was wrong.',
      '{x}. I counted to ten. Then I counted our ships. Ten was more.',
    ],
    pleased: [
      '{x}. Good. See, that was not hard.',
      '{x}. That was decent. I will say so once.',
    ],
  },
  nielsen: {
    won: [
      '{X} is back with us. We have turned the heating on and your flag off.',
      'We have {x} again. Nobody cheered for long. There was fish to land.',
      '{X} is ours. We looked it up first. It is a habit here.',
    ],
    lost: [
      'You took {x}. Fifty-seven thousand people have noticed. We all talk to each other.',
      '{X} was not empty. That is where we keep everything.',
      'You have {x} now. The boat comes on Thursdays, if the weather allows it. It does not.',
    ],
    beaten: [
      '{X} did not work out. We will try again after the fishing.',
      'We tried {x}. The weather was on nobody\'s side. It never joins anything.',
      'You still have {x}. Do not get comfortable. There is hardly any furniture.',
    ],
    held: [
      '{X} is still here. So are we. We have checked both.',
      'You came to {x} with a plan. We have seen better plans, and did not ask for those either.',
      'You wanted {x}. You could have asked. The answer was ready.',
    ],
    elected: [
      '{X} is with us, and nobody had to sail anywhere. More of that, please.',
      'The people of {x} were asked. It is a simple method. We recommend it.',
      '{X} decided for itself. It took one afternoon and a great deal of coffee.',
    ],
    massing: [
      'We have boats near {x}. The hotel is full, so everybody is on deck.',
      'We are looking at {x}. We know it quite well. We named it.',
      'You wonder who is out there by {x}. It is us. It has been us for some time.',
    ],
    torn: [
      'You tore up the {x}. We had read it. That was clearly only one of us.',
      'The {x} is gone. I have the original, and the email where you loved it.',
      'No more {x}. We will manage. We managed before you found us on the map.',
    ],
    quit: [
      'We are leaving the {x}. Read the last page. The reason is in large letters.',
      'The {x} ends today. We asked you for a timeline. None came, so we made one.',
      'We step out of the {x}. Please leave the pen. It was ours.',
    ],
    treaty: [
      'The {x} is signed. Please read it. I say this from experience.',
      'The {x} is a fine text. It does not say that we are yours. I looked twice.',
      'I signed the {x}. Before you announce it, let us agree on what it says.',
    ],
    hit: [
      '{X}, against fifty-seven thousand people? Was there nobody your size?',
      'Your {x} have arrived. We have put them with the other offers.',
      'We got your {x}. The shrimp are taking it well.',
    ],
    hitting: [
      'We have decided on {x}. We are small, so we wrote it in a large font.',
      '{X} start today. We thought about it for a long time. That should worry you.',
      'You get {x} from us. No, it is not a mistake. Yes, all of us agree.',
    ],
    angry: [
      '{x}. I have a card for such days. It says no. It is laminated.',
      '{x}. I would raise my voice, but here everybody would hear it.',
      '{x}. You did not ask. That is the whole complaint. It covers most things.',
    ],
    pleased: [
      '{x}. Thank you. Nobody had to move a flag. I enjoyed that.',
      '{x}. You asked first. They are still talking about it in the shop.',
      '{x}. Good. Stay for coffee. You cannot stay for the night, the hotel is full.',
    ],
  },
  store: {
    won: [
      '{X} is ours again. The cod never left, but they are relieved.',
      'We have {x}. It was done quietly, between two weather reports.',
    ],
    lost: [
      'You took {x}. My grandfather fished there. He is ninety, and he is packing a boat.',
      '{X} will be cold for you. We took the good sweaters with us.',
    ],
    beaten: [
      'We turned back at {x}. There is no bad weather, only bad planning.',
      '{X} is still yours. We shall walk it off. It is a long walk.',
    ],
    held: [
      'You came to {x} in those shoes? No wonder.',
      '{X} is still ours. The coast guard asks if you need a tow.',
    ],
    massing: [
      'We are only skiing past {x}. All of us. In a line.',
      '{X} is on tonight\'s forecast. So are we.',
      'Do not mind the ships near {x}. They are here for the northern lights.',
    ],
    torn: [
      'You left the {x}. We shall save the money. We are famous for that.',
      'The {x} is over. I told the fish. They had expected it.',
    ],
    quit: [
      'We are ending the {x}. The fund did not like it, and nobody argues with the fund.',
      'No more {x}. We wish you calm seas and a better calculator.',
    ],
    treaty: [
      'The {x} is signed. I could almost raise my voice with joy.',
      'We have the {x}. Come to the cabin. Bring firewood and few words.',
    ],
    hit: [
      '{X} against Norway. We shall have to look under the other sofa for money.',
      'Your {x} came by post. We used them to light the stove. Thank you.',
    ],
    hitting: [
      'We impose {x}. Please note that we are sad and also serious.',
      '{X} from today. The salmon is included.',
    ],
    angry: [
      '{x}. I must remind you again that the committee is independent.',
      '{x}. I went skiing to calm down. I am now two counties away.',
    ],
    pleased: [
      '{x}. Thank you. That is the loudest word we have.',
      '{x}. The fund has opened a small account in your honour.',
    ],
  },
  nato_chief: {
    treaty: [
      'The {x} is signed. Everyone at the table smiled. I have it on slide nine.',
      'We have the {x}. Thirty-two allies said yes. Two needed a phone call.',
      'With the {x} we are stronger together. I have a mug that says so.',
    ],
    lost: [
      'You took {x}. I am now calling thirty-two people, and they all pick up.',
      '{X} is on every screen in this building. So is your face.',
    ],
    held: ['{X} held. Collective defence works. I shall put it on a mug.'],
    angry: [
      '{x}. I told everybody to stay calm. I had to use the calm slide.',
      '{x}. Thirty-two allies are concerned. Two of them can even spell it.',
    ],
    pleased: [
      '{x}. Fantastic! I have said so in thirty-two capitals, and it is not even noon.',
      '{x}. I am very, very pleased. I usually am, but today with a reason.',
    ],
    massing: [
      'We have a mission for {x}. It has a logo. The budget is a surprise, also for us.',
    ],
    torn: [
      'You left the {x}. You are still in the group photo. We are working on that.',
      'No more {x}? I have a whole slide deck about trust. I have removed you from it.',
    ],
    hit: [
      '{X} against an alliance? You will need thirty-two envelopes.',
      'We received your {x}. We stand united in not knowing where to file them.',
    ],
  },
  indigenous_elder: {
    treaty: [
      'The {x}. I have seen nineteen drafts of this, and we wrote the good one in 1998.',
      'I signed the {x}. I also corrected page six. You are welcome.',
      'We have the {x}. It took one meeting. The nine before it were about the seating.',
    ],
    lost: [
      'You took {x}. In 1996 you promised to ask first. I have brought the minutes.',
      '{X} has your colours now. We shall raise it under item four. I am item four.',
    ],
    held: [
      'You tried {x} without an invitation, a mandate or a room. Amateurs.',
    ],
    torn: [
      'You tore up the {x}. I have nine copies and a scanner.',
      'The {x} is over? It outlasted four of your ministers. I will send it flowers.',
    ],
    hit: [
      '{X}, on us? We have been left out of better things by better people.',
      'Your {x} came on the wrong form. The right one is blue. Do try again.',
    ],
    angry: [
      '{x}. I have been in this meeting since 1996, and that was the low point.',
      '{x}. It goes into the minutes. I write the minutes.',
    ],
    pleased: [
      '{x}. Thirty years, and somebody has finally read the annex.',
      '{x}. Good. Please do not make a speech about it. I have heard the speech.',
    ],
  },
  kim: {
    watch: [
      'You took {x} by force! I have never felt so close to another government!',
      'Our newspapers report that I personally advised you on {x}. You are welcome!',
    ],
    fell: ['You lost {x}? Our newspapers would simply not have mentioned it.'],
  },
  burnham: {
    watch: [
      '{X}. I have looked at the bus connections, and I am worried for you.',
      'So you have {x} now. Grand. And who is running the night service?',
      'You took {x} without asking the council? I am appalled, and a little jealous.',
    ],
    fell: [
      'Sorry about {x}. We once lost a whole railway like that. It is still on the timetable.',
      'You lost {x}. I would blame the weather. We have for eighty years.',
    ],
  },
  macron: {
    watch: [
      '{X}! Such brutality. Such timing. I am appalled, and I took notes.',
      'I called you nine times about {x}. We must have a very long dinner.',
    ],
    fell: ['You have lost {x}. In France we would already have three films about it.'],
  },
  merz: {
    watch: [
      'About {x}. I have a clear position. My partners have two others.',
      'You took {x} without a feasibility study. I am not angry. I am looking for the form.',
      '{X} in one turn? Our kitchen extension took four years, and that was the fast lane.',
    ],
    fell: [
      'You lost {x}. We would have lost it later, but with every permit in order.',
      '{X} is gone. I will say something firm about it, on Thursday, after the coalition meeting.',
    ],
  },
  stubb: {
    watch: [
      'I ran past {x} this morning. Forty kilometres. Your flags are crooked.',
      'You hold {x} now. Do you ski? You should ski. It helps with occupation.',
    ],
    fell: ['Losing {x} hurts. Go to the sauna, then to the map.'],
  },
  modi: {
    watch: [
      'The whole world is one family. After {x} you will sit at the small table.',
      'We have watched {x} with great calm and a very large telescope.',
    ],
    fell: ['You lost {x}. Breathe in. Breathe out. Then count your ships.'],
  },
  erdogan: {
    watch: [
      '{X}! I could have arranged that for you. For a modest strait.',
      'You did not ask me about {x}. Everybody should ask me. I am right here.',
    ],
    fell: ['{X} would not have fallen with my drones. I send you the catalogue.'],
  },
  lukashenko: {
    watch: [
      'You took {x}? Finally somebody who does not hold a meeting first!',
      'I would have taken {x} on a tractor. With one hand!',
    ],
    fell: ['You lost {x}! I never lose anything. We do not count.'],
  },
};

/** When the player asks to talk: about something they remember, about their plans, or about how things stand. */
export interface Talk {
  /** {x} is the deed. */
  slight: readonly string[];
  favour: readonly string[];
  /** {x} is the name of the public agenda. */
  agenda: readonly string[];
}

export const TALK: Partial<Record<LeaderId, Talk>> = {
  trump: {
    slight: ['You want to talk? {x}. Start with sorry. End with sorry too.', '{x}. I bring it up at dinner. Every dinner.'],
    favour: ['{x}. That gets you five minutes. For most people it is two.', '{x}. I remember nice things. There are so few of them.'],
    agenda: ['The plan is called {x}. Great name. I had them test it on ships.', '{x}: it means our ships go where they like. Yours can wave.'],
  },
  putin: {
    slight: ['You call, and I think: {x}. Then I think about something colder.', '{x}. Speak. I am listening. I am always listening.'],
    favour: ['{x}. For this the kettle is on. Sit down.', '{x}. So you may ask one question. Not that one.'],
    agenda: ['{x} is not a secret. It is a warning with a nice cover.', 'You ask about {x}. A wall is only a wall. Stay on your side and it is even pretty.'],
  },
  xi: {
    slight: ['Before we begin: {x}. The chair you are sitting on has been lowered.', '{x}. We can still speak. We shall simply speak more slowly.'],
    favour: ['{x}. The good tea has been brought out. It is a very good tea.', '{x}. A door opened once is easier to open again.'],
    agenda: ['{x} passes your house. Would you like a station?', 'You ask about {x}. It begins with one port. It does not end.'],
  },
  eu_president: {
    slight: ['We may talk, but first item on the agenda: {x}. Second item: the same.', '{x}. You have ten minutes, and three interpreters who are disappointed in you.'],
    favour: ['{x}. I have moved you to the table with biscuits.', '{x}. I mentioned it to the council. Somebody smiled. It is in the minutes.'],
    agenda: ['{x}. It is our motto, and it is printed on every door. Do sign something.', 'You want to know about {x}? Splendid. I have brought the long version.'],
  },
};

/** How a leader answers at each level of tension. {x} is the level itself. */
export const STANCE: Partial<Record<LeaderId, Record<TensionLevel, readonly string[]>>> = {
  trump: {
    cooperation: ['You and me, {x}. The good kind. The kind with a photographer.', 'We have {x}. I would call it a friendship, but my lawyers prefer a word they can bill.'],
    competition: ['It is {x}, and I like winning those. Bring snacks.', 'A little {x} is healthy. For me.'],
    confrontation: ['This is {x} now. You started it. I have a chart somewhere.', 'They told me the word is {x}. I said, use a bigger font.'],
    crisis: ['We are in a {x}, and I have the red phone right here. It is very red.', 'A {x}? I call it Thursday. But do back off.'],
    conflict: ['You wanted {x}. You got the deluxe version.', 'It is {x} now. I am winning it. Do not look at the map.'],
  },
  putin: {
    cooperation: ['Our {x} is warm. I check the thermometer each morning.', '{x} suits us. I almost forgot which file is yours.'],
    competition: ['Call it {x}. I call it stretching.', 'In a {x} there is a first and there is a memory.'],
    confrontation: ['This is {x}. You stand very close to the edge of my patience, and it is icy.', 'We have reached {x}. I did not bring a chair for you.'],
    crisis: ['In a {x} the quiet one wins. Listen. Do you hear me? No.', 'This {x} has one exit. I am leaning on the door.'],
    conflict: ['We are in open {x}. Talk is what we do while the guns reload.', 'You chose {x}. I would have chosen soup.'],
  },
  xi: {
    cooperation: ['Our {x} grows. We water it on Tuesdays.', '{x} is a bridge with two ends. Ours has a gift shop.'],
    competition: ['Friendly {x} is welcome. We have trained for it since 1405.', 'We see this as {x}. You may see it as a head start. For us.'],
    confrontation: ['The word in the report is {x}. The word in the draft was ruder.', '{x} benefits nobody. We have checked twice, in case it benefits us.'],
    crisis: ['In a {x}, the wise person counts to ten. We are at nine.', 'This {x} is on the agenda. So is your seat at the table.'],
    conflict: ['We regret this {x}. Regret is all we have left in the diplomatic cupboard.', 'You have brought {x} to a trade meeting. That is very poor manners.'],
  },
  eu_president: {
    cooperation: ['Our {x} is a model. I have it on a poster next to the lift.', 'With such {x} we may soon agree on lunch.'],
    competition: ['We welcome fair {x}. The rules are four hundred pages. You go first.', 'It is only {x}. We keep the receipts all the same.'],
    confrontation: ['We are in {x}. I have changed into my serious scarf.', 'I dislike {x}. The seating plan becomes impossible.'],
    crisis: ['This is a {x}, and I have called a summit about when to hold the summit.', 'In a {x} Europe acts as one. Please hold, one of us is in the bathroom.'],
    conflict: ['We are in open {x}. The strongly worded letter now has a stamp on it.', 'This {x} ends at a table. I own the table.'],
  },
  carney: {
    cooperation: ['Our {x} yields steady returns. Let us not get creative.'],
    competition: ['A bit of {x} never hurt anyone who kept a reserve.'],
    confrontation: ['This {x} is a poor use of capital. Yours, mostly.'],
    crisis: ['In a {x} I speak slowly. Can you hear how slowly I am speaking?'],
    conflict: ['We are in {x}. I am still sorry. I am also still shooting.'],
  },
  frederiksen: {
    cooperation: ['We have {x}. I like you. That is all, go home.'],
    competition: ['It is {x}. Fine. Greenland is still not on the shelf.'],
    confrontation: ['This is {x}. I am saying so to your face. You are welcome.'],
    crisis: ['We are in a {x}. I have put on my other boots.'],
    conflict: ['It is {x}. There are few of us, and we know every rock.'],
  },
  nielsen: {
    cooperation: ['We have {x}. You call before you come. We tell other countries about you.', 'It is {x}, like between neighbours, only with more sea.'],
    competition: ['It is {x}. Everybody is suddenly very fond of us. Please form a queue.', 'You call it {x}. I call it the third delegation this week.'],
    confrontation: ['This is {x}. I am saying no slowly now, so that it can be translated.', 'We are in {x}. You have been moved to the small meeting room.'],
    crisis: ['A {x}, then. Before you shout: who decides here? Take your time.', 'We have a {x}, and you have still not filled in the form.'],
    conflict: ['Open {x}. You have brought a whole fleet to a town with eleven taxis.', 'This is {x}. I had so hoped that you would read the agreement first.'],
  },
  store: {
    cooperation: ['Good {x} is like good weather. We say little and go outside.'],
    competition: ['We do not mind {x}. We have won it on skis for a century.'],
    confrontation: ['This is {x}. I am raising an eyebrow. Few have seen it.'],
    crisis: ['A {x}, then. The coast guard has finished its coffee.'],
    conflict: ['We are in {x}. Dress warmly.'],
  },
  nato_chief: {
    cooperation: ['{x}! I love it. I have a slide. I have forty slides.'],
    competition: ['We are ready for {x}. We are ready for lunch too. We are always ready.'],
    confrontation: ['I call this {x}. Thirty-two countries call it a bad idea.'],
    crisis: ['In a {x} my phone rings thirty-two times. Make it stop.'],
    conflict: ['This is open {x}. An attack on one is a very long meeting for all.'],
  },
  indigenous_elder: {
    cooperation: ['We have {x}. I have waited thirty years to write that word in the right column.'],
    competition: ['You call it {x}. We call it the part of the meeting before lunch.'],
    confrontation: ['This is {x}. I have sat opposite better scowls than yours, and for longer.'],
    crisis: ['A {x}. Good. Now perhaps somebody will answer the letter we sent in 2009.'],
    conflict: ['It is {x}. We live here. You are commuting.'],
  },
};

/** The first words of a match, by the power the player leads. {x} is that power. */
export const OPENINGS: Partial<Record<FactionId, readonly string[]>> = {
  usa: [
    'So {x} has found the Arctic on a map. We have lived in it for some time. Mind the step.',
    '{X} has come north. I have cleared my calendar, and also the sea.',
  ],
  russia: [
    'So, {x}. Big coast, very big. I have a bigger map, though. Let us see who colours it in.',
    '{X}! You have the ice, I have the ideas. This is going to be good television.',
  ],
  china: [
    '{X} in the Arctic? It is a long walk from the beach. I admire the shoes, though.',
    'I hear {x} is near-Arctic now. By that rule I am near-tall. Let us see how it goes.',
  ],
  eu: [
    '{X} has come north. Tell me when all of you agree on the direction.',
    'Welcome, {x}. I count twenty-seven coats and no zones. We shall all be very polite.',
  ],
};

/** Answers to what the player chose in a crisis. {x} is the crisis, {y} the choice as it stood on the button. */
export type CrisisTone = 'threat' | 'negotiation' | 'victory' | 'defeat';

export const CRISIS_LINES: Partial<Record<LeaderId, Partial<Record<CrisisTone, readonly string[]>>>> = {
  trump: {
    threat: [
      'I heard about {x}. “{y}”? To me? I have sued people for less, and I have sued people for lunch.',
      '“{y}”. That is your big idea on {x}. I am drawing a line on a map. With the marker.',
      'You said “{y}” over {x}. Everybody told me to stay calm. They no longer work here.',
      'We had {x} under control. Then you went with “{y}”. Now I am awake, and I am typing in capitals.',
      '“{y}”! Over {x}! I have seen better plans on a napkin. Many of them were mine.',
    ],
    negotiation: [
      '“{y}”, on {x}. Not bad. Come to the golf course, and we will make it worse together.',
      'You and I both know what {x} was. “{y}” is a fine opening bid. Now add a tower.',
    ],
    victory: [
      'You went with “{y}” on {x}. Smart. People say I told you to do it. I say it too.',
      '{X}, and you said “{y}”. I like it. I am having it printed, with my signature.',
    ],
  },
  putin: {
    threat: [
      'You answered {x} with “{y}”. I had bet on it. I did not enjoy winning.',
      '“{y}”. A loud answer to {x}. In my house the loud guest sits nearest the door.',
      'About {x}: my admiral read me the words “{y}”. He read them twice. I asked him to sit.',
      'We will not discuss {x}. We will discuss “{y}”, for many years.',
      'So, “{y}”. When I was a boy I knew a dog that dealt with {x} in the same way.',
    ],
    negotiation: [
      '“{y}”, you say, about {x}. Prove it. Take your time. Lose the paper on the way, like everyone.',
      'I knew nothing about {x} until you chose “{y}”. Now I know nothing very precisely.',
      'You call it “{y}”. I call {x} a misunderstanding with good equipment. We could both be right.',
    ],
    victory: ['You answered {x} with “{y}”. I will remember it as a friend. My memory has few rooms for that.'],
    defeat: ['I asked for help with {x}. You sent “{y}”. I have kept the envelope.'],
  },
  xi: {
    threat: [
      '“{y}” is a short sentence. Our reply to {x} is longer. It has an index.',
      'On {x} you had four roads. “{y}” is the one with the hole in it. We dug the hole.',
      'We have studied “{y}”. It answers {x} as a hammer answers a teacup.',
      'After {x} we expected patience. You chose “{y}”. The schedule has been adjusted, and you are in it.',
    ],
    negotiation: [
      '“{y}”, over {x}. Interesting. We too have a finger, and we too can point.',
      'We regret {x}, wherever it came from. “{y}” is noted. Tea is at four.',
      'You answered {x} with “{y}”. The evidence is made in our factories, so it is of good quality.',
    ],
    victory: [
      'In the matter of {x} you chose “{y}”. A neighbour who comes when it snows is worth ten in summer.',
      '“{y}”. The committee has read your answer to {x} aloud. Twice, because they liked it.',
    ],
    defeat: ['We brought you {x}, and you returned “{y}”. We have moved your chair, not far, only out.'],
  },
  eu_president: {
    threat: [
      '“{y}”? For {x} there is a procedure, and it begins with asking us.',
      'You met {x} with “{y}”. The council will now sit until it stands.',
    ],
    negotiation: [
      '“{y}” is almost what our paper on {x} proposed. Page sixty. Did you read page sixty?',
      'On {x} we could support “{y}”, if you could support a footnote.',
    ],
    victory: ['“{y}”! On {x} that is precisely our position, as of eleven minutes ago.'],
    defeat: ['We had hoped for more on {x} than “{y}”. We have written down how much more.'],
  },
  carney: {
    threat: [
      '{X}, and you send “{y}”. I looked for the value in it. I used a magnifying glass.',
      '“{y}”. Sorry, was that all? We did rather have {x} going on.',
      'On {x} your offer was “{y}”. We hold the door for people. We can also let go of it.',
    ],
    victory: [
      'You heard about {x} and sent “{y}”. That is a very good neighbour. There is a pie on your porch.',
      '“{y}”. I have moved you up a grade for {x}. I do not do that often, and never with a smile. Look.',
      'In the middle of {x} you chose “{y}”. My accountant cried, and he was paid to stay calm.',
    ],
    defeat: [
      '“{y}”, on {x}. I see. We will take our skates and our business somewhere else. Sorry.',
      'You wrote “{y}” under {x}. I have closed the account. The apology is enclosed.',
    ],
  },
  frederiksen: {
    threat: [
      'About {x}: “{y}”. You could have called me. I pick up. It takes one ring.',
      '“{y}”? On {x}? Greenland speaks for itself, and you spoke over it.',
      'I read “{y}” on {x}. Then I bicycled around the block. It did not help.',
      'You settled {x} with “{y}” and did not ask me. I am told I look calm. I am not calm.',
    ],
    victory: ['You chose “{y}” over {x}. Correct. That is my whole speech.'],
    defeat: ['“{y}” is your word on {x}. Fine. We have had worse neighbours, though not lately.'],
  },
  nielsen: {
    threat: [
      'You answered {x} with “{y}”. I should have asked for a sentence that was also true.',
      '“{y}”. About {x}. I have been through our papers again. You are not in them.',
      'On {x} we had hoped for somebody who listens. We got “{y}”, with a loudspeaker.',
    ],
    negotiation: [
      '“{y}”. That is one answer to {x}. When, how large and what for? I will wait. I am used to it.',
      'On {x} you say “{y}”. It came with a brass band. We had asked for a sentence.',
    ],
    victory: [
      '{X}, and you chose “{y}”. It was correct and it was short. We have framed it.',
      '“{y}”. On {x} that is the first answer that did not come with a map in your colours.',
      'You chose “{y}” for {x}. My office read it twice and then opened the good coffee.',
    ],
    defeat: [
      'We brought you {x}. You brought “{y}”. It is still in the harbour, and nobody can get past.',
      '“{y}”. For {x} we shall ask somebody who owns a pen.',
    ],
  },
  store: {
    threat: [
      'We told you about {x}, and you said “{y}”. I went outside for a while. I am back now, and colder.',
      '“{y}” does not float, and {x} was at sea.',
    ],
    victory: [
      'We had {x} on our hands and you sent “{y}”. I nodded. My office has framed a picture of the nod.',
      '“{y}”. Thank you. For {x} we owe you one fish. It is a large fish.',
    ],
    defeat: ['On {x} you answered “{y}”. We shall row home alone. We have the arms for it.'],
  },
  nato_chief: {
    threat: ['“{y}” is not in the manual for {x}. I wrote the manual. It has pictures.'],
    victory: ['{X}, solved with “{y}”. I am making a slide. You are on it, next to an arrow.'],
    defeat: ['Thirty-two allies watched {x}, and you said “{y}”. I had to turn the screen off.'],
  },
  indigenous_elder: {
    threat: [
      'On {x} you said “{y}”. I have sat across from worse people. I cannot think of one now.',
      '“{y}”. It stands in the minutes of {x}, next to the date and your name, spelled correctly.',
      'We came to {x} with eleven proposals. You came with “{y}”. I have kept my copies.',
    ],
    victory: [
      'For {x} you chose “{y}”. I looked for the catch for an hour. I am almost disappointed.',
      '“{y}”, after {x}. Good. Now put it in writing, with a date, before somebody explains it to you.',
      'You met {x} with “{y}”. We asked for that in 1998, in 2004 and in 2013. Welcome.',
      '“{y}” was the right word on {x}. I would applaud, but I am holding the minutes.',
    ],
  },
};

/** For any leader without words of their own for this. */
export const CRISIS_ANYONE: Record<CrisisTone, readonly string[]> = {
  threat: ['You settled {x} with “{y}”. We will settle with you later.', '“{y}” was your answer to {x}. You have not heard ours yet.'],
  negotiation: ['“{y}”. On {x} one could begin there. One would not have to end there.', 'You say “{y}” about {x}. Let us talk about what you did not say.'],
  victory: ['For {x} you chose “{y}”. We noticed, and we are glad.', '“{y}” was the right answer to {x}. Do not let it go to your head.'],
  defeat: ['We had {x}, and you had “{y}”. We will manage without it.', '“{y}”. After {x} we will ask somebody else first.'],
};
