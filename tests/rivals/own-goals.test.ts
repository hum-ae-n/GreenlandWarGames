import { describe, expect, it, vi } from 'vitest';
import { runRivals } from '../../src/game/ai';
import { drainEvents } from '../../src/game/events';
import type { GameEvt } from '../../src/game/events';
import { trackOf } from '../../src/game/history';
import { trayGoals } from '../../src/game/goals';
import type { ModifierId } from '../../src/game/modifiers';
import { AMBITIONS, RULES, endOf, ownGoalOf } from '../../src/game/rules';
import { createSession } from '../../src/game/session';
import type { GameSession } from '../../src/game/session';
import { calculateVictoryPoints, setZoneController } from '../../src/game/state';
import { getTechsByTier } from '../../src/game/technology';
import { MAJOR_POWERS, VICTORY_GOALS, evaluateEnd, goalInfo, goalProgress, pointParts, updateStreaks } from '../../src/game/victory';
import type { VictoryType } from '../../src/game/victory';
import type { FactionId } from '../../src/types/game';

// Many turns of rivals are played here, which is slow on a busy machine.
vi.setConfig({ testTimeout: 120_000 });

const { end } = RULES;
const at = (player: FactionId, turn = end.fromTurn): GameSession => {
  const session = createSession(player, 7);
  Object.assign(session.game, { turn, activeCrisis: null, opportunities: [], flashpoints: [], campaigns: [] });
  drainEvents(session.game);
  return session;
};
const progress = (s: GameSession, faction: FactionId, type: VictoryType) => goalProgress(s, faction).find(g => g.type === type)!;

const income = (s: GameSession, faction: FactionId, amount: number): void => {
  trackOf(s.game).income = Object.fromEntries(MAJOR_POWERS.map(f => [f, f === faction ? amount : 20]));
};
const treaties = (s: GameSession, faction: FactionId, count: number): void => {
  const relations = s.game.relations.filter(r => r.factions.includes(faction));
  relations.forEach(r => { r.tensionLevel = 'cooperation'; });
  for (let i = 0; i < count; i++) relations[i % relations.length].treaties.push(`Signed ${i}`);
};
/** The strongest rival at this share of the power's own forces. */
const outgun = (s: GameSession, faction: FactionId, share: number): void => {
  const units = s.game.militaryUnits;
  s.game.militaryUnits = MAJOR_POWERS.map((owner): typeof units[number] =>
    ({ ...units.find(u => u.owner === owner)!, id: `only-${owner}`, strength: owner === faction ? 1000 : 1000 * share, status: 'ready' }));
};

/** Just short of what everybody needs, and just enough for the one power that needs less. */
const ENOUGH: Record<string, (s: GameSession, faction: FactionId) => void> = {
  economic: (s, f) => income(s, f, endOf('china').economicIncome),
  diplomatic: (s, f) => treaties(s, f, endOf('eu').diplomaticTreaties),
  military: (s, f) => outgun(s, f, (endOf('russia').militaryRivalShare + end.militaryRivalShare) / 2),
};

