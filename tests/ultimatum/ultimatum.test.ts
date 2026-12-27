import { describe, expect, it } from 'vitest';
import { attackOutlook, runRivals } from '../../src/game/ai';
import { runCommand } from '../../src/game/commands';
import { drainEvents } from '../../src/game/events';
import { checkOperation } from '../../src/game/operations';
import { openOffers } from '../../src/game/opportunities';
import { RULES } from '../../src/game/rules';
import { createSession } from '../../src/game/session';
import type { GameCommand, GameSession } from '../../src/game/session';
import { updateTension } from '../../src/game/state';
import { campaignOf, campaignProblem, runCampaign } from '../../src/game/support';
import { activePlans } from '../../src/game/threats';
import type { AttackPlan } from '../../src/game/threats';
import { DEMAND_LINES, demandWords, threatNumbers, threaten, ultimatumOf } from '../../src/game/ultimatum';
import { performZoneAction } from '../../src/game/zoneActions';
import { MAJOR_POWERS } from '../../src/game/victory';
import type { FactionId } from '../../src/types/game';
import { playMatch } from '../engine/bots';

const planIn = ({ game }: GameSession): AttackPlan => activePlans(game).find(p => p.turn === game.turn && p.demand)!;

const answer = (session: GameSession, optionId: 'pay' | 'refuse' | 'call'): GameCommand =>
  ({ type: 'take_opportunity', opportunityId: ultimatumOf(session.game)!.offerId, optionId });

/** Lets the test runner have a word between two matches. It takes silence for death. */
const breathe = (): Promise<void> => new Promise(resolve => { setImmediate(resolve); });

/** Sessions at the start of a turn with an ultimatum on the desk and nothing else in the way of End Turn. */
const cases = ((): ((count: number) => Promise<GameSession[]>) => {
  const found: GameSession[] = [];
  let seed = 0;
  return async count => {
    while (found.length < count && seed < 600) {
      seed++;
      await breathe();
      playMatch(MAJOR_POWERS[seed % 4], seed + 1000, 'competent', {
        onTurn: session => {
          const { game } = session;
          if (ultimatumOf(game)?.answered === 'open' && !game.activeCrisis && !game.nuclearPrompt) found.push(structuredClone(session));
        },
      });
    }
    return found.slice(0, count).map(s => structuredClone(s));
  };
})();

const endTurn = (session: GameSession): { session: GameSession; came: boolean; won: boolean } => {
  const { by, zoneId } = planIn(session) ?? {};
  const { session: after, events, ok } = runCommand(session, { type: 'end_turn' });
  expect(ok).toBe(true);
  const battle = events.find(e => e.kind === 'battle' && e.data.operation === 'invasion' && e.data.attacker === by && e.zoneId === zoneId);
  return { session: after, came: !!battle, won: battle?.kind === 'battle' && battle.data.success };
};

