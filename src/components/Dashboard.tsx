import { useMemo } from 'react';
import type { FactionId } from '../types/game';
import { LEVEL_COUNT, nuclearStatus, relationsOf } from '../app/hud';
import type { RelationView } from '../app/hud';
import type { GameSession } from '../game/session';
import type { Threat } from '../game/threats';
import { crisisPending, crisisTurnsLeft } from '../game/commands/crisis';
import { flashpointLeader, flashpointTurnsLeft, openFlashpoints } from '../game/flashpoints';
import { trayGoals } from '../game/goals';
import { turnsLeft } from '../game/opportunities';
import type { Opportunity } from '../game/opportunities';
import { MAJOR_POWERS, standings } from '../game/victory';
import { FACTIONS } from '../data/factions';
import { GoalTray } from '../features/goals';
import type { GoalPlace } from '../features/goals';
import { openPanel, reopenCrisis, useApp } from '../app/store';
import { factionColor } from '../ui/factionVisuals';
import { Icon } from '../ui/Icon';
import '../app/Dashboard.css';

interface DashboardProps {
  session: GameSession;
  /** Zones of the player's that are in danger, most urgent first. */
  threats: Threat[];
  /** Offers the player can still take. */
  offers: Opportunity[];
  /** Opens that power's file: what it wants, remembers and does next. */
  onRival: (faction: FactionId) => void;
  onShowZone: (zoneId: string) => void;
  onOpenOffers: () => void;
}

const openRace = (): void => openPanel('objectives');

/** Five steps from calm to war, the current one filled as far as it has got. */
const TensionMeter: React.FC<{ relation: RelationView }> = ({ relation: { step, filled } }) => (
  <span className={`world__steps level-${step}`} aria-hidden="true">
    {Array.from({ length: LEVEL_COUNT }, (_, i) => (
      <i key={i}>
        <b style={{ transform: `scaleX(${i < step ? 1 : i === step ? Math.max(0.12, filled) : 0})` }} />
      </i>
    ))}
  </span>
);

const rivalTitle = (name: string): string => `${name}: what they want, remember and do next`;

const spoken = ({ name, level, value }: RelationView): string =>
  `${name}: ${level}, ${value} of 100. Open their file.`;

