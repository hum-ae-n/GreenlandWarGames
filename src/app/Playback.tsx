import { useEffect } from 'react';
import type { GameState } from '../types/game';
import { RULES } from '../game/rules';
import { Icon } from '../ui/Icon';
import type { Presentation } from './store';
import './Playback.css';

const SKIP_KEYS = [' ', 'Enter', 'Escape'];

/** The film frame around the map while a battle or the rivals' turn plays. A click anywhere or Space skips. */
export const Playback: React.FC<{ game: GameState; what: Presentation; onSkip: () => void }> = ({ game, what, onSkip }) => {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (!SKIP_KEYS.includes(event.key)) return;
      event.preventDefault();
      onSkip();
    };
    // Capture: the End turn button may still have focus and must not see this key.
    document.addEventListener('keydown', onKeyDown, true);
    return () => document.removeEventListener('keydown', onKeyDown, true);
  }, [onSkip]);

  return (
    <div className="playback" onClick={onSkip}>
      <div className="playback__bar playback__bar--top">
        <strong>{game.season === 'summer' ? 'Summer' : 'Winter'} {game.year}</strong>
        <span>Turn {game.turn} of {RULES.maxTurns}</span>
      </div>
      <div className="playback__bar playback__bar--bottom">
        <span>{what === 'order' ? 'Your forces engage' : 'The Arctic is moving'}</span>
        <button className="ui-btn" onClick={onSkip}>
          <Icon name="skip" size={16} />
          Skip
        </button>
      </div>
    </div>
  );
};
