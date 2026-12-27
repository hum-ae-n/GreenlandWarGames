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
/** Points of influence and of legitimacy in the table, as pointParts counts them. */
/** The first turns say how influence counts, and after that nobody has to read it again. */
const LESSON_TURNS = 4;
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
const purse = (before: Snapshot, now: Snapshot): Cause[] => {
  const lesson = now.turn <= LESSON_TURNS ? '. Each is half a point' : '';
  const influence = now.player.influencePoints - before.player.influencePoints;
  const legitimacy = now.player.legitimacy - before.player.legitimacy;
  return [
    { id: 'influence', points: influence * WORTH.influence, text: `Influence ${influence < 0 ? 'down' : 'up'} ${Math.abs(influence)}${lesson}` },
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

/** The biggest reasons first, a lost zone before everything. Empty when there is nothing honest to compare with. */
export const causesOf = (session: GameSession): Cause[] => {
  const { game } = session;
  const { now, before } = lastTwo(game);
  // A scenario starts from a position of its own, which is not on record.
  if (!before || (game.scenario && now === game.turnHistory?.[0])) return [];
  const events = lastTurnEvents(session);
  const zones = zoneCauses(game, before, now, events);
  const own = [...zones, ...partCauses(game, before, now, events, zones), ...purse(before, now)]
    .map(c => ({ ...c, points: Math.round(c.points) })).filter(c => Math.abs(c.points) >= WORTH_SAYING)
    .sort((a, b) => Number(b.id === 'lost') - Number(a.id === 'lost') || Math.abs(b.points) - Math.abs(a.points)).slice(0, OWN_LINES);
  const rival = runner(game, before, now);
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

/** What stands in front: the causes, and a stall that something more urgent has kept from the last line. */
export const reasonsFor = (session: GameSession, told: string): Cause[] => {
  const causes = causesOf(session);
  const stall = told === 'stall' ? null : stallOf(session);
  if (!stall) return causes;
  const [first] = causes.filter(c => !c.rival);
  return [...(first ? [first] : []), { id: 'stall', points: stall.made, text: `in five turns. You are ${sinking(stall) ? 'losing ground' : 'standing still'}` }, ...causes.filter(c => c.rival)];
};
