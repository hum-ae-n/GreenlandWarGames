// What the bookmaker makes of a finished turn: the event that moved his slate, and the words for it. Fetched with the first End turn.
// A remark is used once in a match, and the same turn always gets the same one, also after a reload.
import { freshLine, keep, memoryOf, remember, spokenZone } from '../../app/leaderLines';
import type { GameEvt } from '../../game/events';
import { grandProjectName } from '../../game/goals';
import { lateDeeds, quoteFor, quotesOf } from '../../game/odds';
import type { Odds, Quote } from '../../game/odds';
import { RULES, ambitionOf } from '../../game/rules';
import type { GameSession } from '../../game/session';
import { MAJOR_POWERS, endName } from '../../game/victory';
import type { FactionId } from '../../types/game';
import { nameOf, plural, several, upper } from '../ending/words';
import { counterRival, counterStep } from '../news/counter';
import { mayReport } from '../news/newsworthy';
import { ultimatumStep } from '../news/ultimatum';
import { IDLE_STORY, REMARKS } from './remarks';
import type { Cause } from './remarks';
import { lastMove } from './view';

export { warningFor, warningTurns } from './warning';
export type { Warning } from './warning';

/** The words that a remark may need. */
interface Facts { x?: string; y?: string; zone?: string; p?: string; n?: string; t?: number; was?: string; now?: string }

export interface Reason { cause: Cause; facts: Facts; weight: number }

/** A power that he had written off, and that is back in the race. In percent. */
const RISE = { from: 10, to: 28 } as const;
/** A power that could not lose, and has found a way. */
const FALL = { from: 45, to: 16 } as const;
/** Points in one turn worth a remark of their own. */
const LEAP = 12;
/** Percent below which nothing has moved. */
const STILL = 3;

/** So few orders in three turns are the reason for long odds. Every second time something else may come first. */
const IDLE = 3;

const isGreat = (id: unknown): id is FactionId => MAJOR_POWERS.includes(id as FactionId);

/** He admits it on the turn on which it can no longer be denied, and names the turn on which he was sure. */
const secondThoughts = (quotes: Quote[], me: FactionId): Reason[] => MAJOR_POWERS.flatMap((faction): Reason[] => {
  const line = quotes.map(q => ({ turn: q.turn, odds: quoteFor(q, faction) }));
  const now = line[line.length - 1];
  const before = line[line.length - 2];
  if (!before) return [];
  const past = line.slice(0, -1);
  const side = faction === me ? 'mine' : 'theirs';
  const say = (cause: 'risen' | 'fallen', then: { turn: number; odds: Odds }): Reason[] =>
    [{ cause: `${cause}_${side}`, weight: 88 + (faction === me ? 4 : 0), facts: { x: faction, t: then.turn, was: then.odds.text, now: now.odds.text } }];
  if (now.odds.percent >= RISE.to && before.odds.percent < RISE.to) {
    const low = past.reduce((a, b) => (b.odds.percent < a.odds.percent ? b : a));
    if (low.odds.percent <= RISE.from) return say('risen', low);
  }
  if (now.odds.percent <= FALL.to && before.odds.percent > FALL.to) {
    const high = past.reduce((a, b) => (b.odds.percent > a.odds.percent ? b : a));
    if (high.odds.percent >= FALL.from) return say('fallen', high);
  }
  return [];
});

