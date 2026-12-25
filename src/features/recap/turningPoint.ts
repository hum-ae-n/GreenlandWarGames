import { projectInfo } from '../../game/grandProjects';
import type { MatchOutcome } from '../../game/events';
import type { FactionId } from '../../types/game';
import { surpriseOf } from '../odds/surprise';
import { changesBetween, listZones, zoneName } from './facts';
import type { Facts } from './facts';
import { LIMITS, MAJORS, leaderOf } from './record';
import type { MatchRecord, RecordTurn } from './record';
import { completed, endingName, nameOf, plural } from './words';

/** Less than this many points between two turns decides nothing. */
const LEAST_SWING = 12;
/** Taking the lead for good weighs as much as a swing of this many points. */
const LEAD_WORTH = 45;

const at = (row: RecordTurn, faction: FactionId): number => row.points[faction] ?? 0;
const bestOther = (row: RecordTurn, faction: FactionId): FactionId =>
  MAJORS.filter(f => f !== faction).reduce((a, b) => (at(row, b) > at(row, a) ? b : a));
/** Points ahead of the best other major power; negative when behind. */
const lead = (row: RecordTurn, faction: FactionId): number => at(row, faction) - at(row, bestOther(row, faction));

/** What happened between two rows that moves points for `up` or against `down`, most important first. */
const causes = (f: Facts, i: number, up: FactionId, down: FactionId): string[] => {
  const turn = f.rows[i].turn;
  const moved = changesBetween(f.maps[i - 1], f.maps[i]);
  const direct = moved.filter(c => c.to === up && c.from === down);
  const won = moved.filter(c => c.to === up && c.from !== down);
  const lost = moved.filter(c => c.from === down && c.to !== up);
  // A row can stand for several turns in an old save. The log of one turn would tell half of it.
  const log = f.rows[i - 1].turn === turn - 1 ? f.log.filter(e => e.turn === turn) : [];
  const out: string[] = [];
  if (direct.length) out.push(`it took ${listZones(direct.map(c => c.zoneId))} from ${nameOf(down)}`);
  if (won.length) out.push(`it gained ${listZones(won.map(c => c.zoneId))}`);
  log.forEach(e => {
    if (e.kind === 'project' && e.data.status === 'finished' && e.actor === up)
      out.push(`it finished the ${projectInfo(e.data.projectId)?.name ?? 'grand project'}`);
  });
  log.forEach(e => {
    if (e.kind === 'flashpoint' && e.data.status === 'settled' && e.data.winner === up && e.zoneId)
      out.push(`it won the contest for ${zoneName(e.zoneId)}`);
  });
  log.forEach(e => {
    if (e.kind === 'policy' && e.data.actionId === 'propose_treaty' && e.data.accepted && (e.actor === up || e.target === up))
      out.push(`it signed a treaty with ${nameOf((e.actor === up ? e.target : e.actor) as FactionId)}`);
  });
  // Last, so that every "it" before this still means the power that gained.
  if (lost.length) out.push(`${nameOf(down)} lost ${listZones(lost.map(c => c.zoneId))}`);
  return [...new Set(out)];
};

const why = (f: Facts, i: number, up: FactionId, down: FactionId): string => {
  const [first, second] = causes(f, i, up, down);
  if (first) return second && first.length + second.length < 80 ? `${first}, and ${second}` : first;
  const change = (id: FactionId): string => {
    const d = at(f.rows[i], id) - at(f.rows[i - 1], id);
    return `${nameOf(id)} ${d >= 0 ? 'gained' : 'lost'} ${plural(Math.abs(d), 'point')}`;
  };
  return `${change(up)} and ${change(down)}`;
};

/** An ending that came from outside the table: nobody was going to win on points that turn. */
const byEnding = (o: MatchOutcome, player: FactionId): string | null => {
  switch (o.type) {
    case 'nuclear_apocalypse': return 'The missiles flew, and the table stopped mattering.';
    case 'climate_catastrophe': return 'The last of the ice melted, and there was nothing left to lead.';
    case 'regime_collapse': return `${nameOf(player)}'s legitimacy reached zero and the government fell.`;
    case 'total_defeat': return `${nameOf(player)} lost its last foothold in the Arctic.`;
    default: return null;
  }
};

