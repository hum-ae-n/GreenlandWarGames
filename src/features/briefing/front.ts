// What stands in view first when a turn is over: one warning and one voice, inside a budget of words. The rest waits behind "More".
// Pure: everything it chooses from goes in.
import { punch, wordsIn } from '../feedback/punch';
import type { Hook } from './hook';

/** Words in view before the player has to do anything. `early` are the first three turns of a match. */
export const WORDS = { earlyTurns: 3, early: 30, later: 45 } as const;
/** On every page of a turn: the season, "Turn 3 of 20", the stamp, the place, four names, More and Continue. */
export const FRAME_WORDS = 11;
/** The slip has the season, the place and "More". */
export const SLIP_WORDS = 4;
/** A warning that is longer has a short version for the front. */
const TITLE_WORDS = 8;
/** A leader is never longer than this in one breath. */
export const SPEECH_WORDS = 15;

export const roomOn = (turn: number, frame = FRAME_WORDS): number => (turn <= WORDS.earlyTurns ? WORDS.early : WORDS.later) - frame;

export type VoiceKind = 'news' | 'odds' | 'gag' | 'leader';

/** Somebody with something to say about this turn. */
export interface Speaker {
  kind: VoiceKind;
  text: string;
  /** What stands beside the words: the name of a newspaper, "Meanwhile". */
  caption: string;
  /** Has to be heard before the others, such as a warning that the match is being lost. */
  first?: boolean;
}

export interface Voice extends Speaker {
  /** What of it waits behind "More". */
  rest: string;
}

export interface Front {
  /** One line about what comes next, with its zone. Null when there is no room for one that can wait. */
  warning: string | null;
  voice: Voice | null;
}

/** The newsroom, the bookmaker and the running jokes take turns. */
const STAGE: readonly VoiceKind[] = ['news', 'odds', 'gag'];

const inOrder = (turn: number, speakers: readonly Speaker[]): Speaker[] => {
  const place = ({ kind, first }: Speaker): number =>
    (first ? -2 : kind === 'leader' ? -1 : (STAGE.indexOf(kind) - (turn % STAGE.length) + STAGE.length) % STAGE.length);
  return [...speakers].sort((a, b) => place(a) - place(b));
};

/** `question` waits behind the page and is always named. `room` is what is left beside the frame. */
export const frontOf = (turn: number, hook: Hook, question: string | undefined, speakers: readonly Speaker[], room: number): Front => {
  const all = room - (question ? wordsIn(`Next: ${question}`) : 0);
  // The long version often has the joke in it, so it stands in front wherever it is no essay.
  const line = wordsIn(hook.title) <= TITLE_WORDS ? hook.title : hook.short ?? hook.title;
  // A headline about the question would only say its name twice.
  const order = inOrder(turn, speakers.filter(({ text }) => !question || !text.toLowerCase().includes(question.toLowerCase())));
  const whole = (left: number): boolean => order.some(({ text, caption }) => wordsIn(`${caption} ${text}`) <= left);
  // Good news can wait behind "More" when it would cost a joke its ending.
  const calm = hook.tone === 'good' && (wordsIn(line) > all || (!whole(all - wordsIn(line)) && whole(all)));
  const warning = calm ? null : line;
  const left = all - (warning ? wordsIn(warning) : 0);
  const fits = (text: string, caption: string): boolean => wordsIn(`${caption} ${text}`) <= left;
  // Somebody whose whole joke fits goes before one who would have to stop in the middle.
  for (const speaker of order) {
    const said = speaker.kind === 'leader' ? punch(speaker.text, Math.min(SPEECH_WORDS, left)) : { front: speaker.text, rest: '' };
    if (fits(said.front, speaker.caption)) return { warning, voice: { ...speaker, text: said.front, rest: said.rest } };
  }
  for (const speaker of order) {
    const said = punch(speaker.text, left - wordsIn(speaker.caption));
    if (fits(said.front, speaker.caption)) return { warning, voice: { ...speaker, text: said.front, rest: said.rest } };
  }
  return { warning, voice: null };
};
