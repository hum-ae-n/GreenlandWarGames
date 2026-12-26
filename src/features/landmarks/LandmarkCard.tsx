import { useEffect, useRef } from 'react';
import type { Dispatch, GameSession } from '../../game/session';
import { ZONE_ACTION_NAMES } from '../../game/zoneActions';
import { Icon } from '../../ui/Icon';
import { Emblem } from '../acts/Emblem';
import { Price, Sign } from '../feedback/Signs';
import { OrderIcon } from '../zone/OrderIcon';
import { landmarkHolders, landmarkOffer } from './offer';
import { Picture } from './Picture';
import './LandmarkCard.css';

export interface LandmarkCardProps {
  session: GameSession;
  dispatch: Dispatch;
  onShowZone(zoneId: string): void;
  /** Somebody has asked for this card: it comes into view and takes the keyboard. */
  wanted: boolean;
  onFound(): void;
}

/** The next landmark the player could build: what it is, what it costs, what it is worth, and where it would stand. */
export const LandmarkCard: React.FC<LandmarkCardProps> = ({ session, dispatch, onShowZone, wanted, onFound }) => {
  const { game } = session;
  const card = useRef<HTMLElement>(null);
  const offer = landmarkOffer(session);
  const found = useRef(onFound);
  found.current = onFound;
  const there = offer !== null;
  useEffect(() => {
    if (!wanted || !there) return;
    card.current?.scrollIntoView({ block: 'center' });
    card.current?.focus({ preventScroll: true });
    found.current();
  }, [wanted, there]);
  if (!offer) return null;

  const { next, points, cost, zoneId, command, problem } = offer;
  const holders = landmarkHolders(session);
  const zone = zoneId && game.zones[zoneId].name;
  return (
    <section ref={card} className={`lm${problem ? ' is-idle' : ''}`} aria-label="Landmark" tabIndex={-1}>
      <span className="lm__frame"><Picture id={next.id} owner={game.playerFaction} winter={game.season === 'winter'} scale={problem ? 1 : 2} /></span>
      <div className="lm__copy">
        <h3>{next.name}</h3>
        {problem ? <p className="lm__why">{problem}</p> : <p className="lm__line">{next.line}</p>}
        <p className="lm__signs">
          <Sign value={`+${points}`} what="points" good />
          <Price cost={cost} />
          {holders.length > 0 && (
            <span className="lm__holders" role="img" aria-label={`Standing: ${holders.map(h => `${game.factions[h.faction].shortName} ${h.count}`).join(', ')}`}>
              {holders.map(({ faction, count }) => <span key={faction}><Emblem faction={faction} size={16} />{count}</span>)}
            </span>
          )}
        </p>
      </div>
      {!problem && command && (
        <div className="lm__do">
          <button type="button" className="lm__build" onClick={() => dispatch(command)} aria-description={`${next.name}, ${zone}`}>
            <OrderIcon name="landmark" size={18} />{ZONE_ACTION_NAMES.landmark}
          </button>
          <button type="button" className="lm__where" onClick={() => onShowZone(zoneId!)} aria-label={`Show ${zone} on the map`}>
            <Icon name="locate" size={18} />{zone}
          </button>
        </div>
      )}
    </section>
  );
};