describe('ultimatums (ISS-306)', () => {
  it('every announced attack on the player has a demand, three answers and a full turn, in 200 matches', async () => {
    let announced = 0;
    let came = 0;
    let beaten = 0;
    for (let seed = 1; seed <= 200; seed++) {
      await breathe();
      const faction = MAJOR_POWERS[seed % 4];
      const asked = new Set<string>();
      const { events, session } = playMatch(faction, seed, seed % 5 === 0 ? 'passive' : 'competent', {
        onTurn: ({ game }) => {
          const demand = ultimatumOf(game);
          if (demand?.answered !== 'open') return;
          expect(game.zones[demand.zoneId].controller).toBe(faction);
          expect(demand.demand).toMatch(/^\d+ (economy|influence)$|^that you /);
          const offer = openOffers(game).find(o => o.id === demand.offerId)!;
          expect(offer.options.map(o => o.id)).toEqual(['pay', 'refuse', 'call']);
          expect(offer.text).not.toMatch(/[{}]|undefined/);
          asked.add(`${game.turn}|${demand.by}|${demand.zoneId}`);
        },
      });
      events.forEach(e => {
        // One that is announced as the match ends early never gets its turn.
        // Neither does one on a zone that walked out the same night, for reasons of its own.
        const dropped = events.some(o => o.kind === 'world' && o.data.eventId === 'attack_called_off' && o.turn === e.turn && o.zoneId === e.zoneId && o.actor === e.actor);
        if (e.kind === 'threat' && e.turn < session.game.turn && !dropped) {
          announced++;
          expect(asked, `seed ${seed}: ${e.title}`).toContain(`${e.turn + 1}|${e.data.by}|${e.data.zoneId}`);
        }
        if (e.kind === 'battle' && e.data.operation === 'invasion' && e.data.defender === faction) {
          came++;
          if (!e.data.success) beaten++;
          expect(asked, `seed ${seed}: ${e.title}`).toContain(`${e.turn}|${e.data.attacker}|${e.data.zoneId}`);
        }
      });
      const { announced: told = 0, ...ends } = session.game.attackTally ?? {};
      // Each of them comes to one end, except one that the last turn overtakes.
      expect(told - Object.values(ends).reduce((sum, n) => sum + n, 0)).toBeLessThanOrEqual(1);
    }
    expect(announced).toBeGreaterThan(150);
    expect(came).toBeGreaterThan(30);
    expect(beaten).toBeGreaterThan(0);
    expect(beaten).toBeLessThan(came);
  }, 900_000);

  it('shows odds that match what happens when the player does nothing, within 10 points over 200 cases', async () => {
    let shown = 0;
    let came = 0;
    let win = 0;
    let won = 0;
    const list = await cases(200);
    expect(list).toHaveLength(200);
    list.forEach(session => {
      const numbers = threatNumbers(session.game, planIn(session));
      expect(ultimatumOf(session.game)!.odds).toBe(numbers.odds);
      shown += numbers.odds;
      const end = endTurn(session);
      if (!end.came) return;
      came++;
      win += numbers.win;
      if (end.won) won++;
    });
    expect(Math.abs(shown - came * 100) / list.length).toBeLessThan(10);
    expect(Math.abs(win - won * 100) / came).toBeLessThan(10);
  }, 600_000);

  it('goes away for good when it is paid, and brings what the button says', async () => {
    let paid = 0;
    const kinds = new Set<string>();
    (await cases(120)).forEach(session => {
      const command = answer(session, 'pay');
      const plan = planIn(session);
      const { by, zoneId, demand } = plan;
      const before = session.game.factions[by].resources;
      const { ok, session: after, events } = runCommand(session, command);
      if (!ok) return;
      paid++;
      kinds.add(demand!.kind);
      expect(ultimatumOf(after.game)).toMatchObject({ answered: 'paid', odds: 0, by, zoneId });
      expect(events.find(e => e.kind === 'world' && e.data.eventId === 'attack_called_off')!.text).toMatch(/demand has been met.*owes you nothing/s);
      if (demand!.kind === 'tribute' && before[demand!.resource] + demand!.amount < 200)
        expect(after.game.factions[by].resources[demand!.resource]).toBe(before[demand!.resource] + demand!.amount);
      if (demand!.kind === 'campaign') expect(campaignOf(after.game, after.game.playerFaction, demand!.zoneId)).toBeUndefined();
      if (demand!.kind === 'leave_alone') {
        const me = after.game.playerFaction;
        expect(campaignProblem(after.game, me, demand!.zoneId)).toMatch(/You promised/);
        // The weather may have a word of its own on that day.
        after.game.blockedZones = {};
        expect(checkOperation(after.game, me, { operation: 'invasion', unitIds: [], zoneId: demand!.zoneId }).reason).toMatch(/You promised/);
        after.game.turn += demand!.turns;
        expect(campaignProblem(after.game, me, demand!.zoneId) ?? '').not.toMatch(/You promised/);
        after.game.turn -= demand!.turns;
      }
      const end = runCommand(after, { type: 'end_turn' });
      expect(end.events.some(e => e.kind === 'battle' && e.zoneId === zoneId && e.data.attacker === by && e.data.operation === 'invasion')).toBe(false);
    });
    expect(paid).toBeGreaterThan(60);
    expect([...kinds].sort()).toEqual(['campaign', 'leave_alone', 'notice', 'tribute']);
  }, 600_000);

  it('a bluff that is called costs the rival its face, and a threat that is none only gets firmer', async () => {
    let caught = 0;
    let real = 0;
    let stopped = 0;
    (await cases(120)).forEach(session => {
      const plan = planIn(session);
      const { ok, session: after, events } = runCommand(session, answer(session, 'call'));
      if (!ok) return;
      const [was, is] = [session.game, after.game].map(g => g.factions[plan.by].resources.legitimacy);
      // The dice are read, so nobody asks, looks and takes it back.
      expect(after.game.rng!.cursor).not.toBe(session.game.rng!.cursor);
      if (plan.bluff) {
        caught++;
        expect(was - is).toBe(Math.min(was, RULES.threats.call.shame));
        expect(ultimatumOf(after.game)).toBeNull();
        expect(events.some(e => /now everybody knows/.test(e.text))).toBe(true);
        return;
      }
      real++;
      expect(is).toBe(was);
      expect(ultimatumOf(after.game)).toMatchObject({ answered: 'refused' });
      expect(threatNumbers(after.game, planIn(after)).bluff).toBe(0);
      expect(planIn(after).firm).toBe(true);
      if (!endTurn(after).came) stopped++;
    });
    expect(caught).toBeGreaterThan(10);
    expect(real).toBeGreaterThan(40);
    expect(stopped / real).toBeLessThan(0.15);
  }, 600_000);

  it('counts silence as a no, and leaves no letter on the desk', async () => {
    (await cases(30)).forEach(session => {
      const refused = endTurn(runCommand(session, answer(session, 'refuse')).session);
      const silent = endTurn(session);
      expect(silent.came).toBe(refused.came);
      const { offerId } = planIn(session);
      expect(openOffers(silent.session.game).some(o => o.id === offerId)).toBe(false);
    });
  }, 600_000);

  it('can still be answered with walls and with calm', async () => {
    let walls = 0;
    let real = 0;
    (await cases(120)).forEach(session => {
      const plan = planIn(session);
      if (plan.bluff || attackOutlook(session.game, plan).off) return;
      real++;
      const me = session.game.playerFaction;
      const strong = structuredClone(session);
      strong.game.zones[plan.zoneId].militaryPresence[me] = 30;
      performZoneAction(strong.game, me, 'fortify', plan.zoneId);
      if (threatNumbers(strong.game, planIn(strong)).off) walls++;
      const calm = structuredClone(session);
      updateTension(calm.game, me, plan.by, -15);
      expect(ultimatumOf(calm.game)!.odds).toBe(RULES.threats.nearlyOff);
      drainEvents(calm.game);
      runRivals(calm.game);
      expect(drainEvents(calm.game).some(e => e.kind === 'battle' && e.zoneId === plan.zoneId && e.data.attacker === plan.by && e.data.operation === 'invasion')).toBe(false);
    });
    expect(real).toBeGreaterThan(50);
    // A share of about 70 cases. In 240 cases it was 15% before there were satellites and 19% with them.
    expect(walls / real).toBeGreaterThan(0.12);
  }, 600_000);

  it('plays on from a save with a plan and no demand', async () => {
    let came = 0;
    (await cases(40)).forEach(session => {
      const plan = planIn(session);
      const { by, zoneId, turn, calmBelow } = plan;
      const old = structuredClone(session);
      old.game.attackPlans = [{ by, zoneId, turn, calmBelow }];
      old.game.opportunities = old.game.opportunities!.filter(o => o.kind !== 'ultimatum');
      delete old.game.attackTally;
      expect(ultimatumOf(old.game)).toBeNull();
      const { ok, events } = runCommand(old, { type: 'end_turn' });
      expect(ok).toBe(true);
      const told = events.filter(e => e.zoneId === zoneId && ((e.kind === 'battle' && e.data.attacker === by) || (e.kind === 'world' && e.data.eventId === 'attack_called_off')));
      expect(told.length).toBeGreaterThan(0);
      if (told.some(e => e.kind === 'battle')) came++;
    });
    expect(came).toBeGreaterThan(20);
  }, 300_000);

  it('never says that a zone taken by force went over without a fight', async () => {
    (await cases(80)).forEach(session => {
      const { zoneId } = planIn(session);
      const { events } = runCommand(session, { type: 'end_turn' });
      if (!events.some(e => e.kind === 'battle' && e.zoneId === zoneId && e.data.success && e.data.operation === 'invasion')) return;
      expect(events.some(e => e.kind === 'world' && e.data.eventId === 'attack_called_off' && e.zoneId === zoneId)).toBe(false);
    });
  }, 300_000);

  it('is only read by ultimatumOf', async () => {
    (await cases(20)).forEach(({ game }) => {
      const before = JSON.stringify(game);
      ultimatumOf(game);
      expect(JSON.stringify(game)).toBe(before);
    });
  }, 300_000);
});

