import { spokenZone } from '../../app/leaderLines';
import { ZONES } from '../../data/zones';
import type { EndType, GameEvt, MatchOutcome } from '../../game/events';
import { projectInfo } from '../../game/grandProjects';
import { landmarkInfo, landmarksOf } from '../../game/landmarks';
import { ambitionOf } from '../../game/rules';
import { trackOf } from '../../game/history';
import type { GameSession } from '../../game/session';
import { newTreaties } from '../../game/state';
import { treatiesOf } from '../../game/treaties';
import { TECH_TREE } from '../../game/technology';
import { MAJOR_POWERS, endName, forceStrength, standings } from '../../game/victory';
import type { FactionId, GameState } from '../../types/game';
import { hash } from '../map/util';
import { counterRival, counterStep } from '../news/counter';
import { spokenCrisis } from '../news/crisisNames';
import { surpriseOf } from '../odds/surprise';
import { readingOf } from './reading';
import type { Reading } from './types';
import { count, nameOf, plural, several, upper } from './words';

/** What a sentence says happened, for the tests to hold against the match itself. */
export type Claim =
  | { kind: 'end'; winner: FactionId | null; turn: number; value?: number; held?: number }
  | { kind: 'ground'; by: FactionId; zoneId: string; turn: number; more: number }
  | { kind: 'battle'; turn: number; attacker: FactionId; defender: FactionId; zoneId: string; won: boolean; lost: number; costliest: boolean }
  | { kind: 'lead'; by: FactionId; from: FactionId | null; turn: number }
  | { kind: 'vote'; by: FactionId; against: FactionId; zoneId: string; turn: number }
  | { kind: 'project'; by: FactionId; projectId: string; turn: number; total: number }
  | { kind: 'landmarks'; by: FactionId; total: number; zoneId: string; holder: FactionId | null }
  | { kind: 'treaties'; by: FactionId; total: number }
  | { kind: 'ambition'; by: FactionId; id: EndType; turn: number; steps: number; won: boolean }
  | { kind: 'sessions'; about: FactionId; total: number }
  /** `total` is null when the oldest turns have dropped out of the log. */
  | { kind: 'counter'; by: FactionId; turn: number; total: number | null; won: boolean }
  | { kind: 'forever'; total: number }
  | { kind: 'lapsed'; total: number; notices: number }
  | { kind: 'crisis'; crisisId: string; turn: number; choice: string }
  | { kind: 'base'; zoneId: string; turn: number }
  | { kind: 'kept_base'; zoneId: string; turn: number; answer: string }
  | { kind: 'ship'; owner: FactionId; turn: number; answer: string }
  | { kind: 'story'; id: string; end: string }
  | { kind: 'pipeline'; toasts: number }
  | { kind: 'peak'; turn: number; legitimacy: number }
  | { kind: 'fallen'; zoneId: string; turn: number; to: FactionId }
  | { kind: 'ice'; from: number; to: number }
  | { kind: 'holdings'; mine: number; theirs: number; of: FactionId | null }
  | { kind: 'odds'; of: FactionId; turn: number; text: string; won: boolean }
  | { kind: 'mood' };

export interface Line {
  text: string;
  claim: Claim;
}

export interface Tale {
  /** The word on the stamp. */
  stamp: string;
  headline: string;
  /** Three to five sentences. The first says how it ended and who won. */
  lines: Line[];
}

interface Told extends Line {
  /** When it happened, for the order of the story. */
  at: number;
  weight: number;
  topic: string;
}

/** The log keeps the last 500 events. Superlatives need all of them. */
const logIsWhole = (log: GameEvt[]): boolean => log.length < 500;

const zoneName = (id: string): string => spokenZone(ZONES[id]?.name ?? id);

/** "you" and "your", or the name of a power. */
const who = (game: GameState, f: FactionId, start = false): string =>
  f === game.playerFaction ? (start ? 'You' : 'you') : nameOf(f, start);

// ---------------------------------------------------------------- what happened

const ground = (game: GameState, by: FactionId): Told[] => {
  const mine = by === game.playerFaction;
  const history = game.turnHistory ?? [];
  /** A scenario begins with a map of its own, written down as the turn before the first. */
  const before = (id: string): FactionId | null => (game.scenario ? history[0]?.owners[id] ?? null : ZONES[id].controller);
  for (const { turn, owners } of history) {
    const [zoneId, ...more] = Object.keys(owners).filter(id => owners[id] === by && ZONES[id] && before(id) !== by);
    if (!zoneId) continue;
    const what = `${zoneName(zoneId)}${more.length > 0 ? ` and ${several(more.length, 'more zone')}` : ''}`;
    return [{
      topic: 'ground', at: turn, weight: mine ? 34 : 22,
      text: `By the end of turn ${turn} ${what} ${more.length > 0 ? 'were' : 'was'} ${mine ? 'yours' : `in the hands of ${nameOf(by)}`}, ${mine ? 'your' : 'its'} first new ground.`,
      claim: { kind: 'ground', by, zoneId, turn, more: more.length },
    }];
  }
  return [];
};

