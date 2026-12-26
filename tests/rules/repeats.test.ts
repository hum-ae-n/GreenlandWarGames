import { describe, expect, it } from 'vitest';
import { checkPolicy, performPolicy } from '../../src/game/actions';
import { previewCommand, runCommand } from '../../src/game/commands';
import { checkDeal } from '../../src/game/commands/deals';
import { checkBuild, performBuild } from '../../src/game/operations';
import { RULES, canRepeat, refreshActionPoints, repeatNote, repeatPrice, repeatsOf } from '../../src/game/rules';
import type { RepeatKind } from '../../src/game/rules';
import { createSession } from '../../src/game/session';
import type { GameCommand, GameSession } from '../../src/game/session';
import type { FactionId } from '../../src/types/game';

const KINDS = Object.keys(RULES.repeats) as RepeatKind[];

/** A rich and popular power among friends, with actions to waste. */
const start = (faction: FactionId = 'russia', seed = 11): GameSession => {
  const session = createSession(faction, seed);
  const { game } = session;
  game.actionPoints = { [faction]: 20 };
  Object.assign(game.factions[faction].resources, { influencePoints: 5000, economicOutput: 5000, legitimacy: 90 });
  game.relations.forEach(r => Object.assign(r, { tensionLevel: 'cooperation', tensionValue: 0 }));
  return session;
};

/** Three different orders of each kind, so that "once a turn" does not get in the way. */
const ordersOf = (kind: RepeatKind, { game }: GameSession): GameCommand[] => {
  const me = game.playerFaction;
  const others = ['usa', 'canada', 'norway'] as const;
  const mine = Object.keys(game.zones).find(id => game.zones[id].controller === me)!;
  switch (kind) {
    case 'build_unit': return others.map(() => ({ type: 'build_unit', unitType: 'ground_forces', zoneId: mine }));
    case 'negotiate': return Object.keys(game.zones).filter(id => ![me, null].includes(game.zones[id].controller)).slice(0, 3)
      .map(zoneId => ({ type: 'zone_action', actionId: 'negotiate', zoneId }));
    case 'propose_deal': return others.map(partner => ({ type: 'propose_deal', dealType: 'resource_exchange', partner }));
    default: return others.map(target => ({ type: 'policy', actionId: kind, target }));
  }
};

