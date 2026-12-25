// What the newsrooms make of an ultimatum. Fetched with the other headlines.
import type { HeadlineSet } from './templates';
import type { UltimatumStep } from './ultimatum';

/** {who} did it, {target} is the other side, {zone} what it was about. Two lines at least from each newsroom. */
export const ULTIMATUM_HEADLINES: Record<UltimatumStep, HeadlineSet> = {
  ultimatum: [
    [
      '{who} gives {target} one turn over {zone}. We have looked up "or else"',
      '{who} has a demand about {zone}. It is on headed paper, which experts call a bad sign',
      'A deadline for {zone}: {who} means it, or means us to think so',
      'What is an ultimatum? Our explainer on {who} and {zone} is shorter than the ultimatum',
    ],
    [
      'PAY UP OR ELSE! {who} puts a price on {zone}',
      '{who} names its terms for {zone}. "Or else" is up nine percent',
      'One turn, one demand, no refunds: {who} leans on {target}',
    ],
    [
      '{who} offers {target} a last chance to be grateful, over {zone}',
      'A friendly deadline for {target}. The friendship ends with the deadline',
      '{who} asks nicely about {zone}. The ships behind it are smiling as well',
    ],
  ],
  ultimatum_paid: [
    [
      '{who} goes home from {zone} with what it asked for, and says that it never asked',
      '{target} settles with {who} over {zone}. Both sides call it a gesture, one of them through its teeth',
    ],
    [
      'SOLD! {zone} stays put, {who} takes the envelope',
      '{who} collects at {zone}. Threats close at a record high',
    ],
    [
      '{who} spares {zone} out of pure kindness. The kindness was counted twice',
      'Peace at {zone}: {target} gave freely, on the last day, against a receipt',
    ],
  ],
  ultimatum_refused: [
    [
      '{who} says no to {target}. {zone} has asked to be kept informed',
      '{who} declines the ultimatum of {target}, thanks it for its interest and locks {zone}',
    ],
    [
      'NO DEAL! {who} tells {target} where to file its deadline',
      '{who} hangs up on {target}. Shares in sandbags leap at {zone}',
    ],
    [
      '{who} stands firm over {zone}, on advice from people who will not be there',
      'Citizens applaud as {who} returns the letter of {target} with the spelling corrected',
    ],
  ],
  ultimatum_caught: [
    [
      '{who} was bluffing over {zone}, {target} finds, by asking',
      'It was a bluff: {who} clarifies that "invasion" was meant as a figure of speech',
    ],
    [
      'BUSTED! {target} calls, {who} folds, {zone} yawns',
      '{who} caught with nothing in its hand. The hand has been recalled',
    ],
    [
      '{who} completes its exercise near {zone}. The exercise was in public speaking',
      '{who} never threatened {zone}, and has asked for the recordings back',
    ],
  ],
  ultimatum_bluff: [
    [
      'The deadline of {who} for {zone} has passed. So has a gull',
      'Nothing happens at {zone}, on time. {who} calls it a success for diplomacy',
    ],
    [
      'NO SHOW! {who} leaves {zone} standing at the altar',
      'All "or", no "else": {who} skips its own deadline',
    ],
    [
      '{who} shows mercy to {zone} by staying in bed',
      'The invasion of {zone} was cancelled due to overwhelming success, says {who}',
    ],
  ],
};
