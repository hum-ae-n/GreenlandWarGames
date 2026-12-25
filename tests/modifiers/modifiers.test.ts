import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { checkPolicy } from '../../src/game/actions';
import { canWait, rollCrisis, stepCrisis } from '../../src/game/commands/crisis';
import { previewCommand, runCommand } from '../../src/game/commands';
import { dealOdds } from '../../src/game/commands/deals';
import { eventSeverity } from '../../src/game/difficulty';
import { tensionPercent } from '../../src/game/drama';
import { applyEconomicEffects, openMarket } from '../../src/game/economics';
import { openFlashpoints, stepFlashpoints } from '../../src/game/flashpoints';
import { collectIncome, coolTensions, incomeForecast } from '../../src/game/forecast';
import { trayGoals } from '../../src/game/goals';
import { fundProject, nextWaveTurn, projectRefund, stepGrandProjects } from '../../src/game/grandProjects';
import { UNIT_SPECS, UNIT_TYPES } from '../../src/game/military';
import {
  LADDER, LADDER_NUMBERS, MAX_MODIFIERS, MODIFIERS, MODIFIER_NUMBERS, USUAL, canCombine, hasLadderRule, hasModifier,
  ladderRulesOf, modifiersOf, sanctionEnds, sanctionShame, seasonOfShipping, stepModifiers, treatyWorth,
} from '../../src/game/modifiers';
import { checkBuild, checkMove, checkOperation, unitsOf } from '../../src/game/operations';
import { treatyOdds } from '../../src/game/reputation';
import { RULES, apAllowance, apOf, isBlocked } from '../../src/game/rules';
import { createSession } from '../../src/game/session';
import type { GameSession, MatchOptions } from '../../src/game/session';
import { TECH_TREE, startResearch, turnsLeft, turnsToResearch } from '../../src/game/technology';
import { MAJOR_POWERS, pointParts } from '../../src/game/victory';
import { canSee } from '../../src/game/visibility';
import { shippingFactor } from '../../src/game/ice';
import { calculateVictoryPoints } from '../../src/game/state';
import { zoneYield } from '../../src/game/zoneActions';
import { runWorldEvents, stepDisputes, summerMelt } from '../../src/game/worldEvents';
import type { FactionId } from '../../src/types/game';
import { playMatch } from '../engine/bots';

vi.setConfig({ testTimeout: 240_000 });

const M = MODIFIER_NUMBERS;
const L = LADDER_NUMBERS;
const start = (options: MatchOptions = {}, seed = 7, faction: FactionId = 'usa'): GameSession => createSession(faction, seed, options);
const play = (id: string, seed = 7, faction: FactionId = 'usa'): GameSession => start({ modifiers: [id] }, seed, faction);
const ladder = (ladderRank: number, seed = 7, faction: FactionId = 'usa'): GameSession => start({ difficulty: 'commander', ladderRank }, seed, faction);
const textOf = (id: string): string => MODIFIERS.find(m => m.id === id)!.text;
const ruleText = (rank: number): string => LADDER.find(r => r.rank === rank)!.text;
/** Every number the sentence has to carry. */
const says = (text: string, ...numbers: number[]): void =>
  numbers.forEach(n => expect(text, `${n}`).toMatch(new RegExp(`(^|\\D)${n}(\\D|$)`)));
const relation = (s: GameSession, a: FactionId, b: FactionId) => s.game.relations.find(r => r.factions.includes(a) && r.factions.includes(b))!;
const lead = (s: GameSession): void => { s.game.factions[s.game.playerFaction].victoryPoints = 5000; };

