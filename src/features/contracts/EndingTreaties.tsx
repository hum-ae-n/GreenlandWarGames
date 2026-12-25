// A line for each treaty that is about to end, with the pen beside it. Nothing while there is none.
import type { CSSProperties } from 'react';
import { previewCommand } from '../../game/commands';
import type { GameCommand, GameSession } from '../../game/session';
import { endingTreaties, TREATY } from '../../game/treaties';
import { factionColor } from '../../ui/factionVisuals';
import { Icon } from '../../ui/Icon';
import './contracts.css';

/** The rest is one line: these stand above the orders, and nobody opens the panel for the paperwork. */
const SHOWN = 2;

export const EndingTreaties: React.FC<{ session: GameSession; send: (command: GameCommand) => unknown }> = ({ session, send }) => {
  const { game } = session;
  // What the player has ended is no news to the player.
  const ending = game.outcome ? [] : endingTreaties(game, game.playerFaction).filter(t => t.noticeBy !== game.playerFaction);
  if (ending.length === 0) return null;
  return (
    <ul className="ct-ending" aria-label="Treaties about to end">
      {ending.slice(0, SHOWN).map(({ partner, name, turnsLeft, notice }) => {
        const command: GameCommand = { type: 'renew_treaty', partner, name };
        const { ok, reason } = previewCommand(session, command);
        return (
          <li key={`${partner}|${name}`} style={{ '--ct': factionColor(partner) } as CSSProperties}>
            <Icon name="clock" size={18} />
            <span>
              <b>{name}</b> with {game.factions[partner].shortName}: {notice ? 'notice given, ' : ''}{turnsLeft === 1 ? 'last turn' : `${turnsLeft} turns left`}
              {!ok && <small>{reason}</small>}
            </span>
            {ok && <button type="button" onClick={() => send(command)}>Renew, {TREATY.renewal} influence</button>}
          </li>
        );
      })}
      {ending.length > SHOWN && <li><span>{ending.length - SHOWN} more under Economy, Contracts</span></li>}
    </ul>
  );
};