describe('the same kind of order again in one turn (ISS-319)', () => {
  it.each(KINDS)('makes the second and the third %s dearer, in the preview and in the purse', kind => {
    let session = start();
    const { game: { playerFaction: me } } = session;
    // Every order changes the name that a power has, and a good name makes talks cheaper. So the usual price is asked anew each time.
    const usual = (command: GameCommand) => {
      const morning = structuredClone(session);
      morning.game.usedThisTurn = [];
      return previewCommand(morning, command).cost;
    };
    expect(repeatNote(session.game, me, kind)).toBeNull();
    let paidInFull = 0;
    ordersOf(kind, session).forEach((command, n) => {
      expect(repeatsOf(session.game, me, kind)).toBe(n);
      const { ok, cost, reason } = previewCommand(session, command);
      expect(ok, reason).toBe(true);
      const factor = 1 + n * RULES.repeats[kind];
      const list = usual(command);
      expect(cost).toEqual({
        ...list, ...(list.ip ? { ip: Math.round(list.ip! * factor) } : {}), ...(list.eo ? { eo: Math.round(list.eo! * factor) } : {}),
      });
      if (n > 0) expect(repeatNote(session.game, me, kind)).toMatch(/^(Second|Third) [a-z ]+ today: (half as dear again|twice the price), .+\.$/);
      const before = session.game.factions[me].resources;
      session = runCommand(session, command).session;
      const after = session.game.factions[me].resources;
      const paid = [before.influencePoints - after.influencePoints, before.economicOutput - after.economicOutput];
      // Whoever is turned down keeps the influence, and has asked all the same.
      if (paid[0] || paid[1]) {
        expect(paid).toEqual([cost.ip ?? 0, cost.eo ?? 0]);
        paidInFull++;
      }
    });
    expect(paidInFull).toBeGreaterThan(0);
    refreshActionPoints(session.game);
    expect([repeatsOf(session.game, me, kind), repeatNote(session.game, me, kind)]).toEqual([0, null]);
  });

  it('asks the same of a rival', () => {
    const { game, economy } = start('usa');
    const home = Object.keys(game.zones).find(id => game.zones[id].controller === 'russia')!;
    game.actionPoints = { russia: 9 };
    Object.assign(game.factions.russia.resources, { influencePoints: 900, economicOutput: 900, legitimacy: 90 });
    const plain = checkBuild(game, 'russia', 'ground_forces', home).cost.eo!;
    performBuild(game, 'russia', 'ground_forces', home);
    expect(game.factions.russia.resources.economicOutput).toBe(900 - plain);
    performBuild(game, 'russia', 'ground_forces', home);
    expect(game.factions.russia.resources.economicOutput).toBe(900 - plain - Math.round(plain * 1.5));
    const treaty = checkPolicy(game, 'russia', 'propose_treaty', 'china').cost.ip!;
    performPolicy(game, 'russia', 'propose_treaty', 'china');
    expect(checkPolicy(game, 'russia', 'propose_treaty', 'norway').cost.ip).toBe(Math.round(treaty * 1.5));
    // One power's haste is nobody else's bill.
    expect(repeatsOf(game, 'usa', 'propose_treaty')).toBe(0);
    expect(checkDeal(game, economy, 'russia', 'resource_exchange', 'china').cost).toEqual(checkDeal(start('usa').game, economy, 'russia', 'resource_exchange', 'china').cost);
  });

  it('says why in the refusal, and does not blame the price when the actions are gone', () => {
    const session = start();
    const [first, second] = ordersOf('build_unit', session);
    const { game } = runCommand(session, first).session;
    game.factions.russia.resources.economicOutput = 3;
    expect(previewCommand({ ...session, game }, second).reason).toMatch(/^Needs \d+ economy, you have 3\. Second unit today: half as dear again, overtime included\.$/);
    game.actionPoints = { russia: 0 };
    expect(previewCommand({ ...session, game }, second).reason).toBe('No action points left this turn.');
  });

  it('leaves claims, campaigns and answers alone, and has nothing to say about kinds it does not know', () => {
    const { game } = start();
    game.usedThisTurn = ['russia:zone_claim:a', 'russia:campaign:b', 'russia:renew_treaty:c', 'russia:toString:d'];
    ['claim', 'campaign', 'answer_campaign', 'renew_treaty', 'toString'].forEach(kind => {
      expect(repeatsOf(game, 'russia', kind)).toBe(0);
      expect(repeatPrice(game, 'russia', kind, { ap: 1, ip: 25 })).toEqual({ ap: 1, ip: 25 });
      expect(canRepeat(game, 'russia', kind, { ap: 1, ip: 25 })).toEqual({ ok: true });
    });
  });

  it('is undone with the order, and does not mind a save from before the rule', () => {
    const session = start();
    const [first, second] = ordersOf('build_unit', session);
    const plain = previewCommand(session, second).cost;
    const after = runCommand(session, first).session;
    expect(previewCommand(after, second).cost).not.toEqual(plain);
    // Undo puts the session before the order back, which nobody has touched.
    expect(previewCommand(session, second).cost).toEqual(plain);
    const old = JSON.parse(JSON.stringify(after)) as GameSession;
    expect(previewCommand(old, second).cost).toEqual(previewCommand(after, second).cost);
    delete old.game.usedThisTurn;
    delete old.game.paidThisTurn;
    expect(previewCommand(old, second).cost).toEqual(plain);
  });

  it('does not count a contract that is torn up as a proposal', () => {
    const signed = Array.from({ length: 30 }, (_, seed) => {
      const from = start('russia', seed + 1);
      const [deal] = ordersOf('propose_deal', from);
      return runCommand(from, deal).session;
    }).find(({ economy }) => economy.tradeDeals.some(d => d.type === 'resource_exchange' && d.factions.includes('russia') && d.factions.includes('usa')))!;
    let session = signed;
    const running = session.economy.tradeDeals.find(d => d.type === 'resource_exchange' && d.factions.includes('russia') && d.factions.includes('usa'))!;
    // The day after, so that only the tearing up is left to count.
    refreshActionPoints(session.game);
    session.game.actionPoints = { russia: 9 };
    const [deal, next] = ordersOf('propose_deal', session);
    const before = previewCommand(session, next).cost;
    session = runCommand(session, { type: 'cancel_deal', dealId: running.id }).session;
    expect(previewCommand(session, next).cost).toEqual(before);
    expect(previewCommand(session, deal).reason).toMatch(/will not discuss this again/);
  });
});
