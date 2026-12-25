// One card for the treaties that are about to end, with the pen beside it. Nothing while there is none.
// Those that run out on the same turn share a row and a button: the paperwork is one errand, not four.
import type { CSSProperties } from 'react';
import { previewCommand } from '../../game/commands';
import type { GameCommand, GameSession } from '../../game/session';
import { endingTreaties, TREATY } from '../../game/treaties';
import type { TreatyView } from '../../game/treaties';
import { factionColor } from '../../ui/factionVisuals';
import { Icon } from '../../ui/Icon';
import './contracts.css';

const renewalOf = ({ partner, name }: TreatyView): GameCommand => ({ type: 'renew_treaty', partner, name });

const COUNTS = ['two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
/** "three", and past nine "12". */
const inWords = (n: number): string => COUNTS[n - 2] ?? `${n}`;

const leftText = (turnsLeft: number | null): string => (turnsLeft === 1 ? 'last turn' : `${turnsLeft} turns left`);

export const EndingTreaties: React.FC<{ session: GameSession; send: (command: GameCommand) => unknown }> = ({ session, send }) => {
  const { game } = session;
  // What the player has ended is no news to the player.
  const ending = game.outcome ? [] : endingTreaties(game, game.playerFaction).filter(t => t.noticeBy !== game.playerFaction);
  if (ending.length === 0) return null;

  const rows = ending.map(treaty => ({ treaty, check: previewCommand(session, renewalOf(treaty)) }));
  // The soonest turn on which something can still be saved, or else just the soonest. The list comes sorted.
  const first = (rows.find(r => r.check.ok) ?? rows[0]).treaty.turnsLeft;
  const group = rows.filter(r => r.treaty.turnsLeft === first);
  const later = ending.length - group.length;
  const open = group.filter(r => r.check.ok);
  // As many as the influence covers, in the order of the list.
  const paid = open.slice(0, Math.floor(game.factions[game.playerFaction].resources.influencePoints / TREATY.renewal));
  const price = `${paid.length * TREATY.renewal} influence`;
  const label = group.length === 1 ? `Renew, ${price}`
    : paid.length < group.length ? `Renew ${paid.length} of ${group.length}, ${price}`
      : `Renew ${group.length === 2 ? 'both' : `all ${inWords(group.length)}`}, ${price}`;
  // A closed renewal states its reason, once.
  const reasons = [...new Set(group.filter(r => !r.check.ok).map(r => r.check.reason))];
  const [{ treaty }] = group;

  return (
    <div className="ct-ending" role="group" aria-label="Treaties about to end" style={{ '--ct': factionColor(treaty.partner) } as CSSProperties}>
      <Icon name="clock" size={18} />
      <span>
        {group.length === 1 ? (
          <><b>{treaty.name}</b> with {game.factions[treaty.partner].shortName}: {treaty.notice ? 'notice given, ' : ''}{leftText(first)}</>
        ) : (
          <>
            <b>{group.length} treaties</b>: {leftText(first)}. One pen will do.
            <small>{group.map(r => `${r.treaty.name} (${game.factions[r.treaty.partner].shortName})`).join(', ')}</small>
          </>
        )}
        {reasons.map(reason => <small key={reason}>{reason}</small>)}
        {later > 0 && <small>{later} more under Economy, Contracts, in less of a hurry.</small>}
      </span>
      {paid.length > 0 && (
        // One ordinary order for each: the rules need no new one.
        <button type="button" onClick={() => paid.forEach(r => send(renewalOf(r.treaty)))}>{label}</button>
      )}
    </div>
  );
};
