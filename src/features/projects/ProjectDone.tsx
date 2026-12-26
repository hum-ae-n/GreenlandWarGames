// The payoff: the stages the player paid light up one after another, then the finished work is unveiled.
import { useEffect, useState } from 'react';
import type { CSSProperties } from 'react';
import type { LeaderLine as Line } from '../../app/moments';
import { GRAND_PROJECTS } from '../../game/grandProjects';
import type { FactionId } from '../../types/game';
import { factionColor } from '../../ui/factionVisuals';
import { Icon } from '../../ui/Icon';
import { LeaderSays } from '../../components/LeaderDialog';
import { More } from '../feedback/More';
import { punch } from '../feedback/punch';
import { Sign } from '../feedback/Signs';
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
  const story = punch(info?.text ?? '', 15);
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
      <ol className="gp-finale-steps" aria-label="Stages paid">
        {steps.map((step, i) => <li key={step} aria-label={step} title={step} style={{ '--at': `${FIRST_MS + i * STEP_MS}ms` } as CSSProperties}><Icon name="check" size={16} /></li>)}
      </ol>
      <div className="gp-finale-emblem juice-host" aria-hidden="true">
        <Icon name={iconOf(projectId)} size={64} />
        <Burst run={burst} tone="gold" size="large" />
      </div>
      <div className="gp-finale-copy">
        <h2 id="gp-finale-title">{info?.name ?? 'Your project'}</h2>
        <p className="gp-finale-gain"><strong><Sign value={`+${info?.points ?? 0}`} what="points" /></strong></p>
        {story.front && <p>{story.front}</p>}
        <More about={info?.name ?? 'this project'}>
          {story.rest && <p>{story.rest}</p>}
          <p>{info?.reward}</p>
          <p className="gp-finale-place">It stands in {zoneName}. Whoever takes the zone takes the project, so keep it safe.</p>
        </More>
        {leaderLine && <LeaderSays {...leaderLine} />}
      </div>
      <button type="button" className="ui-btn ui-btn--primary" onClick={onClose} autoFocus>Continue</button>
    </article>
  );
};
