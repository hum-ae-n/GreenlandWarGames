// Who is after a zone, in one line. Everything here is public or known to the player.
import type { FactionId, GameState } from '../../types/game';
import { neighborsOf } from '../../game/adjacency';
import { SEA_ROUTES, iceView, isRush, routeOpenedOn } from '../../game/ice';
import { landmarkIn, landmarkInfo, landmarkWorth } from '../../game/landmarks';
import { MAJOR_FACTIONS, RULES, isBlocked } from '../../game/rules';
import { campaignsIn, describeUnrest, earliestVote } from '../../game/support';
import { activePlans, threatsTo } from '../../game/threats';
import { claimProblem } from '../../game/zoneActions';
import { INTENT_WORDS, flashpointMarks, intentMarks, projectMarks } from '../map/objectiveMarks';

export type ThreatKind = 'attack' | 'campaign' | 'storm' | 'contest' | 'intent' | 'reach' | 'ice' | 'claim' | 'none';

export interface PlaceThreat {
  kind: ThreatKind;
  /** Whose face stands beside the line. Null for the weather and for nobody. */
  by: FactionId | null;
  /** At most eight words. */
  text: string;
  tone: 'bad' | 'warn' | 'good' | 'calm';
  /** A campaign: support now, 0-100. */
  support?: number;
}

const NOBODY: Record<'mine' | 'free' | 'theirs', readonly string[]> = {
  mine: ['Nobody. Suspicious.', 'Nobody. Enjoy it quietly.', 'Only the budget committee.', 'Nobody. The seagulls are neutral.'],
  free: ['Nobody. Suspicious.', 'Nobody yet. It is Tuesday.', 'Only the polar night.', 'Nobody. They all "considered" it.'],
  theirs: ['Nobody. Suspicious.', 'Nobody, officially.', 'You, possibly.', 'Nobody. They checked twice.'],
};

const HUNGRY = new Set(['expand', 'strike', 'contest', 'campaign', 'pressure']);

const lineFor = (lines: readonly string[], state: GameState, zoneId: string): string =>
  lines[(Object.keys(state.zones).indexOf(zoneId) + (state.rng?.seed ?? 0)) % lines.length];

/** A rival who could plant a flag here on its next turn, the one with the most zones around it first. */
const claimant = (state: GameState, zoneId: string): FactionId | null => {
  const near = (f: FactionId): number => neighborsOf(zoneId).filter(id => state.zones[id]?.controller === f).length;
  return MAJOR_FACTIONS.filter(f => f !== state.playerFaction && claimProblem(state, f, zoneId) === null)
    .sort((a, b) => near(b) - near(a))[0] ?? null;
};

export const threatOf = (state: GameState, zoneId: string): PlaceThreat => {
  const me = state.playerFaction;
  const owner = state.zones[zoneId].controller;
  const name = (f: FactionId): string => state.factions[f].shortName;

  const plan = activePlans(state).find(p => p.zoneId === zoneId);
  if (plan) return { kind: 'attack', by: plan.by, tone: 'bad', text: `${name(plan.by)} attacks ${plan.turn <= state.turn ? 'this turn' : 'next turn'}` };

  const [campaign] = [...campaignsIn(state, zoneId)].sort((a, b) => b.support - a.support);
  if (campaign) {
    const vote = earliestVote(state, campaign);
    const when = vote > RULES.maxTurns ? 'too late to vote' : vote <= state.turn ? 'vote this turn' : `vote turn ${vote}`;
    const mine = campaign.by === me;
    return {
      kind: 'campaign', by: campaign.by, support: Math.round(campaign.support), tone: mine ? 'good' : owner === me ? 'bad' : 'warn',
      text: `${mine ? 'Your campaign' : `${name(campaign.by)} campaigns`}: ${when}`,
    };
  }
  if (isBlocked(state, zoneId)) return { kind: 'storm', by: null, tone: 'warn', text: 'Closed. The weather has seniority.' };

  const prize = flashpointMarks(state).find(f => f.zoneId === zoneId);
  if (prize) return { kind: 'contest', by: prize.leader, tone: 'warn', text: `Contested: ${prize.turnsLeft} ${prize.turnsLeft === 1 ? 'turn' : 'turns'} left` };

  const intent = intentMarks(state).find(i => i.exact && i.zoneId === zoneId && i.by !== owner && HUNGRY.has(i.kind));
  if (intent) return { kind: 'intent', by: intent.by, tone: owner === me ? 'bad' : 'warn', text: intent.kind === 'expand' ? `${name(intent.by)} wants it next` : `${name(intent.by)} ${INTENT_WORDS[intent.kind]}` };

  const near = owner === me ? threatsTo(state, me).find(t => t.zoneId === zoneId) : undefined;
  if (near) return { kind: 'reach', by: near.by, tone: 'warn', text: `${name(near.by)} is within reach` };

  const ice = iceView(state, me, zoneId);
  if (ice.shut && !owner) return { kind: 'ice', by: null, tone: 'warn', text: `Ice: ${ice.needed} icebreakers needed, you have ${ice.have}` };

  if (!owner) {
    const by = claimant(state, zoneId);
    if (by) return { kind: 'claim', by, tone: 'warn', text: `${name(by)} wants it too` };
  }
  return { kind: 'none', by: null, tone: 'calm', text: lineFor(NOBODY[!owner ? 'free' : owner === me ? 'mine' : 'theirs'], state, zoneId) };
};

/** What else the map says about a zone in its hover tip, for those who cannot hover. */
export const placeNews = (state: GameState, zoneId: string): string[] => {
  const name = (f: FactionId): string => state.factions[f].shortName;
  const landmark = landmarkIn(state, zoneId);
  const route = SEA_ROUTES.find(r => r.zones.includes(zoneId) && routeOpenedOn(state, r.id) !== undefined);
  return [
    ...(landmark ? [`${landmarkInfo(landmark.id).name}, built by ${name(landmark.by)}: ${landmarkWorth(state, zoneId)} points for whoever holds this`] : []),
    ...flashpointMarks(state).filter(f => f.zoneId === zoneId).map(f =>
      `Contested, ${f.turnsLeft} ${f.turnsLeft === 1 ? 'turn' : 'turns'} left: ${f.leader ? `${name(f.leader)} leads` : 'nobody leads'}`),
    ...projectMarks(state).filter(p => p.zoneId === zoneId).map(p =>
      `Grand project of ${name(p.faction)}: ${p.finished ? 'finished' : `stage ${p.paid} of ${p.stages}`}`),
    ...intentMarks(state).filter(i => i.zoneId === zoneId).map(i => `${name(i.by)} ${INTENT_WORDS[i.kind]}${i.exact ? '' : ', somewhere near here'}`),
    ...(route ? [`${route.name}: open all year${isRush(state, zoneId) ? ', and everybody has noticed' : ''}`] : []),
    ...[describeUnrest(state, zoneId)].filter(Boolean),
  ];
};
