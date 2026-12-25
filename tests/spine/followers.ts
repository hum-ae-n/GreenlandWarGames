// Two scripted players for the last fourteen turns: one gives the order that the line on the screen names, the other gives any legal order.
// Up to turn 7 both play the same match, declare the same ambition and answer questions the same way.
import { GAME_ACTIONS } from '../../src/game/actions';
import { ambitionChoices } from '../../src/game/ambitions';
import { previewCommand, runCommand } from '../../src/game/commands';
import { DEAL_TYPES } from '../../src/game/commands/deals';
import { finishLinesOf } from '../../src/game/finishLine';
import { UNIT_SPECS } from '../../src/game/military';
import type { UnitType } from '../../src/game/military';
import { nextStepOf } from '../../src/game/nextStep';
import { apOf } from '../../src/game/rules';
import type { GameCommand, GameSession } from '../../src/game/session';
import { TECH_TREE } from '../../src/game/technology';
import { ZONE_ACTION_IDS } from '../../src/game/zoneActions';
import type { FactionId } from '../../src/types/game';
import { playMatch } from '../engine/bots';

export type Rng = () => number;

/** Dice of the players' own, so that the match keeps its seed. */
export const dice = (seed: number): Rng => {
  let n = seed >>> 0;
  return () => {
    n = (Math.imul(n, 1664525) + 1013904223) >>> 0;
    return n / 2 ** 32;
  };
};

/** Every order that the rules allow now, the ones that only a map can explain left out. */
export const legalOrders = (session: GameSession): GameCommand[] => {
  const { game } = session;
  const zones = Object.keys(game.zones);
  const powers = (Object.keys(game.factions) as FactionId[]).filter(f => f !== game.playerFaction);
  const all: GameCommand[] = [
    ...zones.flatMap(zoneId => [
      ...ZONE_ACTION_IDS.map((actionId): GameCommand => ({ type: 'zone_action', actionId, zoneId })),
      { type: 'campaign', zoneId } as GameCommand, { type: 'answer_campaign', zoneId } as GameCommand,
      ...(Object.keys(UNIT_SPECS) as UnitType[]).map((unitType): GameCommand => ({ type: 'build_unit', unitType, zoneId })),
    ]),
    ...GAME_ACTIONS.flatMap(({ id: actionId, needsTarget, needsOwnZone }): GameCommand[] =>
      (needsTarget ? powers.map(target => ({ type: 'policy', actionId, target }))
        : needsOwnZone ? zones.map(zoneId => ({ type: 'policy', actionId, zoneId })) : [{ type: 'policy', actionId }])),
    ...powers.flatMap(partner => DEAL_TYPES.map((dealType): GameCommand => ({ type: 'propose_deal', dealType, partner }))),
    ...(game.grandProjects ?? []).map((p): GameCommand => ({ type: 'fund_project', projectId: p.id })),
    ...Object.keys(TECH_TREE).map((techId): GameCommand => ({ type: 'start_research', techId })),
  ];
  return all.filter(command => previewCommand(session, command).ok);
};

export type Player = (session: GameSession, random: Rng) => GameCommand | null;

/** A kind of order first, and then one of that kind: otherwise three quarters of all orders would be new fleets. */
export const anyOrder: Player = (session, random) => {
  const kinds = new Map<string, GameCommand[]>();
  legalOrders(session).forEach(command => {
    const key = 'actionId' in command ? command.actionId : command.type;
    kinds.set(key, [...(kinds.get(key) ?? []), command]);
  });
  const pick = <T>(list: T[]): T => list[Math.floor(random() * list.length)];
  return kinds.size > 0 ? pick(pick([...kinds.values()])) : null;
};

/** What the screen names: the line, or the order under a countdown when that has its place. */
export const theLine: Player = session => {
  const lines = finishLinesOf(session);
  if (lines.length > 0) return lines.flatMap(line => line.help).find(h => h.ok && h.command)?.command ?? null;
  const order = nextStepOf(session)?.order;
  return order?.ok && order.command ? order.command : null;
};

export const settle = (session: GameSession): GameSession => {
  let now = session;
  if (now.game.activeCrisis) now = runCommand(now, { type: 'resolve_crisis', choiceId: now.game.activeCrisis.choices[0].id }).session;
  if (now.game.nuclearPrompt) now = runCommand(now, { type: 'resolve_nuclear', choice: 'deescalate' }).session;
  return now;
};

/** The match as it stands when the ambition is chosen, or null when it was over before. */
export const openingOf = (faction: FactionId, seed: number, nth = 0): GameSession | null => {
  let session = settle(playMatch(faction, seed, 'competent', { untilTurn: 7 }).session);
  if (session.game.outcome) return null;
  const choices = ambitionChoices(session);
  const ambition = choices[nth % Math.max(1, choices.length)];
  if (ambition) session = runCommand(session, { type: 'declare_ambition', ambition: ambition.id }).session;
  return session;
};

/** Plays from here to the end. `onOrder` sees the match before each order and after the last one of a turn. */
export const playOut = (from: GameSession, player: Player, seed: number, onOrder?: (session: GameSession) => void): GameSession => {
  const random = dice(seed);
  let session = from;
  while (!session.game.outcome) {
    session = settle(session);
    for (let i = 0; i < 12 && !session.game.outcome; i++) {
      onOrder?.(session);
      const command = apOf(session.game, session.game.playerFaction) > 0 || player === theLine ? player(session, random) : null;
      if (!command) break;
      const { ok, reason, session: next } = runCommand(session, command);
      if (!ok) throw new Error(`Refused although it was named: ${JSON.stringify(command)}: ${reason}`);
      session = settle(next);
    }
    if (!session.game.outcome) session = runCommand(session, { type: 'end_turn' }).session;
  }
  return session;
};

export const pointsOf = ({ game }: GameSession): number => game.factions[game.playerFaction].victoryPoints;
export const won = ({ game }: GameSession): boolean => game.outcome?.winner === game.playerFaction;
