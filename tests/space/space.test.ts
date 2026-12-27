// The race for orbit: prices, tiers, what coverage is worth, jammers, customers, rivals, accidents and old saves.
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it, vi } from 'vitest';
import { PROGRAMMES, TIER_WORDS } from '../../src/features/space/words';
import { AI_PROFILES } from '../../src/game/ai';
import { neighborsOf } from '../../src/game/adjacency';
import { runCommand, previewCommand } from '../../src/game/commands';
import { applyCrisisChoice } from '../../src/game/commands/crisis';
import { CRISES } from '../../src/game/drama';
import { battleSetup, checkOperation } from '../../src/game/operations';
import {
  CLIENTS, SPACE, covers, exposureOf, jamsOn, providerOf, skyPower, skyYield, spacePoints, tierOf,
} from '../../src/game/orbit';
import type { SpaceState } from '../../src/game/orbit';
import { checkLaunch, jamTargets, launchCost, launchReady, spaceIdeas, stepSpace } from '../../src/game/space';
import { collectIncome, incomeForecast } from '../../src/game/forecast';
import { treatyOdds } from '../../src/game/reputation';
import { RULES } from '../../src/game/rules';
import { createSession } from '../../src/game/session';
import type { GameCommand, GameSession } from '../../src/game/session';
import { calculateVictoryPoints } from '../../src/game/state';
import { regretOf } from '../../src/game/unspent';
import { MAJOR_POWERS, pointParts } from '../../src/game/victory';
import { canSee, knownForces } from '../../src/game/visibility';
import { zoneYield } from '../../src/game/zoneActions';
import type { FactionId, GameState } from '../../src/types/game';
import { playMatch } from '../engine/bots';

vi.setConfig({ testTimeout: 600_000 });

const LAUNCH: GameCommand = { type: 'space_launch' };

/** A match with money, on a turn on which everything can be launched. */
const at = (turn: number, faction: FactionId = 'usa', change: (game: GameState) => void = () => undefined): GameSession => {
  const session = createSession(faction, 7);
  session.game.turn = turn;
  Object.assign(session.game.factions[faction].resources, { economicOutput: RULES.economyCap, influencePoints: 150 });
  change(session.game);
  return session;
};
const sky = (tiers: Partial<Record<FactionId, number>>, more: Partial<SpaceState> = {}): SpaceState => ({
  programmes: Object.fromEntries(Object.entries(tiers).map(([id, tier]) => [id, { tier, spares: 0 }])), jams: [], clients: {}, ...more,
});
const give = (session: GameSession, command: GameCommand): GameSession => {
  const result = runCommand(session, command);
  expect(result.reason ?? 'ok').toBe('ok');
  return result.session;
};

describe('a match without a rocket', () => {
  it('has nothing in it, and every reader copes', () => {
    const { game } = createSession('usa', 1);
    expect(game.space).toBeUndefined();
    for (const f of MAJOR_POWERS) {
      expect([tierOf(game, f), spacePoints(game, f), skyPower(game, f, 'north_pole'), skyYield(game, f, 'north_pole'), jamsOn(game, f).length]).toEqual([0, 0, 0, 1, 0]);
      expect(covers(game, f, 'north_pole')).toBe(false);
    }
    stepSpace(game);
    expect(game.space).toBeUndefined();
  });

  it('opens the pad on turn 3, so that the first two turns stay as they were', () => {
    expect(checkLaunch(at(2).game, 'usa')).toMatchObject({ ok: false, reason: 'The launch pad opens on turn 3.' });
    expect(checkLaunch(at(3).game, 'usa').ok).toBe(true);
    expect(spaceIdeas(at(2).game, 'usa', { enemies: ['russia'], diplomatic: 80, leader: 'russia' })).toEqual([]);
  });

  it('loads from a save of an older version and plays on', () => {
    for (const name of ['t03', 't08', 't12', 't18']) {
      const { gzip } = JSON.parse(readFileSync(`docs/v3/qa/round9-save-${name}.json`, 'utf8')) as { gzip: string };
      const { session } = JSON.parse(gunzipSync(Buffer.from(gzip, 'base64')).toString('utf8')) as { session: GameSession };
      expect(session.game.space).toBeUndefined();
      session.game.activeCrisis = null;
      session.game.nuclearPrompt = null;
      session.game.factions[session.game.playerFaction].resources.economicOutput = 300;
      const up = give({ ...session, game: { ...session.game, actionPoints: {} } }, LAUNCH);
      expect(tierOf(up.game, up.game.playerFaction)).toBe(1);
      expect(runCommand(up, { type: 'end_turn' }).ok).toBe(true);
    }
  });
});

