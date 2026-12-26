// REQ-004 (ISS-326): a whole log against the map. Twelve simulated matches, three for each power. Each starts from the zone
// owners, units and treaties of turn 1, applies nothing but the events of the log, and is compared with the match after every turn.
// The log keeps its last 500 entries on purpose, so it is read at every turn and the new entries are put together. It is read
// whole, not through knownLog, which hides from the player what a rival did out of sight.
import { beforeAll, describe, expect, it } from 'vitest';
import type { GameSession } from '../../src/game/session';
import { createSession } from '../../src/game/session';
import { runCommand } from '../../src/game/commands';
import { signTreaty } from '../../src/game/treaties';
import type { GameEvt } from '../../src/game/events';
import { landmarksOf } from '../../src/game/landmarks';
import type { FactionId, GameState } from '../../src/types/game';
import { playMatch } from '../engine/bots';
import type { BotName } from '../engine/bots';

const POWERS: FactionId[] = ['usa', 'russia', 'china', 'eu'];
const BOTS: BotName[] = ['competent', 'peacemaker', 'claimer'];
const MATCHES = POWERS.flatMap((faction, p) => BOTS.map((bot, b) => ({ faction, bot, seed: 4100 + p * 10 + b })));

interface World {
  owners: Map<string, FactionId | null>;
  units: Set<string>;
  /** "a+b" to the names of the treaties between them. */
  treaties: Map<string, Set<string>>;
  /** Zone to the landmark in it. */
  landmarks: Map<string, string>;
}

const pair = (a: string, b: string): string => [a, b].sort().join('+');

const worldOf = (game: GameState): World => ({
  owners: new Map(Object.values(game.zones).map(z => [z.id, z.controller])),
  units: new Set(game.militaryUnits.filter(u => u.status !== 'destroyed').map(u => u.id)),
  treaties: new Map(game.relations.map(r => [pair(...r.factions), new Set(r.treaties)])),
  landmarks: new Map(landmarksOf(game).map(l => [l.zoneId, l.id])),
});

/** Changes the world by what one event says, and by nothing else. */
const apply = (world: World, evt: GameEvt): void => {
  const between = evt.actor !== 'world' && evt.target ? world.treaties.get(pair(evt.actor, evt.target)) : undefined;
  if ((evt.kind === 'claim' || evt.kind === 'capture') && evt.zoneId) world.owners.set(evt.zoneId, evt.actor as FactionId);
  if (evt.kind === 'build') world.units.add(evt.data.unitId);
  if (evt.kind === 'zone_action' && evt.data.landmark && evt.zoneId) world.landmarks.set(evt.zoneId, evt.data.landmark);
  if (evt.kind === 'battle') evt.data.losses.filter(l => l.destroyed).forEach(l => world.units.delete(l.unitId));
  // An act of war ends every paper between the two.
  if (evt.kind === 'battle' || evt.kind === 'nuclear' || (evt.kind === 'zone_action' && evt.data.actionId === 'blockade')) between?.clear();
  if (evt.kind === 'policy' && evt.data.actionId === 'propose_treaty' && evt.data.accepted) {
    const name = /sign the (.+)$/.exec(evt.title)?.[1];
    if (name) between?.add(name);
  }
  if (evt.kind === 'deal' && evt.data.status === 'expired') between?.delete(evt.data.dealName);
  // A rival's move against the goal says what it took: a paper, or a zone that belongs to nobody from then on.
  if (evt.kind === 'world' && evt.data.eventId === 'counter_settled') {
    const paper = /[Yy]our (.+) with .+ ends, and/.exec(evt.text)?.[1];
    if (paper) between?.delete(paper);
    if (evt.zoneId && / leaves you, and/.test(evt.text)) world.owners.set(evt.zoneId, null);
  }
};

interface Mismatch {
  match: string;
  turn: number;
  what: string;
}

const found: Record<'zones' | 'built' | 'lost' | 'signed' | 'ended' | 'landmarks', Mismatch[]> = { zones: [], built: [], lost: [], signed: [], ended: [], landmarks: [] };
let turnsCompared = 0;
/** How often the log had something to say, so that a comparison of nothing with nothing cannot pass. */
const carried = { zones: 0, built: 0, lost: 0, signed: 0, ended: 0, landmarks: 0 };
/** Zones where the history of the match (its charts and replay) disagrees with the match itself. */
const historyWrong: Mismatch[] = [];

const compare = (match: string, turn: number, log: World, game: GameState): void => {
  const real = worldOf(game);
  turnsCompared++;
  const note = (kind: keyof typeof found, what: string) => found[kind].push({ match, turn, what });
  real.owners.forEach((owner, zone) => {
    if (log.owners.get(zone) !== owner) note('zones', `${zone}: the log says ${log.owners.get(zone)}, the map ${owner}`);
  });
  real.units.forEach(id => { if (!log.units.has(id)) note('built', `${id} is on the map and in no event`); });
  log.units.forEach(id => { if (!real.units.has(id)) note('lost', `${id} is gone and no event says so`); });
  real.treaties.forEach((names, key) => {
    const said = log.treaties.get(key)!;
    names.forEach(n => { if (!said.has(n)) note('signed', `${key}: ${n} is in force and no event signed it`); });
    said.forEach(n => { if (!names.has(n)) note('ended', `${key}: ${n} has ended and no event says so`); });
  });
  if (JSON.stringify([...log.landmarks].sort()) !== JSON.stringify([...real.landmarks].sort()))
    note('landmarks', `the log says ${[...log.landmarks].join(' ')}, the map ${[...real.landmarks].join(' ')}`);
  // Every mistake is told once: from here on the two agree again.
  log.owners = real.owners;
  log.units = real.units;
  log.treaties = real.treaties;
  log.landmarks = real.landmarks;
};

