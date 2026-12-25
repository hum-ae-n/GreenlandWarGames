import { scenarioInfo } from '../../data/scenarios';
import { scenarioOrders } from '../../game/scenarios';
import type { ScenarioOrder } from '../../game/scenarios';
import type { GameSession } from '../../game/session';
import { Icon } from '../../ui/Icon';
import type { IconName } from '../../ui/Icon';
import './ScenarioCard.css';

const STATES: Record<ScenarioOrder['state'], { icon: IconName; word: string }> = {
  open: { icon: 'clock', word: 'Open' },
  done: { icon: 'check', word: 'Done' },
  lost: { icon: 'close', word: 'Lost' },
};

/** How much of the way is done, 0 to 1. */
const shareOf = ({ have, need, atMost, place, state }: ScenarioOrder): number => {
  if (state === 'done') return 1;
  if (place) return (5 - have) / 4;
  if (atMost) return have <= need ? 1 : need / have;
  return Math.min(1, have / need);
};

/** Would count if the match ended now. */
const onCourse = ({ have, need, atMost, place, state }: ScenarioOrder): boolean =>
  state === 'open' && (atMost || place ? have <= need : have >= need);

export const ScenarioCard: React.FC<{ session: GameSession }> = ({ session }) => {
  const info = scenarioInfo(session.game.scenario);
  if (!info) return null;
  const orders = scenarioOrders(session);
  const good = orders.filter(o => o.state === 'done' || onCourse(o)).length;

  return (
    <section className="scn" aria-labelledby="scn-title">
      <header className="scn__head">
        <span className="scn__stamp" aria-hidden="true">Orders from above</span>
        <h3 id="scn-title">{info.name}</h3>
      </header>
      <ol className="scn__orders">
        {orders.map(order => {
          const { icon, word } = STATES[order.state];
          const safe = onCourse(order);
          return (
            <li key={order.text} className={`is-${order.state}${safe ? ' is-safe' : ''}`}>
              <i className="scn__mark" title={word}><Icon name={icon} size={16} /></i>
              <span className="scn__text">
                <span>{order.text}</span>
                <small><b>{word}.</b> {order.now}{safe ? ', and good enough if it stays so' : ''}</small>
                <i className="scn__bar" aria-hidden="true"><i style={{ transform: `scaleX(${shareOf(order)})` }} /></i>
              </span>
            </li>
          );
        })}
      </ol>
      <p className="scn__sum">
        {good === 3 ? 'Three stars, if nobody touches anything.' : `Worth ${good} ${good === 1 ? 'star' : 'stars'} if the match ended now.`} Who wins it is another matter.
      </p>
      <details className="scn__brief">
        <summary>The brief again</summary>
        <p>{info.brief}</p>
      </details>
    </section>
  );
};