describe('launches', () => {
  it('climb four tiers, each dearer, wider and worth more', () => {
    let session = at(3, 'russia');
    let [paid, seen] = [0, 0];
    SPACE.tiers.forEach((tier, i) => {
      const cost = launchCost(session.game, 'russia');
      expect(cost).toEqual({ ap: 1, eo: tier.cost });
      expect(cost.eo).toBeGreaterThan(paid);
      const before = calculateVictoryPoints(session.game, 'russia');
      session = give(session, LAUNCH);
      expect(calculateVictoryPoints(session.game, 'russia') - before).toBe(tier.points);
      const now = Object.keys(session.game.zones).filter(id => covers(session.game, 'russia', id)).length;
      expect(now).toBeGreaterThan(seen);
      [paid, seen] = [cost.eo!, now];
      expect(tierOf(session.game, 'russia')).toBe(i + 1);
      session.game.turn += 2;
      session.game.factions.russia.resources.economicOutput = RULES.economyCap;
      delete session.game.actionPoints;
    });
    expect(seen).toBe(Object.keys(session.game.zones).length);
    // After that there are spares, and an end to them.
    for (let i = 0; i < SPACE.spare.most; i++) {
      expect(launchCost(session.game, 'russia').eo).toBeLessThanOrEqual(RULES.economyCap);
      session = give(session, LAUNCH);
      session.game.turn += 2;
      session.game.factions.russia.resources.economicOutput = RULES.economyCap;
      delete session.game.actionPoints;
    }
    expect(previewCommand(session, LAUNCH)).toMatchObject({ ok: false, reason: expect.stringContaining('The sky is full') });
  });

  it('need a turn in between, except in China, and are cheaper in the USA', () => {
    const usa = give(at(5), LAUNCH);
    expect(launchReady(usa.game, 'usa')).toBe(7);
    expect(launchReady(give(at(5, 'china'), LAUNCH).game, 'china')).toBe(6);
    expect(launchCost(at(5).game, 'usa').eo).toBe(Math.round(SPACE.tiers[0].cost * SPACE.own.usa.launch));
  });

  it('are worth less for the money than the first landmarks, so nobody has to', () => {
    const all = SPACE.tiers.reduce((sum, t) => ({ cost: sum.cost + t.cost, points: sum.points + t.points }), { cost: 0, points: 0 });
    expect(all.points / all.cost).toBeLessThan(RULES.landmarks.points / RULES.zoneActionCosts.landmark.eo);
    expect(all.cost).toBeGreaterThan(RULES.economyCap);
    expect(SPACE.spare.points / SPACE.spare.cost).toBeLessThan(all.points / all.cost);
  });

  it('are counted in the table under their own name', () => {
    const { game } = at(9, 'usa', g => { g.space = sky({ usa: 2 }, { clients: { norway: { by: 'usa', since: 5 } } }); });
    const parts = pointParts(game, 'usa');
    expect(parts.space).toBe(SPACE.tiers[0].points + SPACE.tiers[1].points + SPACE.offer.points);
    expect(Math.round(Object.values(parts).reduce((a, b) => a + b, 0))).toBe(calculateVictoryPoints(game, 'usa'));
  });

  it('are what End turn asks about when the treasury runs over and there is no ground to build on', () => {
    const { game } = at(9, 'usa', g => Object.values(g.zones).forEach(z => { if (!z.controller || z.controller === 'usa') z.controller = 'norway'; }));
    expect(regretOf(game)).toMatchObject({ kind: 'space' });
    game.factions.usa.resources.economicOutput = 200;
    expect(regretOf(game)?.kind).not.toBe('space');
  });
});

