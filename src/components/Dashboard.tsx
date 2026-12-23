import type { FactionId, GameState, TensionLevel } from '../types/game';
import { FACTIONS } from '../data/factions';
import { FACTION_VISUALS, factionColor } from '../ui/factionVisuals';
import { Icon } from '../ui/Icon';
import { standings } from '../app/hud';
import { LEADER_NAMES } from './PixelArt';
import '../app/Dashboard.css';

const LEVELS: TensionLevel[] = ['cooperation', 'competition', 'confrontation', 'crisis', 'conflict'];
const LEVEL_NAMES: Record<TensionLevel, string> = {
  cooperation: 'Cooperation',
  competition: 'Competition',
  confrontation: 'Confrontation',
  crisis: 'Crisis',
  conflict: 'Conflict',
};
const LISTED_POWERS = 4;

interface DashboardProps {
  game: GameState;
  /** Opens a conversation with that power's leader. */
  onTalk: (faction: FactionId) => void;
}

/** How the world stands: the ice, every relation and who is ahead. */
export const Dashboard: React.FC<DashboardProps> = ({ game, onTalk }) => {
  const me = game.playerFaction;
  const table = standings(game);
  const top = table.slice(0, LISTED_POWERS);
  // The player is always listed, with their true rank, however far down they are.
  const shown = top.some(s => s.faction === me) ? table.slice(0, LISTED_POWERS + 1) : [...top, ...table.filter(s => s.faction === me)];
  const best = Math.max(1, table[0]?.points ?? 1);

  const relations = game.relations
    .filter(r => r.factions.includes(me))
    .map(r => ({
      faction: r.factions[0] === me ? r.factions[1] : r.factions[0],
      level: r.tensionLevel,
      step: LEVELS.indexOf(r.tensionLevel),
      value: Math.round(r.tensionValue),
    }))
    .sort((a, b) => b.step - a.step || b.value - a.value);

  return (
    <div className="world">
      <section className="world__ice">
        <h2><Icon name="ice" size={16} />Sea ice</h2>
        <div className="world__ice-bar">
          <i style={{ transform: `scaleX(${game.globalIceExtent / 100})` }} />
        </div>
        <span>{Math.round(game.globalIceExtent)}%</span>
      </section>

      <section>
        <h2>Relations</h2>
        <ul className="world__relations">
          {relations.map(({ faction, level, step, value }) => {
            const leader = FACTION_VISUALS[faction].leader;
            return (
              <li key={faction}>
                <button
                  onClick={() => onTalk(faction)}
                  title={leader ? `Talk to ${LEADER_NAMES[leader]}` : undefined}
                  aria-label={`${FACTIONS[faction].shortName}: ${LEVEL_NAMES[level]}, ${value} of 100. Talk to their leader.`}
                >
                  <strong style={{ color: factionColor(faction) }}>{FACTIONS[faction].shortName}</strong>
                  <span className={`world__level level-${step}`}>{LEVEL_NAMES[level]}</span>
                  <span className={`world__steps level-${step}`} aria-hidden="true">
                    {LEVELS.map((name, i) => (
                      <i key={name}>
                        <b style={{ transform: `scaleX(${i < step ? 1 : i === step ? Math.max(0.08, value / 100) : 0})` }} />
                      </i>
                    ))}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      <section>
        <h2>Leading powers</h2>
        <ol className="world__powers">
          {shown.map(({ faction, name, points, rank }) => (
            <li key={faction} className={faction === me ? 'is-me' : ''}>
              <span>{rank}</span>
              <strong style={{ color: factionColor(faction) }}>{name}</strong>
              <span className="world__points-bar" aria-hidden="true">
                <i style={{ transform: `scaleX(${Math.max(0, points) / best})`, background: factionColor(faction) }} />
              </span>
              <b>{points}</b>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
};