/** How the match stands: what to do next, what threatens the player, who is ahead, and how tense things are. */
export const Dashboard: React.FC<DashboardProps> = ({ session, threats, offers, onRival, onShowZone, onOpenOffers }) => {
  const { game } = session;
  const openPlace = (place: GoalPlace): void => (place === 'actions' ? onOpenOffers() : openPanel(place));
  // A reward should land where it can be seen, not behind the briefing.
  const covered = useApp(app => app.presenting !== null || app.moment !== null || app.panel !== null);
  const [now, soon] = useMemo(() => trayGoals(session), [session]);
  const table = standings(game);
  const best = Math.max(1, table[0].points);
  const relations = relationsOf(game);
  const smaller = relations.filter(r => !MAJOR_POWERS.includes(r.faction));
  const worst = smaller[0];
  const nuclear = nuclearStatus(game);
  // What the goal for this turn already asks for is not said twice.
  const asked = now.status === 'open' ? now.task : null;
  const threat = threats.find(t => !((asked?.kind === 'guard' || asked?.kind === 'fortify') && asked.zoneId === t.zoneId));
  // The tray has it already while winning it is the goal for the next turns.
  const contest = openFlashpoints(game).find(f => !(soon.task.kind === 'contest' && soon.task.flashpointId === f.id));
  const contestLeft = contest ? flashpointTurnsLeft(game, contest) : 0;
  const ahead = contest ? flashpointLeader(contest) : null;
  // The one that closes first.
  const offer = offers.filter(o => !(asked?.kind === 'offer' && asked.offerId === o.id)).sort((a, b) => a.expiresTurn - b.expiresTurn)[0];

  // Put off this turn: it is not asked again until the next, but the player may think better of it.
  const crisis = game.activeCrisis && !crisisPending(game) ? game.activeCrisis : null;
  const crisisLeft = crisis ? crisisTurnsLeft(crisis) - 1 : 0;

  return (
    <div className="world">
      <GoalTray session={session} hold={covered} onShowZone={onShowZone} onOpenRace={openRace} onOpenPlace={openPlace} />

      {crisis && (
        <section className="world__threat is-danger" aria-label="Crisis">
          <Icon name="clock" size={20} />
          <p>
            <strong>{crisis.title}</strong>
            <small>{crisisLeft <= 0 ? 'Runs out when this turn ends' : `${crisisLeft} more ${crisisLeft === 1 ? 'turn' : 'turns'} to answer`}</small>
          </p>
          <button onClick={reopenCrisis} data-guide="crisis">Answer</button>
        </section>
      )}

      {threat && (
        <section className={`world__threat is-${threat.level}`} aria-label={`Threat. ${threat.reason}`} title={threat.reason}>
          <Icon name="threat" size={20} />
          <p>
            <strong>{game.zones[threat.zoneId].name}</strong>
            <small>
              {FACTIONS[threat.by].shortName} {threat.level === 'danger' ? 'will attack' : 'in reach'}
              {threats.length > 1 && `, ${threats.length - 1} more`}
            </small>
          </p>
          <button onClick={() => onShowZone(threat.zoneId)}>Show</button>
        </section>
      )}

      {offer && (
        <section className="world__threat is-offer" aria-label="Offer">
          <Icon name="opportunity" size={20} />
          <p>
            <strong>{offer.title}</strong>
            <small>
              {turnsLeft(game, offer) <= 1 ? 'Last turn to take it' : `Open for ${turnsLeft(game, offer)} turns`}
              {offers.length > 1 && `, ${offers.length - 1} more`}
            </small>
          </p>
          <button onClick={onOpenOffers}>View</button>
        </section>
      )}

      {contest && (
        <section className="world__threat is-contest" aria-label="Contested zone" title={`The winner gets ${contest.prize}`}>
          <Icon name="contest" size={20} />
          <p>
            <strong>{game.zones[contest.zoneId].name}</strong>
            <small>
              {ahead === null ? 'Nobody leads' : ahead === game.playerFaction ? 'You lead' : `${FACTIONS[ahead].shortName} leads`}
              {contestLeft <= 1 ? ', settled this turn' : `, ${contestLeft} turns left`}
            </small>
          </p>
          <button onClick={() => onShowZone(contest.zoneId)}>Show</button>
        </section>
      )}

      <section>
        <h2><Icon name="crown" size={16} />Great powers</h2>
        <ol className="world__powers">
          {table.map(({ faction, points }, index) => {
            const relation = relations.find(r => r.faction === faction);
            const row = (
              <>
                <span className="world__rank">{index + 1}</span>
                <strong style={{ color: factionColor(faction) }}>{FACTIONS[faction].shortName}</strong>
                <span className="world__points-bar" aria-hidden="true">
                  <i style={{ transform: `scaleX(${Math.max(0, points) / best})`, background: factionColor(faction) }} />
                </span>
                <b className="world__points">{Math.round(points)}</b>
                {relation && (
                  <>
                    <TensionMeter relation={relation} />
                    <span className={`world__level level-${relation.step}`}>{relation.level}</span>
                  </>
                )}
              </>
            );
            return (
              <li key={faction}>
                {relation ? (
                  <button
                    className="world__power"
                    onClick={() => onRival(faction)}
                    title={rivalTitle(relation.name)}
                    aria-label={`Place ${index + 1}, ${Math.round(points)} points. ${spoken(relation)}`}
                  >
                    {row}
                  </button>
                ) : <div className="world__power is-me">{row}</div>}
              </li>
            );
          })}
        </ol>
      </section>

      <section className="world__climate" title="Less ice opens more water, and too little ends the match for everyone">
        <h2><Icon name="ice" size={16} />Sea ice</h2>
        <div className="world__ice-bar">
          <i style={{ transform: `scaleX(${game.globalIceExtent / 100})` }} />
        </div>
        <span>{Math.round(game.globalIceExtent)}%</span>
      </section>

      {nuclear.step > 0 && (
        <p className={`world__nuclear level-${Math.min(4, nuclear.step + 1)}`}>
          <Icon name="nuclear" size={16} />
          <span><strong>{nuclear.label}.</strong> {nuclear.cause}</span>
        </p>
      )}

      {worst && (
        <details className="world__smaller">
          <summary>
            <Icon name="chevronRight" size={16} />
            Smaller powers
            <span className={`level-${worst.step}`} title={`Worst: ${worst.name}`}>{worst.step === 0 ? 'All calm' : worst.level}</span>
          </summary>
          <ul>
            {smaller.map(relation => (
              <li key={relation.faction}>
                <button
                  className="world__relation"
                  onClick={() => onRival(relation.faction)}
                  title={rivalTitle(relation.name)}
                  aria-label={spoken(relation)}
                >
                  <strong style={{ color: factionColor(relation.faction) }}>{relation.name}</strong>
                  <TensionMeter relation={relation} />
                  <span className={`world__level level-${relation.step}`}>{relation.level}</span>
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
};
