import { afterEach, describe, expect, it } from 'vitest';
import type { FactionId, TensionLevel } from '../../src/types/game';
import { runCommand } from '../../src/game/commands';
import { dealOdds } from '../../src/game/commands/deals';
import { collectIncome, techGains } from '../../src/game/forecast';
import type { UnitType } from '../../src/game/military';
import { attackerReasons, fightBattle } from '../../src/game/military';
import { battleSetup, checkBuild, checkOperation, previewOperation, tickMilitary, unitsOf } from '../../src/game/operations';
import type { OperationOrder } from '../../src/game/operations';
import { treatyOdds } from '../../src/game/reputation';
import { seedRng } from '../../src/game/rng';
import type { GameSession } from '../../src/game/session';
import { getTensionBetween } from '../../src/game/state';
import { TECH_TREE, processResearch, syncTechs } from '../../src/game/technology';
import type { TechEffects } from '../../src/game/technology';
import { must, rich } from '../commands/helpers';
import { addUnit } from '../military/helpers';

const PROBE = 'probe';
const LEVELS: TensionLevel[] = ['cooperation', 'competition', 'confrontation', 'crisis', 'conflict'];
const REAL = Object.keys(TECH_TREE);

afterEach(() => { delete TECH_TREE[PROBE]; });

/** The player has finished one technology that does this one thing and nothing else. */
const give = (s: GameSession, effects: TechEffects): GameSession => {
  TECH_TREE[PROBE] = { ...TECH_TREE[REAL[0]], id: PROBE, effects };
  s.tech.researched = [PROBE];
  syncTechs(s.game, s.tech);
  return s;
};

/** What the end of a turn pays, well away from every limit. */
const money = (s: GameSession) => {
  const { resources } = s.game.factions[s.game.playerFaction];
  Object.assign(resources, { economicOutput: 100, influencePoints: 50, legitimacy: 50, militaryReadiness: 50 });
  collectIncome(s);
  return resources;
};

/** A fight next to Alaska, with everything on the table. */
const strike = (s: GameSession, actor: FactionId = 'usa'): OperationOrder => {
  const [from, to] = actor === 'usa' ? ['bering_us', 'chukchi_ru'] : ['chukchi_ru', 'bering_us'];
  return fight(s, actor, from, to);
};

const fight = (s: GameSession, actor: FactionId, from: string, to: string): OperationOrder => {
  const other: FactionId = actor === 'usa' ? 'russia' : 'usa';
  s.game.militaryUnits = [];
  const units = [1, 2, 3].map(() => addUnit(s.game, actor, 'aircraft', from));
  addUnit(s.game, other, 'aircraft', to);
  Object.assign(getTensionBetween(s.game, 'usa', 'russia')!, { tensionLevel: 'conflict', tensionValue: 50, treaties: [] });
  return { operation: 'strike', unitIds: units.map(u => u.id), zoneId: to, target: other };
};

/** The same against a zone the USA cannot see into. */
const hidden = (s: GameSession): OperationOrder => fight(s, 'usa', 'chukchi_ru', 'east_siberian');

/** One number of the game for each effect, read through the same rules a match uses. More must be better. */
const MEASURES: Record<keyof TechEffects, (s: GameSession) => number> = {
  attack: s => checkOperation(s.game, 'usa', strike(s)).odds,
  defence: s => -checkOperation(s.game, 'russia', strike(s, 'russia')).odds,
  garrison: s => {
    for (let i = 0; i < 30; i++) tickMilitary(s.game);
    return s.game.zones.alaska.militaryPresence.usa;
  },
  intelligence: s => {
    const [low, high] = previewOperation(s.game, 'usa', hidden(s)).oddsRange!;
    return low - high;
  },
  readiness: s => money(s).militaryReadiness,
  unitDiscount: s => -checkBuild(s.game, 'usa', 'surface_fleet', 'alaska').cost.eo!,
  economy: s => money(s).economicOutput,
  extraction: s => money(s).economicOutput,
  shipping: s => money(s).economicOutput,
  resilience: s => {
    const chain = s.economy.supplyChains.find(c => c.faction === 'usa')!;
    Object.assign(getTensionBetween(s.game, 'usa', chain.dependsOn[0])!, { tensionLevel: 'conflict', tensionValue: 50 });
    return money(s).economicOutput;
  },
  icebreakers: s => {
    const before = s.game.factions.usa.resources.economicOutput = 100;
    s.game.zones.alaska.resources.oil = 40;
    const { session } = must(s, { type: 'zone_action', actionId: 'extract', zoneId: 'alaska' });
    return session.game.factions.usa.resources.economicOutput - before;
  },
  influence: s => money(s).influencePoints,
  legitimacy: s => money(s).legitimacy,
  treaties: s => Math.min(treatyOdds(s.game, 'usa', 'norway').chance, dealOdds(s.game, 'usa', 'exclusive_contract', 'china').chance),
  calm: s => {
    const relation = getTensionBetween(s.game, 'usa', 'russia')!;
    Object.assign(relation, { tensionLevel: 'competition', tensionValue: 20 });
    const { session } = must(s, { type: 'policy', actionId: 'show_of_force', target: 'russia' });
    const after = getTensionBetween(session.game, 'usa', 'russia')!;
    return -(LEVELS.indexOf(after.tensionLevel) * 100 + after.tensionValue);
  },
};

