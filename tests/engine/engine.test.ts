import { describe, expect, it, vi } from 'vitest';
import type { FactionId, GameState } from '../../src/types/game';
import { ZONES } from '../../src/data/zones';
import { runCommand } from '../../src/game/commands';
import { nuclearToll, standoffView } from '../../src/game/commands/nuclear';
import { ACHIEVEMENTS, generateCrisis, nuclearHeat, readinessFor } from '../../src/game/drama';
import type { EndType } from '../../src/game/events';
import { drainEvents, emit } from '../../src/game/events';
import { trackOf } from '../../src/game/history';
import { parseSeed, random, seedRng } from '../../src/game/rng';
import { RULES, isBlocked } from '../../src/game/rules';
import type { GameSession } from '../../src/game/session';
import { createSession } from '../../src/game/session';
import { newTreaties, setZoneController, updateTension } from '../../src/game/state';
import { getTechsByTier } from '../../src/game/technology';
import { applyCrisisChoice, resolveNuclear, resolveTurn, unlockAchievement } from '../../src/game/turns';
import { MAJOR_POWERS, evaluateEnd, goalProgress, settleMatch, standings, updateStreaks } from '../../src/game/victory';
import { playMatch } from './bots';

// Whole matches are played here, which is slow on a busy machine.
vi.setConfig({ testTimeout: 120_000 });

const session = (faction: FactionId = 'usa', seed = 7): GameSession => createSession(faction, seed);

const relation = (g: GameState, a: FactionId, b: FactionId) =>
  g.relations.find(r => r.factions.includes(a) && r.factions.includes(b))!;

const setTension = (g: GameState, a: FactionId, b: FactionId, level: 'cooperation' | 'competition' | 'confrontation' | 'crisis' | 'conflict', value = 50): void => {
  Object.assign(relation(g, a, b), { tensionLevel: level, tensionValue: value });
};

const giveZones = (g: GameState, faction: FactionId, count: number): void => {
  const ids = Object.keys(g.zones);
  ids.forEach(id => {
    if (g.zones[id].controller === faction) setZoneController(g, id, null);
  });
  ids.slice(0, count).forEach(id => setZoneController(g, id, faction));
};

/** Holds a condition for the given number of turns the way the turn pipeline does. */
const hold = (s: GameSession, turns: number): void => {
  for (let i = 0; i < turns; i++) updateStreaks(s);
};

describe('seeded randomness (ISS-072)', () => {
  it('gives the same match for the same seed and orders', () => {
    const a = playMatch('usa', 42, 'competent', { untilTurn: 8 });
    const b = playMatch('usa', 42, 'competent', { untilTurn: 8 });
    expect(a.session).toEqual(b.session);
    expect(a.events).toEqual(b.events);
  });

  it('gives different matches for different seeds', () => {
    expect(playMatch('usa', 1, 'passive', { untilTurn: 5 }).session.game.log)
      .not.toEqual(playMatch('usa', 2, 'passive', { untilTurn: 5 }).session.game.log);
  });

  it('continues identically after a JSON round trip in mid-match', () => {
    const half = playMatch('eu', 11, 'competent', { untilTurn: 6 }).session;
    const loaded = JSON.parse(JSON.stringify(half)) as GameSession;
    const a = playMatch('eu', 11, 'competent', { from: half, untilTurn: 12 }).session;
    const b = playMatch('eu', 11, 'competent', { from: loaded, untilTurn: 12 }).session;
    expect(JSON.stringify(b)).toBe(JSON.stringify(a));
  });

  it('reads seeds typed as numbers or words', () => {
    expect(parseSeed(' 42 ')).toBe(42);
    expect(parseSeed('polar-42')).toBe(parseSeed('polar-42'));
    const g = session().game;
    seedRng(g, 5);
    const first = [random(g), random(g)];
    seedRng(g, 5);
    expect([random(g), random(g)]).toEqual(first);
  });
});