describe('what satellites are good for', () => {
  const hidden = (game: GameState): string =>
    Object.keys(game.zones).find(id => game.zones[id].controller === 'russia' && !canSee({ ...game, space: undefined }, 'usa', id) && covers(game, 'usa', id))!;

  it('shows the forces in zones where nobody could count them', () => {
    const { game } = at(9, 'usa', g => { g.space = sky({ usa: 2 }); });
    const zoneId = hidden(game);
    expect(knownForces(game, 'usa', zoneId).exact).toBe(true);
    game.space = sky({});
    expect(knownForces(game, 'usa', zoneId).exact).toBe(false);
  });

  it('adds power to attack and defence from the second tier on', () => {
    const { game } = at(9, 'usa', g => { g.space = sky({ usa: 2, russia: 1 }); });
    Object.assign(game.zones.nsr_east.militaryPresence, { russia: 4 });
    game.homeReserves = { nsr_east: 0 };
    const units = game.militaryUnits.filter(u => u.owner === 'usa');
    units.forEach(u => { u.location = 'chukchi_ru'; });
    const setup = battleSetup(game, 'usa', 'invasion', units, game.zones.kara, 'russia');
    expect([setup.attacker.sky, setup.defender.sky]).toEqual([SPACE.aim.power, 0]);
    const odds = (): number => checkOperation(game, 'usa', { operation: 'invasion', unitIds: units.map(u => u.id), zoneId: 'nsr_east', target: 'russia' }).odds;
    const with2 = odds();
    game.space = sky({ russia: 2 });
    expect(odds()).toBeLessThan(with2);
    expect([exposureOf(at(9, 'usa', g => { g.space = sky({ usa: 2 }); }).game, 'usa', 35), exposureOf(game, 'usa', 35)]).toEqual([18, 35]);
  });

  it('raises extraction from the third', () => {
    const { game } = at(9, 'russia', g => { g.space = sky({ russia: 2 }); });
    const before = zoneYield(game, 'russia', 'extract', 'kara').amount;
    game.space = sky({ russia: 3 });
    expect(zoneYield(game, 'russia', 'extract', 'kara').amount).toBeGreaterThan(before);
  });
});

describe('a jammer', () => {
  const jam: GameCommand = { type: 'space_jam', target: 'russia', zoneId: 'nsr_east' };
  const start = (): GameSession => at(9, 'usa', g => { g.space = sky({ russia: 3 }); });

  it('blinds a rival over a zone and its neighbours, for three turns after this one', () => {
    const { game } = give(start(), jam);
    [jam.zoneId, ...neighborsOf('nsr_east')].forEach(id => expect(covers(game, 'russia', id)).toBe(false));
    expect(covers(game, 'russia', 'kara')).toBe(true);
    for (const turn of [9, 10, 11, 12, 13]) {
      game.turn = turn;
      expect(jamsOn(game, 'russia').length).toBe(turn <= 9 + SPACE.jam.turns ? 1 : 0);
    }
  });

  it('makes nobody friends, works once a turn, and says why it does not', () => {
    const before = start();
    const after = give(before, jam);
    const heat = ({ game }: GameSession): number => game.relations.find(r => r.factions.includes('usa') && r.factions.includes('russia'))!.tensionValue;
    expect(heat(after)).not.toBe(heat(before));
    expect(previewCommand(after, { ...jam, zoneId: 'bering_us' } as GameCommand).reason).toMatch(/One jammer a turn/);
    expect(previewCommand(after, jam).reason).toMatch(/jammed already/);
    expect(previewCommand(before, { type: 'space_jam', target: 'china', zoneId: 'nsr_east' }).reason).toMatch(/nothing up there/);
    expect(previewCommand(before, { type: 'space_jam', target: 'usa', zoneId: 'nsr_east' }).ok).toBe(false);
    expect(previewCommand(before, { type: 'space_jam', target: 'russia', zoneId: 'atlantis' }).ok).toBe(false);
  });

  it('is over when the victim launches again, and sooner for a megaconstellation', () => {
    const jammed = at(9, 'russia', g => { g.space = sky({ russia: 2 }, { jams: [{ by: 'usa', on: 'russia', zoneId: 'kara', untilTurn: 12 }] }); });
    expect(covers(jammed.game, 'russia', 'kara')).toBe(false);
    expect(covers(give(jammed, LAUNCH).game, 'russia', 'kara')).toBe(true);
    const big = give(at(9, 'usa', g => { g.space = sky({ russia: 4 }); }), jam);
    expect(jamsOn(big.game, 'russia')[0].untilTurn).toBe(9 + SPACE.sturdy.turns);
  });

  it('costs Russia half', () => {
    const of = (f: FactionId, on: FactionId): number => previewCommand(at(9, f, g => { g.space = sky({ [on]: 2 }); }), { type: 'space_jam', target: on, zoneId: 'north_pole' }).cost.eo!;
    expect(of('russia', 'usa')).toBe(of('usa', 'russia') / 2);
  });
});

