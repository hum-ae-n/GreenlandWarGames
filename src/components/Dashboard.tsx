import { useMemo } from 'react';
import type { CSSProperties } from 'react';
import type { FactionId } from '../types/game';
import { LEVEL_COUNT, nuclearStatus, relationsOf, victoryStatus } from '../app/hud';
import type { RelationView } from '../app/hud';
import type { GameSession } from '../game/session';
import type { Threat } from '../game/threats';
import { turnsLeft } from '../game/opportunities';
import type { Opportunity } from '../game/opportunities';
import { MAJOR_POWERS, standings } from '../game/victory';
import { FACTIONS } from '../data/factions';
import { FACTION_VISUALS, factionColor } from '../ui/factionVisuals';
import { Icon } from '../ui/Icon';
import { LEADER_NAMES } from './PixelArt';
import '../app/Dashboard.css';

interface DashboardProps {
  session: GameSession;
  /** Zones of the player's that are in danger, most urgent first. */
  threats: Threat[];
  /** Opens a conversation with that power's leader. */
  /** Offers the player can still take. */
  offers: Opportunity[];
  onTalk: (faction: FactionId) => void;
  onShowZone: (zoneId: string) => void;
  onOpenOffers: () => void;
}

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

const talkTitle = (faction: FactionId): string | undefined => {
  const { leader } = FACTION_VISUALS[faction];
  return leader ? `Talk to ${LEADER_NAMES[leader]}` : undefined;
};

const spoken = ({ name, level, value }: RelationView): string =>
  `${name}: ${level}, ${value} of 100. Talk to their leader.`;

/** How the match stands: what threatens the player, who is ahead, and how tense things are. */
export const Dashboard: React.FC<DashboardProps> = ({ session, threats, offers, onTalk, onShowZone, onOpenOffers }) => {
  const { game } = session;
  const me = game.playerFaction;
  const { goal, percent, place } = useMemo(() => victoryStatus(session), [session]);
  const table = standings(game);
  const best = Math.max(1, table[0].points);
  const relations = relationsOf(game);
  const smaller = relations.filter(r => !MAJOR_POWERS.includes(r.faction));
  const worst = smaller[0];
  const nuclear = nuclearStatus(game);
  const threat = threats[0];
  // The one that closes first.
  const offer = [...offers].sort((a, b) => a.expiresTurn - b.expiresTurn)[0];

  return (
    <div className="world">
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

      <section className="world__goal" style={{ '--you': factionColor(me) } as CSSProperties}>
        <h2><Icon name="trophy" size={16} />Your best way to win</h2>
        <p>
          <strong>{goal.name}</strong>
          <b>{percent === null ? place : `${percent}%`}</b>
        </p>
        {percent !== null && <div className="world__goal-bar"><i style={{ transform: `scaleX(${percent / 100})` }} /></div>}
        <small>{goal.note ?? goal.detail}</small>
      </section>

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
                    onClick={() => onTalk(faction)}
                    title={talkTitle(faction)}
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

      <section className="world__climate">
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
                  onClick={() => onTalk(relation.faction)}
                  title={talkTitle(relation.faction)}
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