/** What the bookmaker in Nuuk had thought, when he was a long way off and there is room to say so. */
const slateLine = (f: Facts): string => {
  const found = surpriseOf(f.game);
  if (!found) return '';
  const { kind, faction, turn, odds } = found;
  return ` ${kind === 'longshot' ? 'The slate in Nuuk had' : 'The favourite in Nuuk had been'} ${nameOf(faction)}, at ${odds.text} on turn ${turn}.`;
};

/** The turn that most changed who was winning, and what happened on it. Null when no turn did. */
export const findTurningPoint = (f: Facts, player: FactionId): MatchRecord['turningPoint'] => {
  const point = turnOf(f, player);
  const more = point && f.game.outcome?.winner ? slateLine(f) : '';
  return point && point.text.length + more.length <= LIMITS.text ? { ...point, text: point.text + more } : point;
};

const turnOf = (f: Facts, player: FactionId): MatchRecord['turningPoint'] => {
  const o = f.game.outcome;
  if (!o || f.rows.length < 2) return null;
  const end = f.rows[f.rows.length - 1];
  const tell = (turn: number, text: string) => ({ turn, text: text.slice(0, LIMITS.text) });

  const outside = byEnding(o, player);
  if (outside) return tell(end.turn, outside);
  const winner = o.winner ?? f.table[0].faction;
  if (o.type !== 'points' && lead(end, winner) <= 0)
    return tell(end.turn, `${nameOf(winner)} ${completed(o.type) ?? 'reached its goal'} and won by ${endingName(o.type)}, ${plural(-lead(end, winner), 'point')} behind ${nameOf(bestOther(end, winner))}.`);

  const opening = f.rows[0];
  // Without points for the opening the first turn has nothing to be compared with.
  const first = MAJORS.some(m => opening.points[m] !== undefined) ? 1 : 2;
  let best: { i: number; score: number } | null = null;
  for (let i = first; i < f.rows.length; i++) {
    const swing = lead(f.rows[i], winner) - lead(f.rows[i - 1], winner);
    const tookLead = leaderOf(f.rows[i]) === winner && leaderOf(f.rows[i - 1]) !== winner;
    const forGood = tookLead && f.rows.slice(i).every(r => leaderOf(r) === winner);
    const lostLead = leaderOf(f.rows[i - 1]) === winner && lead(f.rows[i], winner) < 0;
    const score = Math.abs(swing) + (forGood ? LEAD_WORTH : tookLead || lostLead ? LEAD_WORTH / 2 : 0);
    if ((forGood || Math.abs(swing) >= LEAST_SWING) && (!best || score > best.score)) best = { i, score };
  }
  if (!best) return null;

  const { i } = best;
  const [now, before] = [f.rows[i], f.rows[i - 1]];
  const gap = lead(now, winner);
  const swing = gap - lead(before, winner);
  if (swing >= 0) {
    const rival = leaderOf(before) !== winner && leaderOf(before) ? leaderOf(before)! : bestOther(before, winner);
    const reason = why(f, i, winner, rival);
    if (gap > 0 && lead(before, winner) <= 0)
      return tell(now.turn, `${nameOf(winner)} took the lead by ${plural(gap, 'point')}: ${reason}.`);
    return gap > 0
      ? tell(now.turn, `${nameOf(winner)} pulled ${plural(swing, 'point')} further clear: ${reason}.`)
      : tell(now.turn, `${nameOf(winner)} closed the gap by ${plural(swing, 'point')}: ${reason}.`);
  }
  // The winner's worst turn: the match opened up, although it was not lost.
  const rival = bestOther(now, winner);
  const reason = why(f, i, rival, winner);
  return tell(now.turn, gap < 0 && lead(before, winner) >= 0
    ? `${nameOf(rival)} went past ${nameOf(winner)}: ${reason}.`
    : `${nameOf(rival)} won back ${plural(-swing, 'point')} on ${nameOf(winner)}: ${reason}.`);
};
