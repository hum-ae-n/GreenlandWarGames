import type { FactionId, GameState } from '../../types/game';
import type { ActionCost } from '../../game/rules';
import { apAllowance, apOf } from '../../game/rules';
import type { Dispatch } from '../../game/session';
import { describeCost, relationOf } from '../../game/commands/effects';
import { SUPPORT, campaignsIn, describeVote } from '../../game/support';
import type { Campaign } from '../../game/support';
import { inText } from '../goals/alerts';
import { FACTION_VISUALS } from '../../ui/factionVisuals';
import { OrderIcon } from './OrderIcon';
import type { OrderNote } from './useOrder';
import './OrderBits.css';

/** Pieces shared by the panels where orders are given. */

export const ActionPips: React.FC<{ game: GameState }> = ({ game }) => {
  const left = apOf(game, game.playerFaction);
  const total = Math.max(apAllowance(game, game.playerFaction), left);
  return (
    <span className="zone-pips" role="img" aria-label={`${left} of ${total} action points left`}>
      {Array.from({ length: total }, (_, i) => (
        <span key={i} className={`zone-pip ${i < left ? 'zone-pip-on' : ''}`} />
      ))}
      <span className="zone-pips-text" aria-hidden="true">{left} AP</span>
    </span>
  );
};

/** True when an order fails only because every action point of this turn is spent. NoActionsNote says so once for all of them. */
export const isSpent = (game: GameState, reason: string | undefined): boolean =>
  !!reason && apOf(game, game.playerFaction) <= 0 && /^No action points left/.test(reason);

/** Said once above the orders when no action point is left. Nothing while there is one. */
export const NoActionsNote: React.FC<{ game: GameState; dispatch: Dispatch }> = ({ game, dispatch }) =>
  game.outcome || apOf(game, game.playerFaction) > 0 ? null : (
    <div className="zone-spent" role="status">
      <OrderIcon name="answer" size={16} />
      <span>No action points left</span>
      <button type="button" onClick={() => dispatch({ type: 'end_turn' })}>End turn</button>
    </div>
  );

export const CostTags: React.FC<{ cost: ActionCost }> = ({ cost }) => (
  <span className="zone-costs">
    {cost.ap > 0 && <span className="zone-cost zone-cost-ap">{cost.ap} AP</span>}
    {!!cost.ip && <span className="zone-cost"><OrderIcon name="influence" size={12} />{cost.ip} influence</span>}
    {!!cost.eo && <span className="zone-cost"><OrderIcon name="economy" size={12} />{cost.eo} economy</span>}
    {!!cost.legitimacy && (
      <span className="zone-cost"><OrderIcon name="legitimacy" size={12} />{cost.legitimacy} legitimacy</span>
    )}
    {!cost.ap && !cost.ip && !cost.eo && !cost.legitimacy && <span className="zone-cost">Free</span>}
  </span>
);

/** The same cost as one line of text, for cards where space is short. */
export const CostLine: React.FC<{ cost: ActionCost }> = ({ cost }) => {
  const rest = describeCost(cost);
  return <span className="zone-cost-line">{cost.ap > 0 && <b>{cost.ap} AP</b>}{cost.ap > 0 && rest ? ', ' : ''}{rest || (cost.ap ? '' : 'Free')}</span>;
};

export const OrderNoteBox: React.FC<{ note: OrderNote | null; onDismiss: () => void }> = ({ note, onDismiss }) => (
  <div className="zone-note-slot" aria-live="polite">
    {note && (
      <div key={note.key} className={`zone-note zone-note-${note.tone}`}>
        <div className="zone-note-body">
          <strong>{note.title}</strong>
          {note.text && <span> {note.text}</span>}
          {note.lines.length > 0 && (
            <ul className="zone-note-lines">{note.lines.map((line, i) => <li key={i}>{line}</li>)}</ul>
          )}
        </div>
        <button type="button" className="zone-note-close" onClick={onDismiss} aria-label="Dismiss message">
          <OrderIcon name="close" size={14} />
        </button>
      </div>
    )}
  </div>
);

export const FactionCode: React.FC<{ faction: FactionId }> = ({ faction }) => (
  <span className="zone-code" style={{ borderColor: FACTION_VISUALS[faction].color, color: FACTION_VISUALS[faction].color }}>
    {FACTION_VISUALS[faction].code}
  </span>
);

/** What a full bar means, in words. */
const ruleOf = (game: GameState, campaigns: Campaign[], zoneId: string): string => {
  const { name } = game.zones[zoneId];
  const [first] = campaigns;
  if (campaigns.length > 1) return `The first to reach ${SUPPORT.needed} takes ${name}, without a fight.`;
  return first.by === game.playerFaction ? `At ${SUPPORT.needed} its people vote, and ${name} is yours.`
    : `At ${SUPPORT.needed} its people vote, and ${name} goes to ${inText(game, first.by)}.`;
};

/** Who is winning over the people of a zone, how far they are and when the vote could come. Nothing without a campaign. */
export const SupportMeters: React.FC<{ game: GameState; zoneId: string }> = ({ game, zoneId }) => {
  const campaigns = campaignsIn(game, zoneId);
  if (campaigns.length === 0) return null;
  const own = game.zones[zoneId].controller === game.playerFaction;
  return (
    <ul className="zone-support" aria-label="Local support">
      {campaigns.map(campaign => {
        const support = Math.round(campaign.support);
        const mine = campaign.by === game.playerFaction;
        return (
          <li key={campaign.by} style={{ '--zone-faction': FACTION_VISUALS[campaign.by].color } as React.CSSProperties}>
            <span className="zone-support-who">
              Support for {mine ? 'you' : game.factions[campaign.by].shortName} <b>{support} of {SUPPORT.needed}</b>
            </span>
            <span className="zone-support-bar" aria-hidden="true"><i style={{ width: `${support}%` }} /></span>
            <span className={`zone-support-when ${own ? 'zone-warn' : mine ? 'zone-good' : ''}`}>{describeVote(game, campaign)}</span>
          </li>
        );
      })}
      <li className="zone-support-rule">{ruleOf(game, campaigns, zoneId)}</li>
    </ul>
  );
};

interface FactionPickerProps {
  game: GameState;
  factions: FactionId[];
  value: FactionId | null;
  onChange: (faction: FactionId) => void;
  label: string;
}

export const FactionPicker: React.FC<FactionPickerProps> = ({ game, factions, value, onChange, label }) => (
  <div className="zone-picker" role="group" aria-label={label}>
    {factions.map(id => {
      const level = relationOf(game, game.playerFaction, id)?.tensionLevel ?? 'competition';
      return (
        <button
          key={id} type="button" aria-pressed={value === id} onClick={() => onChange(id)}
          className={`zone-picker-btn ${value === id ? 'zone-picker-on' : ''}`}
          style={{ '--zone-faction': FACTION_VISUALS[id].color } as React.CSSProperties}
        >
          <span className="zone-picker-name">{game.factions[id].shortName}</span>
          <span className={`zone-level zone-level-${level}`}>{level}</span>
        </button>
      );
    })}
  </div>
);