describe('technologies (ISS-125)', () => {
  it.each(REAL)('%s: every effect changes a number of the game', id => {
    const effects = Object.entries(TECH_TREE[id].effects) as [keyof TechEffects, number][];
    expect(effects.length).toBeGreaterThan(0);
    effects.forEach(([key, value]) => {
      expect(MEASURES[key], `nobody reads "${key}"`).toBeTypeOf('function');
      const without = MEASURES[key](rich());
      const withIt = MEASURES[key](give(rich(), { [key]: value }));
      expect(withIt, `${key} ${value} changes nothing`).toBeGreaterThan(without);
    });
  });

  it('would notice an effect that no rule reads', () => {
    const unread = { colour: 10 } as unknown as TechEffects;
    Object.values(MEASURES).forEach(measure => expect(measure(give(rich(), unread))).toBe(measure(rich())));
  });

  it('does nothing for a rival', () => {
    const s = give(rich(), { attack: 50, unitDiscount: 50, treaties: 50 });
    const plain = rich();
    expect(checkBuild(s.game, 'russia', 'aircraft', 'murmansk').cost).toEqual(checkBuild(plain.game, 'russia', 'aircraft', 'murmansk').cost);
    expect(treatyOdds(s.game, 'russia', 'usa')).toEqual(treatyOdds(plain.game, 'russia', 'usa'));
  });

  it('keeps the promise of the shown odds over 1,000 battles, and names technology in them', () => {
    const s = rich();
    s.tech.researched = REAL.filter(id => TECH_TREE[id].effects.attack);
    syncTechs(s.game, s.tech);
    const order = strike(s);
    ['aircraft', 'ground_forces', 'ground_forces'].forEach(type => addUnit(s.game, 'russia', type as UnitType, 'chukchi_ru'));
    const shown = checkOperation(s.game, 'usa', order);
    const setup = battleSetup(s.game, 'usa', order.operation, unitsOf(s.game, 'usa'), s.game.zones.chukchi_ru, 'russia');
    expect(shown.factors.join(' ')).toMatch(/technology: \+\d/i);
    expect(attackerReasons(setup).map(r => r.label)).toContain('Your technology');
    expect(shown.odds).toBeGreaterThan(5);
    expect(shown.odds).toBeLessThan(95);
    seedRng(s.game, 99);
    let wins = 0;
    for (let i = 0; i < 1000; i++) if (fightBattle(s.game, setup).success) wins++;
    expect(Math.abs(wins / 10 - shown.odds)).toBeLessThanOrEqual(5);
  });

  it('keeps the true odds inside a range that intelligence has narrowed', () => {
    for (const intelligence of [0, 20, 45, 80, 200]) {
      const s = give(rich(), { intelligence });
      const order = hidden(s);
      const { odds } = checkOperation(s.game, 'usa', order);
      const [low, high] = previewOperation(s.game, 'usa', order).oddsRange!;
      expect(low).toBeLessThanOrEqual(odds);
      expect(high).toBeGreaterThanOrEqual(odds);
    }
  });

  it('gives an older match everything it had finished, and icebreakers only once', () => {
    const s = rich();
    s.tech.researched = ['naval_modernization'];
    delete s.game.techs;
    const { resources } = s.game.factions.usa;
    const before = resources.icebreakerCapacity;
    s.tech.currentResearch = 'nuclear_icebreakers';
    processResearch(s.game, s.tech);
    collectIncome(s);
    collectIncome(s);
    expect(s.game.techs).toEqual(['naval_modernization']);
    expect(resources.icebreakerCapacity).toBe(before + TECH_TREE.naval_modernization.effects.icebreakers!);
  });

  it('says on the panel what the game then does', () => {
    const s = rich();
    const lines = techGains(s, 'offshore_drilling');
    expect(lines.map(l => l.effect).sort()).toEqual(['economy', 'extraction']);
    const said = Number(/\+(\d+) economy a turn/.exec(lines.find(l => l.effect === 'extraction')!.now!)?.[1]);
    const before = money(rich()).economicOutput;
    const after = money(give(rich(), { extraction: TECH_TREE.offshore_drilling.effects.extraction })).economicOutput;
    expect(Math.abs(after - before - said)).toBeLessThanOrEqual(1);
    const poor = rich('china');
    expect(techGains(poor, 'offshore_drilling').find(l => l.effect === 'extraction')).toMatchObject({ idle: true, now: 'Nothing yet: you hold no zone' });
  });

  it('describes every technology without a gap, for every power', () => {
    for (const faction of ['usa', 'russia', 'china', 'eu'] as FactionId[]) {
      const s = rich(faction);
      REAL.forEach(id => techGains(s, id).forEach(({ text, now }) => {
        expect(`${text} ${now ?? ''}`).not.toMatch(/undefined|NaN|—|\+0/);
      }));
      expect(runCommand(s, { type: 'end_turn' }).ok).toBe(true);
    }
  }, 60_000);
});