describe('endings (ISS-019, ISS-022, ISS-090)', () => {
  const wins: [EndType, FactionId, number, (s: GameSession) => void][] = [
    ['hegemonic', 'usa', RULES.end.hegemonicTurns, s => {
      giveZones(s.game, 'usa', RULES.end.hegemonicZones);
    }],
    ['economic', 'usa', RULES.end.economicTurns, s => { trackOf(s.game).income = { usa: RULES.end.economicIncome, russia: 50 }; }],
    ['diplomatic', 'usa', RULES.end.diplomaticTurns, s => {
      s.game.relations.filter(r => r.factions.includes('usa')).forEach(r => r.treaties.push('New A', 'New B'));
    }],
    ['military', 'usa', RULES.end.militaryTurns, s => {
      s.game.militaryUnits.filter(u => u.owner !== 'usa').forEach(u => { u.strength = 5; });
    }],
    ['scientific', 'eu', RULES.end.scientificTurns, s => {
      s.tech.researched = getTechsByTier(3).slice(0, RULES.end.scientificTechs).map(t => t.id);
      s.game.factions.eu.resources.legitimacy = RULES.end.scientificLegitimacy;
    }],
    ['nobel_peace', 'usa', RULES.end.peaceTurns, s => {
      MAJOR_POWERS.filter(f => f !== 'usa').forEach(f => setTension(s.game, 'usa', f, 'cooperation'));
    }],
  ];

  it.each(wins)('%s is won only after being held long enough', (type, faction, turns, arrange) => {
    const s = session(faction);
    s.game.turn = RULES.end.fromTurn;
    arrange(s);
    hold(s, turns - 1);
    expect(evaluateEnd(s)).toBeNull();
    hold(s, 1);
    expect(evaluateEnd(s)).toMatchObject({ result: 'victory', type, winner: faction });
    expect(goalProgress(s).find(g => g.type === type)).toMatchObject({ progress: 100 });
  });

  it.each(wins)('no clock of %s starts before its turn, and the goal says which (ISS-281)', (type, faction, turns, arrange) => {
    const s = session(faction);
    s.game.turn = RULES.end.fromTurn - 1;
    arrange(s);
    const goal = () => goalProgress(s).find(g => g.type === type)!;
    hold(s, turns);
    expect(evaluateEnd(s)).toBeNull();
    expect(goal()).toMatchObject({ met: false, held: 0, note: `Counts from turn ${RULES.end.fromTurn}`, bestTurn: RULES.end.fromTurn + turns - 1 });
    expect(goal().howToWin).toContain(`counted from turn ${RULES.end.fromTurn}`);
    s.game.turn++;
    expect(goal().met).toBe(true);
  });

  it('lets a rival win, with a warning at least one turn before', () => {
    const s = session('usa');
    s.game.turn = RULES.end.fromTurn;
    giveZones(s.game, 'russia', RULES.end.hegemonicZones);
    hold(s, 1);
    expect(drainEvents(s.game).find(e => e.kind === 'goal' && e.actor === 'russia'))
      .toMatchObject({ importance: 3, data: { endType: 'hegemonic', held: 1 } });
    hold(s, 1);
    expect(evaluateEnd(s)).toMatchObject({ result: 'defeat', type: 'hegemonic', winner: 'russia' });
  });

  it('resets a streak when the condition is lost', () => {
    const s = session('usa');
    s.game.turn = RULES.end.fromTurn;
    giveZones(s.game, 'usa', RULES.end.hegemonicZones);
    hold(s, 1);
    giveZones(s.game, 'usa', 3);
    hold(s, 1);
    expect(goalProgress(s).find(g => g.type === 'hegemonic')!.held).toBe(0);
  });

  it('ends at once when an order leaves the government with nothing', () => {
    const s = createSession('usa', 3);
    s.game.factions.usa.resources.legitimacy = 0;
    const { session, events } = runCommand(s, { type: 'zone_action', actionId: 'intel', zoneId: 'north_pole' });
    expect(session.game.outcome).toMatchObject({ result: 'defeat', type: 'regime_collapse' });
    expect(events.some(e => e.kind === 'end')).toBe(true);
  });

  it('ends in regime collapse at 0 legitimacy (ISS-022)', () => {
    const s = session();
    s.game.factions.usa.resources.legitimacy = 0;
    expect(evaluateEnd(s)).toMatchObject({ result: 'defeat', type: 'regime_collapse' });
  });

  it('ends in climate catastrophe without ice (ISS-022)', () => {
    const s = session();
    s.game.globalIceExtent = 0;
    expect(evaluateEnd(s)).toMatchObject({ result: 'defeat', type: 'climate_catastrophe', winner: null });
  });

  it('ends in total defeat only for a faction that has held a zone (ISS-022)', () => {
    for (const [faction, over] of [['usa', true], ['china', false]] as const) {
      const s = session(faction);
      giveZones(s.game, faction, 0);
      s.game.militaryUnits = s.game.militaryUnits.filter(u => u.owner !== faction);
      expect(evaluateEnd(s)?.type).toBe(over ? 'total_defeat' : undefined);
    }
  });

  it('judges defeat before victory, and a first strike is always a defeat (ISS-021)', () => {
    const s = session();
    s.game.turn = RULES.end.fromTurn;
    giveZones(s.game, 'usa', RULES.end.hegemonicZones);
    hold(s, RULES.end.hegemonicTurns);
    s.game.nuclearReadiness = 'defcon2';
    s.game.nuclearPrompt = { level: 'defcon2', cause: 'test' };
    resolveNuclear(s.game, 'escalate');
    expect(s.game).toMatchObject({ gameOver: true, winner: null, outcome: { result: 'defeat', type: 'nuclear_apocalypse' } });
  });

  it('losing on points after turn 20 is a defeat that names winner and margin (ISS-020)', () => {
    const s = session('usa', 3);
    s.game.turn = RULES.maxTurns;
    s.game.factions.usa.resources.legitimacy = 70;
    giveZones(s.game, 'russia', RULES.end.hegemonicZones - 2);
    expect(evaluateEnd(s)).toBeNull();
    resolveTurn(s);
    const o = s.game.outcome!;
    expect(o).toMatchObject({ result: 'defeat', type: 'points', winner: 'russia', turn: RULES.maxTurns });
    const [first, second] = standings(s.game);
    expect(o.margin).toBe(first.points - second.points);
    expect(s.game).toMatchObject({ gameOver: true, winner: 'russia', turn: RULES.maxTurns });
  });

  it('writes the result once and then refuses to go on', () => {
    const s = session();
    s.game.globalIceExtent = 0;
    settleMatch(s.game);
    settleMatch(s.game);
    expect(drainEvents(s.game).filter(e => e.kind === 'end')).toHaveLength(1);
    expect(runCommand(s, { type: 'end_turn' }).ok).toBe(false);
  });

  it.each(MAJOR_POWERS)('no goal is complete or close on turn 1 for %s (ISS-023, ISS-024)', faction => {
    const s = session(faction);
    goalProgress(s).forEach(g => expect(g.progress).toBeLessThan(75));
    hold(s, 1);
    expect(evaluateEnd(s)).toBeNull();
  });

  it('starting treaties do not count, new ones do, and crisis suspends them (ISS-023)', () => {
    const { game } = session('usa');
    expect(newTreaties(game, 'usa')).toBe(0);
    relation(game, 'usa', 'canada').treaties.push('Arctic Cooperation Treaty');
    expect(newTreaties(game, 'usa')).toBe(1);
    setTension(game, 'usa', 'canada', 'crisis');
    expect(newTreaties(game, 'usa')).toBe(0);
  });
});

