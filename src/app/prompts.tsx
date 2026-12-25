import { useState } from 'react';
import { updateSettings } from '../features/settings/settingsStore';
import { apOf } from '../game/rules';
import type { GameSession } from '../game/session';
import { closePanel, dispatch, quit } from './store';
import './prompts.css';

/** Asked when a turn is ended with action points left. */
export const EndTurnPrompt: React.FC<{ session: GameSession }> = ({ session }) => {
  const [dontAsk, setDontAsk] = useState(false);
  const left = apOf(session.game, session.game.playerFaction);

  const endTurn = (): void => {
    if (dontAsk) updateSettings({ confirmEndTurn: false });
    dispatch({ type: 'end_turn' });
  };

  return (
    <div className="prompt">
      <h2>End the turn now?</h2>
      <p>
        You still have {left} action {left === 1 ? 'point' : 'points'}. Unspent points are lost when the turn ends.
      </p>
      <label className="prompt__check">
        <input type="checkbox" checked={dontAsk} onChange={e => setDontAsk(e.target.checked)} />
        Do not ask again
      </label>
      <div className="prompt__actions">
        <button className="ui-btn" onClick={closePanel}>Keep playing</button>
        <button className="ui-btn ui-btn--primary" onClick={endTurn}>End turn</button>
      </div>
    </div>
  );
};

export const LeavePrompt: React.FC = () => (
  <div className="prompt">
    <h2>Leave this match?</h2>
    <p>Your progress is saved. Choose Continue on the title screen to pick it up again.</p>
    <div className="prompt__actions">
      <button className="ui-btn" onClick={closePanel}>Keep playing</button>
      <button className="ui-btn ui-btn--primary" onClick={quit}>Leave match</button>
    </div>
  </div>
);
