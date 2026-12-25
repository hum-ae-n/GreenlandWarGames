// An ultimatum as the newsrooms tell it. The rules have no event of their own for it: the threat that begins it, the answer the player gives
// and the retreat are ordinary events, and this file knows them by what they say. The words of the engine are in game/ultimatum.ts.
import type { GameEvt } from '../../game/events';

export type UltimatumStep = 'ultimatum' | 'ultimatum_paid' | 'ultimatum_refused' | 'ultimatum_caught' | 'ultimatum_bluff';

/** "Ultimatum from Russia over Fram Strait: refuse" */
const ANSWER = /^Ultimatum from (.+) over (.+?)(?:: (.+))?$/;

/** Who sent the ultimatum that an answer is about. */
export const senderOf = (title: string): string | undefined => ANSWER.exec(title)?.[1];

/** True for the player's answer. What it brought is told by the retreat or by the battle, except for a plain no. */
export const isAnswer = (evt: GameEvt): evt is GameEvt<'opportunity'> => evt.kind === 'opportunity' && evt.data.status === 'taken' && ANSWER.test(evt.title);

/** Which part of an ultimatum this event is, or null for everything else, plain threats of older matches included. */
export const ultimatumStep = (evt: GameEvt): UltimatumStep | null => {
  if (evt.kind === 'threat') return /call the bluff/i.test(evt.text) ? 'ultimatum' : null;
  if (isAnswer(evt)) return evt.title.endsWith(': refuse') ? 'ultimatum_refused' : null;
  if (evt.kind !== 'world' || evt.data.eventId !== 'attack_called_off') return null;
  if (/^Its demand has been met/.test(evt.text)) return 'ultimatum_paid';
  if (/^It was a bluff, and now everybody knows/.test(evt.text)) return 'ultimatum_caught';
  return /^(?:It was a show of strength|It was a bluff|The deadline passes)/.test(evt.text) ? 'ultimatum_bluff' : null;
};