/** Leaves rivals with nothing to spend, so a test does not depend on what they choose to do. */
const stillRivals = (g: GameState): void => {
  (Object.keys(g.factions) as FactionId[]).filter(f => f !== g.playerFaction).forEach(f => {
    g.actionPoints = { ...g.actionPoints, [f]: 0 };
  });
};

describe('nuclear ladder (ISS-047, ISS-048)', () => {
  it('starts below DEFCON 2 for everyone', () => {
    MAJOR_POWERS.forEach(f => expect(['peacetime', 'elevated', 'defcon3']).toContain(session(f).game.nuclearReadiness));
  });

  it('heat is continuous across level changes', () => {
    const { game } = session('usa');
    setTension(game, 'usa', 'russia', 'crisis', 99);
    const before = nuclearHeat(game).heat;
    updateTension(game, 'usa', 'russia', 1);
    expect(relation(game, 'usa', 'russia').tensionLevel).toBe('conflict');
    expect(nuclearHeat(game).heat).toBe(before + 1);
  });

  it('rises one step a turn, prompts, costs legitimacy, and falls again', () => {
    let climbed = 0;
    for (let seed = 1; seed <= 8; seed++) {
      const s = session('usa', seed);
      const seen: string[] = [];
      for (let i = 0; i < 3; i++) {
        s.game.turn = RULES.nuclear.fromTurn - 1 + i;
        setTension(s.game, 'usa', 'russia', 'conflict', 100);
        s.game.nuclearPrompt = null;
        s.game.activeCrisis = null;
        s.game.factions.usa.resources.legitimacy = 80;
        stillRivals(s.game);
        resolveTurn(s);
        seen.push(s.game.nuclearReadiness);
      }
      const told = drainEvents(s.game).filter(e => e.kind === 'nuclear');
      expect(told.some(e => e.data.to === 'defcon2' && /lose 2 legitimacy/.test(e.text))).toBe(true);
      // The rival may lose its nerve on the third turn. Nothing else may stop the climb.
      const blinked = told.some(e => /steps back first/.test(e.title));
      expect(seen, `seed ${seed}`).toEqual(['defcon3', 'defcon2', blinked ? 'defcon3' : 'defcon1']);
      if (!blinked) climbed++;

      for (let i = 0; i < 5; i++) {
        (['russia', 'china'] as const).forEach(f => setTension(s.game, 'usa', f, 'cooperation', 10));
        s.game.activeCrisis = null;
        stillRivals(s.game);
        resolveTurn(s);
      }
      // The way down leads past DEFCON 1 and 2, and one false alarm there is enough.
      if (s.game.outcome) {
        expect(s.game.outcome.type).toBe('nuclear_apocalypse');
        continue;
      }
      expect(s.game.nuclearReadiness).toBe('peacetime');
      expect(s.game.nuclearPrompt).toBeNull();
    }
    expect(climbed).toBeGreaterThan(3);
  });

  it('warns before standing at DEFCON 1 can start a war', () => {
    const endings = Array.from({ length: 40 }, (_, seed) => {
      const s = session('usa', seed + 1);
      s.game.turn = 5;
      s.game.nuclearReadiness = 'defcon1';
      trackOf(s.game).lastReadiness = 'defcon1';
      for (let i = 0; i < RULES.nuclear.maxTurns && !s.game.outcome && s.game.nuclearReadiness === 'defcon1'; i++) {
        const shown = standoffView(s.game)!.hold.war;
        if (s.game.nuclearPrompt) resolveNuclear(s.game, 'maintain');
        const held = drainEvents(s.game).find(e => e.kind === 'nuclear' && e.title.startsWith('You hold'));
        if (held) expect(held.text).toContain(`${shown}% chance of nuclear war`);
        setTension(s.game, 'usa', 'russia', 'conflict', 100);
        s.game.factions.usa.resources.legitimacy = 80;
        s.game.activeCrisis = null;
        stillRivals(s.game);
        resolveTurn(s);
        if (s.game.outcome) expect(shown).toBeGreaterThan(0);
      }
      return s.game.outcome?.type;
    });
    expect(endings).toContain('nuclear_apocalypse');
    expect(endings).toContain(undefined);
  });

  /** Tension stays at its highest and the player holds. Returns the readiness after each turn, and the match. */
  const holdOut = (seed: number, turns = 6): { levels: string[]; s: GameSession } => {
    const s = session('china', seed);
    s.game.turn = 4;
    const levels: string[] = [];
    for (let i = 0; i < turns && !s.game.outcome; i++) {
      setTension(s.game, 'china', 'usa', 'conflict', 100);
      s.game.factions.china.resources.legitimacy = 80;
      s.game.activeCrisis = null;
      if (s.game.nuclearPrompt) resolveNuclear(s.game, 'maintain');
      stillRivals(s.game);
      resolveTurn(s);
      // A match that ended in war has no further turn to stand in.
      if (!s.game.outcome) levels.push(s.game.nuclearReadiness);
    }
    return { levels, s };
  };

  it('no standoff lasts longer than its limit, and every turn at DEFCON 1 has its event (ISS-228, ISS-218)', () => {
    const ends = new Set<string>();
    for (let seed = 1; seed <= 40; seed++) {
      const { levels, s } = holdOut(seed);
      const alarms = levels.map(l => (l === 'defcon2' || l === 'defcon1' ? 'x' : '-')).join('');
      expect(Math.max(...alarms.split('-').map(run => run.length))).toBeLessThanOrEqual(RULES.nuclear.maxTurns);
      const told = drainEvents(s.game).filter(e => e.kind === 'nuclear');
      levels.forEach((level, i) => {
        if (level === 'defcon1') expect(told.some(e => e.turn === 4 + i)).toBe(true);
      });
      told.forEach(e => {
        if (/steps back first/.test(e.title)) ends.add('rival');
        if (/Arctic Council ends/.test(e.title)) ends.add('council');
      });
      if (s.game.outcome) ends.add(s.game.outcome.type);
    }
    expect([...ends].sort()).toEqual(['council', 'nuclear_apocalypse', 'rival']);
  }, 60_000);

  it('raises no alarm on the first turns, however high the tension (ISS-154)', () => {
    const s = session('usa', 3);
    while (s.game.turn < RULES.nuclear.fromTurn) {
      setTension(s.game, 'usa', 'russia', 'conflict', 100);
      s.game.activeCrisis = null;
      resolveTurn(s);
      expect(['defcon2', 'defcon1']).not.toContain(s.game.nuclearReadiness);
      expect(s.game.nuclearPrompt).toBeFalsy();
    }
  });

  it('costs more each turn, and nuclearToll knows it beforehand (ISS-154)', () => {
    const s = session('china', 1);
    s.game.turn = 4;
    s.game.nuclearReadiness = 'defcon2';
    trackOf(s.game).lastReadiness = 'defcon2';
    s.game.standoff = { rival: 'usa', startedTurn: 4, turns: 1 };
    setTension(s.game, 'china', 'usa', 'conflict', 100);
    const first = nuclearToll(s.game);
    s.game.standoff.turns = 2;
    expect(nuclearToll(s.game)).toBe(first + RULES.nuclear.toll.perTurn);
  });

  it('stepping back always works, for the price on the button, and lasts (ISS-228)', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const { game } = session('usa', seed);
      setTension(game, 'usa', 'russia', 'conflict', 100);
      game.nuclearReadiness = 'defcon2';
      game.nuclearPrompt = { level: 'defcon2', cause: 'test' };
      const { stepBack } = standoffView(game)!;
      const before = { ...game.factions.usa.resources };
      expect(resolveNuclear(game, 'deescalate').success).toBe(true);
      expect(game.nuclearPrompt).toBeNull();
      expect(game.nuclearReadiness).toBe('defcon3');
      expect(before.influencePoints - game.factions.usa.resources.influencePoints).toBe(stepBack.influence);
      expect(before.legitimacy - game.factions.usa.resources.legitimacy).toBe(stepBack.legitimacy);
      expect(nuclearHeat(game).heat).toBeLessThanOrEqual(RULES.nuclear.calmTo);
      expect(game.hotlineUntil).toBe(game.turn + RULES.nuclear.hotlineTurns);
      // Even fresh trouble does not bring the alarm straight back.
      setTension(game, 'usa', 'russia', 'conflict', 100);
      expect(nuclearToll(game)).toBe(0);
    }
    expect(readinessFor(-50)).toBe('peacetime');
  });
});

