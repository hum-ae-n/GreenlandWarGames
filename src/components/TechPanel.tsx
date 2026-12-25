import { useState } from 'react';
import { previewCommand } from '../game/commands';
import { techGains } from '../game/forecast';
import type { Dispatch, GameSession, PanelProps } from '../game/session';
import {
  TECH_TREE, closedBy, getAvailableTechs, getResearchSummary, hasTech, knows, rivalTechOf, shipSeller, turnsLeft, turnsToResearch, waitsForFriend,
} from '../game/technology';
import type { TechCategory, TechState, TechTier, Technology } from '../game/technology';
import { Icon } from '../ui/Icon';
import type { IconName } from '../ui/Icon';
import './TechPanel.css';

const CATEGORIES: { id: TechCategory; name: string; icon: IconName }[] = [
  { id: 'military', name: 'Military', icon: 'military' },
  { id: 'economic', name: 'Economy', icon: 'economy' },
  { id: 'diplomatic', name: 'Diplomacy', icon: 'legitimacy' },
  { id: 'infrastructure', name: 'Infrastructure', icon: 'icebreaker' },
];
const TIERS: TechTier[] = [1, 2, 3];
const ALL_TECHS = Object.values(TECH_TREE);

/** What the brochure leaves out. Shown nowhere else, so it is loaded with this panel. */
export const ASIDES: Record<string, string> = {
  arctic_warfare_doctrine: 'The first chapter is about socks. So are the second and the third.',
  naval_modernization: 'The hulls are new, and so is the coffee machine. The admirals asked about them in the other order.',
  offshore_drilling: 'The platform stands in ninety metres of water and four metres of paperwork.',
  arctic_shipping_routes: 'The new charts show where the ice is. The old ones showed where it was polite.',
  arctic_council_influence: 'Somebody has finally learned which button turns the microphone on. It is considered an advantage.',
  indigenous_partnerships: 'Ask first, dig later. The method is thousands of years old and still counts as an innovation.',
  polar_research_stations: 'Everybody may read the data. So far, that has kept the generals away.',
  listening_stations: 'Eleven antennas, one thermometer. The thermometer is for visitors.',
  arctic_ports: 'Open all year. The tide was consulted, and comes twice a day.',
  submarine_fleet: 'Nobody will know that they are there. The press release has been classified for that reason.',
  missile_defense: 'It can tell a missile from a goose. The goose has asked how sure we are.',
  special_operations: 'They ski in at night, unseen. In June they wait about four months for it.',
  deep_sea_mining: 'Robots collect stones from the sea floor. The committee that wants them back meets in spring.',
  lng_infrastructure: 'First the gas is made very cold. It had been told that this would not be a problem here.',
  nuclear_icebreakers: 'Three ministers will launch it, two of them before it floats.',
  friendly_icebreakers: 'The manual is excellent and in another language. So is the off switch.',
  intelligence_network: 'It hears everything. Most of it is about lunch.',
  diplomatic_corps: 'They can say no in nine ways, and seven of them sound like yes.',
  arctic_bases: 'There is a runway, a radar and a visitor book. Nobody has signed the visitor book on purpose.',
  satellite_network: 'It sees the whole Arctic, all the time. It has seen what you did with the fence.',
  hypersonic_missiles: 'They arrive before the warning, the apology and the lawyer.',
  autonomous_drones: 'They decide everything by themselves. So far they have decided to stay in the hangar.',
  arctic_renewables: 'The wind has been free up here for ages. Now it has a meter, a brand and a loyalty card.',
  rare_earth_processing: 'They are neither rare nor earth. That was already the most honest part of the business.',
  arctic_treaty_system: 'You write the rules. Everybody else gets to choose the font.',
  soft_power_projection: 'A film, a song and a cooking show. The seal in the third episode is a contractor.',
  ice_resistant_megastructures: 'A whole city that floats. The ice under it has been told not to take it personally.',
  quantum_communications: 'Nobody can read the messages, including, on Mondays, those they are for.',
};

const turns = (n: number): string => `${n} ${n === 1 ? 'turn' : 'turns'}`;

