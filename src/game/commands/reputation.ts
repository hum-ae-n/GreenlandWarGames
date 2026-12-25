import type { GameState } from '../../types/game';
import type { GameEvt } from '../events';
import { applyDecision, overallReputation } from '../reputation';
import type { DecisionType } from '../reputation';

/** What the world thinks of the player's own orders. Rivals never pass through here. */

const POLICY_DECISIONS: Record<string, [DecisionType, number]> = {
  propose_treaty: ['treaty_signed', 1],
  renew_treaty: ['treaty_signed', 0.1],
  // Ending a treaty by its own clause: a fifth of what an attack on a partner costs.
  give_notice: ['treaty_broken', 0.2],
  arctic_council_motion: ['diplomatic_success', 0.5],
  diplomatic_protest: ['diplomatic_failure', 0.4],
  resource_extraction: ['environmental_exploitation', 0.5],
  shipping_investment: ['economic_cooperation', 0.3],
  naval_patrol: ['military_aggression', 0.2],
  military_exercise: ['military_aggression', 0.3],
  show_of_force: ['military_aggression', 0.7],
  carrier_group: ['military_aggression', 0.2],
  ice_convoy: ['military_defense', 0.4],
  silk_loan: ['economic_cooperation', 0.3],
  green_standard: ['environmental_protection', 0.4],
};

const ZONE_DECISIONS: Partial<Record<string, [DecisionType, number]>> = {
  extract: ['environmental_exploitation', 0.2],
  negotiate: ['diplomatic_success', 0.2],
  invest: ['economic_cooperation', 0.5],
  pressure: ['military_aggression', 0.3],
  patrol: ['military_aggression', 0.2],
  fortify: ['military_defense', 0.4],
  blockade: ['military_aggression', 0.5],
};

/** The one place where the player's commands change reputation. Reads what the command just emitted. */
export const applyCommandReputation = (state: GameState, events: GameEvt[]): void => {
  const rep = state.playerReputation;
  if (!rep) return;
  const decide = (entry: [DecisionType, number] | undefined): void => {
    if (entry) applyDecision(rep, entry[0], entry[1]);
  };

  for (const evt of events) {
    if (evt.actor !== state.playerFaction) continue;
    switch (evt.kind) {
      case 'claim':
        decide(['territorial_claim', 0.4]);
        break;
      case 'zone_action':
        decide(ZONE_DECISIONS[evt.data.actionId]);
        break;
      case 'policy':
        if (evt.data.actionId === 'propose_treaty') {
          if (!evt.data.accepted) break;
          rep.peaceTreatiesSigned++;
          rep.treatiesHonored++;
        }
        if (evt.data.actionId === 'influence_campaign') {
          if (!evt.data.accepted) decide(['treaty_broken', 0.5]);
          break;
        }
        decide(POLICY_DECISIONS[evt.data.actionId]);
        break;
      case 'deal':
        if (evt.data.status === 'signed') decide(['economic_cooperation', 0.6]);
        if (evt.data.status === 'cancelled') {
          rep.treatiesBroken++;
          decide(['treaty_broken', 0.4]);
        }
        break;
      case 'sanction':
        decide(evt.data.status === 'imposed' ? ['economic_sanction', 0.8] : ['economic_cooperation', 0.5]);
        break;
      case 'battle': {
        const invasion = evt.data.operation === 'invasion';
        if (!invasion && evt.data.operation !== 'strike') {
          decide(['military_aggression', 0.3]);
          break;
        }
        decide(['military_aggression', invasion ? 1 : 0.7]);
        rep.humanRights = Math.max(0, rep.humanRights - (invasion ? 5 : 3));
        rep.overallReputation = overallReputation(rep);
        rep.warsDeclared++;
        if (evt.data.captured) rep.zonesConquered++;
        break;
      }
      default:
        break;
    }
  }
};