/** News of the rules themselves. They come as often as somebody gives a reason, and no dice decide it. */
const NOT_RANDOM = ['nuclear_cost', 'council_chair', 'ambition_declared', 'ambition_step', 'emergency_session', 'final_countdown'];

describe('events', () => {
  it('no random event, crisis or weather repeats within the cooldown (ISS-067)', () => {
    for (let seed = 1; seed <= 6; seed++) {
      const { events } = playMatch('eu', seed, 'passive');
      const last = new Map<string, number>();
      events.forEach(e => {
        const key = e.kind === 'world' ? e.data.eventId : e.kind === 'environment' && e.importance > 1 ? e.data.name : null;
        if (!key || NOT_RANDOM.includes(key)) return;
        if (last.has(key)) expect(e.turn - last.get(key)!).toBeGreaterThan(RULES.events.cooldownTurns);
        last.set(key, e.turn);
      });
    }
  }, 60_000);

  it('the oil event adds to the zone and does not leak into the next match (ISS-013)', () => {
    const start = structuredClone(ZONES.lomonosov_ridge.resources);
    let found = false;
    for (let seed = 1; seed <= 200 && !found; seed++) {
      const s = session('china', seed);
      s.game.zones.lomonosov_ridge.resources.minerals = 9;
      resolveTurn(s);
      if (!drainEvents(s.game).some(e => e.kind === 'world' && e.data.eventId === 'oil_discovery')) continue;
      found = true;
      expect(s.game.zones.lomonosov_ridge.resources.minerals).toBeGreaterThanOrEqual(10);
      expect(s.game.zones.lomonosov_ridge.resources.fish).toBe(start.fish);
    }
    expect(found).toBe(true);
    expect(ZONES.lomonosov_ridge.resources).toEqual(start);
    expect(session('china', 1).game.zones.lomonosov_ridge.resources).toEqual(start);
  });

  it('tension changes move the level and are announced (ISS-040)', () => {
    const { game } = session('usa');
    setTension(game, 'usa', 'russia', 'confrontation', 95);
    updateTension(game, 'usa', 'russia', 10);
    expect(relation(game, 'usa', 'russia').tensionLevel).toBe('crisis');
    expect(drainEvents(game)).toMatchObject([{ kind: 'tension', data: { with: 'russia', from: 'confrontation', to: 'crisis' } }]);
  });

  it('a superstorm closes real zones for the turns it says (ISS-041)', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const s = session('usa', seed);
      resolveTurn(s);
      if (!drainEvents(s.game).some(e => e.kind === 'environment' && e.data.name === 'Arctic superstorm')) continue;
      Object.keys(s.game.blockedZones!).forEach(id => expect(s.game.zones[id]).toBeDefined());
      expect(isBlocked(s.game, 'north_pole')).toBe(true);
      resolveTurn(s);
      expect(isBlocked(s.game, 'north_pole')).toBe(true);
      resolveTurn(s);
      expect(isBlocked(s.game, 'north_pole')).toBe(false);
      return;
    }
    throw new Error('No superstorm in 200 seeds');
  });

  it('turn events carry their own turn, and the player gets one income summary (ISS-079)', () => {
    const { events } = runCommand(session(), { type: 'end_turn' });
    expect(events.length).toBeGreaterThan(0);
    expect(events.every(e => e.turn === 1 && e.title.length > 0 && e.text.length > 0)).toBe(true);
    expect(events.filter(e => e.kind === 'income' && e.actor === 'usa' && e.title.startsWith('Income:'))).toHaveLength(1);
    expect(new Set(events.map(e => e.id)).size).toBe(events.length);
  });
});