describe('a goal of its own for each power (ISS-217)', () => {
  it('is a different one for each of the four, and nearer than for the others', () => {
    expect(new Set(MAJOR_POWERS.map(ownGoalOf)).size).toBe(4);
    expect(endOf('usa').scientificTechs).toBeLessThan(end.scientificTechs);
    expect(endOf('russia').militaryRivalShare).toBeGreaterThan(end.militaryRivalShare);
    expect(endOf('china').economicIncome).toBeLessThan(end.economicIncome);
    expect(endOf('eu').diplomaticTreaties).toBeLessThan(end.diplomaticTreaties);
    expect(endOf('norway')).toEqual({
      hegemonicZones: end.hegemonicZones, economicIncome: end.economicIncome, diplomaticTreaties: end.diplomaticTreaties,
      militaryRivalShare: end.militaryRivalShare, scientificTechs: end.scientificTechs, scientificTurns: end.scientificTurns,
    });
  });

  it('says so in the words of the goal, for that power only', () => {
    MAJOR_POWERS.forEach(f => VICTORY_GOALS.forEach(({ type }) => {
      const info = goalInfo(type, f);
      expect(!!info.own).toBe(ownGoalOf(f) === type);
      expect(`${info.howToWin} ${info.counter} ${info.own ?? ''}`).not.toMatch(/undefined|NaN|\u2013|\u2014|\(/);
    }));
    expect(goalInfo('economic', 'china').howToWin).toContain(`at least ${endOf('china').economicIncome} economy`);
    expect(goalInfo('economic', 'eu').howToWin).toContain(`at least ${end.economicIncome} economy`);
    expect(goalInfo('diplomatic', 'eu').own).toMatch(new RegExp(`^${endOf('eu').diplomaticTreaties} treaties.*others need ${end.diplomaticTreaties}\\.`));
    // Before a power is chosen, the list says who gets away with what.
    expect(VICTORY_GOALS.find(g => g.type === 'economic')!.howToWin).toContain(`${end.economicIncome} (China: ${endOf('china').economicIncome})`);
    expect(VICTORY_GOALS.some(g => g.own)).toBe(false);
  });

  // Whoever plays it: as the player, and as a rival of somebody else.
  it.each(MAJOR_POWERS.filter(f => ownGoalOf(f)! in ENOUGH).flatMap(f => [[f, f], [f, 'usa' as const]] as const))(
    'counts for %s when %s is the player, and for nobody else', (faction, player) => {
      const type = ownGoalOf(faction)!;
      const met = (who: FactionId): boolean => {
        const s = at(player);
        ENOUGH[type](s, who);
        return progress(s, who, type).met;
      };
      expect(met(faction)).toBe(true);
      MAJOR_POWERS.filter(f => f !== faction).forEach(f => expect(met(f), f).toBe(false));
    });

  it('gives the player a full turn of warning before a rival wins that way', () => {
    (['russia', 'china', 'eu'] as const).forEach(rival => {
      const s = at('usa');
      const type = ownGoalOf(rival)!;
      ENOUGH[type](s, rival);
      let warned = 0;
      for (let i = 0; i < 6 && !evaluateEnd(s); i++) {
        updateStreaks(s);
        const events = drainEvents(s.game).filter((e): e is GameEvt<'goal'> => e.kind === 'goal' && e.actor === rival && e.data.endType === type);
        if (events.some(e => e.text.includes(goalInfo(type, rival).counter))) warned++;
        s.game.turn++;
      }
      expect(evaluateEnd(s)).toMatchObject({ result: 'defeat', winner: rival, type });
      expect(warned, rival).toBeGreaterThanOrEqual(1);
    });
  });

  it('asks the USA for one final technology, and for nerves', () => {
    const run = (player: FactionId, techs: number, turns: number): string | undefined => {
      const s = at(player);
      s.tech.researched = getTechsByTier(3).slice(0, techs).map(t => t.id);
      s.game.factions[player].resources.legitimacy = end.scientificLegitimacy;
      for (let i = 0; i < turns; i++) updateStreaks(s);
      return evaluateEnd(s)?.type;
    };
    expect(run('usa', 1, endOf('usa').scientificTurns - 1)).toBeUndefined();
    expect(run('usa', 1, endOf('usa').scientificTurns)).toBe('scientific');
    expect(run('eu', 1, 5)).toBeUndefined();
    expect(run('eu', 2, end.scientificTurns)).toBe('scientific');
  });

  it('puts the number of the power into the goal for the match', () => {
    // Before Act II, which would ask what to win by first.
    const s = at('eu', 6);
    treaties(s, 'eu', endOf('eu').diplomaticTreaties - 1);
    // Without peace on all sides, or that would be the nearer goal.
    s.game.relations.find(r => r.factions.includes('eu') && r.factions.includes('russia'))!.tensionLevel = 'competition';
    const match = trayGoals(s)[2];
    expect(match).toMatchObject({ need: endOf('eu').diplomaticTreaties, title: `Sign ${endOf('eu').diplomaticTreaties} treaties` });
  });
});

describe('goals that wait for the match to begin in earnest (ISS-237)', () => {
  it('do not count Military Supremacy before its turn, and say so', () => {
    // Before Act II it shows nothing at all, and after that how near it is.
    const peace = at('russia', AMBITIONS.fromTurn - 1);
    outgun(peace, 'russia', 0.05);
    expect(progress(peace, 'russia', 'military')).toMatchObject({ met: false, waiting: true, progress: 0, note: `Counts from turn ${end.fromTurn}` });
    const early = at('russia', end.fromTurn - 1);
    outgun(early, 'russia', 0.05);
    expect(progress(early, 'russia', 'military')).toMatchObject({ met: false, note: `Counts from turn ${end.fromTurn}` });
    expect(progress(early, 'russia', 'military').progress).toBeGreaterThan(50);
    updateStreaks(early);
    expect(early.game.track!.streaks.russia?.military).toBeUndefined();
    expect(goalInfo('military', 'russia').howToWin).toContain(`counted from turn ${end.fromTurn}`);

    early.game.turn++;
    expect(progress(early, 'russia', 'military').met).toBe(true);
    // Earliest possible win: the first turn that counts, and the others it has to be held for.
    updateStreaks(early);
    for (let held = 1; held < end.militaryTurns; held++) {
      expect(evaluateEnd(early)).toBeNull();
      early.game.turn++;
      updateStreaks(early);
    }
    expect(evaluateEnd(early)).toMatchObject({ type: 'military', turn: end.fromTurn + end.militaryTurns - 1 });
  });

  it('do not let a rush for empty zones win the match', () => {
    const s = at('usa', end.fromTurn - 1);
    Object.keys(s.game.zones).slice(0, end.hegemonicZones).forEach(id => setZoneController(s.game, id, 'usa'));
    expect(progress(s, 'usa', 'hegemonic')).toMatchObject({ met: false, held: 0 });
    s.game.turn++;
    expect(progress(s, 'usa', 'hegemonic').met).toBe(true);
  });
});

describe('what the judge counts', () => {
  it('agrees with the score on what a treaty is worth, also where the text is disputed (ISS-283)', () => {
    const points = (modifiers: ModifierId[]): number => {
      const { game } = createSession('eu', 7, { modifiers });
      const relation = game.relations.find(r => r.factions.includes('eu') && r.factions.includes('norway'))!;
      Object.assign(relation, { tensionLevel: 'cooperation', treaties: [...relation.treaties, 'Signed', 'Countersigned'] });
      const parts = pointParts(game, 'eu');
      expect(Math.round(Object.values(parts).reduce((sum, n) => sum + n, 0))).toBe(calculateVictoryPoints(game, 'eu'));
      return parts.treaties;
    };
    expect(points([])).toBe(2 * RULES.treatyPoints);
    expect(points(['signed_disputed'])).toBeGreaterThan(points([]));
  });

  it('finds the way to a final technology through whichever half of a pair is in the laboratory', () => {
    const best = (half: string | null): number => {
      const s = at('usa', end.fromTurn - 6);
      s.game.factions.usa.resources.legitimacy = 100;
      // Everything for one final technology but the satellites, and either half of the pair will do as a base for them.
      Object.assign(s.tech, { researched: ['intelligence_network'], currentResearch: half, researchProgress: half ? 1 : 0 });
      return progress(s, 'usa', 'scientific').bestTurn!;
    };
    expect(best('listening_stations')).toBe(best('polar_research_stations'));
    expect(best('listening_stations')).toBeLessThan(best(null));
  });
});

describe('rivals that can count', () => {
  /** What a rival does in one turn, over many matches. */
  const deeds = (arrange: (s: GameSession) => void, count: (e: GameEvt) => boolean): number => {
    let n = 0;
    for (let seed = 1; seed <= 25; seed++) {
      const s = createSession('eu', seed);
      Object.assign(s.game, { turn: 9, activeCrisis: null });
      MAJOR_POWERS.forEach(f => Object.assign(s.game.factions[f].resources, { influencePoints: 80, economicOutput: 250, legitimacy: 80 }));
      arrange(s);
      drainEvents(s.game);
      runRivals(s.game);
      n += drainEvents(s.game).filter(count).length;
    }
    return n;
  };

  it('arm when somebody is about to outgun them all', () => {
    const builds = (share: number): number =>
      deeds(s => s.game.militaryUnits.forEach(u => { if (u.owner !== 'russia') u.strength *= share; }), e => e.kind === 'build' && e.actor === 'usa');
    expect(builds(0.6)).toBeGreaterThan(builds(1) + 5);
  });

  it('do not offer the treaty that would crown another power', () => {
    const offers = (count: number): number => deeds(s => {
      // Russia collects its treaties with the player, so that nothing changes between it and China.
      const own = s.game.relations.find(r => r.factions.includes('russia') && r.factions.includes('eu'))!;
      own.tensionLevel = 'cooperation';
      for (let i = 0; i < count; i++) own.treaties.push(`Signed ${i}`);
      const friends = s.game.relations.find(r => r.factions.includes('russia') && r.factions.includes('china'))!;
      Object.assign(friends, { tensionLevel: 'cooperation', tensionValue: 0 });
      // China collects treaties too, and there is no ground to win in the meantime.
      s.game.ambitions = { china: { id: 'diplomatic', declaredTurn: 7, stepsDone: 3 } };
      MAJOR_POWERS.forEach(f => { s.game.factions[f].victoryPoints = 200; });
      Object.values(s.game.zones).filter(z => !z.controller).forEach(z => setZoneController(s.game, z.id, 'canada'));
    }, e => e.kind === 'policy' && e.data.actionId === 'propose_treaty' && e.actor === 'china' && e.target === 'russia');
    expect(offers(0)).toBeGreaterThan(0);
    expect(offers(end.diplomaticTreaties - 1)).toBe(0);
  });
});
