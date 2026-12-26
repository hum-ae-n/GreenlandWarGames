import { updateSettings } from '../features/settings/settingsStore';
import { apOf } from '../game/rules';
import type { GameSession } from '../game/session';
import { regretOf } from '../game/unspent';
import { showZone } from './hud';
import { closePanel, dispatch, quit } from './store';
import './prompts.css';

/** Asked when a turn is ended and something that could still be had today would be missed: one sentence on what it is. */
export const EndTurnPrompt: React.FC<{ session: GameSession }> = ({ session: { game } }) => {
  const left = apOf(game, game.playerFaction);
  const regret = regretOf(game);

  const never = (): void => {
    updateSettings({ confirmEndTurn: false });
    dispatch({ type: 'end_turn' });
  };
  const look = (zoneId: string): void => {
    closePanel();
    showZone(zoneId);
  };

  return (
    <div className="prompt">
      <h2>{regret?.text ?? 'End turn anyway?'}</h2>
      <p>{left} {left === 1 ? 'action' : 'actions'} left. Unused ones are gone tomorrow.</p>
      <div className="prompt__actions">
        <button type="button" className="ui-btn" onClick={() => (regret?.zoneId ? look(regret.zoneId) : closePanel())}>Keep playing</button>
        <button type="button" className="ui-btn ui-btn--primary" onClick={() => dispatch({ type: 'end_turn' })}>End turn</button>
      </div>
      <button type="button" className="prompt__never" onClick={never}>End turn and never ask again</button>
    </div>
  );
};

export const LeavePrompt: React.FC = () => (
  <div className="prompt">
    <h2>Leave this match?</h2>
    <p>It is saved. The Arctic will wait, or melt.</p>
    <div className="prompt__actions">
      <button className="ui-btn" onClick={closePanel}>Keep playing</button>
      <button className="ui-btn ui-btn--primary" onClick={quit}>Leave match</button>
    </div>
  </div>
);