describe('the letter', () => {
  it('has at least four texts for each great power, all different', () => {
    const all = MAJOR_POWERS.flatMap(f => DEMAND_LINES[f]!);
    MAJOR_POWERS.forEach(f => expect(DEMAND_LINES[f]!.length, f).toBeGreaterThanOrEqual(4));
    expect(new Set(all).size).toBe(all.length);
    all.forEach(line => expect(line).toContain('{asks}'));
  });

  it('asks for something the player has, and says the sum, the risk and the odds in the news as well', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const { game } = createSession(seed % 2 ? 'usa' : 'russia', seed);
      const by: FactionId = seed % 2 ? 'china' : 'eu';
      const zoneId = seed % 2 ? 'bering_us' : 'kara';
      drainEvents(game);
      if (seed % 4 === 0) game.factions[game.playerFaction].resources.economicOutput = 0;
      if (seed % 4 === 1) game.factions[game.playerFaction].resources.influencePoints = 1;
      threaten(game, by, zoneId, 80);
      const [evt] = drainEvents(game).filter(e => e.kind === 'threat');
      const { demand, odds } = ultimatumOf(game)!;
      expect(evt.text).toContain(demand);
      expect(evt.text).toContain(`${odds}% likelihood`);
      expect(evt.text).not.toMatch(/[{}]|undefined/);
      const plan = game.attackPlans![0];
      expect(demandWords(game, plan.demand!)).toBe(demand);
      const { resources } = game.factions[game.playerFaction];
      if (plan.demand!.kind === 'tribute') expect(plan.demand!.amount).toBeLessThanOrEqual(resources[plan.demand!.resource]);
    }
  });

  it('names a campaign when there is one worth ending', () => {
    let asked = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const { game } = createSession('china', seed);
      game.factions.china.victoryPoints = 1;
      game.zones.fram_strait.controller = 'china';
      game.turn = 9;
      if (campaignProblem(game, 'china', 'kara') === null) runCampaign(game, 'china', 'kara');
      threaten(game, 'russia', 'fram_strait', 85);
      if (ultimatumOf(game)!.demand.includes('end your campaign in Kara Sea')) asked++;
    }
    expect(asked).toBeGreaterThan(5);
  });
});
