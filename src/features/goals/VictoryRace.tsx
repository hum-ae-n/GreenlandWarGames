import type { CSSProperties } from 'react';
import { victoryRace } from '../../game/goals';
import type { GameSession } from '../../game/session';
import { endName, goalProgress, placeOf } from '../../game/victory';
import { factionColor } from '../../ui/factionVisuals';
import { FactionIcon } from '../../components/PixelArt';
import type { FactionIconId } from '../../components/PixelArt';
import './goals.css';

/** From here on a rival is close enough that the player should know what stops it. */
const CLOSE = 60;

/** The four great powers on one track, each at how far it is towards the goal it is closest to. */
export const VictoryRace: React.FC<{ session: GameSession }> = ({ session }) => {
  const { game } = session;
  const race = victoryRace(session);
  return (
    <section className="race" aria-label="The race to win">
      <ol>
        {race.map(({ faction, goal, percent, detail }) => {
          const me = faction === game.playerFaction;
          const progress = goalProgress(session, faction).find(g => g.type === goal)!;
          const held = goal !== 'points' && progress.held > 0;
          const name = me ? 'You' : game.factions[faction].shortName;
          return (
            <li
              key={faction}
              className={`${me ? 'is-me' : ''}${!me && (held || (goal !== 'points' && percent >= CLOSE)) ? ' is-close' : ''}`}
              style={{ '--power': factionColor(faction), '--at': percent / 100 } as CSSProperties}
            >
              <span className="race__who"><strong>{name}</strong><small>{placeOf(game, faction)}</small></span>
              <span
                className="race__track" role="progressbar" aria-label={`${name}: ${endName(goal)}`}
                aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}
              >
                <i />
                <span className="race__flag"><FactionIcon faction={faction as FactionIconId} size={26} /></span>
              </span>
              <span className="race__goal">
                <strong>{endName(goal)}</strong> {detail}.
                {held && ` Held ${progress.held} of ${progress.needed} turns.`}
                {!me && (held || (goal !== 'points' && percent >= CLOSE)) && <em> {progress.counter}</em>}
              </span>
            </li>
          );
        })}
      </ol>
      <p className="race__note">Each power is shown with the goal it is closest to and can still reach. The right end wins.</p>
    </section>
  );
};
