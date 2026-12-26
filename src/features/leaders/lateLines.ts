// Lines for things that cannot happen in the first turns: votes, projects, prizes, crises, ambitions,
// moves against the player's goal, emergency sessions, treaties that come to their end, and the last turn before a rival wins. The advisor's words for later turns too.
// Fictional satire, like everything in lines.ts, and by the same rules. Loaded with the first finished turn.
import type { LeaderId } from '../../components/PixelArt';
import type { CrisisTone } from '../../game/leaders';
import type { AmbitionId } from '../../game/rules';
import type { LateAdvice } from './advisorWords';
import type { Lines } from './lines';

export const LATE_LINES: Partial<Record<LeaderId, Lines>> = {
  trump: {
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
    raced: [
      'We finished the {x}. I cut the ribbon myself. I cut three ribbons. One was a power line.',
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
    opens: [
      'We opened the {x}. Biggest in the world. There are no others, but still.',
      'The {x} is done. I picked the marble. The marble cried.',
      'Look at our {x}. You may stand near it. There is a fee for near.',
    ],
    outshone: [
      'You built the {x}? Where is the gold? I looked for the gold for an hour.',
      'Nice {x}. It needs a bigger name on it. I happen to have one.',
      'I have seen your {x}. Small door. You can tell a lot from a door.',
    ],
    closing: [
      '{X}: that is what they will carve under my statue. We are nearly there.',
      'We are this close to {x}. I have already ordered the cake.',
      'You can still stop our {x}. You will not, but it is a nice thought.',
    ],
    declares: [
      'I am going for {x}. Nobody has ever gone for it like this. I checked. I did not check.',
      '{X}. That is the plan. I have it on a card, and the card is gold.',
      'We will win by {x}. I told the ice. The ice was very excited.',
    ],
    delayed: [
      'An emergency session? I was this close to {x}. I had the balloons out.',
      'You stopped {x} with a meeting. I hate meetings. Mine are the best ones, but I hate them.',
      '{X} is late because of you. I am suing the calendar, and then the Council.',
    ],
    counters: [
      'You want {x}? So now I am in the way. I am great at that. People drive around me.',
      'I heard about your {x}. Cute. I have put something on the tracks. It is a hotel.',
      'Your {x} was doing very well. I noticed. That is never good for a project.',
    ],
    countered: [
      'You stopped my thing against {x}. It was a small thing. I have warehouses full of things.',
      'So you answered, and {x} goes on. I let you have that one. Write down that I let you.',
      'You fought back for {x}. Nobody told me that you could do that. I am firing nobody.',
    ],
    notice: [
      'You gave notice on the {x}? Nobody gives me notice. I give notice. It is on my mug.',
      'So the {x} is ending. By letter. I do not read letters. I weigh them.',
      'You are leaving the {x}. Your loss. I was going to leave it on Friday, with music.',
    ],
    expired: [
      'The {x} ran out. Like milk. A very classy milk, but still.',
      'Nobody renewed the {x}. I waited by the phone. I was busy, but I waited.',
    ],
  },
  putin: {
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
    opens: [
      'The {x} is open. Attendance is voluntary, and complete.',
      'We have built the {x}. The architect wished to remain anonymous. We agreed.',
      'Everybody who has been inside the {x} speaks well of it. We asked them inside.',
    ],
    outshone: [
      'I have seen your {x}. It is a fine building to lose.',
      'So you have the {x}. I have a longer table.',
      'Your {x} spoils the view from my submarine. It had a good view.',
    ],
    closing: [
      '{X} is one door away. You can hear me on the stairs.',
      'We are near {x}. Move, or do not move. Both are in my calculation.',
      'My grandmother predicted {x}. She was never wrong and never warm.',
    ],
    declares: [
      'We want {x}. I tell you now, so that you can worry at a healthy pace.',
      'The goal is {x}. It was decided some time ago. You are being informed out of politeness.',
      '{X}. I say it once. I shall not raise my voice, only the number of ships.',
    ],
    delayed: [
      'You called a meeting about {x}. I admire it. You found a trench made of paper.',
      '{X} will come one turn later. I have waited longer for a lift.',
      'So the Council sits, and {x} stands outside. It has a coat. It can stand there a while.',
    ],
    counters: [
      'On your road to {x} there lies a stone. Stones happen. This one has a passport.',
      'You want {x}. I have moved one small piece. Look for it, and take a coat.',
      'I have nothing against {x}. I have it in a drawer, with a date on it.',
    ],
    countered: [
      'You have cleared my obstacle from the road to {x}. Do keep it. It has a microphone.',
      'So {x} goes on. I had kept the evening free for your disappointment. Now I must read.',
      'You paid to save {x}. I only wanted to know how much. Thank you for the figure.',
    ],
    notice: [
      'You give notice on the {x}. I accept the letter. I keep the envelope, for the fingerprints.',
      'The {x} will end, you write. Everything ends. Usually I am told later than this.',
      'You want out of the {x}. The door is there. It is only the corridor that is long.',
    ],
    expired: [
      'The {x} has run out. Neither of us called. I found that eloquent.',
      'So the {x} is over. We shall miss it at the table. We have left its chair there.',
    ],
  },
  xi: {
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
    opens: [
      'The {x} took eleven days. The plaque took a year.',
      'We open the {x}. We expect the first visitor in a century. The cloakroom is ready.',
      'The {x} serves no purpose. It took great discipline to keep it so.',
    ],
    outshone: [
      'We admire the {x}. We admired it first in the plans, which we also have.',
      'Your {x} is charming. We have ordered forty.',
      'You have built the {x}. Either all your work is done, or none of it. We take no position.',
    ],
    closing: [
      '{X} is on page two hundred of the plan. We are on page one ninety-nine.',
      'We approach {x}. Slowly, so that nobody spills anything.',
      'The banner for {x} is painted. It says congratulations. Not to you.',
    ],
    declares: [
      'We announce {x}. The plan has forty chapters. This was the cover.',
      '{X} is our aim. We are in no hurry. We have only told the ships to be.',
      'We have chosen {x}. The banners were printed in the spring. We merely wished to be thorough.',
    ],
    delayed: [
      'The Council has discussed {x} for a whole night. We thank it. We used the night.',
      '{X} is postponed by one turn. The timetable has been corrected, and so has our opinion of you.',
      'You stopped {x} with a point of order. We collect points of order. We now have yours.',
    ],
    counters: [
      'We wish you success with {x}. The wish has been held up at customs.',
      'We have made your road to {x} a little longer. The view is better, and the toll booth is ours.',
      'Your {x} is a fine tree. We have opened a small shop for saws beside it.',
    ],
    countered: [
      'You have answered, and {x} goes on. The committee admires the answer. It asks who leaked the question.',
      'Our objection to {x} has been withdrawn. It is now filed under weather.',
      'You protect {x} with great energy. We had allowed for that, on a page nobody read aloud.',
    ],
    notice: [
      'Your notice on the {x} has arrived. We have stamped it. The stamp is larger than the letter.',
      'You end the {x}. We regret this in the second degree. There is a third degree.',
      'The {x} is to end. We had planned its hundredth anniversary. The cake was ordered.',
    ],
    expired: [
      'The {x} has reached its last page. Nobody turned it. The page is patient.',
      'We let the {x} expire, and so did you. At last something we did together.',
    ],
  },
  eu_president: {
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
    opens: [
      'The {x} is open, and fully accessible, apart from the way there.',
      'The ribbon at the {x} was recycled. So was the speech.',
      'All twenty-seven agreed on the {x}. None of them will be seen with it.',
    ],
    outshone: [
      'The {x}? Without an impact assessment? I had to sit down, on a certified chair.',
      'Your {x} is magnificent. It is also eleven centimetres too close to something.',
      'I have toured your {x}. I have two hundred questions, and most concern the banister.',
    ],
    closing: [
      '{X} is within reach. The press release has been ready since March.',
      'One more signature and {x} is ours. We are very good at signatures.',
      'You may still object to our {x}. The deadline was yesterday.',
    ],
    declares: [
      'Europe has chosen {x}. It took four votes, and I am hoarse with unity.',
      'Our ambition is {x}. There is a brochure, and a brochure on how to read the brochure.',
      'We shall reach {x} by consensus. Do stand clear. Consensus has a wide turning circle.',
    ],
    delayed: [
      'You delayed {x} with a meeting? That is our move. I am offended and rather touched.',
      '{X} has been adjourned. I have waited longer for a comma. I can do this all decade.',
      'An emergency session against {x}, with an agenda and minutes! You have been studying us.',
    ],
    counters: [
      'For {x} you need a permit. We have just invented it. The office opens in spring.',
      'We do not oppose {x}. We have asked it nine hundred questions, and we are sitting in the doorway.',
      'Your {x} raises concerns. We raised them ourselves, by hand, on organic feed.',
    ],
    countered: [
      'You answered our objection to {x} within the deadline. Nobody does that. The deadline is in shock.',
      'Very well, {x} may proceed. Our objection has been downgraded to a sigh.',
      'You saved {x} without filling in the form for saving things. I have filled it in for you. Twice.',
    ],
    notice: [
      'You gave notice on the {x}, in the correct form. I have never been hurt so properly.',
      'So you leave the {x}. There is a transition period. It is mostly for my feelings.',
      'Notice on the {x} received. We reply within twenty working days, and sigh before that.',
    ],
    expired: [
      'The {x} lapsed. The reminder is in your post. All twenty-four versions of it.',
      'Nobody renewed the {x}. In Brussels we would call that a decision, and hold a dinner.',
    ],
  },
  carney: {
    notice: [
      'You gave notice on the {x}. Ninety days, in writing. As break-ups go, that was very well formatted.',
      'So the {x} is to end. I will adjust the forecast, and my face. Sorry.',
    ],
    expired: [
      'The {x} has matured. I had hoped that we would roll it over. Sorry, that is my flirting.',
      'The {x} ran out. We kept a line in the budget for it. It is a small, sad line.',
    ],
  },
  frederiksen: {
    notice: [
      'You gave notice on the {x}. In writing, in time. Fine. I have met worse manners.',
      'You are leaving the {x}. Leave the key. Leave the cake too.',
    ],
    expired: [
      'The {x} ran out. You had a calendar. I know, because we gave it to you.',
      'No {x} any more. Nobody was angry, nobody called. That is worse.',
    ],
  },
  nielsen: {
    elected: [
      '{X} is with us, and nobody had to sail anywhere. More of that, please.',
      'The people of {x} were asked. It is a simple method. We recommend it.',
      '{X} decided for itself. It took one afternoon and a great deal of coffee.',
    ],
    notice: [
      'You gave notice on the {x}. You read the exit clause, then. That is further than most of you get.',
      'So the {x} ends. Thank you for writing first. Usually we hear it from a map.',
      'Notice on the {x}. Noted. We have a drawer for things that were for ever.',
    ],
    expired: [
      'The {x} has run out. We were at home the whole time. The number has not changed.',
      'The {x} is over. It ended on the day it said it would. In this business that is a compliment.',
      'We let the {x} go. It had one good year and a very good photograph.',
    ],
  },
  store: {
    notice: [
      'You end the {x}. I have informed the fjord. It took the news with great calm.',
      'Notice on the {x}. That is allowed. I shall look out of the window for a moment.',
    ],
    expired: [
      'The {x} is over. We both forgot, politely, at the same time.',
      'The {x} has run out. We could sign it again. I have a pen, and nothing on until spring.',
    ],
  },
  nato_chief: {
    notice: [
      'Notice on the {x}? I have to take you off thirty-two mailing lists. By hand.',
      'You are leaving the {x}. It is great that we can talk about it! It is terrible. I am smiling.',
    ],
    expired: [
      'The {x} expired during the meeting on how to extend it. We were on slide forty.',
      'The {x} is gone. I still have the banner. I might turn it round and use the back.',
    ],
  },
  indigenous_elder: {
    notice: [
      'You gave notice on the {x}. I drafted that clause. I hoped it would be used by somebody we could spare.',
      'So you leave the {x}. I will note the time. I have a column for it, and the column is long.',
    ],
    expired: [
      'The {x} ran out while you were looking for a room. We had a room.',
      'The {x} has lapsed. I sent three reminders. The third was only a photograph of the first two.',
    ],
  },
};

/** For any leader without words of their own for this. {x} is the crisis, {y} the choice as it stood on the button. */
export const CRISIS_ANYONE: Record<CrisisTone, readonly string[]> = {
  threat: ['You settled {x} with “{y}”. We will settle with you later.', '“{y}” was your answer to {x}. You have not heard ours yet.'],
  negotiation: ['“{y}”. On {x} one could begin there. One would not have to end there.', 'You say “{y}” about {x}. Let us talk about what you did not say.'],
  victory: ['For {x} you chose “{y}”. We noticed, and we are glad.', '“{y}” was the right answer to {x}. Do not let it go to your head.'],
  defeat: ['We had {x}, and you had “{y}”. We will manage without it.', '“{y}”. After {x} we will ask somebody else first.'],
};

/** Answers to what the player chose in a crisis. {x} is the crisis, {y} the choice as it stood on the button. */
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

/** The last turn before a rival wins, by the goal it wins with. {x} is its name. Rivals do no research, so science is missing. */
export const LAST_CALLS: Partial<Record<LeaderId, Record<Exclude<AmbitionId, 'scientific'>, readonly string[]>>> = {
  trump: {
    hegemonic: [
      'One more turn and it is {x}. I counted the zones. Then I had them counted by somebody who can count.',
      '{X}, tomorrow. I am putting the Arctic in the brochure, between the golf and the steak.',
    ],
    economic: [
      'One turn to {x}. The money comes in so fast that we had to buy a second door.',
      '{X} is one turn away. I would lend you a hand, at eleven percent.',
    ],
    diplomatic: [
      '{X}, one more turn. Everybody signed. Some of them thought it was a birthday card.',
      'One turn to {x}. I have so many friends now that I had to rent a room.',
    ],
    military: [
      '{X} in one turn. My parade starts here and ends where your army used to be.',
      'One more turn to {x}. You could still build a ship. It would be a very brave little ship.',
    ],
    nobel_peace: [
      'One turn to {x}. I have been peaceful for weeks. It was awful.',
      '{X}, tomorrow. I have cleared a wall for the medal. The other medals are furious.',
    ],
  },
  putin: {
    hegemonic: [
      'One turn, and it is {x}. Look at the map tonight. Tomorrow it will look at you.',
      '{X} is one night away. I have sent for the man who repaints the borders.',
    ],
    economic: [
      '{X}, after one more turn. We sold the cold. You were customers.',
      'One turn to {x}. You may check our books. There are three sets, all excellent.',
    ],
    diplomatic: [
      'One more turn, then {x}. They signed freely. I know, because I was in the room.',
      '{X} comes tomorrow. I have many friends. I have their addresses too.',
    ],
    military: [
      'One turn to {x}. Your generals have stopped calling you. They call me, to ask about parking.',
      '{X} is one turn away. That noise is not thunder. Thunder does not salute.',
    ],
    nobel_peace: [
      'One quiet turn and I have {x}. Do not spoil it. I have been pleasant at great expense.',
      '{X}, tomorrow. My staff have never seen me smile this long. Two have asked for leave.',
    ],
  },
  xi: {
    hegemonic: [
      '{X} is one turn away. The new maps are printed. You will like the paper.',
      'One more turn to {x}. We walked slowly, so that nobody would feel overtaken.',
    ],
    economic: [
      'One turn, and {x} is ours. Do not hurry your payment. We own the calendar.',
      '{X} arrives tomorrow, by container. We have kept you the box.',
    ],
    diplomatic: [
      'One turn to {x}. All our partners are here of their own free will. It is in the contract.',
      '{X}, tomorrow. The group photograph was taken last week, to save everybody the trip.',
    ],
    military: [
      '{X} is one turn away. We regret the noise. It is the sound of nobody arguing.',
      'One more turn to {x}. The fleet is only for decoration. It is a large house.',
    ],
    nobel_peace: [
      'One more harmonious turn and we hold {x}. Until then harmony is compulsory.',
      '{X} is near. Nobody has raised his voice. We have the microphones to thank.',
    ],
  },
  eu_president: {
    hegemonic: [
      'One turn to {x}. We never wanted so much land. It simply kept meeting the criteria.',
      '{X}, tomorrow. I have ordered smaller flags, so that it looks less like what it is.',
    ],
    economic: [
      'One more turn and Europe has {x}. Kindly keep your receipt. We certainly will.',
      '{X} is one turn away. We are rich, and embarrassed about it in twenty-four languages.',
    ],
    diplomatic: [
      'One turn to {x}. Everybody has signed, including a gentleman who came to mend the lift.',
      '{X}, tomorrow. My pen has its own security now.',
    ],
    military: [
      'One turn to {x}. A European army, on time! I have had to sit down.',
      '{X} is near. All our tanks now use the same screw. You should fear that screw.',
    ],
    nobel_peace: [
      'One more turn of friendship and we win {x}. Do not dare to be rude before noon.',
      '{X}, tomorrow. I have practised looking surprised, with an observer present.',
    ],
  },
};

/** What the four advisors say about things that cannot happen in the first turn. The rest is in advisorWords.ts. */
export const LATE_ADVICE: Partial<Record<LeaderId, LateAdvice>> = {
  burnham: {
    nuclear: [
      'We are at {x}. One mistake ends everything, including the tea.',
      'We are at {x}. One mistake is enough. I ran buses, and even those had a brake.',
    ],
    crisis: [
      'We are in crisis with {x}. Incidents can start on their own now, like a stag night.',
      'A crisis with {x}. Things can go off by themselves now. Nobody lean on anything.',
    ],
    danger: ['{x} I would be in when they call.', '{x} That is not a social visit.'],
    goal: ['{x} Please do not run on the platform.', '{x} I have told nobody, so it may still work.'],
    contest: ['{x} Turning up is half of politics.', '{x} Stand there and look local.'],
    project: ['{x} The first tram line is the hard one.', '{x} Nobody cuts a ribbon for coming second.'],
    unarmed: [
      'We have no forces at all. Any rival can walk in. I put up a sign, but still.',
      'No forces at all, so any rival can walk in. Some of them have very good shoes.',
    ],
    calm: [
      'All quiet. Good moment to fix the roof, before we find out why.',
      'Nothing is on fire. I do not trust it, so let us build something.',
      'A quiet turn. Do not say it out loud, or somebody will call a summit.',
    ],
    counter: [
      '{x} Leaves on the line. Somebody put them there.',
      '{x} Not sabotage, they say. Just a Tuesday.',
      '{x} I know a diversion when I am on the bus.',
      '{x} Somebody has moved the stop, and the bus.',
      '{x} I blame engineering works. In fancy dress.',
    ],
    full: [
      'The treasury is full. Every new coin rolls off the platform. Build something daft and tall.',
      'Our money box is full. Buy a landmark. People can wait for the bus under it.',
    ],
    late: ['{x} Last orders, as we say.', '{x} Time to find our coats and some points.'],
    countdown: ['{x} I would like to speak to the manager.', '{x} Pull the cord. Any cord.'],
    closer: ['{x} That is two stops. We can still get off.', '{x} One leaf on the line and it stands still.'],
    last_call: ['{x} Stand in the doors. I never said that.', '{x} If we are late now, we are late for good.'],
    finish: ['{x} Walk. Do not run. Do not wave.', '{x} Do not touch anything. Not even that.'],
    treaty: ['{x} Like a railcard, only with frigates.', '{x} I have looked for the pen.'],
    ambition: ['No ambition declared yet. It pays in three steps, and people like to know where the bus goes.', 'No ambition yet, and one pays in three steps. Put it on the front of the bus, in big letters.'],
    delivery: ['The ships we bought are not coming: we cooperate with nobody. Signal failure, on our side.', 'No friend, no ships, and we cooperate with nobody. The replacement bus does not float.'],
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
    danger: ['{x} Let them come! No, wait. Do not let them.', '{x} I would meet them with the big tractor.'],
    goal: ['{x} Announce it now, finish it later!', '{x} I have already ordered the parade.'],
    contest: ['{x} Just stand there. I have done it since 1994.', '{x} A chair belongs to whoever does not get up.'],
    project: ['{x} Build! The paint can dry in office.', '{x} Second place is for countries with elections.'],
    unarmed: [
      'We have no forces at all! Any rival can walk in. I would walk in.',
      'No army at all? Any rival can walk in. Even mine could, and half of it is a band.',
    ],
    calm: [
      'All quiet. Very suspicious. Build something with walls.',
      'Nothing happens, exactly as I ordered. Use it and build for later!',
      'It is as quiet as my election night. A good time to build for later.',
    ],
    counter: [
      '{x} They dare to want something? In your turn?',
      '{x} In my country I also own the goal posts!',
      '{x} I have a stick for this wheel. And a wheel!',
      '{x} I would ban it, and then ask what it was!',
      '{x} Nobody cheats here without asking me first!',
    ],
    full: [
      'The treasury is full! Build something large, with my face on it! Or yours, smaller!',
      'Full to the lid! In my country we then build an ice rink. And another!',
    ],
    late: ['{x} I never had a last turn. Avoid it.', '{x} Hurry! History closes at six.'],
    countdown: ['{x} Impossible! I was not asked!', '{x} Lock the hall, and lose the key!'],
    closer: ['{x} Let the air out of their podium!', '{x} Two turns! I once delayed a whole decade!'],
    last_call: ['{x} Cut the ribbon first! Keep the scissors!', '{x} Nobody leaves until somebody else wins!'],
    finish: ['{x} I have already moved the statue.', '{x} Nobody breathe. That is an order.'],
    treaty: ['{x} I never read the end of anything!', '{x} Sign again! With the big stamp!'],
    ambition: ['No ambition declared! It pays in three steps. I declare mine every five years, and it wins.', 'No ambition yet, and it pays! Say it loudly. Nobody checks the second half.'],
    delivery: ['Our bought ships do not come: we cooperate with nobody! I offered a tractor. It almost floats.', 'No friend, no ships! I am standing right here, but I have no harbour.'],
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
    danger: ['{x} They dare! Nobody told me that they dare!', '{x} Point something large at them!'],
    goal: ['{x} The statue is half finished!', '{x} I predicted it! It will be printed tomorrow!'],
    contest: ['{x} Stay there until they applaud!', '{x} I would win this by telephone!'],
    project: ['{x} I would have built it in one night!', '{x} Pay! Then clap! In that order!'],
    unarmed: [
      'We have no forces at all! Any rival can walk in! And what do you wave at on Sundays?',
      'No army! Any rival can walk in! I could not sleep like that! I hardly sleep as it is!',
    ],
    calm: [
      'All quiet! I did that personally! Now build something tall!',
      'Nothing is happening! Our newspapers will need nine pages for it! Build for later!',
      'It is quiet! Too quiet! Where is the orchestra? Build for later!',
    ],
    counter: [
      '{x} Jealousy! I have seen it in the mirror!',
      '{x} Even they work on our goal now! Backwards!',
      '{x} I have shouted at the map! It is thinking!',
      '{x} An insult! Finally! I was getting bored!',
      '{x} They have a plan! Who gave them paper?',
    ],
    full: [
      'The treasury is full! Gold falls off the table! Build a landmark! Bigger! No, bigger!',
      'We are full of money! It has never happened to me! Build, and clap while you build!',
    ],
    late: ['{x} The victory speech is ready! Nine hours!', '{x} Only victory remains! And some paperwork!'],
    countdown: ['{x} This was not in my newspaper!', '{x} Somebody must faint! As a delay!'],
    closer: ['{x} Interrupt them with an anthem! All verses!', '{x} Arrest the clock! It has been ticking!'],
    last_call: ['{x} Stop it, or I must congratulate! Never!', '{x} Unplug the sun! Then there is no turn!'],
    finish: ['{x} I am crying! Everybody is crying!', '{x} Release the doves! Not yet! Now! No!'],
    treaty: ['{x} Papers! I sign them with both hands!', '{x} For ever is so short these days!'],
    ambition: ['We have declared no ambition! It pays in three steps! I have nine, and two before breakfast!', 'No ambition yet! It pays! Announce the greatest one, and then announce that it is done!'],
    delivery: ['The ships from our friend are not coming! We cooperate with nobody! I respect that, but still!', 'No friend, no ships! I too have looked for a friend! There was a form!'],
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
    danger: ['{x} I would sleep with my skis on.', '{x} We have a long border at home. I know this.'],
    goal: ['{x} Here people look at their watch and trip.', '{x} We have voted, narrowly, to stay calm.'],
    contest: ['{x} Staying is an endurance sport.', '{x} Bring a thermos and do not move.'],
    project: ['{x} Small steps, same shoes.', '{x} Silver looks lovely on other people.'],
    unarmed: [
      'We have no forces at all. Any rival can walk in, and all we could throw is a brochure.',
      'No forces at all, so any rival can walk in. Where I come from we call that a short story.',
    ],
    calm: [
      'All quiet. Athletes call this the base season. A good time to build for later.',
      'Nothing to report. In Brussels that takes four pages. Let us build for later.',
      'All calm. Finns love this. Nobody talks, and something gets built.',
    ],
    counter: [
      '{x} Every race has one who runs backwards.',
      '{x} Somebody put a hurdle on a flat course.',
      '{x} I know that elbow. We met in lane four.',
      '{x} That is not a puddle. That is a policy.',
      '{x} They greased our skis. The wrong side.',
    ],
    full: [
      'The treasury is full, and the rest melts. A sauna would be sensible. I say that neutrally.',
      'Full treasury, so new money is lost. Build something tall, then jog around it.',
    ],
    late: ['{x} Now we sprint. Quietly, we are Europe.', '{x} The last kilometre is the honest one.'],
    countdown: ['{x} We could still trip them. Diplomatically.', '{x} I can hear the finish-line music.'],
    closer: ['{x} Elbows are legal in the Council. I asked.', '{x} I would tie their shoelaces. Together.'],
    last_call: ['{x} Now, or we send flowers. From all 27.', '{x} Shout. I shall minute it as singing.'],
    finish: ['{x} Look surprised. We have rehearsed it.', '{x} This is where one waves too early.'],
    treaty: ['{x} Milk lasts longer in my fridge.', '{x} Renew it. It is cheaper than therapy.'],
    ambition: ['No ambition declared yet. It pays in three steps, and one runs better with a finish line.', 'No ambition declared yet. It pays. All twenty-seven agree that we should want something.'],
    delivery: ['The ships we bought are waiting: we cooperate with nobody. Even runners need one friend.', 'No friend, no delivery. Get one power back to cooperation. I suggest a sauna.'],
  },
};
