import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { More } from '../features/title/LevelPoints';
import { START_YEAR, yearOf } from '../game/calendar';
import { AMBITIONS, RULES } from '../game/rules';
import { DIFFICULTIES } from '../game/difficulty';
import { TREATY } from '../game/treaties';
import { VICTORY_GOALS } from '../game/victory';
import { ACTS, ACT_STARTS, PACT } from '../game/acts';
import { SPACE } from '../game/orbit';
import { SUPPORT } from '../game/support';
import { Icon } from '../ui/Icon';
import type { IconName } from '../ui/Icon';
import { PixelPortrait } from './PixelArt';
import type { LeaderId } from './PixelArt';
import './Tutorial.css';

const ClaudePlays = lazy(() => import('../features/coplay').then(m => ({ default: m.ClaudePlays })));

interface TutorialProps {
  onComplete: () => void;
  /** In a match: the walkthrough starts over on this map. */
  onReplayGuide?: () => void;
  /** On the title: a practice match with the walkthrough. */
  onPractice?: () => void;
}

const { grandProjects, flashpoints, opportunities, crises, zoneActionCosts, landmarks } = RULES;
const waves = `${grandProjects.waves.slice(0, -1).join(', ')} and ${grandProjects.waves[grandProjects.waves.length - 1]}`;

type Point = [string, string];

interface Page {
  id: string;
  /** One word on the tile. */
  tile: string;
  icon: IconName;
  title: string;
  picture: ReactNode;
  /** With the words in the picture, at most 40. */
  text: string;
  /** Everything else there is to know, behind "More". */
  more: { title?: string; text?: string; points: Point[] }[];
}

/** An icon, a number and at most three words. */
const Fact: React.FC<{ icon: IconName; value: ReactNode; label: string }> = ({ icon, value, label }) => (
  <span className="tut__fact"><Icon name={icon} size={26} /><b>{value}</b><small>{label}</small></span>
);

const Hex: React.FC<{ look: string; label: string }> = ({ look, label }) => (
  <span className="tut__fact">
    <svg className={`tut__hex is-${look}`} viewBox="0 0 48 44" width="56" height="51" aria-hidden="true"><path d="M13 3h22l11 19-11 19H13L2 22z" /></svg>
    <small>{label}</small>
  </span>
);

const FACES: LeaderId[] = ['trump', 'putin', 'xi', 'eu_president'];

