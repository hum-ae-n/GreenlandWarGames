// Lines for things that cannot happen in the first turns: votes, projects, prizes, crises, ambitions,
// emergency sessions and treaties that come to their end.
// Fictional satire, like everything in lines.ts, and by the same rules. Loaded with the first finished turn.
import type { LeaderId } from '../../components/PixelArt';
import type { CrisisTone, Lines } from './lines';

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
