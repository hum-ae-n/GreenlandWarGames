import { useEffect, useId, useMemo, useState } from 'react';
import { ADVISORS, adviceFor, spokenTip } from '../app/advisorTips';
import { lateWords } from '../app/leaderLines';
import { MoreButton } from '../features/feedback/More';
import { punch } from '../features/feedback/punch';
import { useLate } from '../features/news/late';
import type { GameSession } from '../game/session';
import { Icon } from '../ui/Icon';
import { LEADER_NAMES, PixelPortrait } from './PixelArt';
import './Advisor.css';

interface AdvisorProps {
  session: GameSession;
  selectedZone: string | null;
  onShowZone: (zoneId: string) => void;
}

/** Words in one breath. */
const BREATH = 14;

/** Counsel on what matters most right now: one line, and what to do about it behind "More". Sits in the page, so it never covers the map. */
export const Advisor: React.FC<AdvisorProps> = ({ session, selectedZone, onShowZone }) => {
  const { game } = session;
  /** Opened by hand it stays for that turn. */
  const [openOn, setOpenOn] = useState(0);
  const open = openOn === game.turn;
  const id = useId();
  const [index, setIndex] = useState(0);
  // Told again, and better, once the late words have arrived.
  const words = useLate(lateWords);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const tips = useMemo(() => adviceFor(session, selectedZone), [session, selectedZone, words]);
  const { leader, title } = ADVISORS[game.playerFaction];

  // Fresh news puts the most important advice first again.
  useEffect(() => setIndex(0), [game.turn, selectedZone]);

  const at = index % tips.length;
  const tip = tips[at];
  const { zoneId } = tip;
  const { front, rest } = useMemo(() => punch(spokenTip(session, tip), BREATH), [session, tip]);

  return (
    <section className={`advisor advisor--${tip.tone}${open ? ' is-open is-by-hand' : ''}`} aria-label="Advisor">
      <div className="advisor__head">
        <PixelPortrait leader={leader} size={40} />
        <p className="advisor__short" key={tip.id}>{front}</p>
        <MoreButton about="this advice" open={open} onToggle={() => setOpenOn(open ? 0 : game.turn)} controls={id} small />
      </div>
      {open && (
        <div className="advisor__body" id={id}>
          <p className="advisor__who"><strong>{LEADER_NAMES[leader]}</strong> {title}</p>
          {rest && <p>{rest}</p>}
          {front !== tip.next && <p className="advisor__next">{tip.next}</p>}
          <div className="advisor__foot">
            {zoneId && (
              <button type="button" className="advisor__show" onClick={() => onShowZone(zoneId)} aria-label={`Show ${game.zones[zoneId].name} on the map`}>
                <Icon name="locate" size={16} />
                Show
              </button>
            )}
            {tips.length > 1 && (
              <div className="advisor__nav">
                <button type="button" onClick={() => setIndex((at + tips.length - 1) % tips.length)} aria-label="Previous advice">
                  <Icon name="chevronLeft" />
                </button>
                <span>{at + 1}/{tips.length}</span>
                <button type="button" onClick={() => setIndex((at + 1) % tips.length)} aria-label="Next advice">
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