describe('the list', () => {
  it('has at least 12 modifiers and 8 ranks, all with a name and a sentence', () => {
    expect(MODIFIERS.length).toBeGreaterThanOrEqual(12);
    expect(new Set(MODIFIERS.map(m => m.id)).size).toBe(MODIFIERS.length);
    expect(LADDER.map(r => r.rank)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    [...MODIFIERS, ...LADDER].forEach(({ name, text }) => {
      expect(name.split(' ').length).toBeLessThanOrEqual(4);
      expect(text).toMatch(/^[A-Z].*\.$/);
      expect(text).not.toMatch(/undefined|NaN/);
    });
    MODIFIERS.forEach(m => m.clashes?.forEach(id => expect(MODIFIERS.some(o => o.id === id)).toBe(true)));
  });

  it('knows what can be combined, whichever is named first', () => {
    expect(canCombine([])).toBe(true);
    expect(canCombine(['early_thaw', 'oil_boom', 'open_labs'])).toBe(true);
    expect(canCombine(['early_thaw', 'long_winter'])).toBe(false);
    expect(canCombine(['long_winter', 'early_thaw'])).toBe(false);
    expect(canCombine(['oil_boom', 'oil_boom'])).toBe(false);
    expect(canCombine(['nonsense'])).toBe(false);
    expect(canCombine(MODIFIERS.slice(4, 5 + MAX_MODIFIERS).map(m => m.id))).toBe(false);
  });

  it('leaves out what it does not know and what clashes', () => {
    const { game } = start({ modifiers: ['old_rule', 'early_thaw', 'long_winter', 'oil_boom'] });
    expect(modifiersOf(game).map(m => m.id)).toEqual(['early_thaw', 'oil_boom']);
    // An id from another version in a save.
    game.modifiers = ['from_the_future'];
    expect(modifiersOf(game)).toEqual([]);
    expect(runCommand(start(), { type: 'end_turn' }).ok).toBe(true);
  });

  it('says what the usual numbers are', () => {
    expect(USUAL).toMatchObject({
      ice: start().game.globalIceExtent, melt: summerMelt(start().game), moveAp: RULES.moveAp, crisisChance: RULES.events.crisisChance,
      waves: RULES.grandProjects.waves, contestPoints: RULES.flashpoints.points, actionPoints: RULES.actionPoints,
    });
  });

  it('never changes who owns a zone at the start', () => {
    const owners = (s: GameSession) => Object.values(s.game.zones).map(z => z.controller);
    MODIFIERS.forEach(m => expect(owners(play(m.id))).toEqual(owners(start())));
  });
});

describe('a match without modifiers', () => {
  it('is the same match, to the last number', () => {
    for (const [i, faction] of MAJOR_POWERS.entries()) {
      const bot = i % 2 ? 'claimer' : 'competent';
      const plain = playMatch(faction, 31 + i, bot);
      const none = playMatch(faction, 31 + i, bot, { from: createSession(faction, 31 + i, { modifiers: [], ladderRank: 0 }) });
      const unknown = playMatch(faction, 31 + i, bot, { from: createSession(faction, 31 + i, { modifiers: ['old_rule'] }) });
      expect(none).toEqual(plain);
      expect(unknown).toEqual(plain);
    }
  });
});

describe('modifiers', () => {
  it('early thaw: less ice, a faster melt, shorter winters', () => {
    const s = play('early_thaw');
    const { ice, melt, months } = M.thaw;
    expect(s.game.globalIceExtent).toBe(ice);
    s.game.season = 'summer';
    expect(summerMelt(s.game)).toBe(melt);
    Object.values(start().game.zones).forEach(z => expect(s.game.zones[z.id].iceMonths).toBe(Math.max(0, z.iceMonths - months)));
    runWorldEvents(s.game);
    const report = s.game.eventQueue!.find(e => e.title === 'Summer ice retreats')
      ?? s.game.eventQueue!.find(e => e.kind === 'environment' && e.data.name === 'Summer ice retreat')!;
    expect(report.text).toContain(`${melt} points`);
    says(textOf('early_thaw'), ice, melt, months, USUAL.ice, USUAL.melt);
  });

  it('long winter: no summer melt, longer ice, dear moves in winter', () => {
    const s = play('long_winter');
    expect(summerMelt(s.game)).toBe(0);
    Object.values(start().game.zones).forEach(z => expect(s.game.zones[z.id].iceMonths).toBe(Math.min(12, z.iceMonths + M.winter.months)));
    const unit = unitsOf(s.game, 'usa')[0];
    const target = Object.keys(s.game.zones).find(id => checkMove(s.game, 'usa', [unit.id], id).ok)!;
    expect(checkMove(s.game, 'usa', [unit.id], target).cost.ap).toBe(1);
    s.game.season = 'winter';
    // Enough icebreakers for any zone: this is about the price of a move, not about the ice.
    s.game.factions.usa.resources.icebreakerCapacity = 40;
    expect(checkMove(s.game, 'usa', [unit.id], target).cost.ap).toBe(M.winter.moveAp);
    const order = { type: 'move_units', unitIds: [unit.id], toZoneId: target } as const;
    const after = runCommand(s, order).session.game;
    expect(apOf(after, 'usa')).toBe(apOf(s.game, 'usa') - M.winter.moveAp);
    says(textOf('long_winter'), M.winter.months, M.winter.moveAp);
  });

  const prices = (s: GameSession) => { collectIncome(s); return s.economy.marketPrices; };

  it('fragile markets: every hot pair pulls the prices down', () => {
    const heat = (s: GameSession): GameSession => {
      Object.assign(relation(s, 'usa', 'russia'), { tensionLevel: 'crisis', tensionValue: 5 });
      Object.assign(relation(s, 'usa', 'china'), { tensionLevel: 'conflict', tensionValue: 5 });
      return s;
    };
    expect(prices(play('fragile_markets'))).toEqual(prices(start()));
    const usual = prices(heat(start()));
    const now = prices(heat(play('fragile_markets')));
    const left = 1 - (2 * M.fragile.perPair) / 100;
    (['oil', 'gas', 'minerals', 'shipping'] as const).forEach(key => expect(now[key]).toBeCloseTo(usual[key] * left));
    const worst = play('fragile_markets');
    worst.game.relations.forEach(r => Object.assign(r, { tensionLevel: 'conflict', tensionValue: 5 }));
    expect(prices(worst).minerals).toBeCloseTo(M.fragile.lowest / 100);
    says(textOf('fragile_markets'), M.fragile.perPair, M.fragile.lowest);
  });

  it('oil boom: fuel up, the rest down, from the first day', () => {
    const usual = prices(start());
    const now = prices(play('oil_boom'));
    expect(now.oil).toBeCloseTo(usual.oil * (1 + M.boom.fuel / 100));
    expect(now.gas).toBeCloseTo(usual.gas * (1 + M.boom.fuel / 100));
    expect(now.minerals).toBeCloseTo(usual.minerals * (1 - M.boom.rest / 100));
    expect(now.shipping).toBeCloseTo(usual.shipping * (1 - M.boom.rest / 100));
    const first = play('oil_boom');
    openMarket(first.game, first.economy);
    expect(first.economy.marketPrices).toEqual(now);
    says(textOf('oil_boom'), M.boom.fuel, M.boom.rest);
  });

  it('open skies: everyone sees everything and nobody spies', () => {
    const s = play('open_skies');
    for (const faction of MAJOR_POWERS) {
      Object.keys(s.game.zones).forEach(id => expect(canSee(s.game, faction, id)).toBe(true));
      const target = faction === 'russia' ? 'usa' : 'russia';
      ['intelligence_gathering', 'influence_campaign'].forEach(id =>
        expect(checkPolicy(s.game, faction, id, target)).toMatchObject({ ok: false, reason: expect.stringContaining('Open skies') }));
    }
    const zoneId = Object.values(s.game.zones).find(z => z.controller === 'russia')!.id;
    expect(previewCommand(s, { type: 'zone_action', actionId: 'intel', zoneId }).reason).toContain('Open skies');
  });

  it('open skies: no goal asks for a report', () => {
    for (const faction of MAJOR_POWERS) playMatch(faction, 9, 'competent', {
      from: play('open_skies', 9, faction),
      onTurn: s => trayGoals(s).forEach(g => expect(['intel', 'reports']).not.toContain(g.task.kind)),
    });
  });

  it('free trade: easier deals and no sanctions', () => {
    const chance = (s: GameSession) => {
      s.game.factions.usa.resources.legitimacy = 40;
      return dealOdds(s.game, 'usa', 'energy_partnership', 'eu').chance;
    };
    expect(chance(play('free_trade'))).toBe(Math.min(95, chance(start()) + M.trade.odds));
    expect(previewCommand(play('free_trade'), { type: 'impose_sanction', sanctionType: 'trade_embargo', target: 'russia' }).reason).toContain('Free trade');
    says(textOf('free_trade'), M.trade.odds);
  });

  it('long memories and cool heads: half and twice the cooling', () => {
    const cooled = (s: GameSession): number => {
      const r = relation(s, 'usa', 'russia');
      Object.assign(r, { tensionLevel: 'conflict', tensionValue: 45 });
      coolTensions(s.game);
      return 45 - r.tensionValue;
    };
    const usual = cooled(start());
    expect(usual).toBe(RULES.tensionCooling.conflict);
    expect(cooled(play('long_memories'))).toBeCloseTo(usual * (1 - M.slowCooling / 100));
    expect(cooled(play('cool_heads'))).toBeCloseTo(usual * 2);
    says(textOf('long_memories'), M.slowCooling);
    says(textOf('cool_heads'), 2);
  });

  it('restless and grim worlds: how often a crisis comes, and how big it is', () => {
    const seen = (s: GameSession): number => {
      let n = 0;
      s.game.turn = 5;
      for (let i = 0; i < 1500; i++) {
        s.game.activeCrisis = null;
        s.game.track!.lastSeen = {};
        rollCrisis(s.game);
        if (s.game.activeCrisis) n++;
      }
      return (100 * n) / 1500;
    };
    expect(Math.abs(seen(play('restless_world')) - M.restless.chance)).toBeLessThan(5);
    expect(Math.abs(seen(play('rare_crises')) - M.rareCrises.chance)).toBeLessThan(4);
    expect(Math.abs(seen(start()) - RULES.events.crisisChance)).toBeLessThan(5);
    says(textOf('restless_world'), M.restless.chance, USUAL.crisisChance);
    says(textOf('rare_crises'), M.rareCrises.chance, M.rareCrises.size, USUAL.crisisChance);

    // The same crisis with and without: what it takes grows, what it gives does not.
    const losses = (s: GameSession): number[] => s.game.activeCrisis!.choices.flatMap(c =>
      [c.consequences, c.failureConsequences].map(x => Number(x?.legitimacyChange ?? 0)));
    let compared = 0;
    for (let seed = 1; seed < 400 && compared < 5; seed++) {
      const [plain, grim] = [start({}, seed), play('rare_crises', seed)];
      [plain, grim].forEach(s => { s.game.turn = 5; rollCrisis(s.game); });
      if (!grim.game.activeCrisis || plain.game.activeCrisis?.title !== grim.game.activeCrisis.title) continue;
      const usual = losses(plain);
      if (!usual.some(n => n <= -6)) continue;
      expect(eventSeverity(plain.game)).toBe(1);
      losses(grim).forEach((n, i) => expect(Math.abs(n - (usual[i] < 0 ? usual[i] * 1.5 : usual[i]))).toBeLessThanOrEqual(1));
      compared++;
    }
    expect(compared).toBe(5);
  });

  it('age of builders: projects open early', () => {
    const s = play('builders_age');
    const opened: number[] = [];
    let before = 0;
    for (let turn = 1; turn <= 14; turn++) {
      s.game.turn = turn;
      const promised = nextWaveTurn(s.game);
      stepGrandProjects(s.game);
      const now = s.game.grandProjects?.length ?? 0;
      if (now > before) {
        opened.push(turn + 1);
        expect(promised).toBe(turn + 1);
      }
      before = now;
    }
    expect(opened).toEqual(M.builders.waves);
    says(textOf('builders_age'), ...M.builders.waves, ...USUAL.waves);
  });

  it('high stakes: contests are worth more and follow each other', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const s = play('high_stakes', seed);
      s.game.turn = RULES.flashpoints.fromTurn;
      stepFlashpoints(s.game);
      const [contest] = openFlashpoints(s.game);
      expect(contest.points).toBe(M.stakes.points);
      // Settled: the next opens on the following turn, always.
      s.game.flashpoints!.forEach(f => { f.winner = null; });
      s.game.turn++;
      stepFlashpoints(s.game);
      expect(openFlashpoints(s.game)).toHaveLength(1);
    }
    says(textOf('high_stakes'), M.stakes.points, USUAL.contestPoints);
  });

  it('open laboratories: a turn less for all but the last tier', () => {
    const s = play('open_labs');
    Object.values(TECH_TREE).forEach(t =>
      expect(turnsToResearch(s.game, t)).toBe(t.tier === 3 ? t.cost.turnsToResearch : t.cost.turnsToResearch - M.labs.turns));
    const tech = Object.values(TECH_TREE).find(t => t.prerequisites.length === 0 && t.cost.turnsToResearch >= 2)!;
    Object.assign(s.game.factions.usa.resources, { influencePoints: 200, economicOutput: 300 });
    expect(startResearch(s.game, s.tech, tech.id).success).toBe(true);
    expect(turnsLeft(s.tech)).toBe(turnsToResearch(s.game, tech));
    let now = s;
    for (let i = turnsToResearch(s.game, tech); i > 0; i--) {
      expect(now.tech.researched).not.toContain(tech.id);
      now.game.activeCrisis = null;
      now = runCommand(now, { type: 'end_turn' }).session;
    }
    expect(now.tech.researched).toContain(tech.id);
    // Stopping at once gives back as much as it does without the modifier.
    const back = (from: GameSession): number => {
      Object.assign(from.game.factions.usa.resources, { influencePoints: 100, economicOutput: 200 });
      const begun = runCommand(from, { type: 'start_research', techId: tech.id }).session;
      return runCommand(begun, { type: 'cancel_research' }).session.game.factions.usa.resources.economicOutput;
    };
    expect(back(play('open_labs'))).toBe(back(start()));
    says(textOf('open_labs'), M.labs.turns);
  });

  it('storm season: three other zones each turn, closed for exactly one turn of orders', () => {
    let s = play('storm_season', 3);
    let before: string[] = [];
    for (let i = 0; i < 6; i++) {
      s.game.activeCrisis = null;
      s.game.nuclearPrompt = null;
      s = runCommand(s, { type: 'end_turn' }).session;
      const { storm } = s.game;
      expect(storm).toHaveLength(M.storms.zones);
      storm!.forEach(id => {
        expect(isBlocked(s.game, id)).toBe(true);
        expect(before).not.toContain(id);
      });
      // The last storm has moved on, unless other weather came in behind it.
      before.filter(id => isBlocked(s.game, id)).forEach(() =>
        expect(s.game.log!.some(e => e.kind === 'environment' && !['Storm season', 'Summer ice retreat'].includes(e.data.name))).toBe(true));
      before = storm!;
    }
    says(textOf('storm_season'), M.storms.zones, 1);
  });

  it('midnight sun: more to do in summer, less in winter, for everyone', () => {
    const { game } = play('midnight_sun');
    MAJOR_POWERS.forEach(f => {
      expect(apOf(game, f)).toBe(M.sun.summer);
      expect(apAllowance({ ...game, season: 'winter' }, f)).toBe(M.sun.winter);
    });
    says(textOf('midnight_sun'), M.sun.summer, M.sun.winter, USUAL.actionPoints);
  });

  it('mobilisation: ready armies and cheaper units', () => {
    const { game } = play('mobilisation');
    Object.values(game.factions).forEach(f => expect(f.resources.militaryReadiness).toBeGreaterThanOrEqual(M.mobilisation.readiness));
    const zoneId = Object.values(game.zones).find(z => z.controller === 'usa')!.id;
    UNIT_TYPES.forEach(type => {
      const price = Math.ceil(UNIT_SPECS[type].costEO * (1 - M.mobilisation.discount / 100));
      expect(checkBuild(game, 'usa', type, zoneId).cost.eo).toBe(price);
    });
    says(textOf('mobilisation'), M.mobilisation.readiness, M.mobilisation.discount);
  });

  it('watchful public: operations cost twice the legitimacy', () => {
    const price = (s: GameSession): number => {
      const zone = Object.values(s.game.zones).find(z => z.controller === 'russia')!;
      return checkOperation(s.game, 'usa', { operation: 'invasion', zoneId: zone.id, unitIds: [] }).cost.legitimacy!;
    };
    expect(price(play('watchful_public'))).toBe(price(start()) * M.watchful.times);
    says(textOf('watchful_public'), M.watchful.times);
  });

  it('signed and disputed: treaties count double, and are read twice', () => {
    const s = play('signed_disputed');
    expect(treatyWorth(s.game, RULES.treatyPoints)).toBe(M.disputed.times * RULES.treatyPoints);
    expect(treatyWorth(start().game, RULES.treatyPoints)).toBe(RULES.treatyPoints);
    says(textOf('signed_disputed'), M.disputed.times * RULES.treatyPoints, RULES.treatyPoints, M.disputed.chance, M.disputed.tension);
    // Two powers with a paper from this match, and none of the other pairs.
    const pair = relation(s, 'usa', 'norway');
    pair.treaties.push('Arctic Security Pact');
    const heat = (r: typeof pair): number => tensionPercent(r.tensionLevel, r.tensionValue);
    let quarrels = 0;
    const turns = 4000;
    for (let i = 0; i < turns; i++) {
      Object.assign(pair, { tensionLevel: 'competition', tensionValue: 30 });
      const before = heat(pair);
      const others = s.game.relations.filter(r => r !== pair).map(heat);
      s.game.eventQueue = [];
      s.game.track = undefined;
      // Only the paper: no storm, no season, no surprises.
      stepDisputes(s.game);
      expect(s.game.relations.filter(r => r !== pair).map(heat)).toEqual(others);
      const told = s.game.eventQueue!.filter(e => e.kind === 'world' && e.data.eventId === 'treaty_misread');
      if (told.length > 0) {
        quarrels++;
        expect(heat(pair) - before).toBe(M.disputed.tension);
        expect(told[0]).toMatchObject({ target: 'norway', title: 'Norway reads the Arctic Security Pact differently' });
        expect(told[0].text).toContain(`rises by ${M.disputed.tension}.`);
      } else expect(heat(pair)).toBe(before);
    }
    expect(Math.abs((100 * quarrels) / turns - M.disputed.chance)).toBeLessThan(2);
    const plain = start();
    relation(plain, 'usa', 'norway').treaties.push('Arctic Security Pact');
    const cursor = plain.game.rng!.cursor;
    stepDisputes(plain.game);
    expect(plain.game.rng!.cursor).toBe(cursor);
  });

  it('waiver season: sanctions are free of shame, and over after three turns', () => {
    const s = play('waiver_season');
    expect(sanctionShame(s.game, 15)).toBe(0);
    expect(sanctionShame(start().game, 15)).toBe(15);
    s.game.turn = 5;
    // Turns 5, 6 and 7 are three turns.
    expect(sanctionEnds(s.game)).toBe(5 + M.waiver.turns - 1);
    expect(sanctionEnds(s.game, 6)).toBe(6);
    expect(sanctionEnds(s.game, 12)).toBe(7);
    expect(sanctionEnds(start().game)).toBeUndefined();
    expect(sanctionEnds(start().game, 12)).toBe(12);
    expect(canCombine(['waiver_season', 'free_trade'])).toBe(false);
    says(textOf('waiver_season'), M.waiver.turns);
  });

  it('forty days: twice the shipping in summer, none in winter', () => {
    const s = play('forty_days');
    s.game.season = 'summer';
    expect(seasonOfShipping(s.game)).toBe(M.season.times);
    s.game.season = 'winter';
    expect(seasonOfShipping(s.game)).toBe(0);
    expect(seasonOfShipping(start().game)).toBe(1);
    says(textOf('forty_days'), M.season.times);
  });
});

