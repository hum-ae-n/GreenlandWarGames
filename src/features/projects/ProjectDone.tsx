// The payoff: the stages the player paid light up one after another, then the finished work is unveiled.
import { useEffect, useState } from 'react';
import type { CSSProperties } from 'react';
import type { LeaderLine as Line } from '../../app/moments';
import { GRAND_PROJECTS } from '../../game/grandProjects';
import type { FactionId } from '../../types/game';
import { factionColor } from '../../ui/factionVisuals';
import { Icon } from '../../ui/Icon';
import { LeaderLine } from '../briefing/parts';
import { Burst } from '../juice';
import { iconOf } from './icons';
import './projects.css';

interface ProjectDoneProps {
  projectId: string;
  zoneName: string;
  faction: FactionId;
  /** What the rival who lost the race has to say. */
  leaderLine?: Line;
  onClose: () => void;
}

const FIRST_MS = 250;
const STEP_MS = 190;

export const ProjectDone: React.FC<ProjectDoneProps> = ({ projectId, zoneName, faction, leaderLine, onClose }) => {
  const info = GRAND_PROJECTS.find(p => p.id === projectId);
  const steps = info?.steps ?? [];
  const unveilMs = FIRST_MS + steps.length * STEP_MS;
  const [burst, setBurst] = useState(0);

  useEffect(() => {
    const timer = window.setTimeout(() => setBurst(1), unveilMs);
    return () => window.clearTimeout(timer);
  }, [unveilMs]);

  return (
    <article
      className="gp-finale"
      style={{ '--gp-lane': factionColor(faction), '--unveil': `${unveilMs}ms` } as CSSProperties}
      aria-labelledby="gp-finale-title"
    >
      <p className="gp-finale-kind">Grand project finished</p>
      <ol className="gp-finale-steps" aria-label="Stages paid">
        {steps.map((step, i) => <li key={step} style={{ '--at': `${FIRST_MS + i * STEP_MS}ms` } as CSSProperties}>{step}</li>)}
      </ol>
      <div className="gp-finale-emblem juice-host" aria-hidden="true">
        <Icon name={iconOf(projectId)} size={64} />
        <Burst run={burst} tone="gold" size="large" />
      </div>
      <div className="gp-finale-copy">
        <h2 id="gp-finale-title">{info?.name ?? 'Your project'}</h2>
        <p>{info?.text}</p>
        <p className="gp-finale-gain">
          <strong>{info?.points ?? 0} victory points</strong>
          <span>{info?.reward}</span>
        </p>
        <p className="gp-finale-place">It stands in {zoneName}. Whoever takes the zone takes the project, so keep it safe.</p>
        {leaderLine && <LeaderLine leaderId={leaderLine.leaderId} tone={leaderLine.tone} message={leaderLine.message} />}
      </div>
      <button type="button" className="ui-btn ui-btn--primary" onClick={onClose} autoFocus>Continue</button>
    </article>
  );
};
