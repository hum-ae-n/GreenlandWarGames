import { useEffect, useId, useRef } from 'react';
import { pactParts } from '../../game/acts';
import type { GameSession } from '../../game/session';
import type { FactionId } from '../../types/game';
import { factionColor } from '../../ui/factionVisuals';
import { Icon } from '../../ui/Icon';
import type { IconName } from '../../ui/Icon';
import { useFocusTrap } from '../../ui/useFocusTrap';
import { ActPicture } from './ActPicture';
import { Emblem } from './Emblem';
import { useDismiss } from './useDismiss';
import './acts.css';

export interface PactCardProps {
  session: GameSession;
  /** Called once, when the player goes on. */
  onDone: () => void;
}

/** Who stands together against whom, why, what it does and how it ends. Waits until it has been read. */
export const PactCard: React.FC<PactCardProps> = ({ session, onDone }) => {
  const { game } = session;
  const root = useFocusTrap();
  const id = useId();
  const over = useRef(false);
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
  const you = pact.against === game.playerFaction;
  const member = (faction: FactionId, i: number): React.ReactNode => (
    <li key={faction} style={{ '--power': factionColor(faction), '--i': i } as React.CSSProperties}>
      <Emblem faction={faction} size={72} />
      <b>{game.factions[faction].shortName}</b>
      <i className="act-line" aria-hidden="true" />
    </li>
  );
  const facts: [IconName, string, string][] = [
    ['crown', 'Why', parts.cause], ['swords', 'What it does', parts.effect], ['dove', 'How it ends', parts.end],
  ];

  return (
    <div
      ref={root} className="act-pact" role="dialog" aria-modal="true" tabIndex={-1}
      aria-labelledby={`${id}-title`} aria-describedby={`${id}-text`} onClick={event => event.detail < 2 && finish()}
    >
      <ActPicture act={3} still />
      <div className="act-pact__body">
        <h2 id={`${id}-title`}>{you ? 'A pact against you' : `A pact against ${game.factions[pact.against].shortName}`}</h2>
        <div className="act-sides">
          <ul aria-label="Members">{pact.members.map(member)}</ul>
          <div className="act-target" style={{ '--power': factionColor(pact.against) } as React.CSSProperties}>
            <Emblem faction={pact.against} size={104} />
            <b>{game.factions[pact.against].shortName}</b>
          </div>
        </div>
        <dl id={`${id}-text`} className="act-facts">
          {facts.map(([icon, name, text], i) => (
            <div key={name} style={{ '--i': i } as React.CSSProperties}>
              <Icon name={icon} size={24} />
              <dt>{name}</dt>
              <dd>{text}</dd>
            </div>
          ))}
        </dl>
        <button type="button" className="act-go" onClick={event => { event.stopPropagation(); finish(); }}>Go on</button>
      </div>
    </div>
  );
};