const PAGES: Page[] = [
  {
    id: 'goal', tile: 'Goal', icon: 'crown', title: 'Win the race',
    picture: (
      <>
        <Fact icon="clock" value={RULES.maxTurns} label="turns" />
        <Fact icon="flag" value={VICTORY_GOALS.length - 1} label="ways to win early" />
        <Fact icon="trophy" value="1st" label="on points wins too" />
      </>
    ),
    text: 'You lose if your government falls, your last zone is taken, or there is a nuclear war. That last one is a draw.',
    more: [
      {
        text: `The ice is melting and the great powers are moving in, from summer ${START_YEAR} to winter ${yearOf(RULES.maxTurns)}. The match saves itself after every turn.`,
        points: [
          ['Points', 'come from zones, chokepoints, treaties, contested zones and grand projects.'],
          ['One line', 'on the main screen always says what to do next, and one press takes you there.'],
          ['Reaching a goal', 'pays a little influence or economy when the turn ends. Waiting pays nothing.'],
          ['Objectives', 'shows your progress on every path, whether there is still time for it, and the race.'],
        ],
      },
      { title: 'Ways to win', points: VICTORY_GOALS.map((v): Point => [v.name, v.howToWin]) },
    ],
  },
  {
    id: 'map', tile: 'Map', icon: 'world', title: 'Each hexagon is a zone',
    picture: (
      <>
        <Hex look="free" label="free to claim" />
        <Hex look="reach" label="in rival reach" />
        <Hex look="danger" label="attack this turn" />
      </>
    ),
    text: `Choose one to see what you can do there. A claim costs ${zoneActionCosts.claim.ip} influence and a flag.`,
    more: [
      {
        text: 'You look down on the North Pole. The colour of a zone is the power that holds it.',
        points: [
          ['Red outline', 'means about to be attacked at the end of this turn. Fortify, send units or calm things down.'],
          ['Amber outline', 'means that rival forces can get there.'],
        ],
      },
      {
        title: 'Contested zones',
        text: `From turn ${flashpoints.fromTurn} on, one zone at a time has a prize and a date. Whoever scores most there in ${flashpoints.turns[0]} or ${flashpoints.turns[1]} turns wins ${flashpoints.points} points and the prize.`,
        points: [
          ['Holding the zone', `scores ${flashpoints.score.control} at the end of each turn.`],
          ['Units there', `score ${flashpoints.score.unit} each, up to ${flashpoints.score.maxUnits}.`],
          ['A patrol or fortifying', `there scores ${flashpoints.score.presence} that turn, a joint venture ${flashpoints.score.venture} every turn.`],
          ['A tie', 'goes to nobody.'],
        ],
      },
    ],
  },
  {
    id: 'actions', tile: 'Actions', icon: 'actions', title: `${RULES.actionPoints} actions a turn`,
    picture: (
      <>
        <Fact icon="influence" value={RULES.influenceCap} label="influence at most" />
        <Fact icon="economy" value={RULES.economyCap} label="economy at most" />
        <Fact icon="legitimacy" value="0%" label="and you are out" />
      </>
    ),
    text: 'Almost every order costs an action. Unused ones are lost when the turn ends. History does not do refunds. Undo does, once.',
    more: [
      {
        points: [
          ['Influence', 'pays for claims, talks and pressure.'],
          ['Economy', 'pays for units, projects and investment.'],
          ['Legitimacy', 'is how the world sees you. Force and broken promises lower it. At zero your government falls.'],
          ['The same again', `in one turn costs ${Math.round(RULES.repeats.propose_treaty * 100)}% more each time: units, treaties, talks, motions and trade deals. Rivals pay it too, and complain more.`],
          ['Research', 'costs no action. Keep a project running in Technology.'],
          ['Undo', 'or the key U takes your last order back, in the same turn. Not after dice, a battle or a secret: those have been seen.'],
        ],
      },
      {
        title: 'Where the orders are',
        points: [
          ['Actions', 'holds diplomatic, economic, military and covert moves. Military builds units and plans operations.'],
          ['Offers', `come from turn ${opportunities.fromTurn} on and stay open for ${opportunities.turns} turns. You can only pick one answer.`],
          ['Economy', 'is where you sign trade deals and impose sanctions.'],
          ['Operations', 'show their odds, losses and reasons first. A cautious stance saves units, an all-out one buys better odds with them.'],
        ],
      },
    ],
  },
  {
    id: 'votes', tile: 'Votes', icon: 'legitimacy', title: 'Won by vote',
    picture: (
      <span className="tut__meter" role="img" aria-label={`A meter that fills to ${SUPPORT.needed}`}>
        <i style={{ width: '70%' }} /><b>{SUPPORT.needed}</b>
      </span>
    ),
    text: `Campaign for a rival's zone. At ${SUPPORT.needed} support it votes and changes hands, without a shot. They can do this to you, and find it just as democratic.`,
    more: [{
      points: [
        ['Who can', 'A great power that is behind can campaign for a zone of one that is ahead. It takes several turns, and everybody can see it on the map.'],
        ['An answer', `from the holder takes ${SUPPORT.answer} support away and stops the campaign for a turn. The main screen says how many it takes.`],
        ['Homelands', 'never vote to leave, and neither do the zones of smaller powers.'],
      ],
    }],
  },
  {
    id: 'ambition', tile: 'Ambition', icon: 'objectives', title: 'Say what you want',
    picture: (
      <>
        <Fact icon="clock" value={AMBITIONS.fromTurn} label="first turn for it" />
        <Fact icon="coins" value={`${AMBITIONS.steps.length}×`} label="paid on the way" />
        <Fact icon="lock" value="1" label="choice a match" />
      </>
    ),
    text: 'Declare a goal and it moves a little nearer. Rivals declare theirs too, louder, and then work against yours.',
    more: [
      {
        points: [
          ['Declaring', 'is free. You choose once in a match, so think first. Nobody else does.'],
          ['One order a turn', 'brings the goal closer, and the main screen names it. The other actions are yours: there are more problems than goals.'],
          ['A rival', 'will work against it. There are two answers, both cost something, and silence costs you a part of the goal.'],
        ],
      },
      {
        title: 'The countdown',
        points: [
          ['It starts', `when somebody meets a goal, from turn ${RULES.end.fromTurn} on. The goal has to hold for a few turns in a row, and the main screen shows how many are left.`],
          ['To stop a rival', `break what it needs. Or call an emergency session of the Council: it costs you an action and ${RULES.session.ip} influence or more, and sets the clock back one turn.`],
          ['They can do that too', 'when the clock is yours. Expect a meeting.'],
        ],
      },
    ],
  },
  {
    id: 'tension', tile: 'Tension', icon: 'nuclear', title: 'Do not end the world',
    picture: (
      <span className="tut__heat" role="img" aria-label="Five steps: cooperation, competition, confrontation, crisis, conflict">
        <i /><i /><i /><i /><i /><Icon name="nuclear" size={30} />
      </span>
    ),
    text: 'Push several powers at once and the nuclear alert climbs. At the end of it nobody wins, though several will claim to have led.',
    more: [{
      text: 'Relations run from cooperation through competition, confrontation and crisis to conflict. The bar at the top shows how close you are, and why.',
      points: [
        ['A crisis', 'asks for a decision. Every answer shows its odds and its price.'],
        ['You can wait', `with most of them. That costs ${crises.deferCost} influence, and more each time.`],
        ['A nuclear standoff', `lasts ${RULES.nuclear.maxTurns} turns at most. You can always step back, for a price that is shown.`],
      ],
    }],
  },
  {
    id: 'acts', tile: 'Acts', icon: 'clock', title: 'Three acts',
    picture: ([1, 2, 3] as const).map(n => <Fact key={n} icon={n === 1 ? 'ice' : n === 2 ? 'project' : 'contest'} value={ACT_STARTS[n]} label={ACTS[n].ruleName} />),
    text: 'The rules change twice, on the turns above, for you and your rivals alike. Nobody was consulted, which is fair.',
    more: [{
      points: [
        [ACTS[2].label, `from turn ${ACT_STARTS[2]}. ${ACTS[2].rule}`],
        [ACTS[3].label, `from turn ${ACT_STARTS[3]}. ${ACTS[3].rule}`],
        ['A pact', `can form against whoever is far ahead. Each campaign order of its members then wins ${PACT.bonus} more support. If it is aimed at you, look for a way out under Actions.`],
      ],
    }],
  },
  {
    id: 'projects', tile: 'Projects', icon: 'project', title: 'Grand projects',
    picture: (
      <>
        <Fact icon="clock" value={grandProjects.waves.join(', ')} label="turns they open" />
        <Fact icon="crown" value="1" label="owner each" />
        <Fact icon="coins" value={`${Math.round(grandProjects.refundShare * 100)}%`} label="back for losers" />
      </>
    ),
    text: 'Everybody may build. Whoever pays the last stage first owns it. The others get half a bridge and a brochure.',
    more: [{
      text: `Two of them open on turns ${waves}.`,
      points: [
        ['One stage a turn', 'at most, under Actions. Each costs an action and economy, and a large realm builds dearer.'],
        ['The owner', 'gets its points and a benefit for the rest of the match.'],
        ['Everyone else', `gets ${Math.round(grandProjects.refundShare * 100)}% of the money back.`],
        ['Whoever takes', 'the zone it stands in takes the project too.'],
      ],
    }],
  },
  {
    id: 'landmarks', tile: 'Landmarks', icon: 'city', title: 'Useless, and worth it',
    picture: (
      <>
        <Fact icon="clock" value={landmarks.fromTurn} label="first turn" />
        <Fact icon="economy" value={zoneActionCosts.landmark.eo} label="economy" />
        <Fact icon="trophy" value={`+${landmarks.points}`} label="points" />
      </>
    ),
    text: 'Build one in your own zone. The points go with the zone, so whoever takes it gets your opera.',
    more: [{
      points: [
        ['The price', `rises by ${landmarks.dearer} economy for each one you have built, up to ${landmarks.most}.`],
        ['The limit', 'is one a turn, and one in each zone. Rivals build them by the same rules.'],
        ['The order', 'is on the card of your zone, under More orders if it is not in front.'],
      ],
    }],
  },
  {
    id: 'space', tile: 'Space', icon: 'space', title: 'Everything crosses at the Pole',
    picture: (
      <>
        <Fact icon="clock" value={SPACE.fromTurn} label="first launch" />
        <Fact icon="economy" value={SPACE.tiers[0].cost} label="economy" />
        <Fact icon="trophy" value={`+${SPACE.tiers[0].points}`} label="points" />
      </>
    ),
    text: 'Launch satellites under Space. Your view begins at the Pole and widens with each of four tiers, and so does the bill.',
    more: [{
      points: [
        ['Under your satellites', `you see every force. Later tiers add ${SPACE.aim.power}% battle power and ${SPACE.route.yield}% to extraction and tolls there.`],
        ['A jammer', `blinds one rival over a zone and its neighbours for ${SPACE.jam.turns} turns. A new launch ends it.`],
        ['Free coverage', `for Norway, Greenland or Canada is worth ${SPACE.offer.points} points each, and makes treaties with them easier.`],
      ],
    }],
  },
  {
    id: 'rivals', tile: 'Rivals', icon: 'eye', title: 'They remember',
    picture: FACES.map(id => <span key={id} className="tut__face" aria-hidden="true"><PixelPortrait leader={id} size={56} /></span>),
    text: 'Each has one aim it admits to and one it does not. A slight makes them hostile. A favour makes them suspicious, then useful.',
    more: [
      {
        points: [
          ['Their next move', 'is shown on the map. Without intelligence you only know roughly what is coming.'],
          ['Intelligence', 'on their zones shows the exact move, and in time the hidden aim.'],
          ['Reactions', 'follow at once. A slight makes a power hostile, a favour makes it easier to deal with.'],
        ],
      },
      {
        title: 'Difficulty',
        text: 'You choose it before a match. This is everything that changes. The rules are the same for all of you.',
        points: DIFFICULTIES.map((d): Point => [d.name, d.summary]),
      },
    ],
  },
  {
    id: 'treaties', tile: 'Treaties', icon: 'handshake', title: 'Treaties end',
    picture: (
      <>
        <Fact icon="clock" value={TREATY.turns} label="turns, then renew" />
        <Fact icon="trophy" value={`+${RULES.treatyPoints}`} label="points while it holds" />
        <Fact icon="influence" value={TREATY.renewal} label="to renew" />
      </>
    ),
    text: 'Friendship has a date on it. Miss the date and it was an acquaintance.',
    more: [{
      text: `A treaty signed during the match is worth ${RULES.treatyPoints} points to each side while it holds, and most of them pay a little every turn.`,
      points: [
        ['Renew it', `in its last ${TREATY.window} turns, under Economy, Contracts. It costs ${TREATY.renewal} influence and no action.`],
        ['For ever', `costs ${TREATY.forever} influence. After that neither side can leave, which is the point, and also the catch.`],
        ['Notice', 'ends it early. It runs one more turn, the points go with it, and the partner is hurt in writing.'],
      ],
    }],
  },
  {
    id: 'technology', tile: 'Technology', icon: 'tech', title: 'Two roads, one choice',
    picture: (
      <svg className="tut__fork" viewBox="0 0 180 64" width="220" height="78" aria-hidden="true">
        <path d="M6 32h58q14 0 24-10t24-10h46" /><path className="is-shut" d="M64 32q14 0 24 10t24 10h46" />
        <circle cx="64" cy="32" r="7" /><circle cx="162" cy="12" r="9" /><path className="is-cross" d="M155 45l14 14M169 45l-14 14" />
      </svg>
    ),
    text: 'Research costs no action, so keep one project running. Some come in pairs: start one and the other closes for the rest of the match.',
    more: [{
      text: 'The panel shows both of a pair side by side first.',
      points: [
        ['Weather stations', 'can be open to scientists, or have ears. Open ones are trusted. The others hear why that matters.'],
        ['Icebreakers', 'can be built at home, late and proudly, or bought from a friend, soon and cheaply. A friend only delivers while you have one.'],
        ['Later projects', 'accept either half. If you change your mind, cancel before it is finished.'],
      ],
    }],
  },
  {
    id: 'keys', tile: 'Keys', icon: 'help', title: 'Press ? in a match',
    picture: (
      <span className="tut__caps"><kbd>U</kbd><small>undo</small><kbd>Space</kbd><small>next</small><kbd>Esc</kbd><small>skip</small></span>
    ),
    text: 'Space ends the film of a turn one move at a time, Escape all of it at once. Your rivals will not know you left.',
    more: [{
      title: 'When you end the turn',
      text: 'The map plays what your rivals do. Then the turn is summed up, and you are back in charge.',
      points: [
        ['Click, tap or Space', 'goes to the next move. Hold it to play fast. Escape skips everything.'],
        ['The briefing', 'shows what changed, where you rank and what to watch out for next.'],
        ['The Log', 'keeps every turn and its front page.'],
        ['On a keyboard', 'press ? to see every shortcut.'],
      ],
    }],
  },
];

