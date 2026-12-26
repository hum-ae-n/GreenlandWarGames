// What the bookmaker says. Tobias Ebb, of Ebb & Daughter in Nuuk, rents out boats and is certain about everything else. He is made up, and so
// is the firm. No money changes hands: it is a joke about forecasters. The first turn does without this file, late.ts fetches it.
//
// {x} is the power it is about, {y} the other one, {zone} a place, {p} a paper, a project or a goal, {n} a number or a stretch of turns in
// words, {t} an earlier turn, {was} and {now} what was and is on the slate. {X} and {Zone} start a sentence.

/** What moved the odds. "mine" is about the player, "theirs" about a rival. */
export type Cause =
  | 'opening' | 'last' | 'flat' | 'adrift' | 'idle' | 'setback'
  | 'demand' | 'paid' | 'refused' | 'bluff'
  | 'clock_mine' | 'clock_theirs' | 'stopped_mine' | 'stopped_theirs'
  | 'vote_mine' | 'vote_theirs' | 'vote_lost' | 'taken_mine' | 'taken_theirs' | 'taken_lost'
  | 'claim_mine' | 'claim_theirs' | 'project_mine' | 'project_theirs' | 'treaty_mine' | 'treaty_theirs'
  | 'ambition_mine' | 'ambition_theirs' | 'session_mine' | 'session_theirs' | 'sanction_mine' | 'sanction_theirs'
  | 'held' | 'repelled'
  | 'gain_mine' | 'loss_mine' | 'gain_theirs' | 'loss_theirs'
  | 'risen_mine' | 'risen_theirs' | 'fallen_mine' | 'fallen_theirs';