const battles = (game: GameState, sides: FactionId[]): Told[] => {
  const log = game.log ?? [];
  const all = log.filter((e): e is GameEvt<'battle'> => e.kind === 'battle' && !!ZONES[e.data.zoneId]);
  const cost = (e: GameEvt<'battle'>): number =>
    e.data.losses.reduce((sum, l) => sum + l.damage + (l.destroyed ? 40 : 0), 0) + (e.data.captured ? 1 : 0);
  const ranked = [...all].sort((a, b) => cost(b) - cost(a));
  const evt = ranked.find(e => sides.includes(e.data.attacker) || sides.includes(e.data.defender));
  if (!evt) return [];
  const { attacker, defender, zoneId, success, captured, losses } = evt.data;
  const lost = losses.filter(l => l.destroyed).length;
  const costliest = logIsWhole(log) && evt === ranked[0] && ranked.length > 1 && cost(evt) > cost(ranked[1]);
  const me = game.playerFaction;
  const place = zoneName(zoneId);
  const act = captured ? `took ${place} from ${who(game, defender)} by force`
    : success ? `struck ${who(game, defender)} at ${place} and came off better`
      : `attacked ${place} and ${attacker === me ? 'were' : 'was'} beaten back by ${who(game, defender)}`;
  const tail = [
    costliest ? 'the costliest battle of the match' : '',
    lost > 0 ? `${count(lost)} ${lost === 1 ? 'unit was' : 'units were'} lost` : '',
  ].filter(Boolean);
  return [{
    topic: 'battle', at: evt.turn, weight: 40 + (costliest ? 12 : 0) + (sides.length > 0 && (attacker === me || defender === me) ? 10 : 0),
    text: `On turn ${evt.turn} ${who(game, attacker)} ${act}${costliest ? `, ${tail[0]}` : ''}${lost > 0 ? `${costliest ? ':' : ', and'} ${tail[tail.length - 1]}` : ''}.`,
    claim: { kind: 'battle', turn: evt.turn, attacker, defender, zoneId, won: success, lost, costliest },
  }];
};

/** The one major power strictly ahead of all others, or null. */
const leaderOf = (points: Partial<Record<FactionId, number>>): FactionId | null => {
  const [a, b] = MAJOR_POWERS.map(f => ({ f, n: points[f] ?? 0 })).sort((x, y) => y.n - x.n);
  return a.n > b.n ? a.f : null;
};

const lead = (game: GameState): Told[] => {
  const history = game.turnHistory ?? [];
  const finals = Object.fromEntries(MAJOR_POWERS.map(f => [f, game.factions[f].victoryPoints]));
  const by = leaderOf(finals);
  if (!by || history.length < 3) return [];
  let i = history.length - 1;
  while (i >= 0 && leaderOf(history[i].points) === by) i--;
  if (i === history.length - 1) return [];
  const mine = by === game.playerFaction;
  if (i < 0) {
    // A save can begin its history late. Only a full one can say "from the first turn".
    if (history[0].turn !== 1) return [];
    return [{
      topic: 'lead', at: 0, weight: 36,
      text: `${who(game, by, true)} led on points at the end of every single turn.`,
      claim: { kind: 'lead', by, from: null, turn: 1 },
    }];
  }
  const from = leaderOf(history[i].points);
  const { turn } = history[i + 1];
  if (!from) return [];
  const passed = `${who(game, by)} overtook ${who(game, from)} on points`;
  // A lead taken on the last turn or the one before was never there to be given back.
  const left = game.outcome!.turn - turn;
  const text = left <= 0 ? `Only on turn ${turn}, the very last one, ${passed}.`
    : left === 1 ? `${upper(passed)} as late as turn ${turn}, with one turn left to answer it.`
      : `On turn ${turn} ${passed} and never gave the lead back.`;
  return [{
    topic: 'lead', at: turn, weight: mine || from === game.playerFaction ? 52 : 44,
    text, claim: { kind: 'lead', by, from, turn },
  }];
};

const votes = (game: GameState): Told[] => {
  const won = (game.log ?? []).filter((e): e is GameEvt<'capture'> =>
    e.kind === 'capture' && !!e.data.peaceful && !!e.data.previousOwner && e.actor !== 'world' && !!e.zoneId);
  const me = game.playerFaction;
  const evt = [...won].reverse().find(e => e.actor === me || e.data.previousOwner === me) ?? won[won.length - 1];
  if (!evt) return [];
  const by = evt.actor as FactionId;
  const against = evt.data.previousOwner!;
  return [{
    topic: 'vote', at: evt.turn, weight: 48,
    text: `On turn ${evt.turn} the people of ${zoneName(evt.zoneId!)} voted to leave ${who(game, against)} for ${who(game, by)}, and no shot was fired over it.`,
    claim: { kind: 'vote', by, against, zoneId: evt.zoneId!, turn: evt.turn },
  }];
};

const projects = (game: GameState, by: FactionId): Told[] => {
  const done = (game.grandProjects ?? []).filter(p => p.owner === by && p.finishedTurn && projectInfo(p.id))
    .sort((a, b) => b.finishedTurn! - a.finishedTurn! || projectInfo(b.id)!.points - projectInfo(a.id)!.points);
  const [last] = done;
  if (!last) return [];
  const raw = projectInfo(last.id)!.name;
  const name = raw.charAt(0).toLowerCase() + raw.slice(1);
  const mine = by === game.playerFaction;
  return [{
    topic: 'project', at: last.finishedTurn!, weight: mine ? 42 : 30,
    text: `${who(game, by, true)} finished the ${name} on turn ${last.finishedTurn}${done.length > 1 ? `, the last of ${count(done.length)} grand projects` : ''}.`,
    claim: { kind: 'project', by, projectId: last.id, turn: last.finishedTurn!, total: done.length },
  }];
};

const treaties = (game: GameState, by: FactionId): Told[] => {
  const total = newTreaties(game, by);
  if (total < 2) return [];
  return [{
    topic: 'treaties', at: game.turn - 0.5, weight: 26 + Math.min(12, total * 2),
    text: `${upper(several(total, 'treaty', 'treaties'))} signed by ${who(game, by)} along the way ${total === 1 ? 'was' : 'were'} still in force at the end.`,
    claim: { kind: 'treaties', by, total },
  }];
};

/** One of these, the same for the same match. */
const oneOf = (game: GameState, salt: number, lines: readonly string[]): string =>
  lines[Math.floor(hash((game.rng?.seed ?? 0) + game.outcome!.turn * 31, salt) * lines.length)];

