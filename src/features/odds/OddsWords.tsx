import { useMemo } from 'react';
import type { GameSession } from '../../game/session';
import { Icon } from '../../ui/Icon';
import { More } from '../feedback/More';
import { FIRM } from './firm';
import { remarkFor } from './bookmaker';
import { inPlain, moveText, oddsView } from './view';
import { warningFor } from './warning';
import './line.css';

export interface OddsLineProps {
  session: GameSession;
  /** On the slip: the remark stands under the odds, and a warning is a paragraph. */
  narrow?: boolean;
  /** No room for the remark. The odds and a warning always stay. */
  brief?: boolean;
  /** Opens the zone where the way back begins. Without it the zone is only named. */
  onShowZone?(zoneId: string): void;
}

/** The player's odds after the last turn, which way they went, and what the bookmaker has to say about it. Once or twice in a match: a warning. */
export const OddsWords: React.FC<OddsLineProps> = ({ session, narrow = false, brief = false, onShowZone }) => {
  const view = useMemo(() => {
    const odds = oddsView(session);
    const warning = odds && warningFor(session);
    return odds && { ...odds, warning, remark: warning || brief ? null : remarkFor(session) };
  }, [session, brief]);
  if (!view) return null;
  const { mine, move, warning, remark } = view;
  return (
    <div className={`odds-line is-${move}${narrow ? ' odds-line--narrow' : ''}${warning ? ' is-warning' : ''}`}>
      <p className="odds-line__price">
        <span>Your odds</span> <b>{mine.text}</b>
        <em>{(move === 'shorter' || move === 'longer') && <Icon name={move === 'shorter' ? 'chevronUp' : 'chevronDown'} size={16} />}{moveText(view)}</em>
      </p>
      {warning && (
        <div className="odds-line__warning" role="status">
          <p><strong>{warning.title}</strong> {warning.text}</p>
          {warning.zoneId && onShowZone && (
            <button type="button" onClick={() => onShowZone(warning.zoneId!)} aria-label="Show it on the map"><Icon name="locate" size={18} /></button>
          )}
        </div>
      )}
      {remark && <p className="odds-line__remark">{remark} <cite>{FIRM.name}</cite></p>}
      <More about="your odds" small className="odds-line__more"><p>{inPlain(mine)} {FIRM.about}</p></More>
    </div>
  );
};
