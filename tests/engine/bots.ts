// Scripted players for the simulation and the engine tests. They only use runCommand, like a person would.
import type { FactionId } from '../../src/types/game';
import { runCommand, previewCommand } from '../../src/game/commands';
import type { GameEvt } from '../../src/game/events';
import { checkOperation, suggestForce } from '../../src/game/operations';
import type { GameCommand, GameSession } from '../../src/game/session';
import { createSession } from '../../src/game/session';
import { TECH_TREE } from '../../src/game/technology';

export type BotName = 'passive' | 'claimer' | 'competent';
export const BOT_NAMES: readonly BotName[] = ['passive', 'claimer', 'competent'];

export interface MatchRun {
  session: GameSession;
  events: GameEvt[];
  /** Commands that were refused although the bot had checked them, or anything else that looks wrong. */
  problems: string[];
}

interface Table {
  session: GameSession;
  events: GameEvt[];
  problems: string[];
}

const play = (table: Table, command: GameCommand): boolean => {
  const result = runCommand(table.session, command);
  if (!result.ok) table.problems.push(`${command.type}: ${result.reason}`);
  table.session = result.session;
  table.events.push(...result.events);
  return result.ok;
};

const legal = (session: GameSession, command: GameCommand): boolean => previewCommand(session, command).ok;

type Choice = NonNullable<GameSession['game']['activeCrisis']>['choices'][number];

const num = (value: unknown): number => (typeof value === 'number' ? value : 0);

const worth = (c: Record<string, unknown> = {}): number => {
  const tension = (c.tensionChange as { amount: number }[] | undefined ?? []).reduce((s, t) => s + t.amount, 0);
  return num(c.legitimacyChange) + num(c.economicChange) / 3 + num(c.influenceChange) / 2 - tension / 2
    - (c.unitLoss ? 20 : 0) - (c.triggerCombat ? 20 : 0);
};

const choiceValue = (c: Choice): number => {
  const p = (c.successChance ?? 100) / 100;
  return worth(c.consequences) * p + worth(c.failureConsequences) * (1 - p);
};

/** Every bot has to answer what the game asks. Passive ones take the last option, which is usually to do nothing. */
const answerPrompts = (table: Table, careful: boolean): void => {
  const crisis = table.session.game.activeCrisis;
  if (crisis) {
    const best = careful
      ? [...crisis.choices].sort((a, b) => choiceValue(b) - choiceValue(a))[0]
      : crisis.choices[crisis.choices.length - 1];
    play(table, { type: 'resolve_crisis', choiceId: best.id });
  }
  if (table.session.game.nuclearPrompt)
    play(table, { type: 'resolve_nuclear', choice: careful ? 'deescalate' : 'maintain' });
};

const zoneValue = (session: GameSession, id: string): number => {
  const z = session.game.zones[id];
  return 10 + z.resources.shipping * 2 + (z.resources.oil + z.resources.gas) * 1.5 + (z.type === 'chokepoint' ? 20 : 0);
};

const bestClaim = (session: GameSession): GameCommand | null => {
  const options = Object.keys(session.game.zones)
    .map((zoneId): GameCommand => ({ type: 'zone_action', actionId: 'claim', zoneId }))
    .filter(c => legal(session, c));
  return options.sort((a, b) => zoneValue(session, zoneOf(b)) - zoneValue(session, zoneOf(a)))[0] ?? null;
};

const zoneOf = (c: GameCommand): string => ('zoneId' in c && c.zoneId ? c.zoneId : '');

const RESEARCH_PATH = [
  'arctic_council_influence', 'indigenous_partnerships', 'diplomatic_corps', 'offshore_drilling',
  'soft_power_projection', 'intelligence_network', 'arctic_treaty_system', 'deep_sea_mining', 'rare_earth_processing',
];

const competentOrder = (session: GameSession): GameCommand | null => {
  const { game } = session;
  const me = game.playerFaction;
  const res = game.factions[me].resources;

  const claim = bestClaim(session);
  if (claim) return claim;

  if (res.legitimacy > 45) {
    const attacks = Object.keys(game.zones)
      .filter(id => game.zones[id].controller && game.zones[id].controller !== me)
      .sort((a, b) => zoneValue(session, b) - zoneValue(session, a));
    for (const zoneId of attacks) {
      const order = { operation: 'invasion' as const, zoneId, unitIds: suggestForce(game, me, 'invasion', zoneId) };
      const preview = checkOperation(game, me, order);
      if (preview.ok && preview.odds >= 70) return { type: 'operation', ...order };
    }
  }

  const partners = (Object.keys(game.factions) as FactionId[]).filter(f => f !== me);
  const treaties = partners
    .filter(f => game.relations.some(r => r.factions.includes(f) && r.factions.includes(me) && r.tensionLevel === 'cooperation'))
    .map((target): GameCommand => ({ type: 'policy', actionId: 'propose_treaty', target }));
  const treaty = treaties.find(c => legal(session, c));
  if (treaty && res.influencePoints > 60) return treaty;

  const mine = Object.keys(game.zones).filter(id => game.zones[id].controller === me);
  const others: GameCommand[] = [
    ...(res.economicOutput > 160
      ? mine.map((zoneId): GameCommand => ({ type: 'build_unit', unitType: 'ground_forces', zoneId }))
      : []),
    { type: 'policy', actionId: 'shipping_investment' },
    ...[...mine].sort((a, b) => zoneValue(session, b) - zoneValue(session, a))
      .map((zoneId): GameCommand => ({ type: 'zone_action', actionId: 'extract', zoneId })),
  ];
  return others.find(c => legal(session, c)) ?? null;
};

const takeTurn = (table: Table, bot: BotName): void => {
  answerPrompts(table, bot === 'competent');
  const { game } = table.session;
  if (game.outcome) return;

  if (bot === 'claimer' && game.turn <= 2) {
    for (let claim = bestClaim(table.session); claim; claim = bestClaim(table.session)) if (!play(table, claim)) break;
  }
  if (bot === 'competent') {
    if (!table.session.tech.currentResearch) {
      const next = RESEARCH_PATH.find(techId => TECH_TREE[techId] && legal(table.session, { type: 'start_research', techId }));
      if (next && game.turn > 2) play(table, { type: 'start_research', techId: next });
    }
    for (let i = 0; i < 6; i++) {
      const order = competentOrder(table.session);
      if (!order || !play(table, order)) break;
    }
  }
  if (table.session.game.outcome) return;
  play(table, { type: 'end_turn' });
};

/** Plays until the match ends, or until the given turn is reached. */
export const playMatch = (
  faction: FactionId, seed: number, bot: BotName, options: { untilTurn?: number; from?: GameSession; onTurn?: (s: GameSession) => void } = {}
): MatchRun => {
  const table: Table = { session: options.from ?? createSession(faction, seed), events: [], problems: [] };
  for (let i = 0; i < 30 && !table.session.game.outcome; i++) {
    if (options.untilTurn && table.session.game.turn >= options.untilTurn) break;
    options.onTurn?.(table.session);
    takeTurn(table, bot);
  }
  return table;
};

