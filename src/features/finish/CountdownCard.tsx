import { useCallback, useEffect, useId, useRef, useState } from 'react';
import type { CSSProperties, FC, MouseEvent } from 'react';
import { FlowBar } from '../../app/FlowBar';
import { playSound } from '../../audio/eventSounds';
import { finishLinesOf } from '../../game/finishLine';
import type { GameSession } from '../../game/session';
import { factionColor } from '../../ui/factionVisuals';
import { Icon } from '../../ui/Icon';
import { useFocusTrap } from '../../ui/useFocusTrap';
import { linesInView } from '../acts/cardWords';
import { Emblem } from '../acts/Emblem';
import { useDismiss } from '../acts/useDismiss';
import './countdown.css';

/**
 * The first clock of a rival in a match. Everything goes dark and quiet, and the leader strip of an old film runs:
 * a hand, a number, who wins, and what stops it. The rest is behind "More". It waits until it has been read.
 */
const CountdownCard: FC<{ session: GameSession; onDone: () => void }> = ({ session, onDone }) => {
  const line = finishLinesOf(session).find(l => !l.mine && l.running);
  const root = useFocusTrap();
  const id = useId();
  const over = useRef(false);
  const [more, setMore] = useState(false);
  const latest = useRef(onDone);
  latest.current = onDone;
  const finish = useCallback((): void => {
    if (over.current) return;
    over.current = true;
    latest.current();
  }, []);
  useDismiss(finish);
  const gone = !line;
  useEffect(() => {
    // The clock was stopped while the card was waiting: nobody should look at an empty screen.
    if (gone) finish();
    else playSound('countdown');
  }, [finish, gone]);
  if (!line) return null;

  const { faction, turnsLeft, title, text, help } = line;
  const [who, how] = title.split(': ');
  const inView = linesInView(help.map(h => h.label), title, String(turnsLeft));
  const press = (run: () => void) => (event: MouseEvent): void => { event.stopPropagation(); run(); };
  return (
    <div
      ref={root} className="cd" role="dialog" aria-modal="true" tabIndex={-1} aria-labelledby={`${id}-title`} aria-describedby={`${id}-text`}
      style={{ '--power': factionColor(faction) } as CSSProperties}
      // The second half of a double click on End turn is not a wish to go on.
      onClick={event => event.detail < 2 && finish()}
    >
      <div className="cd__leader" aria-hidden="true">
        <i className="cd__sweep" />
        <svg viewBox="0 0 200 200"><path d="M0 100H200M100 0V200" /><circle cx="100" cy="100" r="78" /><circle cx="100" cy="100" r="70" /></svg>
        <b>{turnsLeft}</b>
      </div>
      <div className="cd__words">
        <h2 id={`${id}-title`}><Emblem faction={faction} size={44} /><span>{who}<em>{how}</em></span></h2>
        <div id={`${id}-text`}>
          {more && <p>{text}</p>}
          <ul>
            {help.filter(h => more || inView.includes(h.label)).map(h => (
              <li key={h.label} className={h.ok ? undefined : 'is-shut'}>
                <Icon name={h.ok ? 'shield' : 'lock'} size={20} /><span><strong>{h.label}</strong>{more && h.price && <small>{h.price}</small>}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="cd__buttons">
          {!more && <button type="button" className="cd__go" data-keeps onClick={press(() => setMore(true))}>More</button>}
        </div>
      </div>
      <FlowBar className="flow--over" onGo={finish} />
    </div>
  );
};

export default CountdownCard;