describe('free coverage', () => {
  const offer: GameCommand = { type: 'space_offer', partner: 'norway' };

  it('wins a country, its points, and its ear for a treaty', () => {
    const before = at(9, 'usa', g => { g.space = sky({ usa: 2 }); });
    const { game } = give(before, offer);
    expect(providerOf(game, 'norway')).toBe('usa');
    expect(spacePoints(game, 'usa') - spacePoints(before.game, 'usa')).toBe(SPACE.offer.points);
    expect(treatyOdds(game, 'usa', 'norway').parts).toContainEqual({ label: 'They use your satellites', points: SPACE.offer.treaty });
    expect(previewCommand({ ...before, game }, offer).reason).toMatch(/already/);
  });

  it('needs a signal there, and a better one than the rival who has it', () => {
    expect(previewCommand(at(9, 'usa', g => { g.space = sky({ usa: 1 }); }), offer).reason).toMatch(/do not reach/);
    const taken = (tier: number, jams: SpaceState['jams'] = []): GameSession =>
      at(9, 'usa', g => { g.space = sky({ usa: tier, eu: 3 }, { clients: { norway: { by: 'eu', since: 5 } }, jams }); });
    expect(previewCommand(taken(3), offer).reason).toMatch(/happy with EU/);
    expect(previewCommand(taken(4), offer).ok).toBe(true);
    const zones = Object.values(taken(3).game.zones).filter(z => z.controller === 'norway').map(z => z.id);
    expect(previewCommand(taken(3, zones.map(zoneId => ({ by: 'usa', on: 'eu', zoneId, untilTurn: 12 }))), offer).ok).toBe(true);
  });

  it('pays what the forecast says, also on the night a jammer runs out', () => {
    const session = at(9, 'usa', g => {
      g.space = sky({ usa: 2 }, { clients: { norway: { by: 'usa', since: 5 } }, jams: Object.keys(g.zones).map(zoneId => ({ by: 'russia', on: 'usa', zoneId, untilTurn: 9 })) });
      g.factions.usa.resources.legitimacy = 60;
    });
    const legitimacy = (change: (g: GameState) => void = () => undefined): number => {
      const copy = structuredClone(session);
      change(copy.game);
      const said = incomeForecast(copy).legitimacy ?? 0;
      expect(collectIncome(copy).delta.legitimacy ?? 0).toBe(said);
      return said;
    };
    expect(legitimacy(g => { g.space!.jams = []; }) - legitimacy()).toBe(SPACE.offer.legitimacy);
    stepSpace(session.game);
    expect(session.game.space!.jams).toEqual([]);
  });

  it('is not for great powers, and ends when a country has nothing left', () => {
    expect(previewCommand(at(9, 'usa', g => { g.space = sky({ usa: 4 }); }), { type: 'space_offer', partner: 'china' }).ok).toBe(false);
    const { game } = at(9, 'usa', g => { g.space = sky({ usa: 4 }, { clients: { norway: { by: 'usa', since: 5 } } }); });
    Object.values(game.zones).forEach(z => { if (z.controller === 'norway') z.controller = 'russia'; });
    stepSpace(game);
    expect(providerOf(game, 'norway')).toBeUndefined();
  });
});

