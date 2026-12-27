import { runCommand } from '../../src/game/commands';
import { createSession } from '../../src/game/session';
import type { CommandResult, GameCommand, GameSession } from '../../src/game/session';
import type { FactionId } from '../../src/types/game';
import { GAME_ACTIONS } from '../../src/game/actions';
import { DEAL_TYPES, SANCTION_TYPES } from '../../src/game/commands/deals';
import { ZONE_ACTION_IDS } from '../../src/game/zoneActions';
import { UNIT_SPECS } from '../../src/game/military';
import type { OperationType, UnitType } from '../../src/game/military';
import { GRAND_PROJECTS } from '../../src/game/grandProjects';
import { TECH_TREE } from '../../src/game/technology';
import { getTensionBetween } from '../../src/game/state';

export const session = (faction: FactionId = 'usa', seed = 7): GameSession => createSession(faction, seed);

/** A session with money, standing and calm waters, for testing one rule at a time. */
export const rich = (faction: FactionId = 'usa', seed = 7): GameSession => {
  const s = session(faction, seed);
  Object.assign(s.game.factions[faction].resources, { influencePoints: 200, economicOutput: 300, legitimacy: 90 });
  return s;
};

export const must = (s: GameSession, command: GameCommand): CommandResult => {
  const result = runCommand(s, command);
  if (!result.ok) throw new Error(`${command.type} refused: ${result.reason}`);
  return result;
};

export const relation = (s: GameSession, a: FactionId, b: FactionId) => getTensionBetween(s.game, a, b)!;

const FACTIONS: FactionId[] = ['usa', 'russia', 'china', 'eu', 'canada', 'denmark', 'norway', 'nato', 'indigenous'];
const OPERATIONS: OperationType[] = ['patrol', 'blockade', 'strike', 'invasion', 'defense', 'intercept', 'evacuation', 'nuclear_alert'];

/** A repeatable stream of commands, legal and illegal, covering every type. Uses its own dice, not the game's. */
export const commandSource = (seed: number) => {
  let x = seed >>> 0 || 1;
  const roll = (): number => {
    x = (Math.imul(x, 1664525) + 1013904223) >>> 0;
    return x / 4294967296;
  };
  const of = <T>(items: readonly T[]): T => items[Math.floor(roll() * items.length)];
  return (s: GameSession): GameCommand => {
    const zoneId = of(Object.keys(s.game.zones));
    const target = of(FACTIONS);
    const units = s.game.militaryUnits.filter(u => u.owner === s.game.playerFaction).map(u => u.id);
    const unitIds = units.filter(() => roll() < 0.5);
    const make: (() => GameCommand)[] = [
      () => ({ type: 'zone_action', actionId: of(ZONE_ACTION_IDS), zoneId }),
      () => ({ type: 'zone_action', actionId: of(ZONE_ACTION_IDS), zoneId }),
      () => ({ type: 'policy', actionId: of(GAME_ACTIONS).id, target, zoneId }),
      () => ({ type: 'operation', operation: of(OPERATIONS), unitIds, zoneId, target }),
      () => ({ type: 'move_units', unitIds, toZoneId: zoneId }),
      () => ({ type: 'build_unit', unitType: of(Object.keys(UNIT_SPECS) as UnitType[]), zoneId }),
      () => ({ type: 'propose_deal', dealType: of(DEAL_TYPES), partner: target }),
      () => ({ type: 'cancel_deal', dealId: of(s.economy.tradeDeals).id }),
      () => ({ type: 'impose_sanction', sanctionType: of(SANCTION_TYPES), target }),
      () => ({ type: 'lift_sanction', sanctionId: s.economy.activeSanctions[0]?.id ?? 'none' }),
      () => ({ type: 'start_research', techId: of(Object.keys(TECH_TREE)) }),
      () => ({ type: 'cancel_research' }),
      () => ({ type: 'resolve_crisis', choiceId: s.game.activeCrisis ? of(s.game.activeCrisis.choices).id : 'none' }),
      () => ({ type: 'resolve_nuclear', choice: of(['maintain', 'deescalate'] as const) }),
      () => ({ type: 'end_turn' }),
      () => ({ type: 'fund_project', projectId: of(GRAND_PROJECTS).id }),
      () => ({ type: 'defer_crisis' }),
      () => ({ type: 'space_launch' }),
      () => ({ type: 'space_jam', target, zoneId }),
      () => ({ type: 'space_offer', partner: target }),
      () => {
        const offer = s.game.opportunities?.[0];
        return { type: 'take_opportunity', opportunityId: offer?.id ?? 'none', optionId: offer ? of(offer.options).id : 'none' };
      },
    ];
    return of(make)();
  };
};
