import type { GameState } from '../../types/game';
import type { Threat } from '../../game/threats';
import { flashpointMarks } from '../map/objectiveMarks';

/** Zones worth a look, each once: threatened, contested, claimable, then the rest of the player's own. */
export const zonesOfInterest = (game: GameState, threats: Threat[], claimable: string[]): string[] => [
  ...new Set([
    ...threats.filter(t => t.level === 'danger').map(t => t.zoneId),
    ...threats.map(t => t.zoneId),
    ...flashpointMarks(game).map(f => f.zoneId),
    ...claimable,
    ...Object.values(game.zones).filter(z => z.controller === game.playerFaction).map(z => z.id),
  ]),
];

/** Goes round the list. From a zone that is not on it, or from none, it starts at the first or the last one. */
export const stepZone = (zones: string[], current: string | null, step: 1 | -1): string | null => {
  if (zones.length === 0) return null;
  const at = current === null ? -1 : zones.indexOf(current);
  if (at < 0) return step > 0 ? zones[0] : zones[zones.length - 1];
  return zones[(at + step + zones.length) % zones.length];
};
