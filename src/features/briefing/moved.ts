// Landmarks that changed hands with their zone, and the points that went along. Pure: the match and the events go in.
import type { GameEvt } from '../../game/events';
import { landmarkIn, landmarkInfo, landmarkWorth } from '../../game/landmarks';
import type { FactionId, GameState } from '../../types/game';

export interface MovedLandmark {
  zoneId: string;
  name: string;
  /** What it did to the player's points: above zero when it was won. */
  points: number;
}

/** Those that `me` won or lost, by who held the zone before and after. A zone that went to and fro moved nothing. */
export const movedLandmarks = (game: GameState, events: readonly GameEvt[], me: FactionId = game.playerFaction): MovedLandmark[] => {
  const before = new Map<string, FactionId | 'world' | null>();
  const after = new Map<string, FactionId | 'world' | null>();
  for (const evt of events) {
    if (evt.kind !== 'capture' || !evt.zoneId) continue;
    if (!before.has(evt.zoneId)) before.set(evt.zoneId, evt.data.previousOwner ?? null);
    after.set(evt.zoneId, evt.actor);
  }
  return [...before].flatMap(([zoneId, was]): MovedLandmark[] => {
    const landmark = landmarkIn(game, zoneId);
    const is = after.get(zoneId);
    if (!landmark || was === is || (was !== me && is !== me)) return [];
    const worth = landmarkWorth(game, zoneId);
    return [{ zoneId, name: landmarkInfo(landmark.id).name, points: is === me ? worth : -worth }];
  });
};
