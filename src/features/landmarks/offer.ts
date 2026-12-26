// What the card shows, worked out from the match. Pure, so that the rules of the card can be tested without a screen.
import { landmarkSites, landmarkWorth, landmarksOf, nextLandmark } from '../../game/landmarks';
import type { LandmarkInfo } from '../../game/landmarks';
import { previewCommand } from '../../game/commands';
import type { GameCommand, GameSession } from '../../game/session';
import { RULES } from '../../game/rules';
import type { ActionCost } from '../../game/rules';
import { zoneActionCost } from '../../game/zoneActions';
import type { FactionId } from '../../types/game';

export interface LandmarkOffer {
  next: LandmarkInfo;
  points: number;
  cost: ActionCost;
  /** The best place for it, or null when there is none now. */
  zoneId: string | null;
  command: GameCommand | null;
  /** One plain reason. Null when it can be built. */
  problem: string | null;
}

/** Null before the turn on which the architects arrive, and once the match is over. */
export const landmarkOffer = (session: GameSession): LandmarkOffer | null => {
  const { game } = session;
  const me = game.playerFaction;
  if (game.turn < RULES.landmarks.fromTurn || game.outcome) return null;
  const [zoneId = null] = landmarkSites(game, me);
  const command: GameCommand | null = zoneId ? { type: 'zone_action', actionId: 'landmark', zoneId } : null;
  const preview = command && previewCommand(session, command);
  const today = landmarksOf(game).some(l => l.by === me && l.turn === game.turn);
  return {
    next: nextLandmark(game, me), points: zoneId ? landmarkWorth(game, zoneId) : RULES.landmarks.points, zoneId, command,
    cost: preview?.cost ?? zoneActionCost(game, me, 'landmark'),
    problem: !preview ? (today ? 'One a turn. The ribbon is still being ironed.' : 'No free zone of yours. Claim one first.')
      : preview.ok ? null : preview.reason ?? 'Not now.',
  };
};

/** Who holds how many of those that stand, the most first. */
export const landmarkHolders = ({ game }: GameSession): { faction: FactionId; count: number }[] => {
  const counts = new Map<FactionId, number>();
  for (const { zoneId } of landmarksOf(game)) {
    const holder = game.zones[zoneId]?.controller;
    if (holder) counts.set(holder, (counts.get(holder) ?? 0) + 1);
  }
  return [...counts].map(([faction, count]) => ({ faction, count })).sort((a, b) => b.count - a.count);
};
