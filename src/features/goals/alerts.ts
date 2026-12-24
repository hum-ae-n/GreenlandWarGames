// What needs the player's eye now, the most urgent first. Pure: the match goes in, a list comes out.
import { crisisPending, crisisTurnsLeft } from '../../game/commands/crisis';
import { flashpointLeader, flashpointTurnsLeft, openFlashpoints } from '../../game/flashpoints';
import type { TrayGoal } from '../../game/goals';
import { openOffers, turnsLeft } from '../../game/opportunities';
import { RULES } from '../../game/rules';
import type { ActionCost } from '../../game/rules';
import type { GameSession } from '../../game/session';
import { SUPPORT, campaignsAgainst, checkAnswer, voteOutlook } from '../../game/support';
import { threatsTo } from '../../game/threats';
import type { FactionId, GameState } from '../../types/game';

export type AlertKind = 'vote' | 'attack' | 'watch' | 'crisis' | 'offer' | 'contest';

export interface HudAlert {
  id: string;
  kind: AlertKind;
  /** Higher comes first. */
  urgency: number;
  /** This turn decides it. */
  last: boolean;
  title: string;
  text: string;
  /** Only for a vote: whose campaign it is, how far it is, and whether it can be answered now. */
  vote?: { by: FactionId; support: number; turn: number; ok: boolean; reason?: string; cost: ActionCost };
  zoneId?: string;
}

/** "the USA", "China": as it stands inside a sentence. */
export const inText = (state: GameState, faction: FactionId): string =>
  `${faction === 'usa' || faction === 'eu' ? 'the ' : ''}${state.factions[faction].shortName}`;

const count = (n: number, word: string): string => `${n} ${word}${n === 1 ? '' : 's'}`;

/** Something nobody can change any more gives way to what can still be saved. */
const TOO_LATE = 30;

const votes = (state: GameState): HudAlert[] =>
  campaignsAgainst(state, state.playerFaction).flatMap((campaign): HudAlert[] => {
    const { zoneId, by } = campaign;
    const { voteTurn: turn, canStop, orders } = voteOutlook(state, campaign);
    if (turn > RULES.maxTurns || state.zones[zoneId]?.controller !== state.playerFaction) return [];
    const last = turn <= state.turn;
    const support = Math.round(campaign.support);
    const { ok, reason, cost } = checkAnswer(state, state.playerFaction, zoneId);
    return [{
      id: `vote:${zoneId}:${by}`, kind: 'vote', zoneId, last,
      urgency: (last ? 100 : turn === state.turn + 1 ? 84 : 66) + support / 20 - (support >= SUPPORT.needed ? TOO_LATE : 0),
      title: `${state.zones[zoneId].name} votes ${last ? 'when this turn ends' : `on turn ${turn}`}: ${state.factions[by].shortName} ${support}%`,
      text: `At ${SUPPORT.needed} the zone is ${inText(state, by)}'s. ${
        canStop ? `${count(orders, 'answer')} ${orders === 1 ? 'ends' : 'end'} it.` : 'Nothing can stop it now.'}`,
      vote: { by, support, turn, ok, reason, cost },
    }];
  });

/** `asked` is the goal for this turn: what it already asks for is not said twice. `soon` is the one for the next turns. */
export const alertsFor = ({ game }: GameSession, asked?: TrayGoal, soon?: TrayGoal): HudAlert[] => {
  if (game.outcome) return [];
  const task = asked?.status === 'open' ? asked.task : null;
  const crisis = game.activeCrisis && !crisisPending(game) ? game.activeCrisis : null;
  const wait = crisis ? crisisTurnsLeft(crisis) - 1 : 0;
  return [
    ...votes(game),
    ...(crisis ? [{
      id: `crisis:${crisis.id}`, kind: 'crisis' as const, last: wait <= 0, urgency: wait <= 0 ? 97 : 72,
      title: crisis.title, text: wait <= 0 ? 'Runs out when this turn ends' : `${count(wait, 'more turn')} to answer`,
    }] : []),
    ...threatsTo(game, game.playerFaction)
      .filter(t => !((task?.kind === 'guard' || task?.kind === 'fortify') && task.zoneId === t.zoneId))
      .map((t): HudAlert => ({
        id: `threat:${t.zoneId}`, kind: t.level === 'danger' ? 'attack' : 'watch', zoneId: t.zoneId, last: t.level === 'danger',
        urgency: t.level === 'danger' ? 98 : 40, title: game.zones[t.zoneId].name,
        text: `${game.factions[t.by].shortName} ${t.level === 'danger' ? 'may attack when this turn ends' : 'has forces in reach'}`,
      })),
    ...openFlashpoints(game)
      .filter(f => !(soon?.task.kind === 'contest' && soon.task.flashpointId === f.id))
      .map((f): HudAlert => {
        const left = flashpointTurnsLeft(game, f);
        const ahead = flashpointLeader(f);
        return {
          id: `contest:${f.id}`, kind: 'contest', zoneId: f.zoneId, last: left <= 1, urgency: left <= 1 ? 78 : 46,
          title: `Contest for ${game.zones[f.zoneId].name}`,
          text: `${ahead === null ? 'Nobody leads' : ahead === game.playerFaction ? 'You lead' : `${game.factions[ahead].shortName} leads`}${
            left <= 1 ? ', settled this turn' : `, ${left} turns left`}`,
        };
      }),
    ...openOffers(game)
      .filter(o => !(task?.kind === 'offer' && task.offerId === o.id))
      .map((o): HudAlert => {
        const left = turnsLeft(game, o);
        return {
          id: `offer:${o.id}`, kind: 'offer', last: left <= 1, urgency: left <= 1 ? 64 : 38 - left,
          title: o.title, text: left <= 1 ? 'Last turn to take it' : `Open for ${left} turns`,
        };
      }),
  ].sort((a, b) => b.urgency - a.urgency || a.id.localeCompare(b.id));
};
