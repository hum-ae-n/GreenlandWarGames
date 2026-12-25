// Crises as they are spoken of in a sentence, by leaders afterwards and by the epilogue.
import { lower } from '../../app/leaderLines';

const SPOKEN_CRISES: Record<string, string> = {
  'Fishing boats caught in the ice': 'the fishing boats in the ice',
  'Aircraft approaching': 'the approaching aircraft',
  'Spy captured': 'the captured spy',
  'Defector opportunity': 'the defector',
  'Ally requests aid': 'the call for aid',
  'Somebody is under your ice': 'the submarine under the ice',
  'Two planes and no manners': 'the two planes',
  'Your bird expert is arrested': 'the arrested bird expert',
  'Warships on a short cut': 'the warships on their short cut',
  'A general with two suitcases': 'the general with two suitcases',
  'Greenland would like a word': 'the question from Nuuk',
  'The road is closed': 'the road block',
  'Every screen says hello': 'the trouble with the screens',
  'A hole in the pipeline': 'the hole in the pipeline',
  'The ice shelf has left': 'the ice shelf',
  'Your ally is on the phone': 'the call for help',
  'A ship under arrest': 'the ship under arrest',
  'The base with no date': 'the base with no date',
  'The base still has no date': 'the base that still has no date',
};

/** "Submarine contact" is "the submarine contact" in a sentence. */
export const spokenCrisis = (title: string): string =>
  SPOKEN_CRISES[title] ?? `the ${/^(Greenland|Indigenous|Arctic|NATO|[A-Z]{2})/.test(title) ? title : lower(title)}`;
