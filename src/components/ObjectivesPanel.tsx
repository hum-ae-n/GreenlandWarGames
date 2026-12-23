import type { CSSProperties } from 'react';
import { waitingFor } from '../app/hud';
import type { EndType } from '../game/events';
import type { GameSession } from '../game/session';
import { MAJOR_POWERS, dangerLevels, goalProgress, leadingGoal } from '../game/victory';
import type { GoalProgress } from '../game/victory';
import { Icon } from '../ui/Icon';
import type { IconName } from '../ui/Icon';
import { factionColor } from '../ui/factionVisuals';
import './ObjectivesPanel.css';

interface ObjectivesPanelProps {
  session: GameSession;
  /** The dialog around the panel draws the close button. Accepted so every panel takes the same props. */
  onClose?: () => void;
}

const ICONS: Record<EndType, IconName> = {
  hegemonic: 'world',
  economic: 'economy',
  diplomatic: 'influence',
  military: 'military',
  scientific: 'tech',
  nobel_peace: 'legitimacy',
  points: 'reputation',
  nuclear_apocalypse: 'nuclear',
  regime_collapse: 'warning',
  total_defeat: 'warning',
  climate_catastrophe: 'ice',
};

const plural = (n: number, word: string): string => `${n} ${word}${n === 1 ? '' : 's'}`;

/** "Held 1 of 2 turns", or what the goal is waiting for. */
const streakText = (goal: GoalProgress): string | null => {
  if (waitingFor(goal)) return null;
  if (goal.type === 'points') return `${plural(goal.needed - goal.held, 'turn')} left`;
  if (goal.held > 0) return `Held ${goal.held} of ${plural(goal.needed, 'turn')}`;
  if (goal.met) return 'Met now. The count starts when you end the turn';
  return goal.needed > 1 ? `Then hold it for ${plural(goal.needed, 'turn')}` : null;
};

const Bar: React.FC<{ value: number; label: string }> = ({ value, label }) => (
  <div
    className="goals__bar"
    role="progressbar"
    aria-label={label}
    aria-valuenow={value}
    aria-valuemin={0}
    aria-valuemax={100}
    style={{ '--value': value / 100 } as CSSProperties}
  >
    <span />
  </div>
);

export const ObjectivesPanel: React.FC<ObjectivesPanelProps> = ({ session }) => {
  const { game } = session;
  const goals = goalProgress(session);
  const lead = leadingGoal(goals).type;
  const rivals = MAJOR_POWERS.filter(f => f !== game.playerFaction).map(faction => {
    const all = goalProgress(session, faction).filter(g => g.type !== 'points');
    const goal = all.sort((a, b) =>
      Number(!!waitingFor(a)) - Number(!!waitingFor(b)) || b.held / b.needed - a.held / a.needed || b.progress - a.progress)[0];
    return { faction, goal };
  });

  return (
    <section className="goals" style={{ '--you': factionColor(game.playerFaction) } as CSSProperties}>
      <h2 className="goals__title">Objectives</h2>
      <p className="goals__intro">Complete any one of these before a rival does.</p>

      <ul className="goals__list">
        {goals.map(goal => {
          const streak = streakText(goal);
          const waiting = waitingFor(goal);
          // For points the detail line below already says who leads and by how much.
          const note = waiting ?? (goal.type === 'points' ? null : goal.note);
          return (
            <li key={goal.type} className={`goals__item${goal.type === lead ? ' is-lead' : ''}${goal.held > 0 && goal.type !== 'points' ? ' is-held' : ''}`}>
              <Icon name={ICONS[goal.type]} size={26} />
              <div className="goals__body">
                <h3>{goal.name}</h3>
                <p>{goal.howToWin}</p>
                {note && <p className="goals__note">{note}</p>}
                {!waiting && <Bar value={goal.progress} label={`${goal.name} progress`} />}
                <p className="goals__now">
                  <strong>{goal.detail}</strong>
                  {streak && <span>{streak}</span>}
                </p>
              </div>
              {!waiting && <span className="goals__percent">{goal.progress}%</span>}
            </li>
          );
        })}
      </ul>

      <h2 className="goals__title">What rivals are closest to</h2>
      <ul className="goals__rivals">
        {rivals.map(({ faction, goal }) => (
          <li
            key={faction}
            className={goal.held > 0 ? 'is-alarm' : undefined}
            style={{ '--you': factionColor(faction) } as CSSProperties}
          >
            <h3>{game.factions[faction].shortName}<span>{goal.name}</span></h3>
            {!waitingFor(goal) && <Bar value={goal.progress} label={`${game.factions[faction].shortName}: ${goal.name}`} />}
            <p>{waitingFor(goal) ? `${waitingFor(goal)}. ${goal.detail}` : goal.held > 0 ? `Held ${goal.held} of ${plural(goal.needed, 'turn')}. ${goal.counter}` : goal.detail}</p>
          </li>
        ))}
      </ul>

      <h2 className="goals__title">Ways to lose</h2>
      <ul className="goals__dangers">
        {dangerLevels(game).map(d => (
          <li key={d.type} className={d.danger >= 75 ? 'is-high' : d.danger >= 45 ? 'is-rising' : undefined}>
            <Icon name={ICONS[d.type]} size={22} />
            <div>
              <h3>{d.name}</h3>
              <p>{d.description}</p>
              <p className="goals__now"><strong>{d.detail}</strong></p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
};
