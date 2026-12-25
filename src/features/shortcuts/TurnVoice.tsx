import { useEffect, useRef, useState } from 'react';
import { finishLinesOf } from '../../game/finishLine';
import type { GameSession } from '../../game/session';
import { heldZones, turnWords } from './turnWords';
import './shortcuts.css';

interface TurnVoiceProps {
  session: GameSession;
  /** True while the turn is still being shown. The words wait, or they would tell the film's news before it does. */
  hold?: boolean;
}

/** A clock that is running, the player's own last: whoever hears it needs to know before anything else. */
const countdownIn = (session: GameSession): string | undefined => {
  const running = finishLinesOf(session).filter(line => line.running);
  return (running.find(line => !line.mine) ?? running[0])?.title;
};

/** Says once after each turn what it brought, for screen readers. A match that was just started or loaded says nothing. */
export const TurnVoice: React.FC<TurnVoiceProps> = ({ session, hold = false }) => {
  const { game } = session;
  const [words, setWords] = useState('');
  /** The turn last spoken about, and the zones the player held then. */
  const told = useRef({ turn: game.turn, held: heldZones(game) });

  useEffect(() => {
    if (hold || game.turn === told.current.turn) return;
    // An older turn means that another match took this one's place.
    if (game.turn > told.current.turn && !game.outcome) setWords(turnWords(told.current.held, game, countdownIn(session)));
    told.current = { turn: game.turn, held: heldZones(game) };
  }, [session, game, hold]);

  return <p className="turn-voice" role="status" aria-live="polite" aria-atomic="true">{words}</p>;
};
