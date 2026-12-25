import { describe, expect, it } from 'vitest';
import { runCommand } from '../../src/game/commands';
import { TRADE_DEAL_TEMPLATES } from '../../src/game/commands/economyData';
import { SANCTION_TEMPLATES } from '../../src/game/economics';
import type { EventData } from '../../src/game/events';
import { drainEvents, emit } from '../../src/game/events';
import { incomeForecast } from '../../src/game/forecast';
import { checkOpportunity, closeOpportunities, openOffers } from '../../src/game/opportunities';
import type { Opportunity } from '../../src/game/opportunities';
import { DIPLOMACY, stepRivalDiplomacy } from '../../src/game/rivalDiplomacy';
import { apOf } from '../../src/game/rules';
import type { GameSession } from '../../src/game/session';
import type { FactionId } from '../../src/types/game';
import { playMatch } from '../engine/bots';
import { must, relation, rich, session as start } from '../commands/helpers';

const POWERS: FactionId[] = ['usa', 'russia', 'china', 'eu'];
const ALL = (s: GameSession): FactionId[] => Object.keys(s.game.factions) as FactionId[];

/** Steps until a rival has put a deal on the desk, and hands back the turn on which it can be answered. */
const offered = (from = 1): { s: GameSession; offer: Opportunity } => {
  for (let seed = from; seed < from + 200; seed++) {
    const s = start('usa', seed);
    s.game.turn = 6;
    ALL(s).forEach(f => { s.game.factions[f].resources.influencePoints = 120; s.game.factions[f].resources.legitimacy = 80; });
    stepRivalDiplomacy(s);
    const offer = openOffers(s.game).find(o => o.kind === 'deal');
    if (!offer) continue;
    s.game.eventQueue = [];
    s.game.turn = 7;
    s.game.actionPoints = {};
    return { s, offer };
  }
  throw new Error('nobody offered anything');
};
const dealOf = (offer: Opportunity) => {
  const effect = offer.options[0].effects[0];
  if (effect.kind !== 'contract') throw new Error('not a contract');
  return effect;
};
const answer = (s: GameSession, offer: Opportunity, optionId: string) =>
  must(s, { type: 'take_opportunity', opportunityId: offer.id, optionId });

describe('a deal that a rival proposes (ISS-128)', () => {
  it('is paid for by the rival, with an action point, and waits as an offer', () => {
    const { s, offer } = offered();
    const { with: from, type } = dealOf(offer);
    expect(s.game.factions[from].resources.influencePoints).toBe(120 - TRADE_DEAL_TEMPLATES[type].baseCost);
    expect(offer).toMatchObject({ kind: 'deal', partner: from });
    expect(offer.options.map(o => o.id)).toEqual(expect.arrayContaining(['sign', 'refuse']));
    offer.options.forEach(o => {
      expect(o.cost).toEqual({ ap: 0 });
      expect(checkOpportunity(s.game, offer.id, o.id).ok).toBe(true);
      expect(o.detail).not.toMatch(/undefined|NaN/);
    });
    expect(offer.options.find(o => o.id === 'more')?.detail).toMatch(/^\d+% chance: /);
  });

  it('can always be signed on the day it arrives, whatever the relations are', () => {
    const levels = new Set<string>();
    for (let from = 1; from < 600; from += 12) {
      const { s, offer } = offered(from);
      levels.add(relation(s, 'usa', offer.partner!).tensionLevel);
      expect(checkOpportunity(s.game, offer.id, 'sign'), offer.text).toMatchObject({ ok: true });
    }
    // An energy contract is the one deal that enemies sign.
    expect(levels.has('confrontation')).toBe(true);
  });

  it('signs, pays both sides from this turn on and counts for the player\'s name', () => {
    const { s, offer } = offered();
    const { with: from, type } = dealOf(offer);
    s.game.factions.usa.resources.economicOutput = 60;
    const before = incomeForecast(s).economicOutput!;
    const { session, events } = answer(s, offer, 'sign');
    expect(events.find(e => e.kind === 'deal')).toMatchObject({ actor: 'usa', target: from, data: { status: 'signed' } });
    expect(session.game.playerReputation!.economicFairness).toBeGreaterThan(s.game.playerReputation!.economicFairness);
    expect(incomeForecast(session).economicOutput!).toBeGreaterThan(before);
    expect(runCommand(session, { type: 'propose_deal', dealType: type, partner: from }).reason).toMatch(/already have this deal/);
    const next = must(session, { type: 'end_turn' }).session;
    expect(next.game.dealsToFile).toBeUndefined();
    expect(next.economy.tradeDeals.filter(d => d.isActive && d.type === type && d.factions.includes('usa') && d.factions.includes(from))).toHaveLength(1);
  });

  it('gives the influence back when it is declined or ignored', () => {
    const { s, offer } = offered();
    const from = offer.partner!;
    expect(answer(s, offer, 'refuse').session.game.factions[from].resources.influencePoints).toBe(120);
    s.game.turn = offer.expiresTurn;
    closeOpportunities(s.game);
    expect(openOffers(s.game).filter(o => o.kind === 'deal')).toEqual([]);
    expect(s.game.factions[from].resources.influencePoints).toBe(120);
  });

  it('can be asked for more, with the stated chance', () => {
    const ends = new Set<number>();
    for (let seed = 1; seed < 40; seed++) {
      const { s, offer } = offered();
      s.game.rng = { seed, cursor: seed * 7919, nextId: 900 };
      s.game.factions.usa.resources.economicOutput = 60;
      const { session } = answer(s, offer, 'more');
      const got = session.game.factions.usa.resources.economicOutput - 60;
      ends.add(got);
      expect(session.game.factions[offer.partner!].resources.influencePoints === 120).toBe(got === 0);
    }
    expect([...ends].sort((a, b) => a - b)).toEqual([0, DIPLOMACY.sweetener]);
  });

  it('leaves the desk when the player signs the same deal another way, or closes the border', () => {
    let tried = 0;
    for (let from = 1; from < 400 && tried < 3; from += 7) {
      const { s, offer } = offered(from);
      const { with: rival, type } = dealOf(offer);
      Object.assign(s.game.factions.usa.resources, { influencePoints: 200, legitimacy: 90 });
      const { session, ok, events } = runCommand(s, { type: 'propose_deal', dealType: type, partner: rival });
      if (!ok || !events.some(e => e.kind === 'deal' && e.data.status === 'signed')) continue;
      tried++;
      expect(openOffers(session.game).filter(o => o.kind === 'deal')).toEqual([]);
      expect(session.game.factions[rival].resources.influencePoints).toBe(120);
    }
    expect(tried).toBe(3);
  });
});

