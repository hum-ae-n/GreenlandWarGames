import type { GameEvt, EventKind } from '../../game/events';
import { factionColor, FACTION_VISUALS } from '../../ui/factionVisuals';

/** Word shown beside each entry, so meaning never rests on colour alone. */
export const KIND_LABEL: Record<EventKind, string> = {
  claim: 'Claim', capture: 'Capture', build: 'Build', move: 'Move', battle: 'Battle',
  zone_action: 'Action', policy: 'Policy', intel: 'Intel', deal: 'Deal', sanction: 'Sanction',
  tension: 'Tension', income: 'Income', crisis: 'Crisis', crisis_resolved: 'Crisis over',
  discovery: 'Discovery', environment: 'Climate', world: 'News', research: 'Research',
  nuclear: 'Nuclear', achievement: 'Achievement', goal: 'Victory race', end: 'Final',
  threat: 'Threat', opportunity: 'Opportunity',
  project: 'Grand project', flashpoint: 'Contested zone', intent: 'Change of plan', reaction: 'Reaction', milestone: 'Goal reached', support: 'Local support', space: 'Space',
};

export const edgeColor = (evt: GameEvt): string =>
  evt.actor === 'world' ? 'var(--accent, #6cc6ff)' : factionColor(evt.actor);

export const actorCode = (evt: GameEvt): string =>
  evt.actor === 'world' ? 'World' : FACTION_VISUALS[evt.actor]?.code ?? evt.actor;

/**
 * The log filter an entry belongs under. Usually whoever acted, but an opportunity is the player's to take,
 * whoever offers it, and a threat is about the rival behind it.
 */
export const filterOf = (evt: GameEvt): GameEvt['scope'] =>
  evt.kind === 'opportunity' ? 'you' : evt.kind === 'threat' ? 'rival' : evt.scope;