/** Large, useless and still there: what the player built, or whoever built most when the player had better things to do. */
const monuments = (game: GameState): Told[] => {
  const me = game.playerFaction;
  const by = [me, ...MAJOR_POWERS].map(f => ({ f, all: landmarksOf(game).filter(l => l.by === f) }))
    .find(({ f, all }) => (f === me ? all.length > 0 : all.length > 1));
  if (!by) return [];
  const { f, all } = by;
  const mine = f === me;
  const total = all.length;
  // One that somebody else walks through now is the better story.
  const one = all.find(l => game.zones[l.zoneId].controller !== f) ?? all[total - 1];
  const holder = game.zones[one.zoneId].controller;
  const { name } = landmarkInfo(one.id);
  const built = mine ? 'You' : nameOf(f, true);
  const lines = holder && holder !== f
    ? [`${built} built the ${name} in ${zoneName(one.zoneId)}. ${holder === me ? 'You have it now, and you have' : `${nameOf(holder, true)} has it now, and has`} turned the plaque round.`,
      `The ${name} went to ${who(game, holder)} together with ${zoneName(one.zoneId)}. ${mine ? 'You still have' : `${nameOf(f, true)} still has`} the receipt, and a key that no longer fits.`]
    : total === 1
      ? [`You left the Arctic the ${name}. It is lit at night, for the snow.`, `The ${name} is still open. If you ever go back, the seat in the first row is yours, and so is the second row.`]
      : [`${built} left ${several(total, 'landmark')} in the snow. Archaeologists will say that somebody was worshipped here, and they will be right.`,
        `${built} left the Arctic ${several(total, 'landmark')}, all of them open on Sundays. The ${name} had a visitor once.`];
  return [{
    topic: 'landmarks', at: 97.5, weight: (mine ? 40 : 30) + Math.min(12, total * 3), text: oneOf(game, 18, lines),
    claim: { kind: 'landmarks', by: f, total, zoneId: one.zoneId, holder },
  }];
};

/** What somebody said they would win by, and what became of it. */
const ambition = (game: GameState, by: FactionId): Told[] => {
  const said = ambitionOf(game, by);
  if (!said) return [];
  const { type, winner } = game.outcome!;
  const { id, declaredTurn: turn, stepsDone: steps } = said;
  const goal = endName(id);
  const mine = by === game.playerFaction;
  const won = winner === by && type === id;
  const start = mine ? `On turn ${turn} you declared ${goal}` : `${nameOf(by, true)} had declared ${goal} on turn ${turn}`;
  const lines = !mine
    ? won ? [`${start}. Nobody can say that nobody was told.`, `${start}, with a lectern and three steps. You were in the second row.`] : []
    : won ? [`${start}, and then you did it. The speechwriters have asked for a day off to get over it.`, `${start}. Politicians will study this case: the promise and the result had the same name.`]
      : winner === by ? [`${start}. You won something else instead, and the speech has been corrected.`, `${start}. It came out differently, and better. You will say that this was the plan, and nobody will check.`]
        : steps === 0 ? [`${start}. None of its three steps was ever taken, but the lectern has been kept.`, `${start}. The first step was never taken. It has since been listed as a historic staircase.`,
          `${start}. Four thousand mugs still say so. They hold tea as well as any other mug.`]
          : steps < 3 ? [`${start} and took ${steps === 1 ? 'one' : 'two'} of three steps. The rest is now a viewing platform.`, `${start} and got ${steps === 1 ? 'one step' : 'two steps'} of the way. The third had been promised to somebody else.`]
            : [`${start} and took all three steps. Then the stairs were moved.`, `${start}. All three steps were done and the clock had started, which is how you know exactly what you missed.`];
  if (lines.length === 0) return [];
  return [{
    topic: 'ambition', at: turn, weight: mine ? (won ? 62 : 56) : 46, text: oneOf(game, mine ? 11 : 12, lines),
    claim: { kind: 'ambition', by, id, turn, steps, won },
  }];
};

/** The bookmaker in Nuuk was certain, and here is what about. Only when it was a surprise. */
const odds = (game: GameState): Told[] => {
  const found = surpriseOf(game);
  if (!found) return [];
  const { kind, faction, turn, odds: { text: was, percent } } = found;
  const mine = faction === game.playerFaction;
  const name = nameOf(faction);
  const won = kind === 'longshot';
  const lines = won
    ? mine
      ? [`On turn ${turn} Ebb & Daughter of Nuuk had you at ${was}. The slate now hangs with its face to the wall.`,
        `On turn ${turn} the bookmaker in Nuuk gave you ${was}. He says that he was quoting the weather.`,
        `At ${was}, on turn ${turn}, only one person in Nuuk still believed in you. She is the daughter, and she runs the firm now.`]
      : [`On turn ${turn} the bookmaker in Nuuk had ${name} at ${was}. He has since gone out in one of his boats, to think.`,
        `Ebb & Daughter of Nuuk had ${name} at ${was} on turn ${turn}. The chalk has been blamed.`]
    : mine
      ? [`On turn ${turn} you were at ${was} with Ebb & Daughter of Nuuk. He had painted your name on a boat, and is now looking for a customer with the same one.`,
        `On turn ${turn} the bookmaker in Nuuk called you certain, at ${was}. It was the kindest thing that anybody said about you, and it was wrong.`]
      : [`On turn ${turn} ${name} could not lose, said the bookmaker in Nuuk, at ${was}. The sign outside now only mentions boats.`,
        `Ebb & Daughter of Nuuk had ${name} at ${was} on turn ${turn}. The daughter had not. She keeps the note in the till.`];
  return [{
    topic: 'odds', at: turn, weight: won ? (percent <= 5 ? 53 : 46) : 42, text: oneOf(game, 16, lines),
    claim: { kind: 'odds', of: faction, turn, text: was, won },
  }];
};