const PageView: React.FC<{ page: Page; onBack(): void; onClose(): void }> = ({ page, onBack, onClose }) => {
  const [open, setOpen] = useState(false);
  const back = useRef<HTMLButtonElement>(null);
  useEffect(() => back.current?.focus(), []);

  return (
    <div
      className="tut"
      onKeyDown={event => {
        // Back to the tiles first. The next Escape closes the window.
        if (event.key !== 'Escape') return;
        event.preventDefault();
        onBack();
      }}
    >
      <div className="tut__head">
        <Icon name={page.icon} size={30} />
        <h2>{page.title}</h2>
      </div>
      <div className="tut__page">
        <div className="tut__picture">{page.picture}</div>
        <p className="tut__text">{page.text}</p>
        <More open={open} onToggle={() => setOpen(!open)} about={page.tile.toLowerCase()} controls="tut-more" />
        {open && (
          <div id="tut-more" className="tut__more">
            {page.more.map(({ title, text, points }, i) => (
              <section key={title ?? i}>
                {title && <h3>{title}</h3>}
                {text && <p>{text}</p>}
                <dl>
                  {points.map(([term, words]) => <div key={term}><dt>{term}</dt><dd>{words}</dd></div>)}
                </dl>
              </section>
            ))}
          </div>
        )}
      </div>
      <div className="tut__foot">
        <button ref={back} type="button" className="ui-btn" onClick={onBack}>Back</button>
        <button type="button" className="ui-btn ui-btn--primary" onClick={onClose}>Continue</button>
      </div>
    </div>
  );
};