const play = (faction: FactionId, seed: number, bot: BotName): void => {
  const match = `${faction}, ${bot}, seed ${seed}`;
  const start = createSession(faction, seed);
  const log = worldOf(start.game);
  const read = new Set<string>();
  const readLog = (session: GameSession): void => {
    for (const evt of session.game.log ?? []) {
      if (read.has(evt.id)) continue;
      read.add(evt.id);
      apply(log, evt);
      if (evt.kind === 'claim' || evt.kind === 'capture') carried.zones++;
      if (evt.kind === 'build') carried.built++;
      if (evt.kind === 'zone_action' && evt.data.landmark) carried.landmarks++;
      if (evt.kind === 'battle') carried.lost += evt.data.losses.filter(l => l.destroyed).length;
      if (evt.kind === 'policy' && evt.data.actionId === 'propose_treaty' && evt.data.accepted) carried.signed++;
      if (evt.kind === 'deal' && evt.data.status === 'expired') carried.ended++;
    }
  };
  const look = (session: GameSession): void => {
    readLog(session);
    compare(match, session.game.turn, log, session.game);
  };
  const owners = new Map<number, GameState['zones']>();
  const run = playMatch(faction, seed, bot, {
    from: start,
    onTurn: session => {
      look(session);
      owners.set(session.game.turn - 1, structuredClone(session.game.zones));
    },
  });
  look(run.session);
  for (const record of run.session.game.turnHistory ?? []) {
    const zones = owners.get(record.turn);
    Object.values(zones ?? {}).forEach(z => {
      if (record.owners[z.id] !== z.controller)
        historyWrong.push({ match, turn: record.turn, what: `${z.id}: the history says ${record.owners[z.id]}, the map ${z.controller}` });
    });
  }
};

const lines = (list: Mismatch[]): string[] => list.map(m => `${m.match}, turn ${m.turn}: ${m.what}`);

describe('REQ-004: the log against the map, 12 matches', () => {
  beforeAll(() => {
    MATCHES.forEach(m => play(m.faction, m.seed, m.bot));
  }, 180_000);

  it('compared whole matches in which all of it happened', () => {
    expect(turnsCompared).toBeGreaterThan(MATCHES.length * 6);
    Object.values(carried).forEach(n => expect(n).toBeGreaterThan(0));
  });
  it('says who holds every zone after every turn', () => expect(lines(found.zones)).toEqual([]));
  it('keeps the same owners in the history of the match', () => expect(lines(historyWrong)).toEqual([]));
  it('says every unit that was built', () => expect(lines(found.built)).toEqual([]));
  it('says every unit that was lost', () => expect(lines(found.lost)).toEqual([]));
  it('says every landmark, where it stands and which one it is', () => expect(lines(found.landmarks)).toEqual([]));
  it('says every treaty that was signed', () => expect(lines(found.signed)).toEqual([]));
  it('says every treaty that ended', () => expect(lines(found.ended)).toEqual([]));
});

// The two events that were missing until round 9. Each case is built by hand, so that it does not depend on what a match happens to do.
describe('REQ-004: two changes of the map that once had no event', () => {
  const replayed = (before: GameState, events: GameEvt[]): World => {
    const log = worldOf(before);
    events.forEach(evt => apply(log, evt));
    return log;
  };

  it('says that an offer signed a treaty', () => {
    const session = createSession('eu', 4130);
    session.game.opportunities = [{
      id: 'proof', templateId: 'proof', title: 'A paper', text: 'Sign here.', expiresTurn: session.game.turn,
      options: [{ id: 'yes', label: 'Sign', detail: '', cost: { ap: 1 }, effects: [{ kind: 'treaty', with: 'usa', name: 'Separate Peace' }] }],
    }];
    const taken = runCommand(session, { type: 'take_opportunity', opportunityId: 'proof', optionId: 'yes' });
    expect(taken.ok).toBe(true);
    expect([...replayed(session.game, taken.events).treaties.get(pair('eu', 'usa'))!]).toContain('Separate Peace');
  });

  it('says that a treaty between two others has ended', () => {
    const session = createSession('usa', 4100);
    signTreaty(session.game, 'denmark', 'eu', 'Proof Accord');
    session.game.treatyTerms!.find(t => t.name === 'Proof Accord')!.endsTurn = session.game.turn;
    // Neither can pay for a renewal.
    (['denmark', 'eu'] as const).forEach(f => { session.game.factions[f].resources.influencePoints = -500; });
    const before = structuredClone(session.game);
    const { session: { game }, events } = runCommand(session, { type: 'end_turn' });
    expect(game.relations.find(r => pair(...r.factions) === pair('denmark', 'eu'))!.treaties).not.toContain('Proof Accord');
    expect([...replayed(before, events).treaties.get(pair('denmark', 'eu'))!]).not.toContain('Proof Accord');
  });
});
