import type { GameState } from '../../types/game';
import type { MatchOutcome } from '../../game/events';
import type { GameSession } from '../../game/session';
import { endName, goalProgress, standings } from '../../game/victory';
import { nameOf, plural } from './words';

/** One sentence on why the points did not decide the match. Null when they did. */
export const whyNotPoints = (game: GameState, o: MatchOutcome): string | null => {
  if (o.type === 'points') return null;
  if (o.type === 'nuclear_apocalypse') return 'Nobody counts points after a nuclear war. This is only where everyone stood.';
  if (o.type === 'climate_catastrophe') return 'Points measure who leads the Arctic, and without ice there is no Arctic to lead.';
  const winner = o.winner!;
  const [top] = standings(game);
  const me = game.playerFaction;
  const lead = top.points - game.factions[winner].victoryPoints;
  const ahead = top.faction === me ? 'You' : nameOf(top.faction, true);
  const more = `${ahead} had ${plural(lead, 'point')} more than ${winner === me ? 'you' : nameOf(winner)}`;
  if (o.type === 'regime_collapse') {
    return top.faction === me && lead > 0
      ? `${more}, but a power whose government falls is out of the match, whatever its points.`
      : 'Points are counted after the last turn, and your government did not last that long.';
  }
  if (o.type === 'total_defeat') {
    return top.faction === me && lead > 0
      ? `${more}, but a power without zones or forces is out of the match, whatever its points.`
      : 'Points are counted after the last turn, and you had no zones or forces left to reach it with.';
  }
  const goal = endName(o.type);
  return lead > 0
    ? `${more}, but ${goal} ends the match the moment it is complete.`
    : `Points only decide a match that nobody finishes. ${goal} ended this one first.`;
};

/** How near it was, from the player's side, in one sentence. */
export const howClose = (session: GameSession): string => {
  const { game } = session;
  const o = game.outcome!;
  const me = game.playerFaction;
  const table = standings(game);
  if (!o.winner) {
    const [first, second] = table;
    const gap = first.points - second.points;
    const who = first.faction === me ? 'You were' : `${nameOf(first.faction, true)} was`;
    return gap > 0
      ? `${who} ${plural(gap, 'point')} ahead of ${second.faction === me ? 'you' : nameOf(second.faction)} when it ended.`
      : 'The two best powers were level on points when it ended.';
  }
  const mine = game.factions[me].victoryPoints;
  if (o.type === 'points') {
    const other = o.winner === me ? o.runnerUp : o.winner;
    if (!other) return '';
    const gap = Math.abs(mine - game.factions[other].victoryPoints);
    const share = gap / Math.max(1, game.factions[o.winner].victoryPoints);
    const feel = gap === 0 ? 'Level on points: zones and legitimacy broke the tie.'
      : share <= 0.04 ? 'It could hardly have been closer:' : share <= 0.12 ? 'It was close:' : share <= 0.3 ? 'It was clear, not crushing:' : 'It was not close:';
    return gap === 0 ? feel : `${feel} ${plural(gap, 'point')} between you and ${nameOf(other)}.`;
  }
  if (o.winner === me) {
    const [danger] = table.filter(row => row.faction !== me);
    const gap = mine - danger.points;
    return gap >= 0
      ? `${nameOf(danger.faction, true)} came nearest, ${gap === 0 ? 'level with you on points' : `${plural(gap, 'point')} behind you`}.`
      : `${nameOf(danger.faction, true)} would have beaten you on points, by ${-gap}.`;
  }
  const [near] = goalProgress(session, me).filter(g => g.type !== 'points' && g.held > 0)
    .sort((a, b) => b.held / b.needed - a.held / a.needed);
  if (near) return `You had held ${near.name} for ${near.held} of the ${near.needed} turns it takes.`;
  const gap = mine - game.factions[o.winner].victoryPoints;
  return gap >= 0
    ? `On points you were ${gap === 0 ? 'level with' : `${gap} ahead of`} ${nameOf(o.winner)}.`
    : `On points you were ${-gap} behind ${nameOf(o.winner)}.`;
};
