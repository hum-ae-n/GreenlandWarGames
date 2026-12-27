// Grand projects: what each one is, how far the race has gone, and the next stage behind one button.
import { useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { previewCommand } from '../../game/commands';
import { grandProjectCost, grandProjectViews, nextWaveTurn, projectRefund, siteFor } from '../../game/grandProjects';
import type { GrandProjectView } from '../../game/grandProjects';
import type { GameSession, PanelProps } from '../../game/session';
import type { FactionId, GameState } from '../../types/game';
import { factionColor } from '../../ui/factionVisuals';
import { Icon } from '../../ui/Icon';
import { Emblem } from '../acts/Emblem';
import { More } from '../feedback/More';
import { Sign } from '../feedback/Signs';
import { Burst, CountUp } from '../juice';
import { CostTags, isSpent } from '../zone/OrderBits';
import { Fold } from '../opportunities/Fold';
import { iconOf } from './icons';
import './projects.css';

interface LaneProps {
  name: string;
  color: string;
  paid: number;
  steps: readonly string[];
  /** The stage that can be paid next glows. */
  next?: boolean;
}

/** One power's stages as a row of blocks. */
const Lane: React.FC<LaneProps> = ({ name, color, paid, steps, next }) => (
  <div className="gp-lane" style={{ '--gp-lane': color } as CSSProperties}>
    <span className="gp-lane-name">{name}</span>
    <span className="gp-blocks" role="img" aria-label={`${name}: ${paid} of ${steps.length} stages paid`}>
      {steps.map((step, i) => (
        <span key={step} title={step} className={`gp-block${i < paid ? ' gp-block-on' : ''}${next && i === paid ? ' gp-block-next' : ''}`} />
      ))}
    </span>
    <span className="gp-lane-count" aria-hidden="true">{paid}/{steps.length}</span>
  </div>
);

/** One sentence on where the race stands, so nobody has to compare blocks. */
const raceLine = (game: GameState, { info, yours, rival }: GrandProjectView): string => {
  if (!rival) return yours > 0 ? 'Nobody else has started.' : 'Nobody has started yet.';
  const name = game.factions[rival.faction].shortName;
  const missing = info.stages - rival.paid;
  if (missing === 1) return `${name} needs one more stage.`;
  if (yours === rival.paid) return `You and ${name} are level.`;
  return yours > rival.paid ? `You lead ${name} by ${yours - rival.paid}.` : `${name} leads you by ${rival.paid - yours}.`;
};

interface CardProps {
  session: GameSession;
  view: GrandProjectView;
  /** Counts the stages the player has paid since the cards opened. */
  paidRun: number;
  onPay: (projectId: string) => void;
  onShowZone?: (zoneId: string) => void;
}

const ShowButton: React.FC<{ zoneId: string; name: string; onShowZone?: (zoneId: string) => void }> = ({ zoneId, name, onShowZone }) =>
  onShowZone ? (
    <button type="button" className="gp-show" onClick={() => onShowZone(zoneId)} aria-label={`Show ${name} on the map`}>
      <Icon name="locate" size={18} />Show on map
    </button>
  ) : null;

const ProjectCard: React.FC<CardProps> = ({ session, view, paidRun, onPay, onShowZone }) => {
  const { game } = session;
  const { info, state, yours, rival } = view;
  const me = game.playerFaction;
  const check = previewCommand(session, { type: 'fund_project', projectId: info.id });
  const cost = grandProjectCost(game, me, info.id);
  const zoneId = state.zoneId ?? siteFor(game, me, info.id);
  const place = game.zones[zoneId].name;
  const steps = info.steps;
  const last = yours === steps.length - 1;
  const danger = !!rival && steps.length - rival.paid === 1;
  return (
    <article className={`gp-card${danger ? ' gp-card-danger' : ''}`} aria-labelledby={`gp-${info.id}`}>
      <header className="gp-head">
        <span className="gp-badge" aria-hidden="true"><Icon name={iconOf(info.id)} size={22} /></span>
        <div>
          <h4 id={`gp-${info.id}`}>{info.name}</h4>
          <span className="gp-place">{state.zoneId ? `Rising in ${place}` : `Would stand in ${place}`}</span>
        </div>
        <span className="gp-points"><b>{info.points}</b> points</span>
      </header>

      <p className="gp-reward"><Icon name="trophy" size={16} />{info.reward}</p>

      <div className="gp-race">
        <Lane name="You" color={factionColor(me)} paid={yours} steps={steps} next={check.ok} />
        {rival && (
          <Lane name={game.factions[rival.faction].shortName} color={factionColor(rival.faction)} paid={rival.paid} steps={steps} />
        )}
        <p className="gp-race-line">{raceLine(game, view)}</p>
      </div>

      <div className="gp-pay-slot">
        <button type="button" className={`gp-pay${last ? ' gp-pay-last' : ''}`} disabled={!check.ok} onClick={() => onPay(info.id)}>
          <span className="gp-pay-label">{last ? 'Finish it: ' : `Stage ${yours + 1}: `}{steps[yours].toLowerCase()}</span>
          <CostTags cost={cost} />
          {cost.ap === 0 && <span className="gp-free">The first stage this turn takes no action point</span>}
          {!check.ok && !isSpent(game, check.reason) && <span className="gp-reason"><Icon name="lock" size={14} />{check.reason}</span>}
        </button>
        <Burst run={paidRun} size={last ? 'large' : 'medium'} tone="gold" />
      </div>

      <footer className="gp-foot">
        <span className="gp-left">
          Still to pay: <CountUp value={(steps.length - yours) * (cost.eo ?? 0)} silent /> economy, <CountUp value={(steps.length - yours) * (cost.ip ?? 0)} silent /> influence
        </span>
        {state.zoneId && <ShowButton zoneId={zoneId} name={place} onShowZone={onShowZone} />}
      </footer>
    </article>
  );
};

const FinishedCard: React.FC<Pick<CardProps, 'session' | 'view' | 'onShowZone'>> = ({ session, view, onShowZone }) => {
  const { game } = session;
  const { info, state } = view;
  const owner = state.owner as FactionId;
  const mine = owner === game.playerFaction;
  const place = state.zoneId ? game.zones[state.zoneId].name : '';
  return (
    <article className={`gp-done${mine ? ' gp-done-mine' : ''}`} style={{ '--gp-lane': factionColor(owner) } as CSSProperties}>
      <span className="gp-badge" aria-hidden="true"><Icon name={iconOf(info.id)} size={20} /></span>
      <div>
        <h4>{info.name}</h4>
        <p>
          <strong>{mine ? 'Yours' : `Owned by ${game.factions[owner].shortName}`}</strong>, {info.points} points, in {place}.
          {mine ? ` ${info.reward}` : ' Take the zone and it is yours.'}
        </p>
      </div>
      {state.zoneId && <ShowButton zoneId={state.zoneId} name={place} onShowZone={onShowZone} />}
    </article>
  );
};

/** The rest is one press away, so that the policies stay in view. */
/** Three turns after the first of them opened. */
const SEEN_FROM = 6;
const FIRST_ROWS = 2;

export type ProjectCardsProps = PanelProps & { onShowZone?: (zoneId: string) => void };

export const ProjectCards: React.FC<ProjectCardsProps> = ({
  session, dispatch, onShowZone,
}) => {
  const { game } = session;
  const views = game.outcome ? [] : grandProjectViews(game);
  const [runs, setRuns] = useState<Record<string, number>>({});
  const [news, setNews] = useState<{ title: string; text: string; big: boolean; turn: number } | null>(null);
  const banner = useRef<HTMLDivElement>(null);
  const [cheer, setCheer] = useState(0);
  const [all, setAll] = useState(false);

  const shown = news && news.turn === game.turn ? news : null;
  useEffect(() => {
    if (cheer > 0) banner.current?.scrollIntoView({ block: 'nearest' });
  }, [cheer]);

  if (game.outcome) return null;

  const pay = (projectId: string): void => {
    const result = dispatch({ type: 'fund_project', projectId });
    const evt = result.events.find(e => e.kind === 'project' && e.scope === 'you');
    const big = evt?.kind === 'project' && evt.data.status === 'finished';
    setNews({ turn: game.turn, big, title: evt?.title ?? 'Not paid', text: evt?.text ?? result.reason ?? '' });
    if (!result.ok) return;
    setRuns(current => ({ ...current, [projectId]: (current[projectId] ?? 0) + 1 }));
    if (big) setCheer(n => n + 1);
  };

  // A race about to be lost comes first, then what the player has begun.
  const heat = ({ info, yours, rival }: GrandProjectView): number => (rival && info.stages - rival.paid === 1 ? 100 : 0) + yours * 10 + (rival?.paid ?? 0);
  const open = views.filter(v => !v.state.owner).sort((a, b) => heat(b) - heat(a));
  // Once they have been seen, only what the player has begun or is about to lose keeps its row.
  const front = game.turn >= SEEN_FROM ? open.filter(v => heat(v) >= 10) : open;
  const listed = all ? open : front.slice(0, FIRST_ROWS);
  const behind = open.length - listed.length;
  const done = views.filter(v => v.state.owner);
  const wave = nextWaveTurn(game);
  const grant = game.projectGrants?.[game.playerFaction] ?? 0;

  return (
    <section className="gp" aria-label="Grand projects" data-guide="projects">
      <header className="gp-title">
        <h3><Icon name="project" size={20} />Grand projects</h3>
        {wave !== null && <span className="gp-wave"><Icon name="lock" size={14} />Turn {wave}<span className="sign__sr"> opens {open.length + done.length > 0 ? 'more' : 'the first two'}</span></span>}
        <More about="grand projects" small className="gp-rules">
          <p>
            One stage a turn each. The first power to pay them all owns it,{' '}
            {projectRefund(session.game, session.game.playerFaction) === 0
              ? 'and you get nothing back if a rival is first.'
              : 'and the others get half their money back.'}{' '}
            Whoever takes the zone later takes the project too.
          </p>
        </More>
      </header>
      {grant > 0 && (
        <p className="gp-grant"><Icon name="coins" size={18} />{grant === 1 ? 'Next stage' : `Next ${grant} stages`} at half price</p>
      )}
      <div className="gp-news-slot" aria-live="polite" ref={banner}>
        {shown && (
          <div className={`gp-news${shown.big ? ' gp-news-big' : ''}`} key={`${shown.title}${shown.text}`}>
            <p><strong>{shown.title}</strong> {shown.text}</p>
          </div>
        )}
        <Burst run={cheer} size="large" tone="gold" />
      </div>
      <div className="gp-list">
        {listed.map(view => {
          const { info, yours, rival } = view;
          const danger = !!rival && info.stages - rival.paid === 1;
          return (
            <Fold
              key={info.id} icon={iconOf(info.id)} title={info.name} accent={danger ? 'var(--bad)' : 'var(--warn)'} urgent={danger}
              badge={<Sign value={String(info.points)} what="points" />}
              note={(
                <span className="gp-note">
                  <span className="sign__sr">You </span><b>{yours}/{info.stages}</b>
                  {rival && <><Emblem faction={rival.faction} size={16} /><span className="sign__sr">{game.factions[rival.faction].shortName} </span>{rival.paid}/{info.stages}</>}
                  {danger && <><Icon name="warning" size={14} /><span className="sign__sr"> one to go</span></>}
                </span>
              )}
            >
              <ProjectCard session={session} view={view} paidRun={runs[info.id] ?? 0} onPay={pay} onShowZone={onShowZone} />
            </Fold>
          );
        })}
      </div>
      {(all ? open.length > front.slice(0, FIRST_ROWS).length : behind > 0) && (
        <button type="button" className="gp-more" aria-expanded={all} onClick={() => setAll(!all)}>
          {all ? 'Fewer' : `${behind}${listed.length > 0 ? ' more' : ' open'} ${behind === 1 ? 'project' : 'projects'}`}
        </button>
      )}
      {done.map(view => <FinishedCard key={view.info.id} session={session} view={view} onShowZone={onShowZone} />)}
    </section>
  );
};
