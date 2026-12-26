// REQ-069: large, useless buildings that count for whoever holds the zone.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeStorage } from '../feedback/fakes';
import { playMatch } from '../engine/bots';
import { powerTable } from '../../src/app/hud';
import { planNextMove, runRivals } from '../../src/game/ai';
import { previewCommand, runCommand } from '../../src/game/commands';
import {
  LANDMARKS, landmarkCost, landmarkIn, landmarkPoints, landmarkSites, landmarkStake, landmarkWorth, landmarksOf, nextLandmark, raiseLandmark,
} from '../../src/game/landmarks';
import type { LandmarkId } from '../../src/game/landmarks';
import { agendaLean } from '../../src/game/rivalMind';
import { RULES, refreshActionPoints } from '../../src/game/rules';
import { SCENARIOS } from '../../src/game/scenarios';
import { createSession } from '../../src/game/session';
import type { GameCommand, GameSession } from '../../src/game/session';
import { calculateVictoryPoints, setZoneController } from '../../src/game/state';
import { undoProblem } from '../../src/game/undo';
import { MAJOR_POWERS, pointParts } from '../../src/game/victory';
import { ZONE_ACTION_NAMES, describeZoneAction, relevantZoneActions } from '../../src/game/zoneActions';
import type { FactionId, GameState } from '../../src/types/game';

vi.setConfig({ testTimeout: 180_000 });
const storage = new FakeStorage();
vi.stubGlobal('localStorage', storage);
vi.stubGlobal('window', { localStorage: storage });
const { autosave, loadAutosave } = await import('../../src/features/save/saveStore');

beforeEach(() => storage.data.clear());

const { fromTurn, dearer, most, points } = RULES.landmarks;
const FIRST = RULES.zoneActionCosts.landmark.eo;

/** A match on this turn, with a full chest. */
const at = (turn: number = fromTurn, me: FactionId = 'usa', seed = 7): GameSession => {
  const session = createSession(me, seed);
  session.game.turn = turn;
  session.game.factions[me].resources.economicOutput = RULES.economyCap;
  refreshActionPoints(session.game);
  return session;
};
const homesOf = (game: GameState, f: FactionId = game.playerFaction): string[] => Object.keys(game.zones).filter(id => game.zones[id].controller === f);
const build = (zoneId: string): GameCommand => ({ type: 'zone_action', actionId: 'landmark', zoneId });
const give = (session: GameSession, command: GameCommand): GameSession => {
  const result = runCommand(session, command);
  expect(result.reason).toBeUndefined();
  return result.session;
};
const refusal = (session: GameSession, zoneId: string): string => {
  const preview = previewCommand(session, build(zoneId));
  expect(preview.ok).toBe(false);
  expect(runCommand(session, build(zoneId)).ok).toBe(false);
  return preview.reason!;
};
const nextTurn = ({ game }: GameSession): void => {
  game.turn++;
  refreshActionPoints(game);
  game.factions[game.playerFaction].resources.economicOutput = RULES.economyCap;
};

describe('the eight kinds', () => {
  it('have the ids that pictures are drawn for, a name and a line of at most nine words', () => {
    const ids: LandmarkId[] = ['opera', 'sauna', 'museum', 'lighthouse', 'arch', 'airport', 'statue', 'clock'];
    expect(LANDMARKS.map(l => l.id)).toEqual(ids);
    expect(new Set(LANDMARKS.map(l => l.name)).size).toBe(8);
    LANDMARKS.forEach(l => expect(l.line.split(' ').length, l.line).toBeLessThanOrEqual(9));
  });

  it('come once each before any comes twice, whoever builds, and the next one is settled until then', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const { game } = createSession('usa', seed);
      const zones = Object.keys(game.zones);
      for (let i = 0; i < 16; i++) {
        const by = MAJOR_POWERS[(i * 3 + seed) % 4];
        const promised = nextLandmark(game, by);
        expect(nextLandmark(structuredClone(game), by)).toEqual(promised);
        expect(raiseLandmark(game, by, zones[i])).toEqual(promised);
        if (i === 7 || i === 15) LANDMARKS.forEach(l => expect(landmarksOf(game).filter(x => x.id === l.id)).toHaveLength((i + 1) / 8));
      }
    }
  });

  it('differ from power to power and from match to match', () => {
    const { game } = createSession('usa', 3);
    expect(new Set(MAJOR_POWERS.map(f => nextLandmark(game, f).id)).size).toBe(4);
    expect(new Set([1, 2, 3, 4, 5, 6, 7, 8].map(seed => nextLandmark(createSession('usa', seed).game, 'usa').id)).size).toBeGreaterThan(4);
  });
});

