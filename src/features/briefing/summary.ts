// What the finished turn changed, read from the match itself. Nothing here is estimated.
import type { FactionId, GameState } from '../../types/game';
import type { GameEvt } from '../../game/events';
import type { TurnSummary } from '../../game/history';
import type { GameSession } from '../../game/session';
import { MAJOR_POWERS, placeOf, standings } from '../../game/victory';
import type { IconName } from '../../ui/Icon';
import { lastFinishedTurn, openingState } from '../news/calendar';

/** The last finished turn's events, read from the log. For matches resumed from a save. */
export const lastTurnEvents = ({ game }: GameSession): GameEvt[] => {
  const turn = lastFinishedTurn(game);
  return (game.log ?? []).filter(evt => evt.turn === turn);
};

export interface Change {
  key: 'influence' | 'economy' | 'legitimacy' | 'readiness' | 'zones' | 'points';
  label: string;
  icon: IconName;
  unit: string;
  /** null when there is nothing honest to compare with. */
  from: number | null;
  to: number;
}

type Snapshot = Pick<TurnSummary, 'owners' | 'points' | 'player'>;

const snapshot = (game: GameState): Snapshot => {
  const { resources } = game.factions[game.playerFaction];
  const points = Object.fromEntries(Object.values(game.factions).map(f => [f.id, f.victoryPoints])) as Record<FactionId, number>;
  return {
    owners: Object.fromEntries(Object.values(game.zones).map(z => [z.id, z.controller])),
    points,
    player: {
      influencePoints: Math.round(resources.influencePoints),
      economicOutput: Math.round(resources.economicOutput),
      icebreakerCapacity: Math.round(resources.icebreakerCapacity),
      militaryReadiness: Math.round(resources.militaryReadiness),
      legitimacy: Math.round(resources.legitimacy),
    },
  };
};

const zonesOf = (at: Snapshot, faction: FactionId): number =>
  Object.values(at.owners).filter(owner => owner === faction).length;

/** The end of the last turn, and the moment to compare it with: the turn before, or the start of the match. */
const lastTwo = (game: GameState): { now: Snapshot; before: Snapshot | null } => {
  const records = game.turnHistory ?? [];
  const last = records[records.length - 1];
  if (!last) return { now: snapshot(game), before: null };
  const previous = records.find(r => r.turn === last.turn - 1);
  return { now: last, before: previous ?? (last.turn === 1 ? snapshot(openingState(game)) : null) };
};

export const changesFor = ({ game }: GameSession): Change[] => {
  const me = game.playerFaction;
  const { now, before } = lastTwo(game);
  const row = (key: Change['key'], label: string, icon: IconName, read: (at: Snapshot) => number, unit = ''): Change =>
    ({ key, label, icon, unit, from: before ? read(before) : null, to: read(now) });
  return [
    row('points', 'Points', 'trophy', at => at.points[me]),
    row('zones', 'Zones', 'flag', at => zonesOf(at, me)),
    row('influence', 'Influence', 'influence', at => at.player.influencePoints),
    row('economy', 'Economy', 'economy', at => at.player.economicOutput),
    row('legitimacy', 'Legitimacy', 'legitimacy', at => at.player.legitimacy, '%'),
    row('readiness', 'Readiness', 'military', at => at.player.militaryReadiness, '%'),
  ];
};

export interface PlaceRow {
  faction: FactionId;
  rank: number;
  points: number;
  /** Rank after the turn before, or null when it cannot be told. */
  was: number | null;
}

/** Ranks from a past record. A tie on points and zones hides who was ahead, so those powers get no rank. */
const ranksOf = (at: Snapshot): Partial<Record<FactionId, number>> => {
  const beats = (a: FactionId, b: FactionId): number =>
    at.points[a] - at.points[b] || zonesOf(at, a) - zonesOf(at, b);
  return Object.fromEntries(MAJOR_POWERS.flatMap(id => {
    const others = MAJOR_POWERS.filter(o => o !== id);
    return others.some(o => beats(id, o) === 0) ? [] : [[id, 1 + others.filter(o => beats(o, id) > 0).length]];
  }));
};

export const placesOf = ({ game }: GameSession): PlaceRow[] => {
  const { before } = lastTwo(game);
  const past = before ? ranksOf(before) : {};
  return standings(game).map(({ faction, points }, i) => ({ faction, points, rank: i + 1, was: past[faction] ?? null }));
};

export const ORDINALS = ['1st', '2nd', '3rd', '4th'];

/** "3rd, up from 4th", or only the place when it did not change or cannot be compared. */
export const placeLine = (session: GameSession): string => {
  const { game } = session;
  const place = placeOf(game, game.playerFaction);
  const mine = placesOf(session).find(row => row.faction === game.playerFaction);
  if (!mine || mine.was === null) return place;
  if (mine.was === mine.rank) return `${place}, as before`;
  return `${place}, ${mine.rank < mine.was ? 'up' : 'down'} from ${ORDINALS[mine.was - 1]}`;
};
