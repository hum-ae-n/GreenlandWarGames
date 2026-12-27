// Why the points moved, in two or three short lines. Pure: every number is the difference between two evenings of this match.
import type { GameEvt } from '../../game/events';
import type { GameSession } from '../../game/session';
import { MAJOR_POWERS, zonePoints } from '../../game/victory';
import type { PointSource } from '../../game/victory';
import type { FactionId, GameState } from '../../types/game';
import { movedLandmarks } from './moved';
import { lastTurnEvents, lastTwo } from './summary';
import type { Snapshot } from './summary';

export interface Cause {
  id: string;
  /** What it did to the points. For a line about a rival, what that rival made in all. */
  points: number;
  text: string;
  /** Set when the line is about somebody else. */
  rival?: FactionId;
}

/** Lines about the player, and one more about a rival. */
const OWN_LINES = 2;
/** Below this nobody asks. */
const WORTH_SAYING = 3;
/** A rival is named when it made this many points more than the player in the same turn. */
const RUNS_AWAY = 15;
/** The first turns say how influence counts, and after that nobody has to read it again. */
const LESSON_TURNS = 4;
/** Points of influence and of legitimacy in the table, as pointParts counts them. */
const WORTH = { influence: 0.5, legitimacy: 0.3 } as const;

const list = (names: string[]): string => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`);

const heldBy = ({ owners }: Snapshot, faction: FactionId): string[] => Object.keys(owners).filter(id => owners[id] === faction);
const gained = (before: Snapshot, now: Snapshot, faction: FactionId): string[] => heldBy(now, faction).filter(id => before.owners[id] !== faction);

/** The last thing that happened to the ownership of a zone in this turn. */
const howOf = (events: GameEvt[], zoneId: string): GameEvt<'capture'> | GameEvt<'claim'> | undefined =>
  events.filter((e): e is GameEvt<'capture'> | GameEvt<'claim'> => (e.kind === 'capture' || e.kind === 'claim') && e.zoneId === zoneId).pop();

const zoneCauses = (game: GameState, before: Snapshot, now: Snapshot, events: GameEvt[]): Cause[] => {
  const me = game.playerFaction;
  const name = (id: string): string => game.zones[id].name;
  const short = (f: FactionId | null | undefined): string => (f ? game.factions[f].shortName : 'nobody');
  const worth = (ids: string[]): number => ids.reduce((sum, id) => sum + zonePoints(game.zones[id], me), 0);
  const won = gained(before, now, me);
  const lost = heldBy(before, me).filter(id => now.owners[id] !== me);
  const lines: Cause[] = [];
  if (lost.length === 1) {
    const [id] = lost;
    const how = howOf(events, id);
    const to = short(now.owners[id]);
    lines.push({ id: 'lost', points: -worth(lost), text: how?.kind === 'capture' && how.data.peaceful ? `${name(id)} voted for ${to}` : `${to} took ${name(id)}` });
  } else if (lost.length > 1) lines.push({ id: 'lost', points: -worth(lost), text: `Lost ${lost.length > 2 ? `${lost.length} zones` : list(lost.map(name))}` });
  if (won.length === 1) {
    const [id] = won;
    const how = howOf(events, id);
    lines.push({ id: 'won', points: worth(won), text: how?.kind === 'claim' ? `You claimed ${name(id)}` : how?.kind === 'capture' && how.data.peaceful ? `${name(id)} voted for you` : `You took ${name(id)}` });
  } else if (won.length > 1) lines.push({ id: 'won', points: worth(won), text: `You gained ${won.length > 2 ? `${won.length} zones` : list(won.map(name))}` });
  return lines;
};

/** What influence and legitimacy did. Few players know that a spent point of influence is half a point in the table. */
const purse = (me: FactionId, before: Snapshot, now: Snapshot): Cause[] => {
  const lesson = now.turn <= LESSON_TURNS ? '. Each is half a point' : '';
  const influence = now.player.influencePoints - before.player.influencePoints;
  const legitimacy = now.player.legitimacy - before.player.legitimacy;
  // Rewards of the evening are in the purse and count tomorrow, so the record of the points knows better than the purse.
  const [was, is] = [before.parts?.[me]?.standing, now.parts?.[me]?.standing];
  const standing = was === undefined || is === undefined ? null : is - was - legitimacy * WORTH.legitimacy;
  if (standing !== null && Math.abs(standing) >= 0.5 && Math.sign(standing) !== Math.sign(influence)) return [{ id: 'influence', points: is! - was!, text: 'Influence and legitimacy' }];
  return [
    { id: 'influence', points: standing ?? influence * WORTH.influence, text: `Influence ${influence < 0 ? 'down' : 'up'} ${Math.abs(influence)}${lesson}` },
    { id: 'legitimacy', points: legitimacy * WORTH.legitimacy, text: `Legitimacy ${legitimacy < 0 ? 'down' : 'up'} ${Math.abs(legitimacy)}` },
  ];
};

const partCauses = (game: GameState, before: Snapshot, now: Snapshot, events: GameEvt[], zones: Cause[]): Cause[] => {
  const me = game.playerFaction;
  const [was, is] = [before.parts?.[me], now.parts?.[me]];
  if (!was || !is) return [];
  const moved = (source: PointSource): number => is[source] - was[source];
  const landmark = movedLandmarks(game, events);
  const built = events.some(e => e.kind === 'zone_action' && e.data.actionId === 'landmark' && e.actor === me);
  const named = landmark.length === 1 ? landmark[0].name : 'landmarks';
  return [
    // What is left over is a find, or a storm of prices: the zones themselves are worth more or less than before.
    { id: 'finds', points: moved('zones') - zones.reduce((sum, c) => sum + c.points, 0), text: moved('zones') > zones.reduce((sum, c) => sum + c.points, 0) ? 'Finds in your zones' : 'Your zones are worth less' },
    { id: 'treaties', points: moved('treaties'), text: moved('treaties') > 0 ? 'A new treaty' : 'A treaty stopped counting' },
    { id: 'projects', points: moved('projects'), text: moved('projects') > 0 ? 'You finished a grand project' : 'A grand project is gone' },
    { id: 'landmarks', points: moved('landmarks'), text: landmark.length > 0 ? (moved('landmarks') > 0 ? `You got the ${named} too` : `The ${named} went with it`) : built ? 'Your new landmark' : 'Landmarks' },
    { id: 'contests', points: moved('contests'), text: 'You won a contest' },
    { id: 'space', points: moved('space'), text: moved('space') > 0 ? 'Your satellites' : 'A customer hung up' },
  ];
};

/** The rival that made much more of this turn than the player, and by what. The table hides this from whoever only reads the own number. */
const runner = (game: GameState, before: Snapshot, now: Snapshot): Cause | null => {
  const me = game.playerFaction;
  const made = (f: FactionId): number => now.points[f] - before.points[f];
  const [best] = MAJOR_POWERS.filter(f => f !== me).sort((a, b) => made(b) - made(a));
  if (made(best) < WORTH_SAYING || made(best) - made(me) < RUNS_AWAY) return null;
  const [was, is] = [before.parts?.[best], now.parts?.[best]];
  const zones = gained(before, now, best);
  const [top] = was && is ? (Object.keys(is) as PointSource[]).sort((a, b) => (is[b] - was[b]) - (is[a] - was[a])) : (['zones'] as PointSource[]);
  const by: Record<PointSource, string> = {
    zones: zones.length === 0 ? 'richer zones' : zones.length === 1 ? game.zones[zones[0]].name : `${zones.length} new zones`, treaties: 'treaties', projects: 'a grand project',
    landmarks: 'a landmark', contests: 'a contest', space: 'satellites', standing: 'saved influence',
  };
  return { id: 'rival', rival: best, points: Math.round(made(best)), text: `${game.factions[best].shortName} made ${Math.round(made(best))}, with ${by[top]}` };
};

/** Rows under the score, whoever they are about. */
const ROWS = 3;

/** What the score has changed by, as the page shows it. The rows about the player add up to exactly this. */
const changeOf = (game: GameState, before: Snapshot, now: Snapshot): number =>
  Math.round(now.points[game.playerFaction]) - Math.round(before.points[game.playerFaction]);

/** What the named reasons leave over, in one row. Small sums are said to be small, and large ones to be several things. */
const restOf = (change: number, named: Cause[], left: Cause[]): Cause[] => {
  const points = change - named.reduce((sum, c) => sum + c.points, 0);
  if (points === 0) return [];
  // One thing alone can be called by its name.
  const [only, ...others] = left.filter(c => c.points !== 0);
  if (only && others.length === 0 && only.points === points) return [only];
  if (Math.abs(points) < WORTH_SAYING) return [{ id: 'rest', points, text: named.length > 0 ? 'Small change' : 'Small change. Nobody has claimed it' }];
  // The largest of them lends its name, as long as it pulls the same way.
  const [main] = left.filter(c => Math.abs(c.points) >= WORTH_SAYING && Math.sign(c.points) === Math.sign(points)).sort((a, b) => Math.abs(b.points) - Math.abs(a.points));
  return [{ id: 'rest', points, text: main ? `${main.text.split('. ')[0]}, and the rest` : named.length > 0 ? 'Everything else together' : 'Several small things' }];
};

/**
 * The biggest reasons first, a lost zone before everything, and what is left over in a row of its own: the rows about the
 * player always add up to the change above them. Empty when nothing moved, or when there is nothing honest to compare with.
 */
export const causesOf = (session: GameSession): Cause[] => {
  const { game } = session;
  const { now, before } = lastTwo(game);
  // A scenario starts from a position of its own, which is not on record.
  if (!before || (game.scenario && now === game.turnHistory?.[0])) return [];
  const events = lastTurnEvents(session);
  const zones = zoneCauses(game, before, now, events);
  const all = [...zones, ...partCauses(game, before, now, events, zones), ...purse(game.playerFaction, before, now)].map(c => ({ ...c, points: Math.round(c.points) }));
  const worth = all.filter(c => Math.abs(c.points) >= WORTH_SAYING)
    .sort((a, b) => Number(b.id === 'lost') - Number(a.id === 'lost') || Math.abs(b.points) - Math.abs(a.points));
  const change = changeOf(game, before, now);
  const rival = runner(game, before, now);
  const rows = (n: number): Cause[] => {
    const named = worth.slice(0, n);
    return [...named, ...restOf(change, named, all.filter(c => !named.includes(c)))];
  };
  // The rival keeps its row: then only one reason is named, and the rest stands together.
  const room = ROWS - Number(rival !== null);
  const own = rows(OWN_LINES).length <= room ? rows(OWN_LINES) : rows(OWN_LINES - 1);
  return [...own, ...(rival ? [rival] : [])];
};

/** Turns that are looked back on, and the points that count as moving. */
const LOOK_BACK = 5;
const MOVING = 15;
/** Said on the first turn of it, and then every so many turns. */
const SAID_EVERY = 3;

export interface Stall {
  /** Points made in the last five turns, and by the best rival in the same time. */
  made: number;
  rival: FactionId;
  rivalMade: number;
}

/** Going down is not standing still. */
export const sinking = ({ made }: Stall): boolean => made <= -MOVING;

const stallAt = (game: GameState, at: number): Stall | null => {
  const records = game.turnHistory ?? [];
  const [now, then] = [records[at], records[at - LOOK_BACK]];
  const me = game.playerFaction;
  if (!now || !then) return null;
  const made = (f: FactionId): number => Math.round(now.points[f] - then.points[f]);
  if (made(me) >= MOVING || heldBy(now, me).length > heldBy(then, me).length) return null;
  const [rival] = MAJOR_POWERS.filter(f => f !== me).sort((a, b) => made(b) - made(a));
  return { made: made(me), rival, rivalMade: made(rival) };
};

/** Set on turns that should tell the player that nothing has moved for five of them (ISS-391). */
export const stallOf = ({ game }: GameSession): Stall | null => {
  const last = (game.turnHistory?.length ?? 0) - 1;
  const stall = stallAt(game, last);
  if (!stall) return null;
  let run = 0;
  while (stallAt(game, last - run)) run++;
  return (run - 1) % SAID_EVERY === 0 ? stall : null;
};

/** What stands in front: the causes, and a stall that something more urgent has kept from the last line. It takes the place of the rival. */
export const reasonsFor = (session: GameSession, told: string): Cause[] => {
  const causes = causesOf(session);
  const stall = told === 'stall' ? null : stallOf(session);
  if (!stall) return causes;
  return [...causes.filter(c => !c.rival), { id: 'stall', points: stall.made, text: `in five turns. You are ${sinking(stall) ? 'losing ground' : 'standing still'}` }];
};