describe('caps and history', () => {
  it('no resource leaves its limits during a match (ISS-049)', () => {
    playMatch('russia', 9, 'competent', {
      onTurn: ({ game }) => Object.values(game.factions).forEach(({ resources: r }) => {
        expect(r.economicOutput).toBeLessThanOrEqual(RULES.economyCap);
        expect(r.influencePoints).toBeLessThanOrEqual(RULES.influenceCap);
        expect(r.legitimacy).toBeLessThanOrEqual(100);
        expect(Math.min(r.economicOutput, r.influencePoints, r.legitimacy)).toBeGreaterThanOrEqual(0);
      }),
    });
  });

  it('keeps one compact record per turn under 200 KB (ISS-080)', () => {
    const { game } = playMatch('eu', 4, 'passive').session;
    expect(game.turnHistory!.map(h => h.turn)).toEqual(Array.from({ length: game.turn }, (_, i) => i + 1));
    expect(game.turnHistory!.every(h => h.notable.length <= 6 && Object.keys(h.owners).length === 26)).toBe(true);
    expect(JSON.stringify(game.turnHistory).length).toBeLessThan(200_000);
  });

  it('keeps zone lists right when ownership changes', () => {
    const { game } = session('usa');
    setZoneController(game, 'alaska', 'russia');
    expect(game.factions.usa.controlledZones).not.toContain('alaska');
    expect(game.factions.russia.controlledZones).toContain('alaska');
  });
});