describe('the price', () => {
  it('rises with each one built, not held, and stays within reach of a full treasury', () => {
    const { game } = at();
    const zones = Object.keys(game.zones);
    const prices: number[] = [];
    for (let i = 0; i < 10; i++) {
      prices.push(landmarkCost(game, 'usa').eo!);
      raiseLandmark(game, 'usa', zones[i]);
      setZoneController(game, zones[i], 'eu');
    }
    expect(prices.slice(0, 3)).toEqual([FIRST, FIRST + dearer, FIRST + 2 * dearer]);
    expect(Math.max(...prices)).toBe(most);
    expect(most).toBeLessThan(RULES.economyCap);
    // Whoever holds them all has built none.
    expect(landmarkCost(game, 'eu')).toEqual({ ap: 1, eo: FIRST });
  });

  it('is what the order takes', () => {
    const before = at();
    const [zoneId] = landmarkSites(before.game, 'usa');
    const { game } = give(before, build(zoneId));
    expect(game.factions.usa.resources.economicOutput).toBe(RULES.economyCap - FIRST);
    expect(game.actionPoints?.usa).toBe(RULES.actionPoints - 1);
  });
});

describe('the order', () => {
  it('stands on the card of an own zone from turn 4 on, and not a word earlier', () => {
    expect(ZONE_ACTION_NAMES.landmark).toBe('Build landmark');
    const early = at(fromTurn - 1);
    const now = at();
    homesOf(now.game).forEach(id => {
      expect(relevantZoneActions(early.game, 'usa', id)).not.toContain('landmark');
      expect(relevantZoneActions(now.game, 'usa', id)).toContain('landmark');
    });
    Object.keys(now.game.zones).filter(id => now.game.zones[id].controller !== 'usa')
      .forEach(id => expect(relevantZoneActions(now.game, 'usa', id)).not.toContain('landmark'));
    const [zoneId] = landmarkSites(now.game, 'usa');
    expect(relevantZoneActions(give(now, build(zoneId)).game, 'usa', zoneId)).not.toContain('landmark');
  });

  it('says what it brings and that this goes with the zone, in one short line', () => {
    const { game } = at();
    const line = describeZoneAction(game, 'usa', 'landmark', homesOf(game)[0]);
    expect(line).toContain(nextLandmark(game, 'usa').name);
    expect(line).toContain(`+${points} points for whoever holds this zone`);
    expect(line.split(' ').length).toBeLessThanOrEqual(20);
  });

  it('puts up what was promised, and says so', () => {
    const before = at();
    const [zoneId] = landmarkSites(before.game, 'usa');
    const promised = nextLandmark(before.game, 'usa');
    const { session, events } = runCommand(before, build(zoneId));
    expect(landmarksOf(session.game)).toEqual([{ id: promised.id, zoneId, by: 'usa', turn: fromTurn }]);
    expect(landmarkIn(session.game, zoneId)?.id).toBe(promised.id);
    const [evt] = events.filter(e => e.kind === 'zone_action');
    expect(evt).toMatchObject({ actor: 'usa', zoneId, data: { actionId: 'landmark', landmark: promised.id } });
    expect(evt.title).toContain(promised.name);
    expect(evt.text).toContain(promised.line);
  });

  it('is refused with a plain reason', () => {
    expect(refusal(at(fromTurn - 1), homesOf(at().game)[0])).toMatch(/^Too early\. .*turn 4/);
    const session = at();
    const foreign = Object.keys(session.game.zones).find(id => session.game.zones[id].controller === 'russia')!;
    expect(refusal(session, foreign)).toMatch(/own zones/);
    const [first, second] = landmarkSites(session.game, 'usa');
    const built = give(session, build(first));
    expect(refusal(built, first)).toMatch(/stands here already/);
    expect(refusal(built, second)).toMatch(/^One a turn/);
    expect(landmarkSites(built.game, 'usa')).toEqual([]);
    nextTurn(built);
    expect(refusal(built, first)).toMatch(/stands here already/);
    expect(landmarkSites(built.game, 'usa')).toContain(second);
    built.game.factions.usa.resources.economicOutput = FIRST;
    expect(refusal(built, second)).toBe(`Needs ${FIRST + dearer} economy, you have ${FIRST}.`);
  });

  it('is offered for every site that landmarkSites names, and for no other', () => {
    MAJOR_POWERS.forEach(me => {
      const session = at(fromTurn, me);
      const legal = Object.keys(session.game.zones).filter(id => previewCommand(session, build(id)).ok).sort();
      // China begins without ground of its own, and nobody builds an opera house on nothing.
      expect(legal).toEqual(homesOf(session.game).sort());
      expect([...landmarkSites(session.game, me)].sort()).toEqual(legal);
    });
  });

  it('can be taken back', () => {
    const before = at();
    const command = build(landmarkSites(before.game, 'usa')[0]);
    const { session, events } = runCommand(before, command);
    expect(undoProblem(before, session, command, events)).toBeNull();
    expect(before.game.landmarks).toBeUndefined();
  });
});

