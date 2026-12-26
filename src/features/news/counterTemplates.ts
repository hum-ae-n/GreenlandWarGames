// What the newsrooms make of a rival that works against the player's goal. Fetched with the other headlines.
import type { AmbitionId } from '../../game/rules';
import type { CounterStep } from './counter';
import type { HeadlineSet } from './templates';

/**
 * {who} is the rival, {target} the player. Two lines from each newsroom for each goal.
 * A goal can be attacked in two ways (COUNTERS in game/countermoves.ts), so a headline is about the goal and fits them all.
 */
export const RAISED_HEADLINES: Record<AmbitionId, HeadlineSet> = {
  hegemonic: [
    [
      '{who} takes an interest in the zones of {target}. They had not known that they were interesting',
      '{who} asks a zone of {target} whether it is sure. The zone is thinking about it',
    ],
    [
      'ZONE FOR SALE? {who} kicks the tyres. {target} says that there are no tyres',
      '{target} collects zones. {who} has found the page where one is loose',
    ],
    [
      '{who} would never touch a zone of {target}. It only checks if it is screwed on',
      '{who} asks the people of {target} if they are happy. The form has one box, and it says no',
    ],
  ],
  economic: [
    [
      '{who} goes after the money of {target}. The money has been offered a better climate',
      'A customer of {target} is seen with {who}. They were only comparing receipts, they say',
    ],
    [
      'MONEY FIGHT! {who} goes for {target}, wallet first',
      '{who} loses money so that {target} cannot earn it. Analysts call this a business model',
    ],
    [
      '{who} wants nothing for its trouble but gratitude, and the customers of {target}',
      '{who} takes business from {target} out of love. {target} had not loved it enough',
    ],
  ],
  diplomatic: [
    [
      'A friend of {target} has been talking to {who}. The friend has ordered the lobster',
      '{who} comes between {target} and a friend. It says that there was plenty of room',
    ],
    [
      'LOVE TRIANGLE! {who} moves in on a friend of {target}. Used treaties up nine percent',
      '{who} hopes that a friend of {target} will soon be single. Buy flowers, sell ink',
    ],
    [
      '{who} has nothing against the friends of {target}. It wants all of them',
      '{who} finds that {target} was only keeping the chair beside its friend warm',
    ],
  ],
  military: [
    [
      '{who} has views on the army of {target}. One of them is through a telescope',
      '{who} has counted the forces of {target}, dislikes the number and is changing it',
    ],
    [
      'ARMS RACE! {who} is off. {target} is still tying its boots',
      '{target} has the bigger stick. {who} calls a meeting about sticks. Timber goes limit up',
    ],
    [
      '{who} restores the balance with {target}. The scales are its own, and so is the thumb',
      'The guns of {who} point at nobody. {target} is standing right next to nobody',
    ],
  ],
  scientific: [
    [
      'Science is above politics, says {who}, from above the laboratory of {target}',
      '{who} takes an interest in the laboratory of {target}. The kettle is being moved to safety',
    ],
    [
      'LAB COAT CRASH! {who} leans on the science of {target}. Thermometers lose two degrees',
      '{who} bets against the professors of {target}. The professors ask to see the method',
    ],
    [
      '{who} makes a great discovery. It was in the laboratory of {target}',
      '{who} wants the best for the science of {target}, and has brought a bag for it',
    ],
  ],
  nobel_peace: [
    [
      'A friendship of {target} has a scratch. {who} can describe it in surprising detail',
      '{who} is offended by {target}, or knows somebody who should be',
    ],
    [
      'DRAMA! {who} finds peace dull and starts on {target}. Popcorn up, doves down',
      'HURT FEELINGS! {who} has some to spare, and {target} gets the invoice',
    ],
    [
      '{who} is worried about the friendships of {target}, and has brought a match',
      '{who} denies stirring up trouble for {target}. The spoon belongs to a colleague',
    ],
  ],
};

/** How it ended, whatever the goal was. */
export const SETTLED_HEADLINES: Record<Exclude<CounterStep, 'raised'>, HeadlineSet> = {
  answered: [
    [
      '{target} sees off {who}. It was expensive, and both sides are proud of the amount',
      '{who} tried to stop {target}. Our reporter held the coats and has kept one',
      '{target} has an answer for {who}. {who} had only prepared for a silence',
    ],
    [
      'RETURN TO SENDER! {target} posts {who} its own plan back, with a bill for the stamp',
      '{target} pays up, {who} packs up. Shares in strategy down eleven percent',
      'NICE TRY, {who}! {target} buys itself out of trouble and keeps the trouble as a souvenir',
    ],
    [
      'The plan of {who} against {target} was a complete success until it began',
      '{who} was never in the way of {target}, and left by the window to prove it',
      '{who} allows {target} to go on, after {target} has gone on',
    ],
  ],
  ignored: [
    [
      '{who} moves against {target}. {target} asks for the question to be repeated',
      'No answer from {target}. {who} had left a message, and has now left a hole',
      '{who} gets its way with {target}. Our expert calls it a tactic known as sitting',
    ],
    [
      'FREE LUNCH! {who} helps itself. {target} was in a meeting about lunch',
      '{target} sleeps on it, and {who} sells the mattress',
      'OPEN GOAL! {who} scores against {target}. The keeper was reading the programme',
    ],
    [
      '{target} answers {who} with a silence so strong that it could be taken for sleep',
      '{who} thanks {target} for its consent, which took the form of nothing at all',
      '{who} and {target} have agreed. {target} will find out about it from us',
    ],
  ],
};
