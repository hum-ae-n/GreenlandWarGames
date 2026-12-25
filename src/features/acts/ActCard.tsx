import { useCallback, useEffect, useId, useRef } from 'react';
import { ACTS, actOf } from '../../game/acts';
import type { GameSession } from '../../game/session';
import { Icon } from '../../ui/Icon';
import type { IconName } from '../../ui/Icon';
import { useFocusTrap } from '../../ui/useFocusTrap';
import { ActPicture } from './ActPicture';
import { useDismiss } from './useDismiss';
import './acts.css';

export interface ActCardProps {
  session: GameSession;
  /** Called once: when the time is up, or when the player wants to go on. */
  onDone: () => void;
}

/** How long the title card stays. */
export const ACT_MS = 3800;

const RULE_ICONS: Record<1 | 2 | 3, IconName> = { 1: 'flag', 2: 'project', 3: 'contest' };

/** The title card of the act that the match is in now. */
export const ActCard: React.FC<ActCardProps> = ({ session, onDone }) => {
  const act = ACTS[actOf(session.game.turn)];
  const root = useFocusTrap();
  const id = useId();
  const over = useRef(false);
  const latest = useRef(onDone);
  latest.current = onDone;
  const finish = useCallback((): void => {
    if (over.current) return;
    over.current = true;
    latest.current();
  }, []);
  useDismiss(finish);
  useEffect(() => {
    const timer = window.setTimeout(finish, ACT_MS);
    return () => window.clearTimeout(timer);
  }, [finish]);

  return (
    <div
      ref={root} className={`act-card act-card--${act.number}`} role="dialog" aria-modal="true" tabIndex={-1}
      aria-labelledby={`${id}-title`} aria-describedby={`${id}-text`}
      style={{ '--act-ms': `${ACT_MS}ms` } as React.CSSProperties}
      // The second half of a double click on End turn is not a wish to go on.
      onClick={event => event.detail < 2 && finish()}
    >
      <ActPicture act={act.number} />
      <div className="act-shade" aria-hidden="true" />
      <div className="act-words">
        <h2 id={`${id}-title`} className="act-heading">
          <span className="act-label">{act.label}</span>
          <span className="act-title">{act.title}</span>
        </h2>
        <div id={`${id}-text`} className="act-text">
          <p className="act-mood">{act.mood}</p>
          <p className="act-rule">
            <Icon name={RULE_ICONS[act.number]} size={26} />
            <span><strong>{act.ruleName}</strong> {act.rule}</span>
          </p>
        </div>
      </div>
      <button type="button" className="act-go" onClick={event => { event.stopPropagation(); finish(); }}>
        Go on<span className="act-time" aria-hidden="true" />
      </button>
    </div>
  );
};
