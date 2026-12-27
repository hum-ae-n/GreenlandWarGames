// The prompt a player pastes into an LLM that can use a browser. Every name comes from labels.ts, every number from the rules.
import { DIFFICULTIES } from '../../game/difficulty';
import type { DifficultyId } from '../../game/difficulty';
import { AMBITIONS, RULES, ownGoalOf } from '../../game/rules';
import { goalInfo } from '../../game/victory';
import type { FactionId } from '../../types/game';
import { LABELS, startLabel } from './labels';
import type { LabelId } from './labels';

export interface PromptOptions {
  faction: FactionId;
  difficulty: DifficultyId;
  /** Where the game is, without a query. */
  url: string;
}

const quoted = (name: string): string => `"${name}"`;
const label = (id: LabelId): string => quoted(LABELS[id].name);

export const promptFor = ({ faction, difficulty, url }: PromptOptions): string => {
  const level = DIFFICULTIES.find(d => d.id === difficulty)?.name ?? difficulty;
  const goal = goalInfo(ownGoalOf(faction) ?? 'points', faction, { difficulty, playerFaction: faction });
  const { actionPoints, maxTurns, influenceCap, zoneActionCosts, landmarks } = RULES;

  return `Play a match of Arctic Dominion for me in the browser while I watch. It is a turn-based game about great powers, melting ice and poor impulse control.

Address: ${url}

START
1. Press ${label('newGame')}.
2. Choose ${quoted(level)}. Untick ${label('guide')}. Press ${quoted(startLabel(faction))}.
3. ${label('skip')} ends films and scenes. ${label('continue')} leaves windows and the note over the map.

GOAL
Meet one goal early, or have the most points after turn ${maxTurns}. Our signature goal is ${goal.name}: ${goal.howToWin}
Others may be quicker. From turn ${AMBITIONS.fromTurn} the game offers a choice: take the one with the earliest turn.
We lose if legitimacy reaches 0, if our last zone is taken, or in a nuclear war. That one ends the match for everybody, scoreboard included.

EACH TURN
1. Spend all ${actionPoints} actions. Unused ones are lost.
2. Choose a zone: click its hexagon, or the button with its name. Then give an order: ${label('claim')} for free land (${zoneActionCosts.claim.ip} influence), ${label('winSupport')} against a rival, ${label('extract')} or ${label('fortify')} at home. ${label('moreOrders')} shows the rest, ${label('closeZone')} returns to the map.
3. ${label('actions')} has policies, offers and projects. ${label('military')} builds units.
4. Press ${label('endTurn')}, and again if it asks.

WHEN SOMETHING COMES UP
- Crisis: choose an answer, then ${label('confirm')}.
- A campaign against our zone: ${label('answerCampaign')}.
- A greyed-out button says why. Do something else.

ADVICE
Claim early, near our own zones and ships. Keep tension low: favour treaties, and never provoke two powers in one turn. Do not hoard influence; it stops at ${influenceCap}.
From turn ${landmarks.fromTurn}, put surplus money into ${label('landmark')} in one of our zones: points for whoever holds the zone. Launches under ${label('space')} take money too, and need no zone.

HOUSE RULES
- After each turn, tell me in one dry sentence what happened. I am your entire press corps.
- Stay on this page. Open no other sites. Change no settings except speed.
- If something is unclear, ask me. Real leaders never do, and look.
- Stop at the ending. Report the result, the points and whom to blame.`;
};