describe('crisis choices', () => {
  const choiceOf = (g: GameState, id: string, consequences: Record<string, unknown>, extra = {}): void => {
    g.activeCrisis = {
      id: 'c1', type: 'test', title: 'Test', description: '', urgency: 'urgent', turnsToRespond: 1,
      choices: [{ id, label: 'Go', description: '', consequences, ...extra }],
    };
  };

  it('applies unitLoss and triggerCombat (ISS-052)', () => {
    const { game } = session('usa');
    const alive = () => game.militaryUnits.filter(u => u.owner === 'usa' && u.type === 'aircraft' && u.status !== 'destroyed').length;
    const before = alive();
    choiceOf(game, 'x', { unitLoss: 'random_aircraft', triggerCombat: { zone: 'alaska', attacker: 'russia' } });
    applyCrisisChoice(game, 'x');
    expect(alive()).toBe(before - 1);
    const battle = drainEvents(game).find(e => e.kind === 'battle');
    expect(battle).toMatchObject({ zoneId: 'alaska', data: { attacker: 'russia', defender: 'usa', captured: false } });
    expect(game.activeCrisis).toBeNull();
  });

  it('rolls the chance itself and uses the failure result', () => {
    const { game } = session('usa');
    choiceOf(game, 'x', { influenceChange: 10 }, { successChance: 0, failureConsequences: { influenceChange: -10 } });
    const before = game.factions.usa.resources.influencePoints;
    expect(applyCrisisChoice(game, 'x')).toEqual({ success: false });
    expect(game.factions.usa.resources.influencePoints).toBe(before - 10);
  });

  it('every choice that can fail has a real failure result (ISS-053)', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 400; seed++) {
      const { game } = session('usa', seed);
      game.turn = 5;
      const crisis = generateCrisis(game);
      crisis?.choices.forEach(c => {
        seen.add(c.id);
        if (c.successChance !== undefined) expect(Object.keys(c.failureConsequences ?? {}).length).toBeGreaterThan(0);
        if (c.consequences.achievementUnlock) expect(ACHIEVEMENTS[c.consequences.achievementUnlock]).toBeDefined();
      });
    }
    expect(seen).toContain('demand_proof');
  });
});

