import { useState } from 'react';
import { RULES } from '../game/rules';
import { VICTORY_GOALS } from '../game/victory';
import { Icon } from '../ui/Icon';
import type { IconName } from '../ui/Icon';
import './Tutorial.css';

interface TutorialProps {
  onComplete: () => void;
}

interface Step {
  title: string;
  icon: IconName;
  text: string;
  points?: [string, string][];
}

const STEPS: Step[] = [
  {
    title: 'The race for the Arctic',
    icon: 'ice',
    text:
      `The ice is melting and the great powers are moving in. You lead one of them for ${RULES.maxTurns} turns, from summer 2030 to winter 2039. ` +
      'Each turn is half a year. Every turn is a safe place to stop: the match saves itself.',
    points: [
      ['Take ground', 'before your rivals do. Six zones have no owner at the start.'],
      ['Make friends', 'or make demands. Every power remembers how you treat it.'],
      ['Keep the peace', 'at least enough. If it comes to nuclear war, everyone loses.'],
    ],
  },
  {
    title: 'The map',
    icon: 'world',
    text: 'You look down on the North Pole. Each hexagon is a zone, coloured by the power that holds it.',
    points: [
      ['Choose a zone', 'to see what it is worth and what you can do there.'],
      ['Unclaimed zones', 'are free to claim, and rivals want them too.'],
      ['3D', 'shows the same zones as a landscape.'],
    ],
  },
  {
    title: `${RULES.actionPoints} action points a turn`,
    icon: 'actions',
    text:
      'Almost everything you do costs action points, and often influence or economy as well. ' +
      'Points do not carry over, so spend them before you end the turn.',
    points: [
      ['Influence', 'pays for claims, talks and pressure.'],
      ['Economy', 'pays for units, surveys and investment.'],
      ['Legitimacy', 'is how the world sees you. Let it reach zero and your government falls.'],
    ],
  },
  {
    title: 'Diplomacy, trade and force',
    icon: 'legitimacy',
    text: 'The Actions tab holds diplomatic, economic, military and covert moves. The Military tab builds units and plans operations.',
    points: [
      ['Economy', 'is where you sign trade deals and impose sanctions.'],
      ['Technology', 'gives lasting bonuses. Start something early.'],
      ['Operations', 'show their odds before you commit.'],
    ],
  },
  {
    title: 'Tension',
    icon: 'nuclear',
    text:
      'Relations run from cooperation through competition, confrontation and crisis to conflict. ' +
      'Push several powers at once and nuclear readiness climbs. The bar at the top shows how close you are, and why.',
    points: [['Crises', 'stop the game for a decision. Read the odds before you answer.']],
  },
  {
    title: 'Ways to win',
    icon: 'objectives',
    text: 'Objectives shows your progress on every path. Pick one by the middle of the match.',
    points: VICTORY_GOALS.map((v): [string, string] => [v.name, v.howToWin]),
  },
];

/** How to play. Opens by itself for first-time players only; afterwards it lives behind Help. */
export const Tutorial: React.FC<TutorialProps> = ({ onComplete }) => {
  const [index, setIndex] = useState(0);
  const step = STEPS[index];
  const last = index === STEPS.length - 1;

  return (
    <div className="tut">
      <div className="tut__head">
        <Icon name={step.icon} size={30} />
        <h2>{step.title}</h2>
      </div>
      <div className="tut__body" key={index}>
        <p>{step.text}</p>
        {step.points && (
          <dl>
            {step.points.map(([term, text]) => (
              <div key={term}>
                <dt>{term}</dt>
                <dd>{text}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>
      <div className="tut__foot">
        <div className="tut__dots">
          {STEPS.map((s, i) => (
            <button
              key={s.title}
              className={i === index ? 'is-here' : ''}
              aria-label={`Page ${i + 1}: ${s.title}`}
              aria-current={i === index ? 'step' : undefined}
              onClick={() => setIndex(i)}
            />
          ))}
        </div>
        {index > 0
          ? <button className="ui-btn" onClick={() => setIndex(index - 1)}>Back</button>
          : <button className="ui-btn" onClick={onComplete}>Skip</button>}
        <button className="ui-btn ui-btn--primary" onClick={last ? onComplete : () => setIndex(index + 1)}>
          {last ? 'Play' : 'Next'}
        </button>
      </div>
    </div>
  );
};

export default Tutorial;