/** Emergency sessions about whoever they were about most: the player, or the rival that won in spite of them. */
const sessions = (game: GameState): Told[] => {
  const me = game.playerFaction;
  const winner = game.outcome!.winner;
  const about = [me, ...(winner && winner !== me ? [winner] : [])].sort((a, b) => (game.sessions?.[b] ?? 0) - (game.sessions?.[a] ?? 0))[0];
  const total = game.sessions?.[about] ?? 0;
  if (total === 0) return [];
  const mine = about === me;
  const meetings = several(total, 'emergency session');
  return [{
    topic: 'sessions', at: 98, weight: 36 + Math.min(12, total * 4),
    text: oneOf(game, 13, mine
      ? [`The Arctic Council called ${meetings} about you. You were the only item on which it ever acted quickly.`,
        `You were the subject of ${meetings} of the Arctic Council. The transcripts are long, and you come out of them well dressed.`]
      : [`The Arctic Council held ${meetings} about ${nameOf(about)}. Each took a turn off the clock, and none of them stopped ${nameOf(about)}.`,
        `${upper(meetings)} ${total === 1 ? 'was' : 'were'} called about ${nameOf(about)}. History was delayed, and it sent the bill for the hall.`]),
    claim: { kind: 'sessions', about, total },
  }];
};

/** Whoever stood in the way of the player's goal, and what became of that career. */
const inTheWay = (game: GameState): Told[] => {
  const me = game.playerFaction;
  const said = ambitionOf(game, me);
  const log = game.log ?? [];
  const moves = log.filter(e => counterStep(e, me) === 'raised' && counterRival(e, me));
  const last = moves[moves.length - 1];
  if (!said || !last) return [];
  const by = counterRival(last, me)!;
  const total = logIsWhole(log) ? moves.length : null;
  const won = game.outcome!.winner === me && game.outcome!.type === said.id;
  const goal = endName(said.id);
  const start = `On turn ${last.turn} ${nameOf(by)} set out to keep you from ${goal}.`;
  const lines = won
    ? [`${start} It is thanked in your victory speech, between the caterers and the weather.`,
      `${start} You have named a doorstop after it.`]
    : [`${start} It has applied for a medal, and enclosed your photograph.`,
      `${start} It now gives lectures on the subject. You are the slide with the arrow.`];
  // Two rivals or two moves have more to talk about.
  if (total && total > 1) lines.push(won
    ? `Rivals moved against your ${goal} ${count(total)} times, the last of them on turn ${last.turn}. They have founded a choir, and it is not bad.`
    : `Rivals moved against your ${goal} ${count(total)} times, the last of them on turn ${last.turn}. They meet every winter, and you pay for the hall.`);
  return [{
    topic: 'counter', at: last.turn + 0.1, weight: 50, text: oneOf(game, 17, lines),
    claim: { kind: 'counter', by, turn: last.turn, total, won },
  }];
};

/** Paper that will outlive the match, or did not: what the player signed for ever, and what was let go. */
const paper = (game: GameState): Told[] => {
  const me = game.playerFaction;
  const told: Told[] = [];
  const terms = game.treatyTerms ?? [];
  const forever = treatiesOf(game, me).filter(t => t.signedInMatch
    && terms.some(x => x.name === t.name && x.endsTurn === null && x.between.includes(me) && x.between.includes(t.partner))).length;
  if (forever > 0) told.push({
    topic: 'paper', at: 98.5, weight: 34 + Math.min(12, forever * 4),
    text: oneOf(game, 14, forever === 1
      ? ['You signed one treaty for ever. It has started to ask about the holidays.', 'One treaty of yours has no end date. It is the only thing from this match that your successor cannot sell.']
      : [`You signed ${count(forever)} treaties for ever. They have started to ask about the holidays.`, `${upper(count(forever))} treaties of yours have no end date. They are the only things from this match that your successor cannot sell.`]),
    claim: { kind: 'forever', total: forever },
  });
  const log = game.log ?? [];
  if (!logIsWhole(log)) return told;
  const total = log.filter(e => e.kind === 'deal' && e.actor === me && e.data.status === 'expired' && e.title.endsWith(' has ended')).length;
  const notices = log.filter(e => e.kind === 'policy' && e.actor === me && e.data.actionId === 'give_notice' && e.data.accepted).length;
  if (total > 0) told.push({
    topic: 'paper', at: 98.5, weight: 28 + Math.min(12, total * 3),
    text: oneOf(game, 15, [
      `${upper(several(total, 'treaty', 'treaties'))} of yours ended along the way${notices > 0 ? `, and you gave notice ${notices === 1 ? 'once' : `${count(notices)} times`}, in writing` : ''}. The archive has asked for a second shelf.`,
      total === 1 ? 'You let one treaty go. It is doing well, and has been seen with other governments.'
        : `You let ${count(total)} treaties go. They are doing well, and have been seen with other governments.`,
    ]),
    claim: { kind: 'lapsed', total, notices },
  });
  return told;
};

const crisis = (game: GameState): Told[] => {
  const log = game.log ?? [];
  const done = log.filter((e): e is GameEvt<'crisis_resolved'> => e.kind === 'crisis_resolved').pop();
  if (!done) return [];
  const opened = log.find((e): e is GameEvt<'crisis'> => e.kind === 'crisis' && e.actor === 'world' && e.data.crisisId === done.data.crisisId);
  if (!opened) return [];
  const what = spokenCrisis(opened.title);
  const { rolled, success, choiceId, crisisId } = done.data;
  const choice = rolled ? done.title.replace(/: it (worked|backfired)$/, '') : done.title.slice(opened.title.length + 2);
  const text = choiceId === 'timeout'
    ? `Your last crisis was ${what}, and on turn ${done.turn} its time ran out without an answer.`
    : `Your last crisis was ${what}: you answered it on turn ${done.turn} with “${choice}”${rolled ? `, and it ${success ? 'worked' : 'backfired'}` : ''}.`;
  return [{ topic: 'crisis', at: done.turn, weight: 30, text, claim: { kind: 'crisis', crisisId, turn: done.turn, choice } }];
};