// The rules of these three live in files that ask modifiers.ts for a number. This block runs for each file that does.
const asks = (file: string, helper: string): boolean => readFileSync(resolve(__dirname, '../../src/game', file), 'utf8').includes(`${helper}(`);

describe('the last three, in the rules', () => {
  it.runIf(asks('state.ts', 'treatyWorth') && asks('victory.ts', 'treatyWorth'))('signed and disputed: the points on the table', () => {
    const points = (s: GameSession): number => {
      relation(s, 'usa', 'norway').treaties.push('Arctic Security Pact');
      return calculateVictoryPoints(s.game, 'usa');
    };
    const bare = calculateVictoryPoints(start().game, 'usa');
    expect(points(start()) - bare).toBe(RULES.treatyPoints);
    expect(points(play('signed_disputed')) - bare).toBe(M.disputed.times * RULES.treatyPoints);
    const s = play('signed_disputed');
    relation(s, 'usa', 'norway').treaties.push('Arctic Security Pact');
    expect(pointParts(s.game, 'usa').treaties).toBe(M.disputed.times * RULES.treatyPoints);
  });

  it.runIf(asks('commands/deals.ts', 'sanctionEnds') && asks('economics.ts', 'sanctionShame'))('waiver season: imposed for nothing, gone after three turns', () => {
    const impose = (s: GameSession) => {
      Object.assign(relation(s, 'usa', 'russia'), { tensionLevel: 'confrontation', tensionValue: 30 });
      s.game.factions.usa.resources.legitimacy = 50;
      return runCommand(s, { type: 'impose_sanction', sanctionType: 'trade_embargo', target: 'russia' }).session;
    };
    expect(impose(start()).game.factions.usa.resources.legitimacy).toBeLessThan(50);
    const s = impose(play('waiver_season'));
    expect(s.game.factions.usa.resources.legitimacy).toBe(50);
    const running = (): number => s.economy.activeSanctions.filter(x => x.imposedBy.includes('usa') && x.targetFaction === 'russia').length;
    const hurt: number[] = [];
    for (let i = 0; i < 5; i++, s.game.turn++) {
      s.economy.activeSanctions.forEach(x => { x.worldReaction = 'opposed'; });
      if (running() > 0) hurt.push(i);
      applyEconomicEffects(s.game, s.economy);
    }
    expect(hurt).toHaveLength(M.waiver.turns);
    expect(running()).toBe(0);
  });

  it.runIf(asks('ice.ts', 'seasonOfShipping'))('forty days: income and tolls follow the season', () => {
    for (const [season, times] of [['summer', M.season.times], ['winter', 0]] as const) {
      const [plain, short] = [start(), play('forty_days')].map(s => {
        s.game.season = season;
        s.game.globalIceExtent = 10;
        Object.values(s.game.zones).forEach(z => { z.iceMonths = 0; });
        const zone = Object.values(s.game.zones).find(z => z.controller === 'usa' && z.type === 'chokepoint')!;
        return { factor: shippingFactor(s.game, 'usa', zone.id), toll: zoneYield(s.game, 'usa', 'toll', zone.id).amount };
      });
      expect(plain.factor).toBeGreaterThan(0);
      expect(short.factor).toBeCloseTo(plain.factor * times);
      expect(Math.abs(short.toll - plain.toll * times)).toBeLessThanOrEqual(1);
    }
  });
});