/** Everything in the events of one turn that he could blame. */
const inEvents = ({ game }: GameSession, events: GameEvt[], before: GameEvt[]): Reason[] => {
  const me = game.playerFaction;
  const list: Reason[] = [];
  const add = (cause: Cause, weight: number, facts: Facts = {}): void => { list.push({ cause, weight, facts }); };
  const clocks = (from: GameEvt[]): Map<FactionId, number> => new Map(from.flatMap(e => (e.kind === 'goal' && isGreat(e.actor) ? [[e.actor, e.data.needed - e.data.held]] : [])));
  const running = clocks(events);
  running.forEach((left, faction) => {
    const n = several(left, 'turn');
    if (faction === me) add('clock_mine', 96, { n });
    else add('clock_theirs', left === 1 ? 99 : 90, { x: faction, n });
  });
  clocks(before).forEach((_, faction) => {
    if (!running.has(faction)) add(faction === me ? 'stopped_mine' : 'stopped_theirs', 87, { x: faction });
  });
  for (const evt of events) {
    const zone = evt.zoneId && game.zones[evt.zoneId]?.name;
    const mine = evt.actor === me;
    const x = isGreat(evt.actor) ? evt.actor : undefined;
    const step = ultimatumStep(evt);
    if (step && zone && evt.kind !== 'opportunity' && x) {
      if (step === 'ultimatum') add('demand', 93, { x, zone });
      else if (step === 'ultimatum_paid') add('paid', 92, { x, zone });
      else add('bluff', 91, { x, zone });
      continue;
    }
    switch (evt.kind) {
      case 'opportunity':
        if (step && zone && isGreat(evt.target)) add('refused', 85, { x: evt.target, zone });
        break;
      case 'capture': {
        const from = evt.data.previousOwner;
        if (!zone || !x) break;
        const vote = !!evt.data.peaceful;
        if (from === me) add(vote ? 'vote_lost' : 'taken_lost', 84, { x, zone });
        else if (mine) add(vote ? 'vote_mine' : 'taken_mine', 82, { zone });
        else add(vote ? 'vote_theirs' : 'taken_theirs', 62, { x, zone });
        break;
      }
      case 'battle': {
        const { attacker, defender, success, operation } = evt.data;
        if (!zone || success || operation !== 'invasion') break;
        if (defender === me && isGreat(attacker)) add('held', 80, { x: attacker, zone });
        else if (attacker === me) add('repelled', 78, { zone });
        break;
      }
      case 'project':
        if (evt.data.status === 'finished' && !evt.target && x)
          add(mine ? 'project_mine' : 'project_theirs', mine ? 79 : 66, { x, p: grandProjectName(evt.data.projectId) });
        break;
      case 'policy': {
        const p = evt.data.actionId === 'propose_treaty' && evt.data.accepted && / sign the (.+)$/.exec(evt.title)?.[1];
        if (!p || !evt.target || !x) break;
        if (mine || evt.target === me) add('treaty_mine', 60, { y: mine ? evt.target : x, p });
        else add('treaty_theirs', 44, { x, y: evt.target, p });
        break;
      }
      case 'sanction':
        if (evt.data.status !== 'imposed' || !x) break;
        if (evt.target === me) add('sanction_mine', 70, { x });
        else if (isGreat(evt.target)) add('sanction_theirs', 46, { x: evt.target });
        break;
      case 'claim':
        if (zone && x) add(mine ? 'claim_mine' : 'claim_theirs', mine ? 54 : 42, { x, zone });
        break;
      case 'world': {
        const { eventId } = evt.data;
        const said = eventId === 'ambition_declared' && x && game.ambitions?.[x];
        if (said) add(mine ? 'ambition_mine' : 'ambition_theirs', mine ? 83 : 74, { x, p: endName(said.id) });
        if (eventId === 'emergency_session' && isGreat(evt.target)) add(evt.target === me ? 'session_mine' : 'session_theirs', 86, { x: evt.target });
        break;
      }
      default:
    }
  }
  return list;
};

