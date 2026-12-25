import type { GameState } from '../../types/game';
import { threatsTo } from '../../game/threats';
import { dangerLevels, placeOf } from '../../game/victory';

/** From here on a danger to the whole match is worth a sentence. */
const SERIOUS = 60;

/** Names of the player's zones by id. */
export const heldZones = (game: GameState): Map<string, string> =>
  new Map(Object.values(game.zones).filter(z => z.controller === game.playerFaction).map(z => [z.id, z.name]));

/** "A", "A and B", "A, B and C", "A, B and 3 more" */
const listed = (names: string[]): string => {
  const shown = names.length > 3 ? [...names.slice(0, 2), `${names.length - 2} more`] : names;
  return shown.length === 1 ? shown[0] : `${shown.slice(0, -1).join(', ')} and ${shown[shown.length - 1]}`;
};

const greatestDanger = (game: GameState): string => {
  const [threat] = threatsTo(game, game.playerFaction);
  if (threat?.level === 'danger') return threat.reason;
  const worst = dangerLevels(game).reduce((a, b) => (b.danger > a.danger ? b : a));
  if (worst.danger >= SERIOUS) return `The greatest danger is ${worst.name.toLowerCase()}: ${worst.detail}.`;
  return threat?.reason ?? 'No great danger is in sight.';
};

/** What the last turn did, in three sentences: turn and zones, place on points, greatest danger. A countdown comes before all of them. */
export const turnWords = (before: ReadonlyMap<string, string>, game: GameState, countdown?: string): string => {
  const now = heldZones(game);
  const gained = [...now].filter(([id]) => !before.has(id)).map(([, name]) => name);
  const lost = [...before].filter(([id]) => !now.has(id)).map(([, name]) => name);
  const changes = [
    ...(gained.length > 0 ? [`gained ${listed(gained)}`] : []),
    ...(lost.length > 0 ? [`lost ${listed(lost)}`] : []),
  ].join(' and ');
  const alarm = countdown ? `${countdown.replace(/[.!]?$/, '.')} ` : '';
  return `${alarm}Turn ${game.turn}: you ${changes || 'neither gained nor lost a zone'}. `
    + `You are ${placeOf(game, game.playerFaction)} on points. ${greatestDanger(game)}`;
};
