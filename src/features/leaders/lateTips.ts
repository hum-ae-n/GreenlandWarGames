// The tips that cannot be due in the first turn: somebody about to win, a rival in the way, treaties that end, contests, projects and the last turns.
// Fetched with the other late words. app/advisorTips.ts asks for them, and sorts them in with its own.
import type { AdviceTone } from '../../app/advisorTips';
import { treasuryFull, waitingFor } from '../../app/hud';
import { FACTIONS } from '../../data/factions';
import { ambitionChoices } from '../../game/ambitions';
import { counterOf } from '../../game/countermoves';
import { finishLinesOf } from '../../game/finishLine';
import type { FinishLine } from '../../game/finishLine';
import { flashpointLeader, flashpointTurnsLeft, openFlashpoints } from '../../game/flashpoints';
import { grandProjectViews } from '../../game/grandProjects';
import { landmarkSites } from '../../game/landmarks';
import { RULES } from '../../game/rules';
import type { GameSession } from '../../game/session';
import { waitsForFriend } from '../../game/technology';
import { treatiesOf } from '../../game/treaties';
import { endName, goalProgress } from '../../game/victory';
import type { FactionId } from '../../types/game';
import type { LateKind } from './advisorWords';

/** How adviceFor takes a tip, and how it finds the advisor's words. */
export interface Desk {
  /** `nth` picks the wording where the turn would not do. */
  voice(kind: LateKind, facts?: { x?: string }, nth?: number): string;
  /** The name inside a sentence. */
  named(id: FactionId): string;
  say(id: string, tone: AdviceTone, priority: number, message: string, next: string, zoneId?: string): void;
}

const GOAL_IN_REACH = 50;
const LATE_TURN = 16;

const lowerFirst = (text: string): string => text.charAt(0).toLowerCase() + text.slice(1);
const upperFirst = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

const holdText = ({ help: [guard] }: FinishLine): string =>
  (guard ? `Hold what counts: ${lowerFirst(guard.label)}.` : 'Hold what counts until the turn ends.');

/** An order that helps against somebody else's clock, with its price. When none can be given, what is in the way. */
const stopText = ({ help, turnsLeft }: FinishLine): string => {
  const order = help.find(h => h.ok && !h.takes) ?? help.find(h => h.ok);
  if (order) return `Stop it: ${lowerFirst(order.label)}${order.price ? ` (${order.price})` : ''}.${
    order.takes ? ` It takes ${order.takes.n} ${order.takes.of}, so begin now.` : ''}`;
  const [first] = help;
  if (!first) return 'Objectives shows what it needs. Take that away.';
  return `${turnsLeft === 1 ? 'No order of ours stops it now' : 'Not this turn'}. ${first.label}: ${first.reason ?? `costs ${first.price}`}`;
};

/** Every answer by the words on its button, silence included, and no opinion on which is best. */
const answersTo = (session: GameSession, offerId: string): string => {
  const labels = session.game.opportunities?.find(o => o.id === offerId)?.options.map(o => `“${o.label}”`) ?? [];
  return `${labels.length > 0 ? labels.join(' or ') : 'Answer it'}, or let it happen. It is under Actions, with the prices.`;
};

/** The threat as somebody on our side says it, up to its first number. The rest stands on the card. */
const inOurWords = (threat: string): string => threat.split(', and ')[0].replace(/\.$/, '')
  .replace(/\byour\b/g, 'our').replace(/\b(earns|leaves) you\b/g, '$1 us').replace(/\byou\b/g, 'we');

