import { useEffect, useId, useRef, useState } from 'react';
import type { CSSProperties, MouseEvent, ReactNode } from 'react';
import { PACT, pactParts } from '../../game/acts';
import type { GameSession } from '../../game/session';
import type { FactionId } from '../../types/game';
import { factionColor } from '../../ui/factionVisuals';
import { Icon } from '../../ui/Icon';
import type { IconName } from '../../ui/Icon';
import { useFocusTrap } from '../../ui/useFocusTrap';
import { FlowBar } from '../../app/FlowBar';
import { ActPicture } from './ActPicture';
import { Emblem } from './Emblem';
import { useDismiss } from './useDismiss';
import './acts.css';

export interface PactCardProps {
  session: GameSession;
  /** Called once, when the player goes on. */
  onDone: () => void;
}

/** Who stands together against whom, and the one number that matters. Why, and how it ends, is behind "More". Waits until it has been read. */
export const PactCard: React.FC<PactCardProps> = ({ session, onDone }) => {
  const { game } = session;
  const root = useFocusTrap();
  const id = useId();
  const over = useRef(false);
  const [more, setMore] = useState(false);
  const parts = pactParts(game);
  const finish = (): void => {
    if (over.current) return;
    over.current = true;
    onDone();
  };
  useDismiss(finish);

  // Nothing to show: the pact is gone already. Never leave the player in front of an empty screen.
  const gone = !parts;
  const latest = useRef(finish);
  latest.current = finish;
  useEffect(() => { if (gone) latest.current(); }, [gone]);

  const { pact } = game;
  if (!parts || !pact) return null;
  const them = pact.against === game.playerFaction ? 'you' : game.factions[pact.against].shortName;
  const member = (faction: FactionId, i: number): ReactNode => (
    <li key={faction} style={{ '--power': factionColor(faction), '--i': i } as CSSProperties}>
      <Emblem faction={faction} size={72} />
      <b>{game.factions[faction].shortName}</b>
      <i className="act-line" aria-hidden="true" />
    </li>
  );
  const facts: [IconName, string, string][] = [['crown', 'Why', parts.cause], ['swords', 'What it does', parts.effect], ['dove', 'How it ends', parts.end]];
  const press = (run: () => void) => (event: MouseEvent): void => { event.stopPropagation(); run(); };

  return (
    <div
      ref={root} className="act-pact" role="dialog" aria-modal="true" tabIndex={-1}
      aria-labelledby={`${id}-title`} aria-describedby={`${id}-text`} onClick={event => event.detail < 2 && finish()}
    >
      <ActPicture act={3} still />
      <div className="act-pact__body">
        <h2 id={`${id}-title`}>A pact against {them}</h2>
        <div className="act-sides">
          <ul aria-label="Members">{pact.members.map(member)}</ul>
          <div className="act-target" style={{ '--power': factionColor(pact.against) } as CSSProperties}>
            <Emblem faction={pact.against} size={104} />
          </div>
        </div>
        <p id={`${id}-text`} className="act-gist"><Icon name="swords" size={24} /><span><b>+{PACT.bonus}</b> support in every campaign against {them}</span></p>
        {more && (
          <dl className="act-facts">
            {facts.map(([icon, name, text]) => <div key={name}><Icon name={icon} size={24} /><dt>{name}</dt><dd>{text}</dd></div>)}
          </dl>
        )}
        <div className="act-buttons">
          {!more && <button type="button" className="act-go" data-keeps onClick={press(() => setMore(true))}>More</button>}
        </div>
      </div>
      <FlowBar className="flow--over" onGo={finish} />
    </div>
  );
};
