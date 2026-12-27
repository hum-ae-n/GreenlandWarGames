// Everybody who is somebody, for the row above the powers. Satire, and none of it is a quote.
// The title screen loads this file, so it must never import the rules of the game.
import type { LeaderId } from '../../components/PixelArt';

/** In the order of the row: the four one can play, those who live there, then those who are interested. */
export const WORLD_LEADERS: readonly (readonly [id: LeaderId, line: string])[] = [
  ['trump', 'Wants Greenland. Was told no. Heard "later".'],
  ['putin', 'Owns half the coast and watches the other half.'],
  ['xi', 'Near-Arctic, on a sufficiently generous map.'],
  ['eu_president', 'Twenty-seven opinions, one serious scarf.'],
  ['nielsen', 'Not for sale. It is printed on the mugs.'],
  ['frederiksen', 'Says no in two languages, and means it in both.'],
  ['carney', 'Counts icebreakers to fall asleep. Sleeps badly.'],
  ['store', 'Raises one eyebrow a year. This is the year.'],
  ['nato_chief', 'Thirty-two allies, one phone, no silent mode.'],
  ['indigenous_elder', 'Was here first. Still waiting to speak.'],
  ['stubb', 'Jogged here. Has already run back for the sauna.'],
  ['burnham', 'Came by train. Expects to arrive in spring.'],
  ['macron', 'Calls everyone. Sometimes they pick up.'],
  ['merz', 'Has brought a budget, and a man to guard it.'],
  ['modi', 'Hugs first, negotiates afterwards.'],
  ['erdogan', 'Mediates between all sides, his own included.'],
  ['lukashenko', 'Landlocked, with firm views on the sea.'],
  ['kim', 'Has no Arctic coast. Has sent a missile to look.'],
];
