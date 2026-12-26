import type { CSSProperties } from 'react';
import { showZone, waitingFor } from '../app/hud';
import { closePanel, openPanel } from '../app/store';
import type { EndType } from '../game/events';
import type { GameSession } from '../game/session';
import { Ambitions } from '../features/finish/Ambitions';
import { useStep } from '../features/goals/step';
import { More } from '../features/feedback/More';
import { VictoryRace } from '../features/goals/VictoryRace';
import { OddsBoard } from '../features/odds';
import type { NextStep } from '../game/nextStep';
import { AMBITIONS, ambitionOf, mayChoose } from '../game/ambitions';
import { dangerLevels, goalProgress, leadingGoal, placeOf } from '../game/victory';
import { RULES } from '../game/rules';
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

const STEP_TITLES: Record<NextStep['state'], string> = {
  order: 'Your next step', answer: 'Somebody is in your way', given: 'Your step for today', safe: 'Your goal is held',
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

/** Whether there is still time, or null when the lines around it say enough. */
const chanceText = (goal: GoalProgress): string | null => {
  if (goal.type === 'points' || goal.met) return null;
  if (!goal.reachable) return 'Out of reach in this match. It may still be promised in speeches.';
  return goal.bestTurn === null ? null : `Possible by turn ${goal.bestTurn} at the earliest.`;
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
  const said = ambitionOf(game, game.playerFaction)?.id;
  const lead = said ?? leadingGoal(goals).type;
  const { kit, step } = useStep(session);

  return (
    <section className="goals" style={{ '--you': factionColor(game.playerFaction) } as CSSProperties}>
      {/* While the choice is open it is the first thing here: under the race it was below the first screen. */}
      {mayChoose(session) && (
        <button type="button" className="goals__choose" aria-label="Choose" onClick={() => openPanel('ambition')}>
          <Icon name="flag" size={24} />
          <span>
            <strong>Choose what to win by</strong>
            No action point, no way back.
          </span>
          <Icon name="chevronRight" size={20} />
        </button>
      )}
      <h2 className="goals__title">The race</h2>
      <VictoryRace session={session} />
      <OddsBoard session={session} />

      <h2 className="goals__title">Declared ambitions</h2>
      {game.turn < AMBITIONS.fromTurn ? (
        <More about="ambitions">
          <p className="goals__intro">From turn {AMBITIONS.fromTurn} every great power says what it wants to win by. The goal it names gets easier for it, and everybody else knows where to push.</p>
          <Ambitions session={session} />
        </More>
      ) : <Ambitions session={session} />}
      {kit && step && (
        <>
          <h2 className="goals__title goals__title--step">{STEP_TITLES[step.state]}</h2>
          <div className="goals__step">
            <kit.StepCard
              session={session} step={step}
              onOpenRace={() => document.querySelector('.goals__ways')?.scrollIntoView({ block: 'start' })}
              onShowZone={zoneId => { closePanel(); showZone(zoneId); }}
              onOpen={panel => {
                if (panel !== 'actions' && panel !== 'objectives') return openPanel(panel);
                closePanel();
                // The Actions section is behind this panel, or behind its tab.
                if (panel !== 'actions') return;
                const tab = document.querySelector<HTMLElement>('[data-guide="actions"]');
                // On a phone a press on the open tab would close it.
                if (tab?.getAttribute('aria-expanded') !== 'true') tab?.click();
              }}
            />
          </div>
        </>
      )}

      <h2 className="goals__title goals__ways">Ways to win</h2>
      <p className="goals__intro">After turn {RULES.maxTurns} points decide. The rest call it a moral victory.</p>

      <ul className="goals__list">
        {goals.map(goal => {
          const streak = streakText(goal);
          const waiting = waitingFor(goal);
          // For points the detail line below already says who leads and by how much.
          const chance = chanceText(goal);
          const note = waiting ?? (goal.type === 'points' ? null : goal.note);
          return (
            <li key={goal.type} className={`goals__item${goal.type === lead ? ' is-lead' : ''}${goal.held > 0 && goal.type !== 'points' ? ' is-held' : ''}${goal.reachable ? '' : ' is-gone'}${goal.own ? ' is-own' : ''}`}>
              <Icon name={ICONS[goal.type]} size={26} />
              <div className="goals__body">
                <h3>
                  {goal.name}
                  {goal.own && <span className="goals__own"><Icon name="flag" size={13} />Nearer for you</span>}
                  {goal.type === said && <span className="goals__own"><Icon name="crown" size={13} />Your ambition</span>}
                </h3>
                {!waiting && goal.type !== 'points' && <Bar value={goal.progress} label={`${goal.name} progress`} />}
                <p className="goals__now">
                  <strong>{goal.detail}</strong>
                  {streak && goal.held > 0 && <span>{streak}</span>}
                </p>
                <More about={goal.name}>
                  <p>{goal.howToWin}</p>
                  {goal.own && <p className="goals__why">{goal.own}</p>}
                  {note && <p className="goals__note">{note}</p>}
                  {chance && <p className="goals__chance">{chance}</p>}
                  {streak && goal.held === 0 && <p>{streak}.</p>}
                </More>
              </div>
              {/* Points have no finish line, so the place says more than a percentage. */}
              {!waiting && <span className="goals__percent">{goal.type === 'points' ? placeOf(game, game.playerFaction) : `${goal.progress}%`}</span>}
            </li>
          );
        })}
      </ul>

      <h2 className="goals__title">Ways to lose</h2>
      <ul className="goals__dangers">
        {dangerLevels(game).map(d => (
          <li key={d.type} className={d.danger >= 75 ? 'is-high' : d.danger >= 45 ? 'is-rising' : undefined}>
            <Icon name={ICONS[d.type]} size={22} />
            <div>
              <h3>{d.name}</h3>
              <p className="goals__now"><strong>{d.detail}</strong></p>
              <More about={d.name}><p>{d.description}</p></More>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
};
