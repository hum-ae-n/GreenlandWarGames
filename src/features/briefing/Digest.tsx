import type { CSSProperties } from 'react';
import type { GameEvt } from '../../game/events';
import type { GameSession } from '../../game/session';
import { Icon } from '../../ui/Icon';
import { factionColor } from '../../ui/factionVisuals';
import { forwardHook } from './hook';
import { isShots } from './quiet';
import { ORDINALS, changesFor, placesOf } from './summary';
import { reasonsFor } from './why';
import './Digest.css';

const signed = (n: number): string => (n > 0 ? `+${n}` : n < 0 ? `${n}` : '±0');

/**
 * A finished turn in two lines, at the head of the question it ends with: the place and the points, and the one thing that moved
 * them most, or the shots that were fired. The slip over the map has the rest, once the question is answered.
 */
export const Digest: React.FC<{ session: GameSession; events: GameEvt[] }> = ({ session, events }) => {
  const { game } = session;
  const me = game.playerFaction;
  const points = changesFor(session).find(change => change.key === 'points')!;
  const row = placesOf(session).find(place => place.faction === me);
  const change = points.from === null ? null : points.to - points.from;
  const shots = events.find(evt => isShots(evt, me));
  const hook = forwardHook(session);
  const [cause] = reasonsFor(session, hook.kind).filter(({ rival, id }) => !rival && id !== 'stall');
  const danger = hook.tone === 'bad' ? hook.short ?? hook.title : null;
  return (
    <section className="digest" aria-label="The turn in short" style={{ '--you': factionColor(me) } as CSSProperties}>
      <p>
        {row && <strong>{ORDINALS[row.rank - 1]}</strong>}
        <span><Icon name="trophy" size={15} /><b>{points.to}</b>{change !== null && <em className={change > 0 ? 'is-up' : change < 0 ? 'is-down' : ''}>{signed(change)}</em>}</span>
        {(shots || cause) && <span className="digest__why">{shots?.title ?? cause.text}</span>}
      </p>
      {danger && <p className="digest__danger"><Icon name={hook.icon} size={15} />{danger}</p>}
    </section>
  );
};