export const REMARKS: Record<Cause, readonly string[]> = {
  opening: [
    'Four powers, one ice cap. The book is open, and it is damp.',
    'The first odds are a guess with a frame around it. It is a very good frame.',
    'One turn, and I am already certain. My daughter has written down the date.',
  ],
  last: [
    'One turn left. Nobody has asked how sure we are, and we are very sure.',
    'Tomorrow we shall have known it all along. Today we have a slate and a sponge.',
    'One turn to go. I have prepared four speeches that begin with "as I said".',
  ],
  flat: [
    'Nothing moved. I looked at the slate, the slate looked at me, and I blinked first.',
    'Same as before. My daughter says we should call this analysis.',
    'No change. We checked twice, because the stove is on in here.',
    'We stand by our odds. They are the only thing in this shed that is not damp.',
    'We rented out one boat, and it came back. That is also the forecast.',
    'I thought about it all evening and arrived where I started. Most of our boats do.',
    'The odds stay. Changing them would look as if we had been listening.',
    'A quiet turn. I used it to underline things.',
    'As before. A lesser man would have sharpened the chalk and called it news.',
    'Nothing new, and I explained it to a customer for an hour. He had come about an outboard motor.',
  ],
  adrift: [
    'There is a reason for the new odds. It is in the other shed.',
    'I moved the slate, and then I stepped back and nodded. That is the whole method.',
    'Something is in the air. My daughter says it is herring. We have marked it all the same.',
    'I had a feeling. In my trade a feeling is a model with the paperwork missing.',
    'The odds have moved a little by themselves. So does the shed.',
  ],
  idle: [
    '{n} from you in three turns. I have moored boats that did more.',
    '{n} in three turns. We mark that as "resting", and there is no number for resting.',
    '{n} in three turns. My daughter asks whether you are still in the building. I said that heads of government are never really in the building.',
  ],
  setback: [
    'Your {p} has sprung a leak, and {x} is standing beside it with a drill. We know about leaks. We rent them out.',
    '{X} took a piece out of your {p}, and I took one out of your odds. Mine is the neater cut.',
    '{X} leaned on your {p}, and nobody leaned back. My daughter says that this is how our other shed fell over.',
    'From {was} to {now}, with compliments from {x}. You saw it coming. I know, because we saw you see it.',
  ],
  demand: [
    '{X} has sent you a demand about {zone}. We price these by the paper, and it is good paper.',
    'A demand from {x}, about {zone}. The last sentence is underlined twice. So is our slate now.',
    '{X} wants something, or else {zone}. In my trade we call that a deposit.',
  ],
  paid: [
    'You paid {x} to leave {zone} alone. My daughter asks whether it was a sale or a subscription.',
    'You gave {x} what it wanted. Peace is cheaper than it looks, and then it comes back for more.',
  ],
  refused: [
    'You told {x} no. We admire the nerve, and have moved the boats.',
    '{X} asked, and you declined. I had a customer like you once. He still has the oars.',
  ],
  bluff: [
    '{X} threatened {zone} and stayed at home. We had cleared the harbour for it. The harbour is furious.',
    'Nobody came to {zone}. {X} says that not coming was the plan. It is my excuse too.',
  ],
  clock_mine: [
    '{n}, and you have won. We always believed in you. Please do not look at last month\'s slate.',
    'Your clock is running. I have moved your name to the dry end of the board.',
    '{n} to go for you. My daughter has put the good chairs out, both of them.',
  ],
  clock_theirs: [
    '{X} wins in {n}, unless somebody gets up. We are not allowed to get up. You are.',
    '{n}, and {x} has it. I have started to write the name in paint.',
    'The clock of {x} is running. We would stop our own, but it stopped in March.',
  ],
  stopped_mine: [
    'Your clock has stopped. I tapped it twice. It is not the battery, it is the neighbours.',
    'So close. I have put the good chairs back, and I am sitting on one of them.',
  ],
  stopped_theirs: [
    'The clock of {x} has stopped. We had already iced the cake. It says {x}.',
    'Somebody stopped {x}. We had ruled out somebody.',
  ],
  vote_mine: [
    '{Zone} voted for you. My daughter had that. I had a chart.',
    'You won {zone} with leaflets. The slate has no column for leaflets. I have drawn one.',
    '{Zone} is yours by a show of hands. We had counted hats.',
  ],
  vote_theirs: [
    '{X} won the vote in {zone}. We always said so, from this morning on.',
    '{Zone} went to {x} by the ballot box. Our survey said otherwise. Our survey was one man and his radio, and I am the man.',
    '{Zone} has voted for {x}. Democracy is very hard on the chalk.',
  ],
  vote_lost: [
    '{Zone} voted you out. We had you down as popular there, and so had you.',
    '{Zone} has left you for {x}. We never comment on separations. We only do the numbers.',
    'You lost {zone} at the ballot box. Nobody was hurt, apart from my forecast.',
  ],
  taken_mine: [
    'You took {zone}. Our model calls that a change of address.',
    '{Zone} is yours, and so is the bill for the door.',
    'You are in {zone}. We had you outside it, looking at a map.',
  ],
  taken_theirs: [
    '{X} took {zone}. We had backed the other side. So had the other side.',
    '{X} is in {zone} now. We saw it coming, from behind.',
    '{Zone} fell to {x}. I had said it was as safe as our boats. It was.',
  ],
  taken_lost: [
    '{X} took {zone} from you. We had called it as safe as houses. We rent out boats.',
    '{Zone} is gone. We wiped it off your side of the slate, and then we moved our boats out.',
    'You lost {zone} to {x}. My daughter took your side and I took the binoculars.',
  ],
  claim_mine: [
    'You claimed {zone}. One flag is worth more than people think, and I had thought nothing.',
    '{Zone} is yours, because nobody else had asked. Half of our trade works like that.',
    'A flag in {zone}, and it is your flag. I have sharpened the chalk.',
  ],
  claim_theirs: [
    '{X} claimed {zone}. It was free, and nothing moves a slate like something free.',
    '{X} put a flag on {zone}. The flag is new, and so is my opinion.',
    '{X} helped itself to {zone}. I helped myself to a new piece of chalk.',
  ],
  project_mine: [
    'You finished the {p}. We had it down as a drawing.',
    'The {p} stands, and it is yours. I said that it would never be built. I said it very loudly.',
  ],
  project_theirs: [
    '{X} finished the {p}. On time. We have no number for that.',
    'The {p} belongs to {x}. We had it finishing last, just after nobody.',
  ],
  treaty_mine: [
    'You and {y} signed the {p}. Paper floats, as we say in the boat trade, for a while.',
    'You signed the {p} with {y}. We have stopped laughing.',
    'The {p}, signed by you and {y}. I read it. It is mostly margins, and I like margins.',
  ],
  treaty_theirs: [
    '{X} signed the {p}. Nobody reads them, but somebody counts them, and that is me.',
    '{X} and {y} have the {p} now. My daughter gives it two winters. I gave her a look.',
  ],
  ambition_mine: [
    'You told everybody that you want {p}. Never do that near a man with chalk.',
    'You have declared {p}. I took off my hat, and then I put it on again and looked at the slate.',
  ],
  ambition_theirs: [
    '{X} wants {p}, and has said so into a microphone. We moved it for the microphone.',
    '{X} declares {p}. In forty years I have not seen a declaration float, but they keep launching them.',
  ],
  session_mine: [
    'An emergency session about you. Nobody gets that for coming third.',
    'The Council met about you in a hurry. I did not know that it had one.',
  ],
  session_theirs: [
    'An emergency session about {x}. It took one turn off the clock and four years off the Council.',
    'The Council has spoken to {x}. It cost a turn. We had put it down as a coffee.',
  ],
  sanction_mine: [
    '{X} put sanctions on you. Our boats are exempt, because nobody has ever asked what they are.',
    'Sanctions from {x}. We wrote down your economy, and then we wrote you down.',
  ],
  sanction_theirs: [
    'Sanctions on {x}. I have read the exemptions. They come in two volumes.',
    '{X} is under sanctions now. It says they do not hurt, and it says so every hour.',
  ],
  held: [
    '{X} came for {zone} and went home again. We had already packed for you.',
    'You held {zone}. We had written the condolences, and they were beautiful.',
  ],
  repelled: [
    'Your attack on {zone} failed. We had it down as a formality. It was one, for the other side.',
    '{Zone} is still not yours. We had already let your room.',
  ],
  gain_mine: [
    '{n} more for you, and nobody can say why. We can. We shall not.',
    'No single thing did it. You kept turning up, and we had not allowed for that.',
    '{n} for you. They came in small boats, and we counted them all.',
    'A good turn for you. I called it luck, and my daughter called it the fourth time.',
  ],
  loss_mine: [
    'You are going backwards, slowly and with dignity. We mark both.',
    '{n} fewer for you. Somebody should look under the sofa.',
    'Not your best turn. We have seen worse, though we did have to look it up.',
  ],
  gain_theirs: [
    'You did nothing wrong. {X} did something right, which is worse.',
    '{X} had the better turn. I hate to say it, so I wrote it very small.',
    '{n} for {x}. We asked how, and were shown a very long presentation.',
    '{X} is up. We had a reason ready, but it was for {y}.',
  ],
  loss_theirs: [
    '{X} slipped, and you stood still. Standing still is an underrated skill.',
    '{X} had a bad turn, and you are better for it. Do send a card.',
    '{X} dropped {n}. We found two of them on the slipway.',
  ],
  risen_mine: [
    'On turn {t} we had you at {was}. We would like that slate back.',
    'You were {was} on turn {t}, and you are {now} today. My daughter had this. It must not get about.',
    'On turn {t} I wrote you off at {was}. I was holding the binoculars the wrong way round.',
  ],
  risen_theirs: [
    'On turn {t} we had {x} at {was}. The man who wrote that has been spoken to. It was me.',
    '{X}: {was} on turn {t}, {now} today. I always say that anything can happen. I say it afterwards.',
    'On turn {t} I called {x} finished, at {was}. The word I wanted was "rested".',
  ],
  fallen_mine: [
    'On turn {t} you were as good as home, at {was}. You seem to have gone back for your keys.',
    'We called you certain on turn {t}. "Certain" is a technical term. It means I had stopped looking.',
  ],
  fallen_theirs: [
    'On turn {t} {x} could not lose, at {was}. It has found a way, and we respect the effort.',
    'We had {x} at {was} on turn {t}. The certificate is still on the wall. It covers a hole.',
  ],
};

/**
 * For a player who is still giving hardly any orders after that has been said once. One story, told in this order, a chapter each time.
 * What the birds do is true whatever the player does.
 */
export const IDLE_STORY: readonly string[] = [
  'A gull has settled on your side of the slate. It looked round, and called the place quiet.',
  'The gull on your side of the slate has sent for a second gull. They ask what the rent is.',
  'There is an egg on your side of the slate. My daughter has taken the sponge away from me.',
  'I now write your odds round the nest. It is the first building project that your side has seen in a while.',
  'The egg on your slate has hatched. Of everybody who lives there, the chick has the most ambitious programme.',
  'The chick came back with a fish today. I have marked it up. Somebody on your side had to go out and get something.',
  'A man from the museum admired your corner of the slate. He wanted the gulls, and asked if you were part of the stand.',
  'The gulls have left you for the favourite. They said that they had to think of their careers.',
  'Your side of the slate is empty again. I have kept the nest, in case you ever feel like sitting on something.',
  'A postcard from the gulls. They have claimed a rock, and ask how you are getting on.',
];