/** How to play: first the game itself, then tiles that each open one short page. */
export const Tutorial: React.FC<TutorialProps> = ({ onComplete, onReplayGuide, onPractice }) => {
  const [at, setAt] = useState<string | null>(null);
  const cameFrom = useRef<string | null>(null);
  const hub = useRef<HTMLDivElement>(null);
  const showMe = onReplayGuide ?? onPractice;

  useEffect(() => {
    if (at !== null) cameFrom.current = at;
    else if (cameFrom.current) hub.current?.querySelector<HTMLElement>(`[data-page="${cameFrom.current}"]`)?.focus();
    // Each page starts at its top.
    hub.current?.closest('.dlg__content')?.scrollTo({ top: 0 });
  }, [at]);

  const toHub = (): void => setAt(null);
  const page = PAGES.find(p => p.id === at);

  return (
    <div ref={hub}>
      {at === 'claude' ? (
        <Suspense fallback={<p className="dlg__loading">One moment…</p>}><ClaudePlays look="inset" onBack={toHub} /></Suspense>
      ) : page ? <PageView key={page.id} page={page} onBack={toHub} onClose={onComplete} /> : (
        <div className="tut">
          <div className="tut__head"><h2>How to play</h2></div>
          {showMe && (
            <button type="button" className="tut__show" onClick={showMe}>
              <Icon name="play" size={26} /><strong>Show me</strong><small aria-hidden="true">{onReplayGuide ? 'on this map' : 'on a practice map'}</small>
            </button>
          )}
          <button type="button" className="tut__claude" data-page="claude" onClick={() => setAt('claude')}><Icon name="eye" size={22} />Let your LLM play</button>
          <div className="tut__tiles" role="group" aria-label="The rules">
            {PAGES.map(({ id, tile, icon }) => (
              <button key={id} type="button" data-page={id} onClick={() => setAt(id)}><Icon name={icon} size={28} /><span>{tile}</span></button>
            ))}
          </div>
          <div className="tut__foot"><button type="button" className="ui-btn ui-btn--primary" onClick={onComplete}>Continue</button></div>
        </div>
      )}
    </div>
  );
};

export default Tutorial;