/** The base the generals announced: a car park, a date, or soon. */
const BASE_LINES: Record<string, (place: string, since: number, on: number) => string> = {
  date: (place, since, on) => `The base for ${place}, announced on turn ${since}, was given a date on turn ${on}. It opened one day early, and nobody was there to see it.`,
  local: (place, _since, on) => `The base for ${place} went to local firms on turn ${on}. They finished it, repaired the road to it and sent an invoice that anybody can read.`,
  cancelled: (place, _since, on) => `The base for ${place} was cancelled on turn ${on}. The sign that says "Future site of something" is still there, and it was right.`,
  soon: (place, since) => `The base for ${place}, announced on turn ${since}, will be ready soon.`,
  car_park: (place, since) => `The base for ${place}, announced on turn ${since}, is a car park. It is always full, and it has never needed a general.`,
};
const BASE_ENDS: Record<string, keyof typeof BASE_LINES> = {
  give_date: 'date', give_date_late: 'date', hire_local: 'local', hire_local_late: 'local', cancel_base: 'cancelled', cancel_base_late: 'cancelled',
};

/** The ship on the chain. A ship that nobody dealt with is still lying there. */
const SHIP_LINES: Record<string, (owner: string, turn: number) => string> = {
  open_cafe: (owner, turn) => `The café on ${owner}'s arrested ship, open since turn ${turn}, is the one thing in the Arctic that never asked for a subsidy.`,
  respect_court: (owner, turn) => `The ship of ${owner} that the court in Svalbard kept on turn ${turn} is still on its chain. The chain has been replaced twice, on time, by the court.`,
  lose_key: (owner, turn) => `Nobody ever found the key to the ship of ${owner} that got away on turn ${turn}. The night watchman has since bought a boat.`,
  pay_bill: (owner, turn) => `You paid the bill for the ship of ${owner} on turn ${turn}. The court has framed the receipt, because it is the only one of its kind.`,
  timeout: (owner, turn) => `The ship of ${owner} that you had no answer for on turn ${turn} is still in Svalbard. It has post, a cat and a seat on the harbour board.`,
};

/** What became of two stories. The others were told to the end by their last chapter. */
const STORY_LINES: Record<string, Record<string, string>> = {
  field: {
    yard: 'In Frederikshavn the shipyard that you helped to begin has three walls now. The fourth is out to tender.',
    festival: 'Every summer the field in Frederikshavn fills with music. The navy still has its stand there, and the soup is said to be good.',
    gate: 'The five hulls that you ordered are still lying outside the gate of Frederikshavn. Inger lets them out for weddings.',
    barley: 'Inger still sows barley in Frederikshavn. The chair at the edge of the field is for the shipyard, and it has been repainted.',
  },
  block: {
    sold: 'Block twenty-three has changed hands four times since you sold it. Nobody has dug, but every owner has a theory.',
    caribou: 'Block twenty-three belongs to the caribou. It is the only oil field of the match that made nobody cross.',
    halves: 'Dolores still charges oil companies for the road to block twenty-three, and half of the fare is yours.',
    baths: 'The baths on block twenty-three are booked out until spring. The oil companies come on Tuesdays and do not talk to each other.',
    fare: 'Block twenty-three is up for auction every spring. Dolores drives the bidders there, and drives them home again with the block.',
  },
};

/** Whose joke the pipeline is, as it reads to this player. */
const pipelineLine = (game: GameState, toasts: number): string => {
  const me = game.playerFaction;
  const times = `${count(toasts)} ${toasts === 1 ? 'time' : 'times'}`;
  if (me === 'russia' || me === 'china') {
    const them = nameOf(me === 'russia' ? 'china' : 'russia');
    return `Your pipeline with ${them} was toasted ${times}. The price is still blank, and you have run out of glasses.`;
  }
  return `Russia and China toasted their pipeline ${times}. It is complete, apart from the price, the contract and the pipe.`;
};

/** What the player left lying about, and what became of it. One of these is told at most. */
const leftBehind = (game: GameState): Told[] => {
  const { ship, cafe, base } = game.crisisMarks ?? {};
  const told: Told[] = [];
  const add = (weight: number, text: string, claim: Claim): void => { told.push({ topic: 'left', at: 99.5, weight, text, claim }); };
  // Matches from before this was written down only know about the café and the open base.
  const arrested = ship ?? (cafe && { ...cafe, answer: 'open_cafe' });
  const about = arrested && SHIP_LINES[arrested.answer];
  if (about) add(arrested.answer === 'open_cafe' ? 54 : 44, about(nameOf(arrested.owner), arrested.turn), { kind: 'ship', ...arrested });
  if (base && ZONES[base.zoneId]) {
    const answer = base.answer ?? '';
    const end = !base.settled ? (base.returned && answer === 'timeout' ? 'car_park' : 'soon') : BASE_ENDS[answer];
    // One of the older matches settled it without saying how.
    if (end) add(base.settled ? 42 : 52, BASE_LINES[end](zoneName(base.zoneId), base.since, base.answered ?? base.since),
      base.settled ? { kind: 'kept_base', zoneId: base.zoneId, turn: base.since, answer } : { kind: 'base', zoneId: base.zoneId, turn: base.since });
  }
  for (const [id, end] of Object.entries(game.stories?.ended ?? {})) {
    const line = STORY_LINES[id]?.[end];
    if (line) add(48, line, { kind: 'story', id, end });
  }
  const log = game.log ?? [];
  const toasts = log.filter(e => e.kind === 'world' && e.data.eventId === 'pipeline_toast').length;
  // A count needs the whole log.
  if (toasts > 0 && logIsWhole(log)) add(game.playerFaction === 'russia' || game.playerFaction === 'china' ? 44 : 34, pipelineLine(game, toasts), { kind: 'pipeline', toasts });
  return told;
};

