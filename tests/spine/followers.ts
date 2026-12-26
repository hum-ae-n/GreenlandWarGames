// Scripted players for the last fourteen turns: one gives the order that the line on the screen names, one takes its ideas as well, one repeats
// what serves the goal for as long as it can, and one gives any legal order. Up to turn 7 all of them play the same match, declare the same ambition and answer questions the same way.
import { GAME_ACTIONS } from '../../src/game/actions';
import { ambitionChoices, ambitionOf } from '../../src/game/ambitions';
import type { AmbitionId } from '../../src/game/ambitions';
import { previewCommand, runCommand } from '../../src/game/commands';
import { DEAL_TYPES, dealOdds } from '../../src/game/commands/deals';
import { counterOf } from '../../src/game/countermoves';
import type { DifficultyId } from '../../src/game/difficulty';
import type { GameEvt } from '../../src/game/events';
import { finishLinesOf } from '../../src/game/finishLine';
import { UNIT_SPECS } from '../../src/game/military';
import type { UnitType } from '../../src/game/military';
import { nextStepOf } from '../../src/game/nextStep';
import type { StepOrder } from '../../src/game/nextStep';
import { openOffers } from '../../src/game/opportunities';
import { treatyOdds } from '../../src/game/reputation';
import { AMBITIONS, apOf, ownGoalOf } from '../../src/game/rules';
import type { GameCommand, GameSession } from '../../src/game/session';
import { TECH_TREE } from '../../src/game/technology';
import { campaignOptions } from '../../src/game/support';
import { MAJOR_POWERS } from '../../src/game/victory';
import { ZONE_ACTION_IDS } from '../../src/game/zoneActions';
import type { FactionId } from '../../src/types/game';
import { playMatch } from '../engine/bots';
import type { MatchRun } from '../engine/bots';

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

/** The order under a countdown, which has the place of the line while one runs. */
const onTheClock = (session: GameSession): GameCommand | null =>
  finishLinesOf(session).flatMap(line => line.help).find(h => h.ok && h.command)?.command ?? null;

/** An answer to a rival that works against the goal: the first one on the card that the purse allows. */
export const answerIt = (session: GameSession): GameCommand | null => {
  const counter = counterOf(session.game);
  const offer = counter && openOffers(session.game).find(o => o.id === counter.offerId);
  return offer?.options.map(({ id }): GameCommand => ({ type: 'take_opportunity', opportunityId: offer.id, optionId: id }))
    .find(command => previewCommand(session, command).ok) ?? null;
};

const inHand = (order: StepOrder | null | undefined): GameCommand | null => (order?.ok && order.command ? order.command : null);

/** What the screen names: the one order of the turn, an answer when a rival waits for one, or the order under a countdown. When money is about to be wasted the line names a purchase too. */
export const theLine: Player = session => {
  if (finishLinesOf(session).length > 0) return onTheClock(session);
  const step = nextStepOf(session);
  if (step?.state === 'answer') return answerIt(session);
  return (step?.state === 'order' ? inHand(step.order) : null) ?? inHand(step?.brim?.order);
};

/** The line, and then the first idea that it offers for the actions left over. */
export const lineAndIdeas: Player = (session, random) =>
  theLine(session, random) ?? (finishLinesOf(session).length > 0 ? null : (nextStepOf(session)?.ideas ?? []).map(inHand).find(c => c) ?? null);

const heat = ({ game }: GameSession, f: FactionId): number => {
  const relation = game.relations.find(r => r.factions.includes(f) && r.factions.includes(game.playerFaction));
  return relation ? ['cooperation', 'competition', 'confrontation', 'crisis', 'conflict'].indexOf(relation.tensionLevel) * 100 + relation.tensionValue : 999;
};

/** The orders that serve a goal, the best first, asked anew after each one. */
const serving = (session: GameSession, goal: AmbitionId): GameCommand[] => {
  const { game } = session;
  const me = game.playerFaction;
  const others = (Object.keys(game.factions) as FactionId[]).filter(f => f !== me);
  const zones = Object.keys(game.zones);
  const mine = zones.filter(id => game.zones[id].controller === me);
  const ground: GameCommand[] = [
    ...zones.map((zoneId): GameCommand => ({ type: 'zone_action', actionId: 'claim', zoneId })),
    ...campaignOptions(game, me).sort((a, b) => a.orders - b.orders || b.support - a.support).map(({ zoneId }): GameCommand => ({ type: 'campaign', zoneId })),
  ];
  const treaties = others.map(target => ({ target, chance: treatyOdds(game, me, target).chance })).sort((a, b) => b.chance - a.chance);
  const treaty = (target: FactionId): GameCommand => ({ type: 'policy', actionId: 'propose_treaty', target });
  const talks = (target: FactionId): GameCommand[] => [
    ...zones.filter(id => game.zones[id].controller === target).map((zoneId): GameCommand => ({ type: 'zone_action', actionId: 'negotiate', zoneId })),
    { type: 'policy', actionId: 'arctic_council_motion', target },
  ];
  switch (goal) {
    case 'hegemonic': return ground;
    case 'military': return mine.map((zoneId): GameCommand => ({ type: 'build_unit', unitType: 'ground_forces', zoneId }));
    case 'diplomatic': return [...treaties.filter(t => t.chance >= 30).map(t => treaty(t.target)), ...treaties.flatMap(t => talks(t.target))];
    case 'nobel_peace': return MAJOR_POWERS.filter(f => f !== me).sort((a, b) => heat(session, b) - heat(session, a))
      .flatMap(f => [...talks(f), ...(treatyOdds(game, me, f).chance >= 45 ? [treaty(f)] : [])]);
    case 'economic': return [
      ...(['resource_exchange', 'energy_contract', 'shipping_rights'] as const).flatMap(dealType => others.map(partner => ({ dealType, partner, chance: dealOdds(game, me, dealType, partner).chance })))
        .filter(d => d.chance >= 50).sort((a, b) => b.chance - a.chance).map(({ dealType, partner }): GameCommand => ({ type: 'propose_deal', dealType, partner })),
      ...ground,
      ...zones.map((zoneId): GameCommand => ({ type: 'zone_action', actionId: 'invest', zoneId })), { type: 'policy', actionId: 'shipping_investment' },
    ];
    case 'scientific': return [
      ...Object.keys(TECH_TREE).filter(id => TECH_TREE[id].tier === 3).concat(Object.keys(TECH_TREE)).map((techId): GameCommand => ({ type: 'start_research', techId })),
      ...others.map((target): GameCommand => ({ type: 'policy', actionId: 'arctic_council_motion', target })),
    ];
  }
};

