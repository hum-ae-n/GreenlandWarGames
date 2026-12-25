import { useEffect, useMemo, useState } from 'react';
import { ADVISORS, adviceFor } from '../app/advisorTips';
import type { GameSession } from '../game/session';
import { useMediaQuery } from '../ui/useMediaQuery';
import { Icon } from '../ui/Icon';
import { LEADER_NAMES, PixelPortrait } from './PixelArt';
import './Advisor.css';

interface AdvisorProps {
  session: GameSession;
  selectedZone: string | null;
  startOpen: boolean;
  onShowZone: (zoneId: string) => void;
}

/** Counsel on what matters most right now. Sits in the page, so it never covers the map. */
export const Advisor: React.FC<AdvisorProps> = ({ session, selectedZone, startOpen, onShowZone }) => {
  const { game } = session;
  const [chosen, setOpen] = useState<boolean | null>(null);
  // The goals and the standings above come first where there is not enough height for everything.
  const roomy = useMediaQuery('(min-height: 860px)');
  const open = chosen ?? (startOpen && roomy);
  const [index, setIndex] = useState(0);
  const tips = useMemo(() => adviceFor(session, selectedZone), [session, selectedZone]);
  const { leader, title } = ADVISORS[game.playerFaction];

  // Fresh news puts the most important advice first again.
  useEffect(() => setIndex(0), [game.turn, selectedZone]);

  const at = index % tips.length;
  const tip = tips[at];
  const { zoneId } = tip;

  return (
    <section className={`advisor advisor--${tip.tone}`} aria-label="Advisor">
      <button className="advisor__head" onClick={() => setOpen(!open)} aria-expanded={open}>
        <PixelPortrait leader={leader} size={36} />
        <span>
          <strong>{LEADER_NAMES[leader]}</strong>
          <small>{open ? title : tip.message}</small>
        </span>
        <Icon name={open ? 'chevronDown' : 'chevronUp'} />
      </button>
      {open && (
        <div className="advisor__body">
          <div className="advisor__tip" key={tip.id}>
            <p>{tip.message}</p>
            <p className="advisor__next">{tip.next}</p>
          </div>
          <div className="advisor__foot">
            {zoneId && (
              <button className="advisor__show" onClick={() => onShowZone(zoneId)}>
                <Icon name="locate" size={16} />
                Show
              </button>
            )}
            {tips.length > 1 && (
              <div className="advisor__nav">
                <button onClick={() => setIndex((at + tips.length - 1) % tips.length)} aria-label="Previous advice">
                  <Icon name="chevronLeft" />
                </button>
                <span>{at + 1} of {tips.length}</span>
                <button onClick={() => setIndex((at + 1) % tips.length)} aria-label="Next advice">
                  <Icon name="chevronRight" />
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
};

export default Advisor;