export const lateTips = (session: GameSession, { say, voice, named }: Desk): void => {
  const { game, tech } = session;
  const me = game.playerFaction;
  const nameOf = (id: FactionId): string => FACTIONS[id].shortName;

  // Somebody is about to win early: nothing else is worth a word before that.
  const [clock] = finishLinesOf(session).filter(line => line.running);
  if (clock) {
    const kind = clock.mine ? 'finish' : clock.turnsLeft === 1 ? 'last_call' : clock.turnsLeft === 2 ? 'closer' : 'countdown';
    say('countdown', clock.mine ? 'chance' : 'urgent', clock.mine ? 91 : 99.5, voice(kind, { x: `${clock.title}.` }),
      clock.mine ? holdText(clock) : stopText(clock), clock.help.find(h => h.ok)?.zoneId);
  }

  const counter = counterOf(game);
  if (counter) {
    // They come every second turn, so counted by the turn it would be the same joke each time.
    say('counter', 'warning', 93, voice('counter', { x: `${upperFirst(named(counter.by))} is working against our ${endName(counter.goal)}: ${inOurWords(counter.threat)}.` }, game.counters?.raised),
      answersTo(session, counter.offerId), counter.zoneId);
  }

  const [ending] = treatiesOf(game, me).filter(t => t.turnsLeft !== null && t.turnsLeft <= 2 && !t.notice && game.turn + t.turnsLeft <= RULES.maxTurns);
  if (ending) {
    const when = ending.turnsLeft === 1 ? 'ends with this turn' : 'ends next turn';
    say('treaty', 'warning', ending.turnsLeft === 1 ? 86 : 75.5, voice('treaty', { x: `The ${ending.name} with ${named(ending.partner)} ${when}.` }),
      'Renew it under Economy, Contracts.');
  }

  if (ambitionChoices(session).length > 0) say('ambition', 'chance', 74.5, voice('ambition'), 'Choose one under Objectives. It costs no action.');
  if (waitsForFriend(game, tech)) say('delivery', 'warning', 81, voice('delivery'), 'Get one power back to cooperation, with a treaty or talks.');

  for (const goal of goalProgress(session)) {
    // The clock has said it already.
    if (clock?.mine && clock.type === goal.type) continue;
    if (goal.type === 'points' || !goal.reachable || waitingFor(goal) || goal.progress < GOAL_IN_REACH) continue;
    say(`goal_${goal.type}`, 'chance', 60 + goal.progress / 4, voice('goal', { x: `${goal.name} is within reach: ${goal.detail}.` }), goal.howToWin);
  }

  for (const contest of openFlashpoints(game)) {
    const left = flashpointTurnsLeft(game, contest);
    const zoneName = game.zones[contest.zoneId].name;
    const ahead = flashpointLeader(contest);
    say(`contest_${contest.id}`, left === 1 ? 'warning' : 'chance', left === 1 ? 87 : 72,
      voice('contest', {
        x: `${zoneName} is contested, ${left === 1 ? 'and this turn settles it' : `with ${left} turns to go`}. ${
          ahead === me ? 'We lead.' : ahead ? `${nameOf(ahead)} leads.` : 'Nobody leads.'}`,
      }),
      'Hold the zone, keep units there, and patrol or fortify every turn.', contest.zoneId);
  }
  const race = grandProjectViews(game).filter(v => !v.state.owner && v.check.ok).sort((a, b) => b.yours - a.yours)[0];
  if (race) {
    const { info, yours, rival } = race;
    say('project', 'plan', yours > 0 ? 75 : 66,
      voice('project', { x: `${info.name}: we have paid ${yours} of ${info.stages} stages${rival ? `, ${nameOf(rival.faction)} ${rival.paid}` : ''}.` }),
      'Pay a stage a turn under Actions. Only the first to finish keeps it.');
  }

  // Once in three turns. A purse that has been full for a week knows it.
  if (game.turn % 3 === 1 && treasuryFull(game, game.factions[me].resources.economicOutput) && landmarkSites(game, me).length > 0)
    say('full', 'chance', 83, voice('full'), 'Build a landmark under Actions. Its points go to whoever holds the zone.');

  const left = RULES.maxTurns - game.turn;
  if (game.turn >= LATE_TURN) {
    say('late', 'plan', 73, voice('late', { x: left === 0 ? 'This is the last turn.' : `Only ${left} ${left === 1 ? 'turn remains' : 'turns remain'} after this one.` }),
      'Zones and chokepoints are worth the most points.');
  }
};