describe('rivals', () => {
  const ideas = (game: GameState, me: FactionId, attack?: string) =>
    spaceIdeas(game, me, { enemies: AI_PROFILES[me].rivals, attack, diplomatic: AI_PROFILES[me].priorities.diplomatic, leader: 'usa' });

  it('launch only with money to spare', () => {
    const { game } = at(9);
    game.factions.china.resources.economicOutput = SPACE.tiers[0].cost + 10;
    expect(ideas(game, 'china').some(i => i.key === 'space_launch')).toBe(false);
    game.factions.china.resources.economicOutput = 250;
    expect(ideas(game, 'china').some(i => i.key === 'space_launch')).toBe(true);
  });

  it('jam what an attack is about to need, before anything else', () => {
    const { game } = at(9, 'usa', g => { g.space = sky({ usa: 3 }); });
    game.factions.russia.resources = { ...game.factions.russia.resources, influencePoints: 100, economicOutput: 200 };
    const [target] = jamTargets(game, 'russia', 'usa').filter(id => game.zones[id].controller === 'usa');
    const jam = ideas(game, 'russia', target).find(i => i.key === 'space_jam')!;
    expect(jam.zoneId).toBe(target);
    expect(jam.score).toBeGreaterThan(Math.max(...ideas(game, 'russia', target).filter(i => i.key !== 'space_jam').map(i => i.score)));
    jam.run();
    expect(jamsOn(game, 'usa')).toHaveLength(1);
    // One at a time, unless there is an attack to prepare.
    expect(ideas(game, 'russia').some(i => i.key === 'space_jam')).toBe(false);
  });

  it('use all of it in whole matches, by the rules, and the same way every time', () => {
    const acts = new Map<string, number>();
    for (const faction of MAJOR_POWERS) for (let seed = 1; seed <= 8; seed++) {
      const { session: { game }, events, problems } = playMatch(faction, seed, 'competent');
      expect(problems).toEqual([]);
      for (const evt of events) if (evt.kind === 'space') {
        expect(evt.turn).toBeGreaterThanOrEqual(SPACE.fromTurn);
        const key = `${evt.actor === faction ? 'player' : 'rival'} ${evt.data.act}`;
        acts.set(key, (acts.get(key) ?? 0) + 1);
      }
      // No strategy by itself: never more than a good part of the points.
      MAJOR_POWERS.forEach(f => expect(spacePoints(game, f)).toBeLessThanOrEqual(50 + SPACE.spare.most * SPACE.spare.points + CLIENTS.length * SPACE.offer.points));
    }
    ['player launch', 'rival launch', 'rival jam', 'rival offer'].forEach(key => expect(acts.get(key) ?? 0, key).toBeGreaterThan(0));
    const [a, b] = [1, 2].map(() => playMatch('eu', 5, 'competent').session.game);
    expect(a).toEqual(b);
  });
});

describe('what goes wrong up there', () => {
  const ids = ['debris', 'rocket', 'billionaire'];

  it('happens only to those who have something up there', () => {
    for (const id of ids) {
      const kind = CRISES.find(c => c.id === id)!;
      expect(kind.when!(at(9).game)).toBe(false);
      expect(kind.when!(at(9, 'usa', g => { g.space = sky({ usa: 1 }); }).game)).toBe(true);
    }
  });

  it('can keep the rockets on the ground for some turns', () => {
    const { game } = at(9, 'eu', g => { g.space = sky({ eu: 1 }); });
    game.activeCrisis = CRISES.find(c => c.id === 'rocket')!.make(game) as unknown as NonNullable<GameState['activeCrisis']>;
    applyCrisisChoice(game, 'inquiry');
    expect(launchReady(game, 'eu')).toBe(12);
    expect(checkLaunch(game, 'eu')).toMatchObject({ ok: false, reason: 'The next rocket is ready on turn 12.' });
  });
});

describe('the words', () => {
  it('has a programme with a short line for each power, and one line a tier', () => {
    MAJOR_POWERS.forEach(f => expect(PROGRAMMES[f]!.line.split(' ').length).toBeLessThanOrEqual(12));
    expect(TIER_WORDS).toHaveLength(SPACE.tiers.length);
  });
});