const nameOf = (id: string): string => {
  const words = id.replace(/_/g, ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
};

/** Each effect as a rule, and under it what it changes in this match today. */
const Gains: React.FC<{ session: GameSession; techId: string }> = ({ session, techId }) => (
  <ul className="tech__effects" aria-label="What it does">
    {techGains(session, techId).map(({ effect, text, now, idle }) => (
      <li key={effect} className={idle ? 'is-idle' : undefined}>
        {text}
        {now && <small>{now}</small>}
      </li>
    ))}
  </ul>
);

type Status = 'done' | 'current' | 'open' | 'locked' | 'closed';

const statusOf = (tech: Technology, state: TechState, open: Set<string>): Status =>
  hasTech(state, tech.id) ? 'done' : state.currentResearch === tech.id ? 'current'
    : closedBy(state, tech.id) !== null ? 'closed' : open.has(tech.id) ? 'open' : 'locked';

/** What it builds on. Where one of a pair will do, both are named until one is there. */
const Needs: React.FC<{ tech: Technology; state: TechState }> = ({ tech, state }) => (tech.prerequisites.length === 0 ? null : (
  <p className="tech__needs">
    Builds on{' '}
    {tech.prerequisites.map((id, i) => {
      const other = rivalTechOf(id);
      const had = [id, other].filter((x): x is string => !!x && hasTech(state, x));
      const names = (had.length > 0 ? had.slice(0, 1) : other ? [id, other] : [id]).map(x => TECH_TREE[x]?.name ?? nameOf(x));
      return (
        <span key={id}>
          {i > 0 && ', '}
          <b className={knows(state, id) ? 'is-met' : ''}>{names.join(' or ')}</b>
        </span>
      );
    })}
  </p>
));

const Price: React.FC<{ session: GameSession; tech: Technology }> = ({ session, tech }) => (
  <p className="tech__cost">
    {tech.cost.influencePoints} influence, {tech.cost.economicOutput} economy, {turns(turnsToResearch(session.game, tech))}
  </p>
);

/** The bought icebreakers hang on a friendship, so the card says who it is today. */
const Seller: React.FC<{ session: GameSession }> = ({ session: { game } }) => {
  const seller = shipSeller(game);
  return (
    <p className={`tech__seller${seller ? '' : ' is-idle'}`}>
      Progress only counts on turns when you cooperate with at least one power that has a harbour.{' '}
      {seller ? `Today ${game.factions[seller].shortName} would deliver.` : 'Today nobody would deliver.'}
    </p>
  );
};

const UnderWay: React.FC<{ session: GameSession; tech: Technology; dispatch: Dispatch }> = ({ session, tech, dispatch }) => (
  <>
    <div className="tech__progress">
      <i style={{ transform: `scaleX(${1 - turnsLeft(session.tech) / turnsToResearch(session.game, tech)})` }} />
    </div>
    {waitsForFriend(session.game, session.tech) && (
      <p className="tech__reason">The ships are waiting for you to have a friend. Get one power back to cooperation.</p>
    )}
    <div className="tech__action">
      <button className="ui-btn" onClick={() => dispatch({ type: 'cancel_research' })}>Cancel research</button>
    </div>
  </>
);

/** On a low screen the question opens below the edge. */
const intoView = (box: HTMLElement | null): void => box?.scrollIntoView({ block: 'nearest' });

/** Two answers to one question, side by side: what each gives in this match, and what is gone with the choice. */
const Fork: React.FC<{ session: GameSession; ids: [string, string]; picked: string; open: Set<string>; dispatch: Dispatch }> =
  ({ session, ids, picked, open, dispatch }) => {
    const { tech } = session;
    const [asking, setAsking] = useState<string | null>(null);
    const undecided = ids.every(id => !hasTech(tech, id) && tech.currentResearch !== id);
    return (
      <section className="tech__fork" aria-label={`One of two: ${TECH_TREE[ids[0]].name} or ${TECH_TREE[ids[1]].name}`}>
        <h3>{undecided ? 'One of these two' : 'You have chosen'}</h3>
        {undecided && <p className="tech__flavor">You can research one. The other closes for the rest of the match. Later projects accept either.</p>}
        <div className="tech__halves">
          {ids.map((id, i) => {
            const item = TECH_TREE[id];
            const other = TECH_TREE[ids[1 - i]];
            const status = statusOf(item, tech, open);
            const closed = closedBy(tech, id);
            const check = previewCommand(session, { type: 'start_research', techId: id });
            return (
              <article key={id} className={`tech__half is-${status}${picked === id ? ' is-picked' : ''}`}>
                <h4>{item.name}</h4>
                {closed ? <p className="tech__closed"><Icon name="lock" size={16} />{closed}</p> : (
                  <>
                    <p>{item.description}.</p>
                    <p className="tech__flavor">{ASIDES[id]}</p>
                  </>
                )}
                <Gains session={session} techId={id} />
                {!closed && <Needs tech={item} state={tech} />}
                {!closed && status !== 'done' && <Price session={session} tech={item} />}
                {!closed && status !== 'done' && id === 'friendly_icebreakers' && <Seller session={session} />}
                {status === 'done' && <p className="tech__done"><Icon name="check" size={18} />Complete and in effect</p>}
                {status === 'current' && <UnderWay session={session} tech={item} dispatch={dispatch} />}
                {(status === 'open' || status === 'locked') && (
                  asking === id && check.ok ? (
                    <div className="tech__sure" role="group" aria-label="Are you sure?" ref={intoView}>
                      <p>This closes <strong>{other.name}</strong>. Only cancelling before it is finished opens it again.</p>
                      <button className="ui-btn ui-btn--primary" autoFocus onClick={() => { setAsking(null); dispatch({ type: 'start_research', techId: id }); }}>
                        Yes, start this one
                      </button>
                      <button className="ui-btn" onClick={() => setAsking(null)}>Not yet</button>
                    </div>
                  ) : (
                    <div className="tech__choose">
                      {!check.ok && <p className="tech__reason">{check.reason}</p>}
                      <button className="ui-btn ui-btn--primary" disabled={!check.ok} onClick={() => setAsking(id)}>Choose this one</button>
                    </div>
                  )
                )}
              </article>
            );
          })}
        </div>
      </section>
    );
  };

export const TechPanel: React.FC<PanelProps> = ({ session, dispatch }) => {
  const { tech } = session;
  const summary = getResearchSummary(tech);
  const open = new Set(getAvailableTechs(tech).map(t => t.id));
  const [picked, setPicked] = useState<string>(() => tech.currentResearch ?? [...open][0] ?? ALL_TECHS[0].id);
  const [category, setCategory] = useState<TechCategory>(TECH_TREE[picked].category);

  const selected = TECH_TREE[picked];
  const status = statusOf(selected, tech, open);
  const preview = previewCommand(session, { type: 'start_research', techId: picked });
  const other = rivalTechOf(picked);
  // The order of the tree, whichever half was chosen.
  const pair = other ? ALL_TECHS.filter(t => t.id === picked || t.id === other).map(t => t.id) as [string, string] : null;

  const showCategory = (id: TechCategory): void => {
    setCategory(id);
    const inCategory = ALL_TECHS.filter(t => t.category === id);
    setPicked((inCategory.find(t => t.id === tech.currentResearch) ?? inCategory.find(t => open.has(t.id)) ?? inCategory[0]).id);
  };

  return (
    <div className="tech">
      <header className="tech__head">
        <h2>Technology</h2>
        <p>
          {summary.currentTech
            ? <>Working on <strong>{summary.currentTech.name}</strong>, {turns(summary.turnsRemaining)} left</>
            : 'Nothing in progress. Pick a project: it does not cost an action point.'}
          <span>{summary.totalResearched} of {summary.totalTechs} complete</span>
        </p>
      </header>

      <div className="tech__cats" role="tablist" aria-label="Fields">
        {CATEGORIES.map(({ id, name, icon }) => (
          <button key={id} role="tab" aria-selected={category === id} onClick={() => showCategory(id)}>
            <Icon name={icon} size={18} />
            {name}
          </button>
        ))}
      </div>

      <div className={`tech__main${pair ? ' has-fork' : ''}`}>
        <div className="tech__tree">
          {TIERS.map(tier => (
            <section key={tier}>
              <h3>{tier === 3 ? 'Final tier' : `Tier ${tier}`}</h3>
              {ALL_TECHS.filter(t => t.category === category && t.tier === tier).map(t => {
                const s = statusOf(t, tech, open);
                return (
                  <button
                    key={t.id}
                    className={`tech__card is-${s}${rivalTechOf(t.id) ? ' is-half' : ''}`}
                    aria-pressed={picked === t.id}
                    onClick={() => setPicked(t.id)}
                  >
                    <strong>{t.name}</strong>
                    <span>
                      {s === 'done' && <><Icon name="check" size={14} />Complete</>}
                      {s === 'current' && <><Icon name="tech" size={14} />{turns(summary.turnsRemaining)} left</>}
                      {s === 'open' && `${t.cost.influencePoints} influence, ${t.cost.economicOutput} economy`}
                      {s === 'locked' && <><Icon name="lock" size={14} />Locked</>}
                      {s === 'closed' && <><Icon name="lock" size={14} />Closed by your choice</>}
                    </span>
                    {rivalTechOf(t.id) && (s === 'open' || s === 'locked') && <em>One of two</em>}
                  </button>
                );
              })}
            </section>
          ))}
        </div>

        {pair ? (
          <aside className="tech__detail tech__detail--fork" key={pair.join()}>
            <Fork session={session} ids={pair} picked={picked} open={open} dispatch={dispatch} />
          </aside>
        ) : (
          <aside className="tech__detail" key={picked}>
            <h3>{selected.name}</h3>
            <p>{selected.description}.</p>
            <p className="tech__flavor">{ASIDES[picked]}</p>
            <Gains session={session} techId={picked} />
            <Needs tech={selected} state={tech} />
            {status !== 'done' && <Price session={session} tech={selected} />}
            {status === 'done' && <p className="tech__done"><Icon name="check" size={18} />Complete and in effect</p>}
            {status === 'current' && <UnderWay session={session} tech={selected} dispatch={dispatch} />}
            {(status === 'open' || status === 'locked') && (
              <div className="tech__action">
                {!preview.ok && <p className="tech__reason">{preview.reason}</p>}
                <button
                  className="ui-btn ui-btn--primary"
                  disabled={!preview.ok}
                  onClick={() => dispatch({ type: 'start_research', techId: picked })}
                >
                  Start research
                </button>
              </div>
    
        )}
        </aside>
        )}
      </div>
    </div>
  );
};

export default TechPanel;
