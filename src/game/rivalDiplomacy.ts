// Deals and sanctions that rivals propose and impose. They pass the player's checks and pay the player's prices, with an action
// point that they then no longer have for anything else. At most one act a turn in the whole match.
import type { FactionId, GameState } from '../types/game';
import { nameInText } from './acts';
import { checkDeal, checkLiftSanction, checkSanction, dealCost, dealOdds, performDeal, performLiftSanction, performSanction, TRADERS } from './commands/deals';
import { TRADE_DEAL_TEMPLATES } from './commands/economyData';
import { isHostile, relationOf, shortName } from './commands/effects';
import type { OfferEffect } from './commands/offerEffects';
import { runningDeals } from './economics';
import type { Sanction, SanctionType, TradeDealType } from './economics';
import type { GameEvt } from './events';
import { addOffer, openOffers } from './opportunities';
import { worstSlight } from './rivalMind';
import { chance, pick, random } from './rng';
import { MAJOR_FACTIONS, markUsed, onceKey, pay, RULES } from './rules';
import type { GameSession } from './session';
import { nextLine } from './treaties';

declare module '../types/game' {
  interface GameState {
    /** What rivals have started by themselves in this match, so that it stays an event. */
    rivalDealings?: { offers: number; lastOffer: number; deals: number; sanctions: number; lastSanction: number };
  }
}

/** Every number of the rule. */
export const DIPLOMACY = {
  /** Trade deals offered to the player. */
  offers: { fromTurn: 3, most: 3, rest: 3, chance: 30, answerTurns: 2, desk: 3 },
  /** Trade deals between rivals. */
  deals: { most: 3, chance: 10 },
  /** Sanctions by rivals, on anybody. */
  sanctions: { fromTurn: 4, most: 3, rest: 3, turns: 3, keepsLegitimacy: 45, memory: 3 },
  /** Chance in percent each turn that a rival with this reason acts on it. */
  because: { attack: 45, sanction: 45, broken: 50, cancelled: 35, crisis: 14, confrontation: 3 },
  /** Influence that a rival keeps after paying for a deal. */
  keeps: 25,
  /** Economy the player can ask for on top. */
  sweetener: 20,
  /** The odds that it is paid stay within these. */
  odds: { least: 20, most: 75 },
} as const;

/** Deals with an end. What runs until somebody cancels it is for the player to start. */
const OFFERED: readonly TradeDealType[] = ['resource_exchange', 'shipping_rights', 'technology_sharing', 'energy_contract'];

const dealingsOf = (state: GameState): NonNullable<GameState['rivalDealings']> =>
  (state.rivalDealings ??= { offers: 0, lastOffer: 0, deals: 0, sanctions: 0, lastSanction: 0 });

const upper = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

const shuffled = <T>(state: GameState, items: readonly T[]): T[] =>
  items.map(item => ({ item, order: random(state) })).sort((a, b) => a.order - b.order).map(row => row.item);

// --- Sanctions ---

interface Grounds { weight: number; reason: string; type: SanctionType }

const recent = (state: GameState): GameEvt[] =>
  [...(state.log ?? []), ...(state.eventQueue ?? [])].filter(e => e.turn >= state.turn - DIPLOMACY.sanctions.memory);

/** Something that happened in this match, or null. Nobody is punished for nothing. */
const groundsFor = ({ game: state, economy }: GameSession, me: FactionId, target: FactionId): Grounds | null => {
  const them = nameInText(state, target);
  const { because } = DIPLOMACY;
  const events = recent(state);
  const isPlayer = target === state.playerFaction;
  const who = isPlayer ? 'You' : upper(them);
  const broken = (state.brokenTreaties ?? []).find(b => b.by === target && b.with === me);
  if (broken) return { weight: because.broken, type: 'sector_sanctions', reason: `${who} tore up a treaty with ${nameInText(state, me)} on turn ${broken.turn}.` };
  const attack = events.find(e => e.kind === 'battle' && e.actor === target && e.target === me);
  if (attack) return {
    weight: because.attack, type: 'sector_sanctions',
    reason: `${who} attacked ${nameInText(state, me)} ${attack.zoneId ? `in ${state.zones[attack.zoneId].name} ` : ''}on turn ${attack.turn}.`,
  };
  if (economy.activeSanctions.some(s => s.targetFaction === me && s.imposedBy.includes(target) && s.reason === undefined))
    return { weight: because.sanction, type: 'technology_ban', reason: `${who} started it, with sanctions of ${isPlayer ? 'your' : 'its'} own.` };
  const quit = events.find(e => e.kind === 'deal' && e.data.status === 'cancelled' && e.actor === target && e.target === me);
  if (quit) return { weight: because.cancelled, type: 'technology_ban', reason: `${who} walked out of an agreement on turn ${quit.turn}.` };
  const level = relationOf(state, me, target)?.tensionLevel;
  if (level === 'crisis' || level === 'conflict')
    return { weight: because.crisis, type: 'technology_ban', reason: `Relations between ${nameInText(state, me)} and ${isPlayer ? 'you' : them} are in ${level === 'crisis' ? 'crisis' : 'open conflict'}.` };
  if (level === 'confrontation')
    return { weight: because.confrontation, type: 'technology_ban', reason: `Relations between ${nameInText(state, me)} and ${isPlayer ? 'you' : them} are at confrontation, and it was a quiet week.` };
  return null;
};

