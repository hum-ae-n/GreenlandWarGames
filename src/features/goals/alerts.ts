// What needs the player's eye now, the most urgent first. The match goes in, a list comes out.
import { crisisPending, crisisTurnsLeft } from '../../game/commands/crisis';
import { finishLinesOf } from '../../game/finishLine';
import { flashpointLeader, flashpointTurnsLeft, openFlashpoints } from '../../game/flashpoints';
import type { TrayGoal } from '../../game/goals';
import { openOffers, turnsLeft } from '../../game/opportunities';
import { RULES, apOf, onceKey, wasUsed } from '../../game/rules';
import type { ActionCost } from '../../game/rules';
import type { GameSession } from '../../game/session';
import type { StepOrder } from '../../game/nextStep';
import { SUPPORT, campaignsAgainst, checkAnswer, voteOutlook } from '../../game/support';
import type { VoteOutlook } from '../../game/support';
import { threatsTo } from '../../game/threats';
import { ultimatumOf } from '../../game/ultimatum';
import type { FactionId, GameState } from '../../types/game';
import { stepKit } from './step';

export type AlertKind = 'vote' | 'attack' | 'watch' | 'crisis' | 'offer' | 'contest';

export interface HudAlert {
  id: string;
  kind: AlertKind;
  /** Higher comes first. */
  urgency: number;
  /** This turn decides it. */
  last: boolean;
  title: string;
  /** One short line. */
  text: string;
  /** The rest of the story, for whoever asks. */
  more?: string;
  /** Only for a vote: whose campaign it is, how far it is, and whether it can be answered now. `why` is what stands on the button when it cannot. */
  vote?: { by: FactionId; support: number; turn: number; ok: boolean; why?: string; cost: ActionCost };
  zoneId?: string;
  /** The offer behind it: the one that is about to end, or the one in which an attack with a demand is answered. A press leads there and not to the zone. */
  offerId?: string;
  /** Others of the same kind that share this line, the most urgent first. */
  others?: HudAlert[];
}

/** "the USA", "China": as it stands inside a sentence. */
export const inText = (state: GameState, faction: FactionId): string =>
  `${faction === 'usa' || faction === 'eu' ? 'the ' : ''}${state.factions[faction].shortName}`;

const count = (n: number, word: string): string => `${n} ${word}${n === 1 ? '' : 's'}`;

/** Something nobody can change any more gives way to what can still be saved. */
const TOO_LATE = 30;
const ANSWERED = 12;

/** Never more lines than this. Ten alarms at once are none. */
export const MOST_LINES = 4;

/** How a campaign in one of the player's zones can still be stopped. "Nothing" is only said when no answer would help, however rich the player. */
const wayOut = (state: GameState, look: VoteOutlook, noActions: boolean): string => {
  if (look.canStop) {
    const ends = `${count(look.orders, 'answer')} ${look.orders === 1 ? 'ends' : 'end'} it.`;
    return look.unpaid && look.voteTurn === state.turn + 1 ? `${ends} The first one has to be paid for next turn at the latest.` : ends;
  }
  if (!look.unpaid) return 'Nothing can stop it now.';
  return noActions ? 'An answer would still help, but there is nobody left to send.' : 'An answer would still help, but the treasury has other plans.';
};

/** Why the answer cannot be given, in the few words a button has room for. */
const whyNot = (state: GameState, zoneId: string, support: number, { ap, ip = 0, eo = 0 }: ActionCost): string => {
  const me = state.playerFaction;
  const { influencePoints, economicOutput } = state.factions[me].resources;
  if (support >= SUPPORT.needed) return 'Too late, they have made up their minds';
  if (wasUsed(state, onceKey(me, 'answer', zoneId))) return 'Answered this turn';
  if (apOf(state, me) < ap) return 'No actions left';
  if (economicOutput < eo) return `${eo} economy, you have ${Math.floor(economicOutput)}`;
  return influencePoints < ip ? `${ip} influence, you have ${Math.floor(influencePoints)}` : 'Not under these rules';
};

const votes = (state: GameState): HudAlert[] =>
  campaignsAgainst(state, state.playerFaction).flatMap((campaign): HudAlert[] => {
    const { zoneId, by } = campaign;
    const look = voteOutlook(state, campaign);
    const turn = look.voteTurn;
    if (turn > RULES.maxTurns || state.zones[zoneId]?.controller !== state.playerFaction) return [];
    const last = turn <= state.turn;
    const support = Math.round(campaign.support);
    const { ok, cost } = checkAnswer(state, state.playerFaction, zoneId);
    return [{
      id: `vote:${zoneId}:${by}`, kind: 'vote', zoneId, last,
      urgency: (last ? 100 : turn === state.turn + 1 ? 84 : 66) + support / 20 - (support >= SUPPORT.needed ? TOO_LATE : 0)
        // Said and done for this turn: a zone that still waits for an answer goes first.
        - (wasUsed(state, onceKey(state.playerFaction, 'answer', zoneId)) ? ANSWERED : 0),
      title: state.zones[zoneId].name,
      text: `Votes ${last ? 'when this turn ends' : `on turn ${turn}`}. ${state.factions[by].shortName} at ${support} of ${SUPPORT.needed}.`,
      more: `At ${SUPPORT.needed} the zone is ${inText(state, by)}'s. ${wayOut(state, look, apOf(state, state.playerFaction) < cost.ap)}`,
      vote: { by, support, turn, ok, ...(ok ? {} : { why: whyNot(state, zoneId, campaign.support, cost) }), cost },
    }];
  });

