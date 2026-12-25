import { ZONES } from '../data/zones';
import { BATTLE_ANYONE, BATTLE_LINES } from '../features/leaders/battleWords';
import type { BattleCause } from '../features/leaders/battleWords';
import { LINES } from '../features/leaders/lines';
import type { Cause } from '../features/leaders/lines';
import type { BattleReport } from '../game/events';
import { getLeaderForFaction } from '../game/leaders';
import type { GameSession } from '../game/session';
import { choose, fill, freshLine, keep, memoryOf, noteSubject, remember, spokenZone, topicOf } from './leaderLines';
import type { LeaderLine, LeaderTone } from './moments';

/**
 * What the leader on the other side says about a battle. In a battle of others it is the winner who speaks.
 * The same report always gets the same line. Null when that side has nobody to speak for it.
 */
export const battleLine = ({ game }: GameSession, report: BattleReport): LeaderLine | null => {
  const me = game.playerFaction;
  const { attacker, defender, success, captured, operation } = report;
  const winner = success ? attacker : defender;
  const faction = attacker === me ? defender : defender === me ? attacker : winner;
  const leaderId = getLeaderForFaction(faction, topicOf(report.zoneId));
  if (!leaderId || faction === me) return null;
  const attacks = faction === attacker;
  const pleased = faction === winner;
  const memory = memoryOf(game);
  const x = spokenZone(ZONES[report.zoneId]?.name ?? game.zones[report.zoneId]?.name ?? 'the High Arctic');
  // What tells two reports of one match apart.
  const key = ['battle', attacker, defender, operation, report.zoneId, report.odds, report.losses.map(l => l.damage).join('-')].join(':');
  const tone: LeaderTone = pleased ? (attacks ? 'victory' : 'taunt') : 'defeat';

  // The words for zones speak to the player. Between two others, or when no zone was at stake, the operation is the subject.
  const about: Cause | null = attacker !== me && defender !== me ? null
    : captured ? (attacks ? 'won' : 'lost') : operation === 'invasion' && !success ? (attacks ? 'beaten' : 'held') : null;
  const message = keep(memory, key, () => {
    const own = about && LINES[leaderId][about];
    const pick = own && freshLine(memory, `${leaderId}.${about}`, own);
    if (pick) {
      remember(memory, pick.id);
      return fill(pick.line, x);
    }
    const kind: BattleCause = attacks ? (success ? 'struck' : 'missed') : success ? 'stung' : 'foiled';
    const line = attacker !== me && defender !== me ? OTHERS[attacks ? 'took' : 'kept']
      : choose(memory, `${leaderId}/battle.${kind}`, BATTLE_LINES[leaderId]?.[kind], BATTLE_ANYONE[kind]);
    return fill(line, x).replace(/\{o\}/g, OPERATION_WORDS[operation] ?? 'attack');
  });
  noteSubject(message, ZONES[report.zoneId]?.name ?? 'The battle');
  return { leaderId, tone, message };
};

const OPERATION_WORDS: Partial<Record<BattleReport['operation'], string>> = {
  strike: 'strike', blockade: 'blockade', invasion: 'landing', intercept: 'sweep',
};

/** Two others fought, and the player only reads about it. */
const OTHERS = {
  took: 'Our {o} at {x} was a matter between neighbours. You may stop reading now.',
  kept: 'Somebody tried a {o} at {x}. We are still there. That is all you need to know.',
} as const;