describe('the points', () => {
  it('stand in the table of the powers at once, and are counted by the rules when the turn ends', () => {
    const session = at();
    const before = powerTable(session.game).find(row => row.faction === 'usa')!;
    const after = give(session, build(homesOf(session.game)[0])).game;
    const row = powerTable(after).find(r => r.faction === 'usa')!;
    expect(row.points - before.points).toBe(points);
    expect(row.trend).toBe(before.trend);
    expect(after.factions.usa.victoryPoints).toBe(session.game.factions.usa.victoryPoints);
    after.turn++;
    expect(powerTable(after).find(r => r.faction === 'usa')!.points).toBe(before.points);
  });

  const agree = (game: GameState): void => MAJOR_POWERS.forEach(f =>
    expect(Math.round(Object.values(pointParts(game, f)).reduce((a, b) => a + b, 0))).toBe(calculateVictoryPoints(game, f)));

  it('go to the builder, and to whoever holds the zone afterwards', () => {
    const before = at();
    const [zoneId] = landmarkSites(before.game, 'usa');
    const { game } = give(before, build(zoneId));
    expect(landmarkWorth(game, zoneId)).toBe(points);
    expect(landmarkStake(game, zoneId)).toBe(points);
    expect(landmarkStake(before.game, zoneId)).toBe(0);
    expect(calculateVictoryPoints(game, 'usa') - calculateVictoryPoints(before.game, 'usa')).toBe(points);
    expect(pointParts(game, 'usa').landmarks).toBe(points);
    agree(game);

    setZoneController(game, zoneId, 'russia');
    expect([landmarkPoints(game, 'usa'), landmarkPoints(game, 'russia')]).toEqual([0, points]);
    expect(pointParts(game, 'russia').landmarks).toBe(points);
    agree(game);

    // A walkout leaves the building to the seals, and they do not compete.
    setZoneController(game, zoneId, null);
    expect(MAJOR_POWERS.map(f => landmarkPoints(game, f))).toEqual([0, 0, 0, 0]);
    agree(game);
  });

  it('add up in whole matches', () => {
    playMatch('china', 12, 'competent', { onTurn: ({ game }) => agree(game) });
  });
});