/** Forces in reach of the player's zones: one line for all of them. They have been there for years, and most of them only look. */
const watchers = (state: GameState, zoneIds: { zoneId: string; by: FactionId }[]): HudAlert[] => {
  const [first, ...others] = zoneIds;
  if (!first) return [];
  const more = others.length > 0 ? `. ${others.length === 1 ? 'One more of your zones has' : `${others.length} more of your zones have`} company too` : '';
  return [{
    id: `threat:${first.zoneId}`, kind: 'watch', zoneId: first.zoneId, last: false, urgency: 40,
    title: state.zones[first.zoneId].name, text: `${state.factions[first.by].shortName} has forces in reach${more}`,
  }];
};

/** An announced attack. When its price is still open, that is the news: the zone and the date are known. */
const attack = (state: GameState, zoneId: string, by: FactionId): HudAlert => {
  const name = state.factions[by].shortName;
  const threat = { id: `threat:${zoneId}`, kind: 'attack' as const, zoneId, last: true, urgency: 98, title: state.zones[zoneId].name };
  const demand = ultimatumOf(state);
  if (!demand || demand.zoneId !== zoneId || demand.by !== by || demand.answered === 'paid') return { ...threat, text: `${name} may attack when this turn ends` };
  return demand.answered === 'open'
    ? { ...threat, offerId: demand.offerId, text: `${name} demands ${demand.demand}, or attacks (${demand.odds}%)` }
    : { ...threat, text: `You told ${name} no. It attacks when this turn ends: ${demand.odds}%` };
};

/**
 * The alert that takes the closed strip of a phone from the next step: something of the player's goes tonight, and an order can still keep it.
 * Whatever cannot be helped, was answered already, or only runs out keeps its place in the badge. What the line asks for itself is said by the line, which has the button.
 */
export const stripAlert = (alerts: HudAlert[], line?: StepOrder | null): HudAlert | null =>
  alerts.find(({ last, kind, vote, zoneId }) => last && (kind === 'attack' || (kind === 'vote' && !!vote?.ok))
    && !(line?.ok && line.zoneId === zoneId && line.command && ['answer_campaign', 'zone_action'].includes(line.command.type))) ?? null;

/** One line for each kind: the most urgent of them speaks, and the others wait behind it. */
const inLines = (alerts: HudAlert[]): HudAlert[] =>
  alerts.filter((alert, i) => alerts.findIndex(a => a.kind === alert.kind) === i).map(alert => {
    const others = alerts.filter(a => a.kind === alert.kind && a !== alert);
    return others.length > 0 ? { ...alert, others } : alert;
  });

/**
 * What needs an eye, the most urgent first, one line for each kind and never more than four in all.
 * Offers that can wait stay out: they have a badge and a place of their own under Actions.
 * `asked` is the goal for this turn: what it already asks for is not said twice. `soon` is the one for the next turns.
 * `line` is the order of the line to win by, which has offers of its own.
 */
export const alertsFor = (session: GameSession, asked?: TrayGoal, soon?: TrayGoal, line = stepKit.get()?.nextStepOf(session)?.order): HudAlert[] => {
  const { game } = session;
  if (game.outcome) return [];
  const told = line?.command?.type === 'take_opportunity' ? line.command.opportunityId : null;
  const task = asked?.status === 'open' ? asked.task : null;
  const crisis = game.activeCrisis && !crisisPending(game) ? game.activeCrisis : null;
  const wait = crisis ? crisisTurnsLeft(crisis) - 1 : 0;
  const open = ultimatumOf(game)?.answered === 'open' ? ultimatumOf(game)!.zoneId : null;
  const threats = threatsTo(game, game.playerFaction)
    // The goal asks for a stronger garrison. A demand is another question, so it is still said here.
    .filter(t => t.zoneId === open || !((task?.kind === 'guard' || task?.kind === 'fortify') && task.zoneId === t.zoneId));
  const attacks = threats.filter(t => t.level === 'danger').map(t => attack(game, t.zoneId, t.by));
  const all: HudAlert[] = [
    ...votes(game),
    ...(crisis ? [{
      id: `crisis:${crisis.id}`, kind: 'crisis' as const, last: wait <= 0, urgency: wait <= 0 ? 97 : 72,
      title: crisis.title, text: wait <= 0 ? 'Runs out when this turn ends' : `${count(wait, 'more turn')} to answer`,
    }] : []),
    ...attacks,
    ...watchers(game, threats.filter(t => t.level !== 'danger')),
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
      // A rival at the player's goal has the line, and is only said here while a countdown has the place of the line.
      .filter(o => turnsLeft(game, o) <= 1 && o.id !== told && (o.kind !== 'counter' || finishLinesOf(session).length > 0) && !(task?.kind === 'offer' && task.offerId === o.id) && !attacks.some(a => a.offerId === o.id))
      .map((o): HudAlert => ({
        id: `offer:${o.id}`, kind: 'offer', offerId: o.id, last: true, urgency: o.kind === 'counter' ? 76 : 64, title: o.title,
        text: o.kind === 'counter' ? 'Last turn to answer it' : 'Last turn to take it',
      })),
  ].sort((a, b) => b.urgency - a.urgency || a.id.localeCompare(b.id));
  return inLines(all).slice(0, MOST_LINES);
};