/**
 * Whoever does by hand what the button no longer does: answers a rival, and otherwise gives orders that serve the goal until the actions
 * are gone, whatever the line says. The honest test that the price does the work.
 */
export const hammer: Player = session => {
  if (finishLinesOf(session).length > 0) {
    const urgent = onTheClock(session);
    if (urgent) return urgent;
  }
  const { game } = session;
  const goal = ambitionOf(game, game.playerFaction)?.id ?? ownGoalOf(game.playerFaction);
  return answerIt(session) ?? (goal ? serving(session, goal).find(command => previewCommand(session, command).ok) : null) ?? null;
};

/** Answers whatever holds up the turn. `events` collects what happens on the way. */
export const settle = (session: GameSession, events: GameEvt[] = []): GameSession => {
  let now = session;
  const give = (command: GameCommand): void => {
    const result = runCommand(now, command);
    now = result.session;
    events.push(...result.events);
  };
  if (now.game.activeCrisis) give({ type: 'resolve_crisis', choiceId: now.game.activeCrisis.choices[0].id });
  if (now.game.nuclearPrompt) give({ type: 'resolve_nuclear', choice: 'deescalate' });
  return now;
};

/** Declares the first, second or third of the ambitions on offer. */
const declare = (from: GameSession, nth: number, events: GameEvt[]): GameSession => {
  const session = settle(from, events);
  if (session.game.outcome) return session;
  const choices = ambitionChoices(session);
  const ambition = choices[nth % Math.max(1, choices.length)];
  if (!ambition) return session;
  const result = runCommand(session, { type: 'declare_ambition', ambition: ambition.id });
  events.push(...result.events);
  return result.session;
};

/** The match as it stands when the ambition is chosen, or null when it was over before. */
export const openingOf = (faction: FactionId, seed: number, nth = 0, difficulty?: DifficultyId): GameSession | null => {
  const session = declare(playMatch(faction, seed, 'competent', { untilTurn: AMBITIONS.fromTurn, difficulty }).session, nth, []);
  return session.game.outcome ? null : session;
};

export interface PlayHooks {
  /** Sees the match before each order and after the last one of a turn. */
  onOrder?: (session: GameSession) => void;
  /** Sees the match at the beginning of each turn. */
  onTurn?: (session: GameSession) => void;
  /** Everything that happens goes in here. */
  events?: GameEvt[];
}

/** Plays from here to the end. */
export const playOut = (from: GameSession, player: Player, seed: number, hooks: PlayHooks | PlayHooks['onOrder'] = {}): GameSession => {
  const { onOrder, onTurn, events = [] } = typeof hooks === 'function' ? { onOrder: hooks } as PlayHooks : hooks;
  const random = dice(seed);
  let session = from;
  while (!session.game.outcome) {
    onTurn?.(session);
    session = settle(session, events);
    for (let i = 0; i < 16 && !session.game.outcome; i++) {
      onOrder?.(session);
      const command = apOf(session.game, session.game.playerFaction) > 0 || player !== anyOrder ? player(session, random) : null;
      if (!command) break;
      const { ok, reason, session: next, events: news } = runCommand(session, command);
      if (!ok) throw new Error(`Refused although it was named: ${JSON.stringify(command)}: ${reason}`);
      events.push(...news);
      session = settle(next, events);
    }
    if (session.game.outcome) break;
    const over = runCommand(session, { type: 'end_turn' });
    events.push(...over.events);
    session = over.session;
  }
  return session;
};

/** The players that the simulation knows by name. */
export const FOLLOWERS = { line: theLine, ideas: lineAndIdeas, hammer, legal: anyOrder } as const;
export type FollowerName = keyof typeof FOLLOWERS;

/** A whole match for the simulation: the competent player up to turn 7, the ambitions by the seed in turn, and then this one. */
export const followMatch = (
  faction: FactionId, seed: number, name: FollowerName, options: { onTurn?: (session: GameSession) => void; difficulty?: DifficultyId } = {},
): MatchRun => {
  const run = playMatch(faction, seed, 'competent', { ...options, untilTurn: AMBITIONS.fromTurn });
  if (run.session.game.outcome) return run;
  const from = declare(run.session, seed % 3, run.events);
  return { ...run, session: from.game.outcome ? from : playOut(from, FOLLOWERS[name], seed, { onTurn: options.onTurn, events: run.events }) };
};

export const pointsOf = ({ game }: GameSession): number => game.factions[game.playerFaction].victoryPoints;
export const won = ({ game }: GameSession): boolean => game.outcome?.winner === game.playerFaction;