const peak = (game: GameState): Told[] => {
  const best = [...(game.turnHistory ?? [])].sort((a, b) => b.player.legitimacy - a.player.legitimacy)[0];
  if (!best || best.player.legitimacy < 5) return [];
  return [{
    topic: 'peak', at: best.turn, weight: 60,
    text: `At its best, on turn ${best.turn}, your legitimacy had stood at ${best.player.legitimacy}.`,
    claim: { kind: 'peak', turn: best.turn, legitimacy: best.player.legitimacy },
  }];
};

/** The last zone the player lost, when none is left. */
const fallen = (game: GameState): Told[] => {
  const me = game.playerFaction;
  if (Object.values(game.zones).some(z => z.controller === me)) return [];
  const evt = (game.log ?? []).filter((e): e is GameEvt<'capture'> => e.kind === 'capture' && e.data.previousOwner === me && !!e.zoneId && !!ZONES[e.zoneId]).pop();
  if (!evt || evt.actor === 'world') return [];
  return [{
    topic: 'fallen', at: evt.turn + 0.2, weight: 70,
    text: `Your last zone, ${zoneName(evt.zoneId!)}, went to ${nameOf(evt.actor)} on turn ${evt.turn}.`,
    claim: { kind: 'fallen', zoneId: evt.zoneId!, turn: evt.turn, to: evt.actor },
  }];
};

const ice = (game: GameState): Told[] => {
  const first = game.turnHistory?.[0];
  const to = Math.round(game.globalIceExtent);
  if (!first || first.turn !== 1 || first.ice <= to) return [];
  return [{
    topic: 'ice', at: 0.5, weight: to === 0 ? 70 : 12,
    text: `The ice stood at ${first.ice}% after the first turn and at ${to}% after the last.`,
    claim: { kind: 'ice', from: first.ice, to },
  }];
};

const holdings = (game: GameState, winner: FactionId | null): Told => {
  const zones = (f: FactionId): number => Object.values(game.zones).filter(z => z.controller === f).length;
  const me = game.playerFaction;
  const of = winner && winner !== me ? winner : standings(game).find(row => row.faction !== me)!.faction;
  const mine = zones(me);
  const theirs = zones(of);
  return {
    topic: 'holdings', at: 99, weight: 4,
    text: `When it was over you held ${several(mine, 'zone')} and ${nameOf(of)} held ${count(theirs)}.`,
    claim: { kind: 'holdings', mine, theirs, of },
  };
};

// ---------------------------------------------------------------- how it ended

/** The number the ending rests on, measured at the end, and how many turns it was held. */
export const proofOf = (session: GameSession, o: MatchOutcome): { value: number; held: number } => {
  const { game, tech } = session;
  const f = o.winner;
  if (!f) return { value: 0, held: 0 };
  const held = trackOf(game).streaks[f]?.[o.type] ?? 0;
  switch (o.type) {
    case 'hegemonic': return { value: Object.values(game.zones).filter(z => z.controller === f).length, held };
    case 'economic': return { value: Math.round(trackOf(game).income[f] ?? 0), held };
    case 'diplomatic': return { value: newTreaties(game, f), held };
    case 'military': {
      const rival = Math.max(...MAJOR_POWERS.filter(x => x !== f).map(x => forceStrength(game, x)));
      return { value: Math.round((rival / Math.max(1, forceStrength(game, f))) * 100), held };
    }
    case 'scientific': return { value: tech.researched.filter(id => TECH_TREE[id]?.tier === 3).length, held };
    default: return { value: o.margin, held };
  }
};

type Opener = (x: { turn: number; you: string; them: string; value: number; held: number; quick: boolean; next: string }) => string;

/** The first sentence: what ended the match, and who won it. */
const OPENERS: Record<EndType, { mine: Opener; theirs: Opener }> = {
  hegemonic: {
    mine: x => `You won the Arctic for ${x.you} on turn ${x.turn}: ${several(x.value, 'zone')}, held for ${several(x.held, 'turn')}.`,
    theirs: x => `${upper(x.them)} won on turn ${x.turn} with ${several(x.value, 'zone')}, held for ${several(x.held, 'turn')}${x.quick ? ', before the match had found its feet' : ''}.`,
  },
  economic: {
    mine: x => `You won the match for ${x.you} on turn ${x.turn} with money: ${x.value} economy a turn, more than any other major power for ${several(x.held, 'turn')}.`,
    theirs: x => `${upper(x.them)} bought the Arctic on turn ${x.turn}, earning ${x.value} economy a turn, more than any other major power for ${several(x.held, 'turn')}.`,
  },
  diplomatic: {
    mine: x => `You won the match for ${x.you} at a table on turn ${x.turn}, with ${several(x.value, 'new treaty', 'new treaties')} that held for ${several(x.held, 'turn')}.`,
    theirs: x => `${upper(x.them)} won on turn ${x.turn} with ${several(x.value, 'new treaty', 'new treaties')} that held for ${several(x.held, 'turn')}, and the last seat was not yours.`,
  },
  military: {
    mine: x => `You won the match for ${x.you} on turn ${x.turn}, when the strongest rival force stood at ${x.value}% of yours.`,
    theirs: x => `${upper(x.them)} won on turn ${x.turn}, with no other major force above ${x.value}% of its own.`,
  },
  scientific: {
    mine: x => `You won the match for ${x.you} on turn ${x.turn} with ${several(x.value, 'finished masterwork')} of climate science and the trust to use ${x.value === 1 ? 'it' : 'them'}.`,
    theirs: x => `${upper(x.them)} won on turn ${x.turn} by knowing more about the ice than anyone else.`,
  },
  nobel_peace: {
    mine: x => `You won the match for ${x.you} on turn ${x.turn} by keeping the peace with every major power for ${several(x.held, 'turn')}.`,
    theirs: x => `${upper(x.them)} won on turn ${x.turn} by staying on good terms with every major power, you included, for ${several(x.held, 'turn')}.`,
  },
  points: {
    mine: x => `You led ${x.you} to the top of the Arctic: after ${x.turn} turns it finished ${x.value === 0 ? `level with ${x.next} on points and won the tie` : `${plural(x.value, 'point')} ahead of ${x.next}`}.`,
    theirs: x => `${upper(x.them)} led the Arctic when the count stopped after ${x.turn} turns, ${x.value === 0 ? `level with ${x.next} on points and ahead on the tie` : `${plural(x.value, 'point')} ahead of ${x.next}`}.`,
  },
  nuclear_apocalypse: { mine: () => '', theirs: x => `Nobody won: the match ended in nuclear war on turn ${x.turn}.` },
  climate_catastrophe: { mine: () => '', theirs: x => `Nobody won: on turn ${x.turn} the last of the Arctic ice was gone.` },
  regime_collapse: {
    mine: () => '',
    theirs: x => (x.quick
      ? `Your government lasted ${several(x.turn, 'turn')} before its legitimacy ran out, and ${x.them} was left leading the Arctic.`
      : `On turn ${x.turn} your government fell with its legitimacy at 0, and ${x.them} was left leading the Arctic.`),
  },
  total_defeat: {
    mine: () => '',
    theirs: x => (x.quick
      ? `It took ${several(x.turn, 'turn')} to drive you out of the Arctic, and ${x.them} was left leading it.`
      : `On turn ${x.turn} you had no zones and no forces left, and ${x.them} was left leading the Arctic.`),
  },
};