describe('a sanction that a rival imposes', () => {
  /** Russia, sorely provoked by an attack, with everybody else out of action. */
  const provoked = (seed: number): GameSession => {
    const s = start('usa', seed);
    s.game.turn = 8;
    ALL(s).forEach(f => { s.game.factions[f].resources.legitimacy = f === 'russia' ? 90 : 50; });
    emit(s.game, {
      kind: 'battle', actor: 'usa', target: 'russia', zoneId: 'kara', title: 'x', text: 'x',
      data: { attacker: 'usa', defender: 'russia', zoneId: 'kara' } as EventData['battle'],
    });
    s.game.actionPoints = { china: 0, eu: 0, canada: 0, denmark: 0, norway: 0 };
    return s;
  };
  const imposed = (): GameSession => {
    for (let seed = 1; seed < 60; seed++) {
      const s = provoked(seed);
      stepRivalDiplomacy(s);
      if (s.economy.activeSanctions.length) return s;
    }
    throw new Error('Russia turned the other cheek');
  };

  it('names what happened, costs the usual price and has an end', () => {
    const s = imposed();
    const [sanction] = s.economy.activeSanctions;
    expect(sanction).toMatchObject({ imposedBy: ['russia'], targetFaction: 'usa', untilTurn: 8 + DIPLOMACY.sanctions.turns - 1 });
    expect(sanction.reason).toMatch(/^You attacked Russia in Kara Sea on turn 8\.$/);
    expect(s.game.factions.russia.resources.legitimacy).toBe(90 - SANCTION_TEMPLATES[sanction.type].legitimacyCost);
    expect(apOf(s.game, 'russia')).toBe(2);
    expect(drainEvents(s.game).find(e => e.kind === 'sanction')!.text).toContain(sanction.reason);
  });

  it('runs out by itself, and the forecast knows it', () => {
    let s = imposed();
    s.game.eventQueue = [];
    const id = s.economy.activeSanctions[0].id;
    for (let i = 0; i < DIPLOMACY.sanctions.turns; i++) {
      expect(s.economy.activeSanctions.some(x => x.id === id)).toBe(true);
      s.game.activeCrisis = null;
      s.game.nuclearPrompt = null;
      s = must(s, { type: 'end_turn' }).session;
    }
    expect(s.economy.activeSanctions.some(x => x.id === id)).toBe(false);
  });

  it('is lifted when relations improve', () => {
    const s = imposed();
    drainEvents(s.game);
    s.game.turn++;
    s.game.actionPoints = {};
    Object.assign(relation(s, 'usa', 'russia'), { tensionLevel: 'competition', tensionValue: 50 });
    stepRivalDiplomacy(s);
    expect(s.economy.activeSanctions).toEqual([]);
    expect(drainEvents(s.game).find(e => e.kind === 'sanction')).toMatchObject({ actor: 'russia', data: { status: 'lifted' } });
  });
});