/** What moved the slate on the last finished turn, the best reason first. Pure. */
export const reasonsFor = (session: GameSession): Reason[] => {
  const { game } = session;
  const quotes = quotesOf(session);
  const last = quotes[quotes.length - 1];
  if (!last || game.outcome) return [];
  const me = game.playerFaction;
  const { turn } = last;
  const record = game.turnHistory!.find(row => row.turn === turn)!;
  const previous = game.turnHistory!.find(row => row.turn === turn - 1);
  const known = (at: number): GameEvt[] => (game.log ?? []).filter(e => e.turn === at && mayReport(e, me, record.owners));
  if (quotes.length === 1) return [{ cause: 'opening', facts: {}, weight: 200 }];

  const reasons = [...inEvents(session, known(turn), known(turn - 1)), ...secondThoughts(quotes, me)];
  // A rival got its way against the player's goal. Only worth a word when the slate has noticed as well.
  const own = lastMove(quotes, me)!;
  const goal = ambitionOf(game, me);
  const setback = known(turn).find(evt => counterStep(evt, me) === 'ignored');
  const by = setback && counterRival(setback, me);
  if (by && goal && own.move === 'longer') reasons.push({ cause: 'setback', weight: 88, facts: { x: by, p: endName(goal.id), was: own.before!.text, now: own.now.text } });
  const { orders, turns } = lateDeeds(session);
  if (turns === 3 && orders <= IDLE) reasons.push({ cause: 'idle', facts: { n: orders === 0 ? 'Not one order' : several(orders, 'order') }, weight: turn % 2 ? 68 : 48 });
  if (turn === RULES.maxTurns - 1) reasons.push({ cause: 'last', facts: {}, weight: 89 });
  const shifts = MAJOR_POWERS.map(faction => {
    const { now, before } = lastMove(quotes, faction)!;
    return { faction, percent: before ? now.percent - before.percent : 0, points: Math.round((record.points[faction] ?? 0) - (previous?.points[faction] ?? record.points[faction] ?? 0)) };
  });
  const shiftOf = (faction?: string): number => shifts.find(s => s.faction === faction)?.percent ?? 0;
  const mine = shiftOf(me);
  // An event counts for more when the slate went its way: a claim explains why a power is up, and not why it is down.
  const UP: Cause[] = ['vote_mine', 'vote_theirs', 'taken_mine', 'taken_theirs', 'claim_mine', 'claim_theirs', 'project_mine', 'project_theirs', 'treaty_mine', 'treaty_theirs', 'ambition_mine', 'ambition_theirs'];
  for (const r of reasons) if (UP.includes(r.cause)) {
    const shift = shiftOf(r.cause.endsWith('_mine') ? me : r.facts.x);
    r.weight += Math.max(-15, Math.min(15, shift));
  }
  const rivals = shifts.filter(s => s.faction !== me);
  const [first, second] = [...rivals].sort((a, b) => Math.abs(b.percent) - Math.abs(a.percent));
  const { points } = shifts.find(s => s.faction === me)!;
  const n = plural(Math.abs(points), 'point');
  if (mine >= STILL && points >= LEAP) reasons.push({ cause: 'gain_mine', weight: 52, facts: { n } });
  if (mine <= -STILL && points <= -LEAP) reasons.push({ cause: 'loss_mine', weight: 53, facts: { n } });
  if (mine <= 0 && first.percent >= STILL && first.points >= LEAP)
    reasons.push({ cause: 'gain_theirs', weight: 50, facts: { x: first.faction, y: second.faction, n: plural(first.points, 'point') } });
  if (mine >= 0 && first.percent <= -STILL && first.points <= -LEAP)
    reasons.push({ cause: 'loss_theirs', weight: 50, facts: { x: first.faction, n: plural(-first.points, 'point') } });
  // Something can always be said, and it need not mean anything. That is the trade.
  const still = own.move === 'same';
  reasons.push({ cause: still ? 'flat' : 'adrift', weight: still ? 43 : 20, facts: {} });
  return reasons.sort((a, b) => b.weight - a.weight);
};

const fill = (line: string, { x, y, zone, ...rest }: Facts): string => {
  const names: Record<string, string | number | undefined> = {
    ...rest, x: x && nameOf(x as FactionId), y: y && nameOf(y as FactionId), zone: zone && spokenZone(zone),
  };
  const text = line.replace(/\{(\w+)\}/g, (_, key: string) => {
    const word = String(names[key.toLowerCase()] ?? '');
    return key === key.toLowerCase() ? word : upper(word);
  });
  return upper(text);
};

/** That hardly any orders came is said once in a match. After that he watches the birds, one chapter at a time. */
const idleLine = (memory: ReturnType<typeof memoryOf>): ReturnType<typeof freshLine> => {
  if (!memory.used.some(id => id.startsWith('odds.idle.'))) return freshLine(memory, 'odds.idle', REMARKS.idle);
  const next = IDLE_STORY.findIndex((_, i) => !memory.used.includes(`odds.gulls.${i}`));
  return next < 0 ? null : { line: IDLE_STORY[next], id: `odds.gulls.${next}` };
};

/** What he says about the last finished turn. Null when he has used up everything that fits, which has yet to happen. */
export const remarkFor = (session: GameSession): string | null => {
  const reasons = reasonsFor(session);
  if (reasons.length === 0) return null;
  const { game } = session;
  const memory = memoryOf(game);
  // A match that went back to an older save may tell this turn differently, so what happened is part of the key.
  const [{ cause, facts }] = reasons;
  const turn = game.turnHistory![game.turnHistory!.length - 1].turn;
  const said = keep(memory, `odds:${turn}:${cause}:${Object.values(facts).join(',')}`, () => {
    for (const reason of reasons) {
      const pick = reason.cause === 'idle' ? idleLine(memory) : freshLine(memory, `odds.${reason.cause}`, REMARKS[reason.cause]);
      if (!pick) continue;
      remember(memory, pick.id);
      return fill(pick.line, reason.facts);
    }
    return '';
  });
  return said || null;
};