/** A rival takes back a sanction as soon as there is something to be gained by being nice. */
const liftOne = ({ game, economy }: GameSession, rivals: readonly FactionId[]): boolean => {
  for (const sanction of economy.activeSanctions) {
    const by = sanction.imposedBy.find(f => rivals.includes(f));
    if (!by || sanction.untilTurn === undefined || isHostile(relationOf(game, by, sanction.targetFaction))) continue;
    if (!checkLiftSanction(game, economy, by, sanction.id).ok) continue;
    performLiftSanction(game, economy, by, sanction.id);
    return true;
  }
  return false;
};

const imposeOne = (session: GameSession, rivals: readonly FactionId[]): boolean => {
  const { game, economy } = session;
  const { fromTurn, most, rest, turns, keepsLegitimacy } = DIPLOMACY.sanctions;
  const past = dealingsOf(game);
  if (game.turn < fromTurn || past.sanctions >= most || (past.sanctions > 0 && game.turn - past.lastSanction <= rest)) return false;
  for (const me of rivals) {
    if (economy.activeSanctions.some(s => s.imposedBy.includes(me))) continue;
    const [best] = TRADERS.filter(f => f !== me && isHostile(relationOf(game, me, f)))
      .flatMap(target => {
        const grounds = groundsFor(session, me, target);
        // One lesson at a time: nobody is made to pay twice in the same week.
        const taken = economy.activeSanctions.some(s => s.targetFaction === target);
        return grounds && !taken && checkSanction(game, economy, me, grounds.type, target).ok ? [{ target, grounds }] : [];
      }).sort((a, b) => b.grounds.weight - a.grounds.weight);
    if (!best || game.factions[me].resources.legitimacy < keepsLegitimacy || !chance(game, best.grounds.weight)) continue;
    performSanction(game, economy, me, best.grounds.type, best.target, { reason: best.grounds.reason, untilTurn: game.turn + turns - 1 });
    past.sanctions++;
    past.lastSanction = game.turn;
    return true;
  }
  return false;
};

/** What ends a sanction, in one sentence. */
export const liftedBy = (state: GameState, sanction: Sanction): string => {
  const by = sanction.imposedBy.map(f => nameInText(state, f)).join(' and ');
  if (sanction.untilTurn === undefined) return 'It stays until it is lifted.';
  const last = sanction.untilTurn >= RULES.maxTurns ? 'the match' : `turn ${sanction.untilTurn}`;
  // The player's own, in waiver season: nobody lifts it for the player.
  return `It runs out after ${last}, ${sanction.imposedBy.includes(state.playerFaction)
    ? 'sooner if you lift it' : `sooner if relations with ${by} are better than confrontation`}.`;
};

// --- Deals ---

const LETTERS = [
  'The offer comes with a fruit basket. The fruit is from your own shop.',
  'The terms fit on one page. The reasons fill eleven.',
  'The delegation has brought a pen, a stamp and a sad story about the last partner.',
  'It is a win for both sides, says a chart that was made by one of them.',
  'The letter says "limited offer" twice and "friendship" once.',
  'The envoy has already told the press that it went well.',
] as const;

/** Everything this rival could sign with that partner now and still pay its bills. */
const possibleDeals = ({ game, economy }: GameSession, from: FactionId, to: FactionId): TradeDealType[] =>
  OFFERED.filter(type => !runningDeals(game, economy, from).some(d => d.type === type && d.factions.includes(to))
    && game.factions[from].resources.influencePoints >= (dealCost(game, from, type).ip ?? 0) + DIPLOMACY.keeps
    && checkDeal(game, economy, from, type, to).ok);