describe('a renewed deal', () => {
  it('adds its term in the last turns, and not before', () => {
    const command = { type: 'propose_deal', dealType: 'shipping_rights', partner: 'canada' } as const;
    const { baseCost, defaultDuration } = TRADE_DEAL_TEMPLATES.shipping_rights;
    for (let seed = 1; seed < 50; seed++) {
      const first = must(rich('usa', seed), command);
      if (!first.events.some(e => e.kind === 'deal' && e.data.status === 'signed')) continue;
      const s = structuredClone(first.session);
      s.game.usedThisTurn = [];
      expect(runCommand(s, command).reason).toMatch(/already have this deal.*last 2 turns/);
      const deal = s.economy.tradeDeals.find(d => d.type === 'shipping_rights')!;
      deal.turnsRemaining = 2;
      const { session, events } = must(s, command);
      if (!events.some(e => /renew the/.test(e.title))) continue;
      expect(session.economy.tradeDeals.filter(d => d.type === 'shipping_rights')).toHaveLength(1);
      expect(session.economy.tradeDeals.find(d => d.type === 'shipping_rights')!.turnsRemaining).toBe(2 + defaultDuration);
      expect(session.game.factions.usa.resources.influencePoints).toBe(200 - 2 * baseCost);
      return;
    }
    throw new Error('no seed renewed');
  });
});

describe('rivals keep to the rules', () => {
  it('do nothing without action points, money or standing', () => {
    for (let seed = 1; seed <= 80; seed++) for (const poor of ['ap', 'purse'] as const) {
      const s = start(POWERS[seed % 4], seed);
      s.game.turn = 8;
      ALL(s).forEach(f => {
        if (poor === 'ap') s.game.actionPoints = { ...s.game.actionPoints, [f]: 0 };
        else Object.assign(s.game.factions[f].resources, { influencePoints: 20, legitimacy: 30 });
      });
      stepRivalDiplomacy(s);
      expect(drainEvents(s.game)).toEqual([]);
    }
  });

  it('act once a turn at most, at the listed price, and no more than now and then', () => {
    let offers = 0;
    let sanctions = 0;
    const matches = 24;
    for (let seed = 1; seed <= matches; seed++) {
      playMatch(POWERS[seed % 4], seed, seed % 3 ? 'competent' : 'passive', {
        onTurn: session => {
          const s = structuredClone(session);
          if (s.game.nuclearPrompt || s.game.activeCrisis) return;
          s.game.eventQueue = [];
          s.game.actionPoints = {};
          const before = structuredClone(s.game);
          stepRivalDiplomacy(s);
          const acts = drainEvents(s.game).filter(e =>
            (e.kind === 'opportunity' && e.data.status === 'offered') || e.kind === 'sanction' || e.kind === 'deal');
          expect(acts.length).toBeLessThanOrEqual(1);
          const spent = ALL(s).filter(f => apOf(s.game, f) !== apOf(before, f));
          expect(spent.length).toBe(acts.length);
          expect(apOf(s.game, s.game.playerFaction)).toBe(apOf(before, s.game.playerFaction));
          spent.forEach(f => {
            const paid = before.factions[f].resources.influencePoints - s.game.factions[f].resources.influencePoints;
            const stood = before.factions[f].resources.legitimacy - s.game.factions[f].resources.legitimacy;
            const prices = [...Object.values(TRADE_DEAL_TEMPLATES).map(t => t.baseCost), ...Object.values(SANCTION_TEMPLATES).map(t => t.legitimacyCost)];
            // A refused deal costs the action point only, and so does lifting a sanction.
            if (paid || stood) expect(prices).toContain(Math.round(paid || stood));
          });
        },
      }).events.forEach(e => {
        if (e.kind === 'opportunity' && e.data.status === 'offered' && /offers you a trade deal/.test(e.title)) offers++;
        if (e.kind === 'sanction' && e.data.status === 'imposed') sanctions++;
      });
    }
    expect(offers / matches).toBeGreaterThan(1.5);
    expect(offers / matches).toBeLessThanOrEqual(DIPLOMACY.offers.most);
    expect(sanctions / matches).toBeGreaterThan(0.5);
    expect(sanctions / matches).toBeLessThanOrEqual(3);
  }, 120_000);
});
