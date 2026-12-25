import { GRAND_PROJECTS } from '../../game/grandProjects';
import type { EndType, MatchOutcome } from '../../game/events';
import type { GameSession } from '../../game/session';
import { MAJOR_POWERS, finalTable } from '../../game/victory';
import type { FactionId } from '../../types/game';
import type { Art, Reading, Side } from './types';

export const GOALS: readonly EndType[] = ['hegemonic', 'economic', 'diplomatic', 'military', 'scientific', 'nobel_peace', 'points'];
export const FALLS: readonly EndType[] = ['nuclear_apocalypse', 'regime_collapse', 'total_defeat', 'climate_catastrophe'];

export const READINGS: readonly Reading[] = [
  ...GOALS.flatMap((type): Reading[] => [{ type, side: 'mine' }, { type, side: 'theirs' }]),
  ...FALLS.map((type): Reading => ({ type, side: 'fall' })),
];

export const readingOf = ({ type, result }: MatchOutcome): Reading => {
  const side: Side = FALLS.includes(type) ? 'fall' : result === 'victory' ? 'mine' : 'theirs';
  return { type, side };
};

const ORDER = GRAND_PROJECTS.map(p => p.id as string);

/** Everything the scene may show, taken from the finished match. Works for saves without a turn history. */
export const artOf = ({ game }: GameSession, looks: { flashes: boolean; still: boolean }): Art => {
  const outcome = game.outcome!;
  const me = game.playerFaction;
  const { type, side } = readingOf(outcome);
  // A fall is the player's own story, whoever is left over.
  const lead: FactionId = side === 'fall' ? me : outcome.winner ?? me;
  const history = game.turnHistory ?? [];
  const race: Art['race'] = {};
  for (const f of MAJOR_POWERS) race[f] = [...history.map(h => h.points[f] ?? 0), game.factions[f].victoryPoints];
  return {
    type, side, me, lead,
    zones: Object.values(game.zones).filter(z => z.controller === lead).length,
    projects: (game.grandProjects ?? []).filter(p => p.owner === lead).map(p => p.id).sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b)),
    ice: Math.max(0, Math.min(100, game.globalIceExtent)),
    iceLine: [...history.map(h => h.ice), Math.round(game.globalIceExtent)],
    table: finalTable(game).map(({ faction, points }) => ({ faction, points })),
    race,
    partners: game.relations.filter(r => r.factions.includes(lead) && r.treaties.length > 0)
      .map(r => r.factions.find(f => f !== lead)!).filter(f => f !== me),
    ...looks,
  };
};