describe('the ladder', () => {
  it('adds its rules one by one', () => {
    expect(ladderRulesOf(start().game)).toEqual([]);
    for (let rank = 1; rank <= 8; rank++) {
      const { game } = ladder(rank);
      expect(ladderRulesOf(game).map(r => r.rank)).toEqual(Array.from({ length: rank }, (_, i) => i + 1));
      expect(hasLadderRule(game, rank)).toBe(true);
      expect(hasLadderRule(game, rank + 1)).toBe(false);
    }
  });

  it('1: a crisis cannot wait', () => {
    const roll = (s: GameSession): GameSession => {
      s.game.turn = 5;
      while (!s.game.activeCrisis || (!s.game.ladderRank && !canWait(s.game.activeCrisis))) {
        s.game.activeCrisis = null;
        s.game.track!.lastSeen = {};
        rollCrisis(s.game);
      }
      return s;
    };
    expect(canWait(roll(start({ difficulty: 'commander' })).game.activeCrisis!)).toBe(true);
    for (let seed = 1; seed <= 15; seed++) {
      const s = roll(ladder(1, seed));
      expect(canWait(s.game.activeCrisis!)).toBe(false);
      expect(previewCommand(s, { type: 'defer_crisis' }).ok).toBe(false);
      expect(previewCommand(s, { type: 'end_turn' }).ok).toBe(false);
      expect(previewCommand(s, { type: 'resolve_crisis', choiceId: s.game.activeCrisis!.choices[0].id }).ok).toBe(true);
      expect(() => stepCrisis(s.game)).not.toThrow();
    }
  });

  it('2: a lost race for a project gives nothing back', () => {
    const lose = (s: GameSession): { back: number; text: string } => {
      const { game } = s;
      game.turn = 2;
      stepGrandProjects(game);
      const { id } = game.grandProjects![0];
      const res = game.factions.usa.resources;
      const fund = (f: FactionId): void => {
        Object.assign(game.factions[f].resources, { influencePoints: 150, economicOutput: 250 });
        game.actionPoints![f] = 3;
        expect(fundProject(game, f, id)).toBe(true);
      };
      fund('usa');
      const spent = res.economicOutput;
      while (!game.grandProjects![0].owner) {
        game.turn++;
        fund('russia');
      }
      return { back: res.economicOutput - spent, text: game.eventQueue!.find(e => e.kind === 'project' && e.data.status === 'lost')!.text };
    };
    const usual = lose(start());
    expect(usual.back).toBeGreaterThan(0);
    expect(usual.text).toContain('Half');
    const hard = lose(ladder(2));
    expect(hard.back).toBe(0);
    expect(hard.text).toContain('Nothing');
    // Rivals keep the usual rule.
    expect(projectRefund(ladder(2).game, 'russia')).toBe(RULES.grandProjects.refundShare);
  });

  it('3: partners are wary while you lead', () => {
    const odds = (s: GameSession) => [treatyOdds(s.game, 'usa', 'canada').chance, dealOdds(s.game, 'usa', 'energy_partnership', 'canada').chance];
    const plain = start({ difficulty: 'commander' });
    const s = ladder(3);
    s.game.factions.usa.victoryPoints = 0;
    expect(odds(s)).toEqual(odds(plain));
    lead(s);
    odds(s).forEach((n, i) => expect(n).toBeLessThan(odds(plain)[i]));
    // Away from the limits it is the full number.
    [plain, s].forEach(x => Object.assign(relation(x, 'usa', 'russia'), { tensionLevel: 'competition', tensionValue: 0 }));
    const between = MAJOR_POWERS.filter(f => f !== 'usa').map(f => [treatyOdds(plain.game, 'usa', f).chance, treatyOdds(s.game, 'usa', f).chance])
      .filter(([a]) => a > L.partners.odds + 6 && a < 95);
    expect(between.length).toBeGreaterThan(0);
    between.forEach(([a, b]) => expect(a - b).toBe(L.partners.odds));
    // And nobody else is affected.
    expect(treatyOdds(s.game, 'china', 'russia')).toEqual(treatyOdds(plain.game, 'china', 'russia'));
    says(ruleText(3), L.partners.odds);
  });

  const income = (s: GameSession) => collectIncome(s).delta;

  it('4: units cost upkeep', () => {
    const units = (s: GameSession): number => unitsOf(s.game, 'usa').length;
    const [plain, s] = [ladder(3), ladder(4)];
    [plain, s].forEach(x => { Object.assign(x.game.factions.usa.resources, { economicOutput: 60, influencePoints: 30 }); });
    const paid = units(s) - L.upkeep.free;
    const due = paid * L.upkeep.economy;
    expect(due).toBeGreaterThan(0);
    expect(incomeForecast(plain).economicOutput! - incomeForecast(s).economicOutput!).toBe(due);
    expect(income(plain).economicOutput! - income(s).economicOutput!).toBe(due);
    expect(incomeForecast(ladder(3)).influencePoints! - incomeForecast(ladder(4)).influencePoints!).toBe(paid * L.upkeep.influence);
    expect(L.upkeep.free).toBe(1);
    says(ruleText(4), L.upkeep.economy, L.upkeep.influence);
  });

  it('5: rivals are first in every contest', () => {
    const s = ladder(5);
    s.game.turn = RULES.flashpoints.fromTurn;
    stepFlashpoints(s.game);
    const [contest] = openFlashpoints(s.game);
    MAJOR_POWERS.filter(f => f !== 'usa').forEach(f => expect(contest.score[f] ?? 0).toBeGreaterThanOrEqual(L.contestStart));
    expect(contest.score.usa ?? 0).toBe(0);
    says(ruleText(5), L.contestStart);
  });

  it('6: half of what is hoarded leaks away', () => {
    const store = (eo: number, ip: number): GameSession[] => [ladder(5), ladder(6)].map(x => {
      Object.assign(x.game.factions.usa.resources, { economicOutput: L.treasury.economy + eo, influencePoints: L.treasury.influence + ip });
      return x;
    });
    const [plain, s] = store(60, 40);
    const lost = { eo: 60 * L.treasury.share, ip: 40 * L.treasury.share };
    expect(incomeForecast(plain).economicOutput! - incomeForecast(s).economicOutput!).toBe(lost.eo);
    expect(incomeForecast(plain).influencePoints! - incomeForecast(s).influencePoints!).toBe(lost.ip);
    const [a, b] = [income(plain), income(s)];
    expect([a.economicOutput! - b.economicOutput!, a.influencePoints! - b.influencePoints!]).toEqual([lost.eo, lost.ip]);
    const [usual, poor] = store(0, 0);
    expect(income(poor)).toEqual(income(usual));
    says(ruleText(6), L.treasury.economy, L.treasury.influence);
  });

  it('7: silence costs legitimacy, talks do not', () => {
    const [plain, s] = [ladder(6), ladder(7)];
    [plain, s].forEach(x => { x.game.factions.usa.resources.legitimacy = 60; });
    expect(incomeForecast(plain).legitimacy! - incomeForecast(s).legitimacy!).toBe(L.silence.legitimacy);
    const talk = { type: 'policy', actionId: 'arctic_council_motion', target: 'russia' } as const;
    const talked = runCommand(s, talk).session;
    const plainTalked = runCommand(plain, talk).session;
    expect(incomeForecast(talked).legitimacy).toBe(incomeForecast(plainTalked).legitimacy);
    says(ruleText(7), L.silence.legitimacy);
  });

  it('8: rivals close ranks against a leader', () => {
    const stock = (s: GameSession) => MAJOR_POWERS.map(f => [s.game.factions[f].resources.economicOutput, s.game.factions[f].resources.influencePoints]);
    const s = ladder(8);
    s.game.factions.usa.victoryPoints = 0;
    const before = stock(s);
    stepModifiers(s.game);
    expect(stock(s)).toEqual(before);
    lead(s);
    stepModifiers(s.game);
    stock(s).forEach(([eo, ip], i) => {
      const own = MAJOR_POWERS[i] === 'usa';
      expect(eo - before[i][0]).toBe(own ? 0 : L.front.economy);
      expect(ip - before[i][1]).toBe(own ? 0 : L.front.influence);
    });
    says(ruleText(8), L.front.economy, L.front.influence);
  });
});

