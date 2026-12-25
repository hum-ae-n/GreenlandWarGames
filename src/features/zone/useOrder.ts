import { useCallback, useState } from 'react';
import type { GameEvt } from '../../game/events';
import type { CommandResult, Dispatch, GameCommand } from '../../game/session';

export interface OrderNote {
  /** Changes with every order, so the note can replay its entrance. */
  key: number;
  tone: 'good' | 'bad';
  title: string;
  text: string;
  /** Lines of an intelligence report. */
  lines: string[];
}

const SIDE_EFFECTS: GameEvt['kind'][] = ['tension', 'achievement', 'goal'];

const isSetback = (evt: GameEvt): boolean =>
  (evt.kind === 'policy' && !evt.data.accepted) || (evt.kind === 'deal' && evt.data.status === 'refused');

export const noteFrom = (result: CommandResult, key: number): OrderNote => {
  if (!result.ok)
    return { key, tone: 'bad', title: 'Not possible', text: result.reason ?? 'That is not possible now.', lines: [] };
  const evt = result.events.find(e => e.scope === 'you' && !SIDE_EFFECTS.includes(e.kind)) ?? result.events[0];
  if (!evt) return { key, tone: 'good', title: 'Done', text: '', lines: [] };
  return {
    key, title: evt.title, text: evt.text,
    tone: isSetback(evt) ? 'bad' : 'good',
    lines: evt.kind === 'intel' ? evt.data.lines : [],
  };
};

/** Sends a command and keeps its answer, so a panel can show it where the player clicked. The answer goes with the turn: its numbers would be wrong on the next. */
export const useOrder = (dispatch: Dispatch, turn: number) => {
  const [answer, setAnswer] = useState<{ note: OrderNote; turn: number } | null>(null);
  const send = useCallback((command: GameCommand): CommandResult => {
    const result = dispatch(command);
    setAnswer(previous => ({ note: noteFrom(result, (previous?.note.key ?? 0) + 1), turn }));
    return result;
  }, [dispatch, turn]);
  const clear = useCallback(() => setAnswer(null), []);
  return { note: answer?.turn === turn ? answer.note : null, send, clear };
};
