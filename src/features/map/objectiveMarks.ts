import type { FactionId, GameState } from '../../types/game';
import { neighborsOf, zoneDistance } from '../../game/adjacency';
import { openFlashpoints } from '../../game/flashpoints';
import { GRAND_PROJECTS } from '../../game/grandProjects';
import { rivalView } from '../../game/rivalMind';
import type { IntentKind } from '../../game/rivalMind';
import { RULES } from '../../game/rules';
import { earliestVote, openCampaigns } from '../../game/support';
import type { FlashpointMark, IntentMark, ProjectMark, SupportMark } from './types';

/**
 * What the map marks for the long game, derived from the state. A rival's intent comes from `rivalView`,
 * which holds back what the player has not found out, and never from `rivalMinds`.
 */

const RIVALS: FactionId[] = ['usa', 'russia', 'china', 'eu', 'canada', 'norway', 'denmark', 'nato'];

/** Three words at most, for the tooltip and the list for screen readers. */
export const INTENT_WORDS: Record<IntentKind, string> = {
  expand: 'plans to expand', strike: 'plans an attack', build: 'is building up', fortify: 'is stacking sandbags',
  court: 'seeks friends', pressure: 'applies pressure', invest: 'is investing', project: 'works on a project',
  contest: 'wants the prize', campaign: 'campaigns for support', consolidate: 'holds its ground',
};

const heldBy = (state: GameState, faction: FactionId): string[] =>
  Object.values(state.zones).filter(z => z.controller === faction).map(z => z.id);

/**
 * Where a move stands that is only roughly known: in the rival's own zone nearest to whoever it is aimed at.
 * It uses nothing but the borders everyone can see, so it says no more than the words do.
 */
const roughPlace = (state: GameState, by: FactionId, target: FactionId): string | null => {
  const own = heldBy(state, by);
  const theirs = heldBy(state, target);
  if (own.length === 0) return null;
  if (theirs.length === 0) return [...own].sort((a, b) => neighborsOf(b).length - neighborsOf(a).length || a.localeCompare(b))[0];
  const away = (id: string): number => Math.min(...theirs.map(t => zoneDistance(id, t)));
  return [...own].sort((a, b) => away(a) - away(b) || a.localeCompare(b))[0];
};

export const intentMarks = (state: GameState): IntentMark[] => {
  const me = state.playerFaction;
  if (state.outcome) return [];
  return RIVALS.flatMap(by => {
    if (by === me || !state.factions[by]) return [];
    const { intent } = rivalView(state, by);
    if (!intent) return [];
    const exact = intent.detail === 'exact' && !!intent.zoneId && !!state.zones[intent.zoneId];
    const zoneId = exact ? intent.zoneId! : roughPlace(state, by, intent.target && intent.target !== by ? intent.target : me);
    return zoneId ? [{ by, kind: intent.kind, zoneId, exact }] : [];
  });
};

const stagesOf = (id: string): number | undefined => GRAND_PROJECTS.find(p => p.id === id)?.stages;

export const projectMarks = (state: GameState): ProjectMark[] =>
  (state.grandProjects ?? []).flatMap(project => {
    const { zoneId, owner, paid } = project;
    if (!zoneId || !state.zones[zoneId]) return [];
    const [leader] = (Object.entries(paid) as [FactionId, number][]).sort((a, b) => b[1] - a[1]);
    const faction = owner ?? leader?.[0];
    const done = faction ? paid[faction] ?? 0 : 0;
    if (!faction || (done === 0 && !owner)) return [];
    const stages = stagesOf(project.id) ?? Math.max(1, done);
    return [{ projectId: project.id, zoneId, faction, paid: owner ? stages : Math.min(done, stages), stages, finished: !!owner }];
  });

/** Campaigns for local support, most advanced first. They are public, so nothing is held back. */
export const supportMarks = (state: GameState): SupportMark[] => {
  if (state.outcome) return [];
  return openCampaigns(state).filter(c => state.zones[c.zoneId]).map((c): SupportMark => {
    const voteTurn = earliestVote(state, c);
    return {
      zoneId: c.zoneId, by: c.by, support: Math.round(c.support), voteTurn: voteTurn > RULES.maxTurns ? null : voteTurn,
      mine: [c.by, c.against].includes(state.playerFaction),
    };
  }).sort((a, b) => b.support - a.support);
};

export const flashpointMarks = (state: GameState): FlashpointMark[] =>
  openFlashpoints(state).filter(f => state.zones[f.zoneId]).map(({ zoneId, score, endsTurn }) => {
    const ranking = (Object.entries(score) as [FactionId, number][]).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]);
    const tied = ranking.length > 1 && ranking[0][1] === ranking[1][1];
    // The turn whose end settles it still counts, so the last one reads 1.
    return { zoneId, leader: tied ? null : ranking[0]?.[0] ?? null, turnsLeft: Math.max(1, endsTurn - state.turn + 1) };
  });
