// What leaders say, and about what. Fictional satire: nobody ever said any of this.
// {x} is the thing the line is about and stands in every line. {X} is the same at the start of a sentence.
// Fetched with the first End turn: before it, leaders have nothing to comment on. What they say on the telephone is in game/leaders.ts.
import type { LeaderId } from '../../components/PixelArt';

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
  /** Landmarks: they have opened one, or the player has. {x} is its name, without an article. */
  | 'opens' | 'outshone'
  /** They are close to winning the match. */
  | 'closing'
  /** The race to the finish: they say what they mean to win by, or the player called an emergency session and it takes longer. */
  | 'declares' | 'delayed'
  /** They work against the goal that the player declared, or the player has just answered that. {x} is the goal. */
  | 'counters' | 'countered'
  /** Treaties with a date: the player gave notice, or nobody renewed one in time. */
  | 'notice' | 'expired'
  /** Seen from outside: the player took a zone, or lost one. */
  | 'watch' | 'fell';

export type Lines = Partial<Record<Cause, readonly string[]>>;

/** What can happen from the first turn on. The rest is in lateLines.ts. */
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
      '{x}. I am not seeking a third term. The paperwork for leaving takes about one.',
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
