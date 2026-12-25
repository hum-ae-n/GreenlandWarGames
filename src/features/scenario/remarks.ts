import type { ScenarioId } from '../../data/scenarios';

/** What is said about the result, by stars: once per scenario, so that a second try has something new to read. */
export const STAR_REMARKS: Readonly<Record<ScenarioId, readonly [string, string, string, string]>> = {
  january_2026: [
    'The island is still there, and so are the eight. They have started a choir, and it is about you.',
    'One order out of three. The President has announced four.',
    'Most of the friends are back. They have kept the receipts.',
    'Everybody is friends again, and nobody has bought anything. In your ministry this is known as a miracle, and in Copenhagen as a Tuesday.',
  ],
  winter_convoy: [
    'The ships have applied for citizenship of the ice. It was granted faster than the icebreaker.',
    'One order carried out. The other two are in a safe drift zone.',
    'The convoy moves. It moves backwards on Thursdays, but it moves.',
    'Route kept, icebreakers built, race won. The four captains have been promoted, and may now be told where they are.',
  ],
  purely_scientific: [
    'Peer review was short. It said "no", and one reviewer had drawn a small boat, sinking.',
    'One result could be reproduced. The rest were weather.',
    'Two discoveries and a harbour. The harbour is in the appendix.',
    'Published, elected and in first place. The ministry of science would like to know who you are, and whether there is a budget.',
  ],
  twenty_seven_jumpers: [
    'It is cold in Brussels. A task force on blankets will report in the spring.',
    'One order out of three, which rounds up to a common position.',
    'Twenty-seven members are warm, or have at least said so in writing.',
    'Warm, solvent and first. The press release was adopted unanimously, after a footnote from Malta was allowed to stay.',
  ],
};