/** Puts a deal on the player's desk, paid for by the rival. A refusal, or silence, gives the influence back. */
const offerDeal = (state: GameState, from: FactionId, type: TradeDealType): void => {
  const me = state.playerFaction;
  const { name } = TRADE_DEAL_TEMPLATES[type];
  const cost = dealCost(state, from, type);
  const baseCost = cost.ip ?? 0;
  const { sweetener, odds: { least, most }, offers } = DIPLOMACY;
  markUsed(state, onceKey(from, `deal_${type}`, me));
  pay(state, from, cost);
  const them = nameInText(state, from);
  const sign: OfferEffect = { kind: 'contract', with: from, type };
  const decline: OfferEffect = { kind: 'no_contract', with: from, type, refund: baseCost };
  const odds = Math.round(Math.max(least, Math.min(most, dealOdds(state, from, type, me).chance)));
  addOffer(state, {
    kind: 'deal', templateId: 'deal_question', partner: from, turns: offers.answerTurns,
    title: `${shortName(state, from)} offers you a trade deal`,
    text: `${upper(them)} proposes a ${name}, and pays the ${baseCost} influence. ${nextLine(state, 'deal letters', LETTERS)}`,
    options: [
      { id: 'sign', label: 'Sign it', cost: { ap: 0 }, effects: [sign] },
      ...(state.factions[from].resources.economicOutput >= sweetener ? [{
        id: 'more', label: `Ask for ${sweetener} economy on top`, cost: { ap: 0 },
        effects: [{
          kind: 'gamble', chance: odds,
          win: [sign, { kind: 'gain', delta: { economicOutput: sweetener } }, { kind: 'gain', who: from, delta: { economicOutput: -sweetener } }],
          lose: [decline, { kind: 'tension', with: from, change: 6 }],
        } as OfferEffect],
      }] : []),
      { id: 'refuse', label: 'Decline with regret', cost: { ap: 0 }, effects: [decline] },
    ],
    silence: { text: `${upper(them)} has taken its pen, its stamp and its deal home again.`, effects: [decline] },
  });
};

const offerOne = (session: GameSession, senders: readonly FactionId[]): boolean => {
  const { game } = session;
  const me = game.playerFaction;
  const { fromTurn, most, rest, chance: percent, desk } = DIPLOMACY.offers;
  const past = dealingsOf(game);
  // The last turn is for counting, and a full desk is not read.
  if (game.turn + 1 < fromTurn || game.turn >= RULES.maxTurns - 1 || past.offers >= most) return false;
  if (past.offers > 0 && game.turn - past.lastOffer <= rest) return false;
  if (openOffers(game).length >= desk || !chance(game, percent)) return false;
  for (const from of senders) {
    if (worstSlight(game, from, me) >= 2) continue;
    const types = possibleDeals(session, from, me);
    if (types.length === 0) continue;
    offerDeal(game, from, pick(game, types));
    past.offers++;
    past.lastOffer = game.turn;
    return true;
  }
  return false;
};

const tradeOne = (session: GameSession, senders: readonly FactionId[]): boolean => {
  const { game, economy } = session;
  const past = dealingsOf(game);
  if (past.deals >= DIPLOMACY.deals.most || !chance(game, DIPLOMACY.deals.chance)) return false;
  for (const from of senders) for (const to of senders) {
    if (to === from || worstSlight(game, from, to) >= 2) continue;
    const types = possibleDeals(session, from, to);
    if (types.length === 0) continue;
    performDeal(game, economy, from, pick(game, types), to);
    past.deals++;
    return true;
  }
  return false;
};

/** Called by resolveTurn just before runRivals. At most one deal or sanction a turn, paid at the player's prices. */
export const stepRivalDiplomacy = (session: GameSession): void => {
  const { game } = session;
  if (game.outcome) return;
  const majors = shuffled(game, MAJOR_FACTIONS.filter(f => f !== game.playerFaction));
  const senders = shuffled(game, TRADERS.filter(f => f !== game.playerFaction));
  // The first that finds something to do is the only one to act this turn.
  if (liftOne(session, majors) || imposeOne(session, majors) || offerOne(session, senders)) return;
  tradeOne(session, senders);
};