/** The last sentence is about the feeling. It states nothing that could be untrue. */
const CLOSERS: Record<EndType, { mine: readonly string[]; theirs: readonly string[] }> = {
  hegemonic: {
    mine: ['The ice has no opinion about flags, but it will be seeing a lot of yours.', 'Now somebody has to pay for all those lighthouses.'],
    theirs: ['The charts are being reprinted, and you know which colour they ordered.', 'You will need permission to look at the sea.'],
  },
  economic: {
    mine: ['The cranes work through the night, and for once nobody minds the noise.', 'History will call it strategy, and the accountants will call it Tuesday.'],
    theirs: ['From your quay you can see their lights, and that is all the light you get.', 'They sent you a calendar from the new port. It is a very good calendar.'],
  },
  diplomatic: {
    mine: ['Everybody went home with a pen.', 'It will take years to read what you signed, which is rather the point.'],
    theirs: ['Somebody had kept a chair for you, and then somebody needed the chair.', 'You were sent a copy, for information.'],
  },
  military: {
    mine: ['The best thing to be said for the fleet is that it can now stay at anchor.', 'It is very quiet out there, and it is your quiet.'],
    theirs: ['Their searchlights pass over your harbour every nine seconds, to say good night.', 'It is very quiet out there, and the quiet is not yours.'],
  },
  scientific: {
    mine: ['The ice was always going to tell its story to whoever sat still long enough.', 'It may yet be the only victory that everyone gets to keep.'],
    theirs: ['They will publish it, and you will be allowed to quote them.', 'You can read all about it in their journal.'],
  },
  nobel_peace: {
    mine: ['There is no monument to a war that did not happen, so the medal will have to do.', 'Peace makes a poor film and a very good ending.'],
    theirs: ['You applauded with everyone else, and you nearly meant it.', 'Losing to good manners still counts as losing.'],
  },
  points: {
    mine: ['Nobody will remember the sum, only who was standing next to it.', 'It was decided by arithmetic, which never asks how you felt about it.'],
    theirs: ['The arithmetic is polite about it, and it does not round in your favour.', 'You asked for a recount. It was exactly as rude as the first one.'],
  },
  nuclear_apocalypse: {
    mine: [],
    theirs: ['There is no one left to say whose fault it was.', 'The snow that falls now is not snow.', 'It was very quiet afterwards.'],
  },
  regime_collapse: {
    mine: [],
    theirs: ['Someone forgot to switch off the lamp in your office.', 'The crowd outside is singing, and they know all the words.', 'Your chair is still warm, and three people have already measured it.'],
  },
  total_defeat: {
    mine: [],
    theirs: ['The last flag was folded properly, which is more than anyone asked for.', 'The boat home had room for everybody, because there were so few of you.', 'Whoever is there now has found your coffee.'],
  },
  climate_catastrophe: {
    mine: [],
    theirs: ['Every flag in the Arctic now stands in the water.', 'You could sail straight across the pole today, and there is no reason to.', 'The race is over because the track has melted.'],
  },
};

const HEADLINES: Record<EndType, { mine: (you: string) => string; theirs: (them: string) => string }> = {
  hegemonic: { mine: () => 'The Arctic is yours', theirs: them => `The Arctic belongs to ${them}` },
  economic: { mine: () => 'You own the night shift', theirs: them => `${upper(them)} bought the Arctic` },
  diplomatic: { mine: () => 'The table is yours', theirs: them => `${upper(them)} holds the pen` },
  military: { mine: () => 'Nobody dares', theirs: them => `Nobody dares cross ${them}` },
  scientific: { mine: () => 'You read the ice', theirs: them => `${upper(them)} read the ice first` },
  nobel_peace: { mine: () => 'You kept the peace', theirs: them => `The peace prize goes to ${them}` },
  points: { mine: () => 'You lead the Arctic', theirs: them => `${upper(them)} leads the Arctic` },
  nuclear_apocalypse: { mine: () => 'Nobody wins', theirs: () => 'Nobody wins' },
  regime_collapse: { mine: () => 'Your government falls', theirs: () => 'Your government falls' },
  total_defeat: { mine: () => 'Driven from the Arctic', theirs: () => 'Driven from the Arctic' },
  climate_catastrophe: { mine: () => 'The ice is gone', theirs: () => 'The ice is gone' },
};

