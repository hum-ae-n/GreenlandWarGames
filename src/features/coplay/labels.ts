// The controls that the prompt names, each with the place where it is found. The names are fixed: docs/v3/CONTRACTS.md, section 12.
// tests/coplay/labels.test.tsx renders the real screens and fails when one of these is no longer the name of a control there.
import { FACTIONS } from '../../data/factions';
import { ZONE_ACTION_NAMES } from '../../game/zoneActions';
import type { FactionId } from '../../types/game';

export type Place = 'title' | 'new game' | 'match' | 'question' | 'zone card' | 'crisis' | 'window' | 'scene';

export interface Control {
  /** The accessible name, letter for letter. */
  name: string;
  where: Place;
}

export const LABELS = {
  newGame: { name: 'New Game', where: 'title' },
  guide: { name: 'Show me how', where: 'new game' },
  world: { name: 'World', where: 'match' },
  actions: { name: 'Actions', where: 'match' },
  military: { name: 'Military', where: 'match' },
  space: { name: 'Space', where: 'match' },
  endTurn: { name: 'End turn', where: 'match' },
  endTurnSure: { name: 'End turn', where: 'question' },
  claim: { name: ZONE_ACTION_NAMES.claim, where: 'zone card' },
  extract: { name: ZONE_ACTION_NAMES.extract, where: 'zone card' },
  fortify: { name: ZONE_ACTION_NAMES.fortify, where: 'zone card' },
  winSupport: { name: 'Win support', where: 'zone card' },
  answerCampaign: { name: 'Answer the campaign', where: 'zone card' },
  landmark: { name: ZONE_ACTION_NAMES.landmark, where: 'zone card' },
  moreOrders: { name: 'More orders', where: 'zone card' },
  closeZone: { name: 'Close zone', where: 'zone card' },
  confirm: { name: 'Confirm answer', where: 'crisis' },
  continue: { name: 'Continue', where: 'window' },
  skip: { name: 'Skip', where: 'scene' },
} as const satisfies Record<string, Control>;

export type LabelId = keyof typeof LABELS;

/** The button on the new-game screen that starts a match with this power. */
export const startLabel = (faction: FactionId): string => `Start as ${FACTIONS[faction].shortName}`;