/** Nothing a player could see may leave its range. */
const checkNumbers = ({ game, economy }: GameSession, where: string): void => {
  Object.values(game.factions).forEach(({ resources }) => Object.entries(resources).forEach(([key, n]) => {
    expect(Number.isFinite(n) && n >= 0, `${where}: ${key} ${n}`).toBe(true);
    if (key === 'legitimacy' || key === 'militaryReadiness') expect(n, `${where}: ${key}`).toBeLessThanOrEqual(100);
  }));
  expect(game.globalIceExtent, where).toBeGreaterThanOrEqual(0);
  Object.values(economy.marketPrices).forEach(p => expect(p > 0 && p < 5, `${where}: price ${p}`).toBe(true));
};

describe('whole matches', () => {
  const triples = MODIFIERS.map((m, i) => {
    const ids = [m.id];
    for (let step = 1; ids.length < MAX_MODIFIERS; step++) {
      const next = MODIFIERS[(i + step * 5) % MODIFIERS.length].id;
      if (canCombine([...ids, next])) ids.push(next);
    }
    return ids;
  });

  it('finish with every modifier among three, and the income forecast holds', async () => {
    let compared = 0;
    for (const [i, modifiers] of triples.entries()) {
      await new Promise(resolve => setTimeout(resolve));
      const faction = MAJOR_POWERS[i % 4];
      const from = createSession(faction, 500 + i, { modifiers, ladderRank: i % 3 === 0 ? 8 : undefined, difficulty: 'commander' });
      expect(modifiers.every(id => hasModifier(from.game, id))).toBe(true);
      const { session, problems } = playMatch(faction, 500 + i, 'competent', {
        from,
        onTurn: s => {
          checkNumbers(s, modifiers.join('+'));
          if (s.game.nuclearPrompt || s.game.activeCrisis) return;
          // The same check as in honest-numbers.test.ts, on a turn in which the rivals stand still.
          const quiet = structuredClone(s);
          quiet.game.actionPoints = Object.fromEntries(Object.keys(s.game.factions).map(f => [f, 0]));
          quiet.game.attackPlans = [];
          const { events } = runCommand(quiet, { type: 'end_turn' });
          const undisturbed = !events.some(e => e.turn === s.game.turn && (
            // The price of an alarm is announced apart from income. A new act, a pact, an ambition, a countdown and a quarrel over a comma are news only.
            (e.kind === 'world' && !/^(nuclear_cost|act_|pact_|ambition_declared|final_countdown|treaty_misread)/.test(e.data.eventId)) || e.kind === 'discovery'
            || (e.kind === 'environment' && e.importance > 1)
            || (e.kind === 'capture' && e.data.peaceful)
            || (e.kind === 'flashpoint' && e.data.status === 'settled' && e.data.winner === faction)
            || (e.kind === 'project' && e.data.status === 'lost' && e.scope === 'you')));
          const paid = events.find(e => e.kind === 'income' && e.title.startsWith('Income:'));
          if (!undisturbed || paid?.kind !== 'income') return;
          expect(incomeForecast(quiet), modifiers.join('+')).toEqual(paid.data.delta);
          compared++;
        },
      });
      expect(problems).toEqual([]);
      expect(session.game.outcome).toBeTruthy();
      checkNumbers(session, modifiers.join('+'));
    }
    // Ambitions, sessions and dated treaties leave fewer turns on which nothing but income happens.
    expect(compared).toBeGreaterThan(14);
  });
});