/** What each ending is about already. A second sentence on it would repeat the first. */
const TOLD: Partial<Record<EndType, string[]>> = {
  diplomatic: ['treaties'], points: ['holdings'], hegemonic: ['holdings'], total_defeat: ['holdings', 'treaties', 'paper'],
  climate_catastrophe: ['holdings'], nuclear_apocalypse: ['holdings', 'treaties', 'left', 'paper'],
};

/** The story of this match in three to five sentences. The same match always gets the same words. */
export const tell = (session: GameSession): Tale => {
  const { game } = session;
  const o = game.outcome!;
  const me = game.playerFaction;
  const reading: Reading = readingOf(o);
  const side = reading.side === 'mine' ? 'mine' : 'theirs';
  const seed = (game.rng?.seed ?? 0) + o.turn * 31;
  const winner = o.winner;
  const { value, held } = proofOf(session, o);

  const first: Line = {
    text: OPENERS[o.type][side]({
      turn: o.turn, value, held, quick: o.turn <= 4,
      you: nameOf(me), them: winner ? nameOf(winner) : 'nobody', next: o.runnerUp ? who(game, o.runnerUp) : 'the rest',
    }),
    claim: { kind: 'end', winner, turn: o.turn, value, held },
  };

  const cause = o.type === 'nuclear_apocalypse' && trackOf(game).nuclearWar?.cause;
  const rival = winner && winner !== me ? winner : null;
  const sides = [me, ...(rival ? [rival] : [])];
  const known: Told[] = [
    ...ground(game, me), ...battles(game, sides), ...lead(game), ...votes(game), ...projects(game, me), ...monuments(game), ...treaties(game, me),
    ...ambition(game, me), ...(rival ? ambition(game, rival) : []), ...sessions(game), ...inTheWay(game), ...odds(game), ...paper(game),
    ...crisis(game), ...leftBehind(game), ...(o.type === 'regime_collapse' ? peak(game) : []), ...fallen(game), ...ice(game),
    ...(rival ? [...projects(game, rival), ...ground(game, rival)] : []),
    holdings(game, winner),
  ];
  // Each topic once, the weightiest first, with a little luck so that two similar matches are not told alike.
  const picked: Told[] = [];
  const room = cause ? 2 : 3;
  known
    .filter(line => !TOLD[o.type]?.includes(line.topic))
    .map((line, i) => ({ line, rank: line.weight + hash(seed, i) * 14 }))
    .sort((a, b) => b.rank - a.rank)
    .forEach(({ line }) => {
      const spare = line.topic === 'holdings' && picked.length > 0;
      if (picked.length < room && !spare && !picked.some(p => p.topic === line.topic)) picked.push(line);
    });
  picked.sort((a, b) => a.at - b.at);

  const closers = CLOSERS[o.type][side];
  return {
    stamp: side === 'mine' ? 'Victory' : 'Defeat',
    headline: HEADLINES[o.type][side](side === 'mine' ? nameOf(me) : winner ? nameOf(winner) : ''),
    lines: [
      first,
      ...(cause ? [{ text: cause, claim: { kind: 'mood' } as Claim }] : []),
      ...picked.map(({ text, claim }) => ({ text, claim })),
      { text: closers[Math.floor(hash(seed, 77) * closers.length)], claim: { kind: 'mood' } },
    ],
  };
};

/** The words over each shot of the scene. Nothing in them that the match does not bear out. */
export const captionsOf = (session: GameSession): string[] => {
  const { game } = session;
  const o = game.outcome!;
  const { value, held } = proofOf(session, o);
  const mine = readingOf(o).side === 'mine';
  const them = o.winner ? nameOf(o.winner, true) : 'Nobody';
  const turn = `Turn ${o.turn}`;
  switch (o.type) {
    case 'hegemonic': return [`${turn}.`, mine ? `${upper(several(value, 'zone'))} fly your flag. Somebody will have to wash them.` : `${upper(several(value, 'zone'))}, one flag. Yours is a tea towel now.`];
    case 'economic': return [`${turn}. The night shift.`, `${value} economy a turn. ${mine ? 'The seals have asked you for a loan.' : 'None of it is yours.'}`];
    case 'diplomatic': return [`${turn}. The last signature.`, mine ? 'Everybody came. Some had even been invited.' : 'They began without you.'];
    case 'military': return [`${turn}. The strongest rival force: ${value}% of ${mine ? 'yours' : 'theirs'}.`, mine ? 'Your fleet stays at anchor. Everybody else stays at home.' : `The fleet of ${nameOf(o.winner!)} is off your coast. With deckchairs.`];
    case 'scientific': return [`${turn}. The ice, turn by turn.`, mine ? 'Someone had to read it.' : `${them} read it first, and underlined things.`];
    case 'nobel_peace': return [`${turn}. ${upper(several(held, 'turn'))} of peace.`, mine ? 'A standing ovation. Nobody dares to sit down first.' : 'You have a seat near the back, behind a pillar.'];
    case 'points': return [`${turn}. The last minute.`, 'The count, turn by turn.', mine ? 'First. The others are asking for a different kind of number.' : `${them}. Applaud as if you had known.`];
    case 'nuclear_apocalypse': return [`${turn}.`, '', ''];
    case 'regime_collapse': return [`${turn}. Legitimacy: 0.`, 'Nobody picks up.'];
    case 'total_defeat': return [`${turn}.`, 'No zones. No forces. One very good map.'];
    case 'climate_catastrophe': return [`${turn}.`, 'Ice: 0%. Everybody made it to the finish.'];
  }
};

export const endingName = (type: EndType): string => endName(type);
