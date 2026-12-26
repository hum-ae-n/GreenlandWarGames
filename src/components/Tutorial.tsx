import { useState } from 'react';
import { START_YEAR, yearOf } from '../game/calendar';
import { AMBITIONS, RULES } from '../game/rules';
import { DIFFICULTIES } from '../game/difficulty';
import { TREATY } from '../game/treaties';
import { VICTORY_GOALS } from '../game/victory';
import { ACTS, ACT_STARTS, PACT } from '../game/acts';
import { SUPPORT } from '../game/support';
import { Icon } from '../ui/Icon';
import type { IconName } from '../ui/Icon';
import './Tutorial.css';

interface TutorialProps {
  onComplete: () => void;
  /** Starts the guide over the map again. Without it there is no such button. */
  onReplayGuide?: () => void;
}

interface Step {
  title: string;
  icon: IconName;
  text: string;
  points?: [string, string][];
}

const { grandProjects, flashpoints, opportunities, crises, zoneActionCosts } = RULES;
const waves = `${grandProjects.waves.slice(0, -1).join(', ')} and ${grandProjects.waves[grandProjects.waves.length - 1]}`;

const STEPS: Step[] = [
  {
    title: 'The race for the Arctic',
    icon: 'ice',
    text:
      `The ice is melting and the great powers are moving in. You lead one of them for ${RULES.maxTurns} turns, from summer ${START_YEAR} to winter ${yearOf(RULES.maxTurns)}. ` +
      'The match saves itself after every turn.',
    points: [
      ['Win', `by completing one of ${VICTORY_GOALS.length - 1} goals before a rival does, or with the most points after turn ${RULES.maxTurns}.`],
      ['Points', 'come from zones, chokepoints, treaties, contested zones and grand projects.'],
      ['Lose', 'if your government falls, your last zone is taken, or the great powers go to nuclear war.'],
    ],
  },
  {
    title: 'The map',
    icon: 'world',
    text: 'You look down on the North Pole. Each hexagon is a zone, coloured by the power that holds it. Choose one to see what you can do there.',
    points: [
      ['Free zones', `have a pale dashed outline when you can claim them. A claim costs ${zoneActionCosts.claim.ip} influence.`],
      ['In reach', 'of rival forces: an amber outline.'],
      ['About to be attacked', 'at the end of this turn: a red outline. Fortify, send units or calm things down.'],
    ],
  },
  {
    title: `${RULES.actionPoints} actions a turn`,
    icon: 'actions',
    text: 'Almost everything you do costs an action, and often influence or economy as well. Unused actions are lost at the end of the turn.',
    points: [
      ['Influence', `pays for claims, talks and pressure. You can store ${RULES.influenceCap}.`],
      ['Economy', `pays for units, projects and investment. You can store ${RULES.economyCap}.`],
      ['Legitimacy', 'is how the world sees you. Force and broken promises lower it. At zero your government falls.'],
      ['The same again', `in one turn costs ${Math.round(RULES.repeats.propose_treaty * 100)}% more each time: units, treaties, talks, motions and trade deals. Rivals pay it too, and complain more.`],
      ['Research', 'costs no action. Keep a project running in Technology.'],
      ['Undo', 'or the key U takes your last order back, in the same turn. Not after dice, a battle or a secret: those have been seen.'],
    ],
  },
  {
    title: 'Your three goals',
    icon: 'objectives',
    text: 'There is always one goal for this turn, one for the next few turns and one for the match. They come from how your match stands.',
    points: [
      ['Choose one', 'and it takes you to the place where you can do it.'],
      ['Reaching one', 'pays a little influence or economy when the turn ends. Waiting pays nothing.'],
      ['The match goal', 'is your best path to victory that is still open. Objectives shows them all, and the race.'],
    ],
  },
  {
    title: 'Offers and orders',
    icon: 'opportunity',
    text: 'Actions holds diplomatic, economic, military and covert moves. Military builds units and plans operations.',
    points: [
      ['Offers', `come from turn ${opportunities.fromTurn} on and stay open for ${opportunities.turns} turns. You can only pick one answer.`],
      ['Economy', 'is where you sign trade deals and impose sanctions.'],
      ['Operations', 'show their odds, losses and reasons first. A cautious stance saves units, an all-out one buys better odds with them.'],
    ],
  },
  {
    title: 'Won by vote',
    icon: 'flag',
    text: 'A great power that is behind can campaign for a zone of one that is ahead. It takes several turns, and everybody can see it on the map.',
    points: [
      [`At ${SUPPORT.needed} support`, 'the people vote, and the zone changes hands without a fight.'],
      ['An answer', `from the holder takes ${SUPPORT.answer} support away and stops the campaign for a turn. The main screen says how many it takes.`],
      ['Homelands', 'never vote to leave, and neither do the zones of smaller powers.'],
    ],
  },
  {
    title: 'Three acts',
    icon: 'clock',
    text: 'A match changes its rules twice, for you and your rivals alike.',
    points: [
      [ACTS[2].label, `from turn ${ACT_STARTS[2]}. ${ACTS[2].rule}`],
      [ACTS[3].label, `from turn ${ACT_STARTS[3]}. ${ACTS[3].rule}`],
      ['A pact', `can form against whoever is far ahead. Each campaign order of its members then wins ${PACT.bonus} more support. If it is aimed at you, look for a way out under Actions.`],
    ],
  },
  {
    title: 'An ambition, and the countdown',
    icon: 'crown',
    text: `From turn ${AMBITIONS.fromTurn} on you can declare what you want to win by. Your rivals do the same, one after the other, and louder.`,
    points: [
      ['Declaring', 'is free and brings that goal a little nearer. Three steps on the way each pay you something. You choose once in a match, so think first. Nobody else does.'],
      ['One order a turn', 'brings the goal closer, and the main screen names it. The other actions are yours: there are more problems than goals.'],
      ['A rival', 'will work against it. There are two answers, both cost something, and silence costs you a part of the goal.'],
      ['A countdown', `starts when somebody meets a goal, from turn ${RULES.end.fromTurn} on. It has to hold for a few turns in a row, and the main screen shows how many are left.`],
      ['To stop a rival', `break what it needs. Or call an emergency session of the Council: it costs you an action and ${RULES.session.ip} influence or more, and sets the clock back one turn.`],
      ['They can do that too', 'when the clock is yours. Expect a meeting.'],
    ],
  },
  {
    title: 'Treaties end',
    icon: 'handshake',
    text: `A treaty signed during the match runs ${TREATY.turns} turns. While it holds it is worth ${RULES.treatyPoints} points to each side, and most of them pay a little every turn.`,
    points: [
      ['Renew it', `in its last ${TREATY.window} turns, under Economy, Contracts. It costs ${TREATY.renewal} influence and no action.`],
      ['For ever', `costs ${TREATY.forever} influence. After that neither side can leave, which is the point, and also the catch.`],
      ['Notice', 'ends it early. It runs one more turn, the points go with it, and the partner is hurt in writing.'],
    ],
  },
  {
    title: 'Two roads, one choice',
    icon: 'tech',
    text: 'Some technologies come in pairs. Starting one closes the other for the rest of the match, and the panel shows both side by side first.',
    points: [
      ['Weather stations', 'can be open to scientists, or have ears. Open ones are trusted. The others hear why that matters.'],
      ['Icebreakers', 'can be built at home, late and proudly, or bought from a friend, soon and cheaply. A friend only delivers while you have one.'],
      ['Later projects', 'accept either half. If you change your mind, cancel before it is finished.'],
    ],
  },
  {
    title: 'Grand projects',
    icon: 'project',
    text: `Two of them open on turns ${waves}. Everybody can build, but only the first power to pay every stage owns the project.`,
    points: [
      ['One stage a turn', 'at most, under Actions. Each costs an action and economy, and a large realm builds dearer.'],
      ['The owner', 'gets its points and a benefit for the rest of the match.'],
      ['Everyone else', `gets ${Math.round(grandProjects.refundShare * 100)}% of the money back.`],
      ['Whoever takes', 'the zone it stands in takes the project too.'],
    ],
  },
  {
    title: 'Contested zones',
    icon: 'contest',
    text:
      `From turn ${flashpoints.fromTurn} on, one zone at a time has a prize and a date. Whoever scores most there in ${flashpoints.turns[0]} or ${flashpoints.turns[1]} turns wins ` +
      `${flashpoints.points} points and the prize.`,
    points: [
      ['Holding the zone', `scores ${flashpoints.score.control} at the end of each turn.`],
      ['Units there', `score ${flashpoints.score.unit} each, up to ${flashpoints.score.maxUnits}.`],
      ['A patrol or fortifying', `there scores ${flashpoints.score.presence} that turn, a joint venture ${flashpoints.score.venture} every turn.`],
      ['A tie', 'goes to nobody.'],
    ],
  },
  {
    title: 'Your rivals',
    icon: 'eye',
    text: 'Each great power follows an aim it admits to and one it does not. It remembers what you do to it, and what you do for it.',
    points: [
      ['Their next move', 'is shown on the map. Without intelligence you only know roughly what is coming.'],
      ['Intelligence', 'on their zones shows the exact move, and in time the hidden aim.'],
      ['Reactions', 'follow at once. A slight makes a power hostile, a favour makes it easier to deal with.'],
    ],
  },
  {
    title: 'Tension and crises',
    icon: 'nuclear',
    text:
      'Relations run from cooperation through competition, confrontation and crisis to conflict. ' +
      'Push several powers at once and the nuclear alert climbs. The bar at the top shows how close you are, and why.',
    points: [
      ['A crisis', 'asks for a decision. Every answer shows its odds and its price.'],
      ['You can wait', `with most of them. That costs ${crises.deferCost} influence, and more each time.`],
      ['A nuclear standoff', `lasts ${RULES.nuclear.maxTurns} turns at most. You can always step back, for a price that is shown.`],
    ],
  },
  {
    title: 'When you end the turn',
    icon: 'news',
    text: 'The map plays what your rivals do. Then one briefing sums up the turn, and you are back in charge.',
    points: [
      ['Click, tap or Space', 'goes to the next move. Hold it to play fast. Escape skips everything.'],
      ['The briefing', 'shows what changed, where you rank and what to watch out for next.'],
      ['The Log', 'keeps every turn and its front page.'],
      ['On a keyboard', 'press ? to see every shortcut.'],
    ],
  },
  {
    title: 'Difficulty',
    icon: 'shield',
    text: 'You choose it before a match. This is everything that changes. The rules are the same for all of you.',
    points: DIFFICULTIES.map((d): [string, string] => [d.name, d.summary]),
  },
  {
    title: 'Ways to win',
    icon: 'crown',
    text: 'Objectives shows your progress on every path, and whether there is still time for it.',
    points: VICTORY_GOALS.map((v): [string, string] => [v.name, v.howToWin]),
  },
];

/** How to play: the whole game on a few pages, for reading. The guide over the map teaches it by doing. */
export const Tutorial: React.FC<TutorialProps> = ({ onComplete, onReplayGuide }) => {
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
        <span className="tut__page">{index + 1} of {STEPS.length}</span>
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
          : onReplayGuide && <button className="ui-btn" onClick={onReplayGuide}>Show me on the map</button>}
        <button className="ui-btn ui-btn--primary" onClick={last ? onComplete : () => setIndex(index + 1)}>
          {last ? 'Close' : 'Next'}
        </button>
      </div>
    </div>
  );
};

export default Tutorial;