describe('rivals', () => {
  it('build by the same rules in ordinary matches, in their own zones and one a turn', () => {
    const built = [1, 2, 3].flatMap(seed => {
      const { session, events } = playMatch('usa', seed, 'passive');
      const orders = events.filter(e => e.kind === 'zone_action' && e.data.actionId === 'landmark');
      expect(landmarksOf(session.game)).toHaveLength(orders.length);
      expect(new Set(landmarksOf(session.game).map(l => l.zoneId)).size).toBe(orders.length);
      expect(new Set(orders.map(e => `${e.actor}:${e.turn}`)).size).toBe(orders.length);
      return landmarksOf(session.game);
    });
    expect(built.length).toBeGreaterThan(5);
    expect(new Set(built.map(l => l.by)).size).toBeGreaterThan(1);
    built.forEach(l => {
      expect(l.turn).toBeGreaterThanOrEqual(fromTurn);
      expect(MAJOR_POWERS).toContain(l.by);
      expect(l.by).not.toBe('usa');
    });
  });

  it('keep their hands off without money to spare', () => {
    const { game } = at(8);
    MAJOR_POWERS.forEach(f => { game.factions[f].resources.economicOutput = FIRST; });
    game.rivalMinds = undefined;
    for (let i = 0; i < 30; i++) expect(planNextMove(game, 'china').intent?.move ?? '').not.toMatch(/^landmark/);
  });

  it('say in plain words that they are about to, and then do it', () => {
    let shown = 0;
    for (let seed = 1; seed <= 60 && shown < 3; seed++) {
      const { game } = at(8, 'usa', seed);
      game.factions.russia.resources.economicOutput = RULES.economyCap;
      game.factions.russia.resources.influencePoints = 0;
      game.rivalMinds!.russia!.hiddenAgenda.id = 'monument';
      const plan = planNextMove(game, 'russia');
      const { intent } = plan;
      if (!intent?.move?.startsWith('landmark|')) continue;
      shown++;
      const next = nextLandmark(game, 'russia');
      expect(intent).toMatchObject({ kind: 'invest', text: `Russia is about to build the ${next.name} in ${game.zones[intent.zoneId!].name}.` });
      Object.assign(game.rivalMinds!.russia!, plan);
      game.actionPoints = { eu: 0, china: 0 };
      runRivals(game);
      expect(landmarkIn(game, intent.zoneId!)).toMatchObject({ by: 'russia', id: next.id });
    }
    expect(shown).toBeGreaterThan(0);
  });

  it('like them most when they secretly want a monument, and envy those of others', () => {
    const { game } = at(8, 'eu');
    const mind = game.rivalMinds!.usa!;
    const lean = (id: string, idea: Parameters<typeof agendaLean>[2]): number => {
      mind.hiddenAgenda = { ...mind.hiddenAgenda, id };
      return agendaLean(game, 'usa', idea);
    };
    const order = { key: 'landmark', kind: 'invest', zoneId: homesOf(game, 'usa')[0] } as const;
    expect(lean('monument', order)).toBeGreaterThan(1.5 * lean('pole', order));
    const zoneId = homesOf(game, 'russia')[0];
    const campaign = { key: 'campaign', kind: 'campaign', zoneId } as const;
    const plain = lean('arsenal', campaign);
    raiseLandmark(game, 'russia', zoneId);
    expect(lean('arsenal', campaign)).toBeGreaterThan(plain);
  });
});

describe('saves, replays and short matches', () => {
  it('keeps them in a save, and reads one from before there were any', () => {
    const before = at();
    const [zoneId] = landmarkSites(before.game, 'usa');
    const built = give(before, build(zoneId));
    autosave(built);
    const loaded = loadAutosave() as { session?: GameSession };
    expect(loaded.session?.game.landmarks).toEqual(built.game.landmarks);

    const old = at(9);
    delete old.game.landmarks;
    autosave(old);
    const { session } = loadAutosave() as { session?: GameSession };
    expect(landmarksOf(session!.game)).toEqual([]);
    expect(MAJOR_POWERS.map(f => landmarkPoints(session!.game, f))).toEqual([0, 0, 0, 0]);
    const run = playMatch('usa', 7, 'competent', { from: session });
    expect(run.problems).toEqual([]);
    expect(run.session.game.outcome).toBeTruthy();
  });

  it('plays the same match from the same seed', () => {
    const [a, b] = [1, 2].map(() => playMatch('eu', 21, 'competent'));
    expect(landmarksOf(a.session.game).length).toBeGreaterThan(0);
    expect(a.session).toEqual(b.session);
  });

  it('can be built in every scenario', () => {
    SCENARIOS.forEach(({ id, faction }) => {
      const { game } = createSession(faction, 5, { scenario: id });
      expect(game.landmarks).toBeUndefined();
      game.factions[game.playerFaction].resources.economicOutput = RULES.economyCap;
      expect(game.turn).toBeGreaterThanOrEqual(fromTurn);
      expect(landmarkSites(game, game.playerFaction).sort()).toEqual(homesOf(game).sort());
    });
  });
});
