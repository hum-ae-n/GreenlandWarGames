import type { CSSProperties, FC } from 'react';
import { AMBITIONS, ambitionOf, ambitionProgress, ambitionSteps } from '../../game/ambitions';
import type { AmbitionId } from '../../game/ambitions';
import type { GameSession } from '../../game/session';
import { MAJOR_POWERS } from '../../game/victory';
import type { FactionId } from '../../types/game';
import { factionColor } from '../../ui/factionVisuals';
import { Icon } from '../../ui/Icon';
import type { IconName } from '../../ui/Icon';
import './ambitions.css';

export const AMBITION_ICONS: Record<AmbitionId, IconName> = {
  hegemonic: 'world', economic: 'economy', diplomatic: 'influence', military: 'military', scientific: 'tech', nobel_peace: 'dove',
};

/** What one power has declared: the goal, how far it is, and its three steps. */
export const PowerAmbition: FC<{ session: GameSession; faction: FactionId; named?: boolean }> = ({ session, faction, named = true }) => {
  const { game } = session;
  const said = ambitionOf(game, faction);
  const goal = ambitionProgress(session, faction);
  const me = faction === game.playerFaction;
  const name = me ? 'You' : game.factions[faction].shortName;
  return (
    <div className={`amb-row${goal?.met ? ' is-running' : ''}`} style={{ '--power': factionColor(faction) } as CSSProperties}>
      {named && <b className="amb-row__who">{name}</b>}
      {said && goal ? (
        <div className="amb-row__what">
          <strong><Icon name={AMBITION_ICONS[said.id]} size={16} />{goal.name}</strong>
          <span className="amb-row__detail">
            {goal.detail}.{' '}
            {goal.held > 0 ? `The clock stands at ${goal.held} of ${goal.needed}.` : goal.reachable ? `Possible by turn ${goal.bestTurn}.` : 'No longer possible, and still on the posters.'}
          </span>
          <ol className="amb-steps" aria-label="Steps">
            {ambitionSteps(session, faction).map(step => (
              <li key={step.pays + step.text} className={step.done ? 'is-done' : undefined}>
                <Icon name={step.done ? 'check' : 'flag'} size={13} />{step.text}<small>{step.done ? `paid ${step.pays}` : step.pays}</small>
              </li>
            ))}
          </ol>
        </div>
      ) : (
        <span className="amb-row__detail">{me ? 'You have not said what you want to win by. The press has started guessing.'
          : game.turn < AMBITIONS.fromTurn ? `Has not said what it wants to win by. It will, from the end of turn ${AMBITIONS.fromTurn}.` : 'Has not said yet. Its spokesman has asked for the question in writing.'}</span>
      )}
    </div>
  );
};

/** The declared ambitions of all four great powers, the player first. */
export const Ambitions: FC<{ session: GameSession }> = ({ session }) => {
  const me = session.game.playerFaction;
  return (
    <div className="amb-list">
      {[me, ...MAJOR_POWERS.filter(f => f !== me)].map(faction => <PowerAmbition key={faction} session={session} faction={faction} />)}
    </div>
  );
};