describe('achievements (ISS-055)', () => {
  it('first blood needs a battle won, as attacker or defender', () => {
    for (const [success, unlocked] of [[true, false], [false, true]] as const) {
      const s = session('eu');
      s.game.militaryUnits = [];
      emit(s.game, {
        kind: 'battle', actor: 'russia', title: 'b', text: 'b', target: 'eu',
        data: {
          attacker: 'russia', defender: 'eu', operation: 'strike', zoneId: 'alaska', success, captured: false, odds: 50,
          attackerUnits: [], defenderUnits: [], losses: [], description: '', worldReaction: '', tensionChange: 0, legitimacyCost: 0,
        },
      });
      resolveTurn(s);
      expect(s.game.unlockedAchievements.includes('first_blood')).toBe(unlocked);
    }
  });

  it('zone conqueror counts zones taken from others, not peaceful claims', () => {
    const s = session('russia');
    const capture = (zoneId: string, previousOwner: FactionId | null): void =>
      emit(s.game, { kind: 'capture', actor: 'russia', title: 'c', text: 'c', zoneId, data: { previousOwner } });
    capture('giuk_gap', null);
    capture('alaska', 'usa');
    capture('svalbard', 'norway');
    resolveTurn(s);
    expect(s.game.unlockedAchievements).not.toContain('zone_conqueror');
    drainEvents(s.game);
    capture('bering_us', 'usa');
    resolveTurn(s);
    expect(s.game.unlockedAchievements).toContain('zone_conqueror');
  });

  it('nuclear brinksman needs a crisis that was calmed', () => {
    const s = session('eu');
    resolveTurn(s);
    expect(s.game.unlockedAchievements).not.toContain('nuclear_brinksman');
    drainEvents(s.game);
    setTension(s.game, 'eu', 'china', 'confrontation', 99);
    updateTension(s.game, 'eu', 'china', 5);
    updateTension(s.game, 'eu', 'china', -60);
    s.game.activeCrisis = null;
    resolveTurn(s);
    expect(s.game.unlockedAchievements).toContain('nuclear_brinksman');
  });

  it('peacemaker needs five calm turns in a row', () => {
    const s = session('eu');
    for (let i = 1; i <= 5; i++) {
      expect(s.game.unlockedAchievements).not.toContain('peacemaker');
      s.game.relations.filter(r => r.factions.includes('eu')).forEach(r => Object.assign(r, { tensionLevel: 'cooperation', tensionValue: 5 }));
      s.game.activeCrisis = null;
      stillRivals(s.game);
      resolveTurn(s);
    }
    expect(s.game.unlockedAchievements).toContain('peacemaker');
  });

  it('pays once and respects the caps', () => {
    const { game } = session('usa');
    game.factions.usa.resources.influencePoints = RULES.influenceCap;
    unlockAchievement(game, 'arctic_hegemon');
    unlockAchievement(game, 'arctic_hegemon');
    expect(game.factions.usa.resources.influencePoints).toBe(RULES.influenceCap);
    expect(drainEvents(game).filter(e => e.kind === 'achievement')).toHaveLength(1);
  });
});
