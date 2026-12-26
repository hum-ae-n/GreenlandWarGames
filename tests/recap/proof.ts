// A second opinion on every award: what its sentence claims, worked out again from the match itself.
import { FACTIONS } from '../../src/data/factions';
import { ZONES } from '../../src/data/zones';
import type { EventKind, GameEvt } from '../../src/game/events';
import { LANDMARKS } from '../../src/game/landmarks';
import type { Award, MatchRecord } from '../../src/features/recap/record';
import type { FactionId, GameState } from '../../src/types/game';

type Proof = (a: Award, g: GameState, r: MatchRecord) => boolean;

const numbers = (text: string): number[] => (text.match(/\d+/g) ?? []).map(Number);
const zoneIn = (text: string): string =>
  Object.values(ZONES).filter(z => text.includes(z.name)).sort((a, b) => b.name.length - a.name.length)[0]?.id ?? '';

/** Events the sentence may count: all of them, or those from the turn it names. */
const covered = (a: Award, g: GameState): GameEvt[] => {
  const from = Number(/ from turn (\d+) on/.exec(a.text)?.[1] ?? 1);
  return (g.log ?? []).filter(e => e.turn >= from);
};
const events = <K extends EventKind>(a: Award, g: GameState, kind: K): GameEvt<K>[] =>
  covered(a, g).filter(e => e.kind === kind) as unknown as GameEvt<K>[];

/** The first number is the power's count, and nobody has more. */
const topCount = <K extends EventKind>(kind: K, who: (e: GameEvt<K>) => (FactionId | 'world' | null | undefined)[], ok: (e: GameEvt<K>) => boolean = () => true): Proof =>
  (a, g) => {
    const list = events(a, g, kind).filter(ok).flatMap(who);
    const count = (f: string): number => list.filter(x => x === f).length;
    return count(a.faction) === numbers(a.text)[0] && Object.keys(FACTIONS).every(f => count(f) <= count(a.faction));
  };

/** Owners by turn, straight from the state: the opening, the history, and the end. */
const history = (g: GameState): Record<string, FactionId | null>[] => {
  const rows = (g.turnHistory ?? []).map(t => t.owners);
  const end = Object.fromEntries(Object.values(g.zones).map(z => [z.id, z.controller]));
  const start = Object.fromEntries(Object.values(ZONES).map(z => [z.id, z.controller]));
  return [start, ...rows, ...(g.turnHistory?.length === g.outcome!.turn ? [] : [end])];
};
const held = (map: Record<string, FactionId | null>, f: FactionId): string[] => Object.keys(map).filter(id => map[id] === f).sort();
const lead = (points: Partial<Record<FactionId, number>>): FactionId | null => {
  const rows = (['usa', 'russia', 'china', 'eu'] as const).map(f => ({ f, p: points[f] ?? 0 })).sort((x, y) => y.p - x.p);
  return rows[0].p > rows[1].p ? rows[0].f : null;
};

export const PROOFS: Record<string, Proof> = {
  landlord: (a, g) => history(g).every(m => m[zoneIn(a.text)] === a.faction) && numbers(a.text).includes(g.outcome!.turn),
  revolving_door: (a, g) => {
    const maps = history(g);
    const id = zoneIn(a.text);
    const n = maps.filter((m, i) => i > 0 && maps[i - 1][id] && maps[i - 1][id] !== m[id]).length;
    return n === numbers(a.text)[0] && maps[maps.length - 1][id] === a.faction;
  },
  growth: (a, g) => {
    const maps = history(g);
    const [from, to] = [held(maps[0], a.faction).length, held(maps[maps.length - 1], a.faction).length];
    return to > from && a.text.includes(from === 0 ? 'no zones' : `${from} zone`) && a.text.includes(`finished with ${to}.`);
  },
  downsizing: (a, g) => {
    const maps = history(g);
    const [from, to] = [held(maps[0], a.faction).length, held(maps[maps.length - 1], a.faction).length];
    return to < from && a.text.includes(`from ${from} zone`) && a.text.includes(`to ${to === 0 ? 'none' : to}.`);
  },
  still_life: (a, g) => {
    const maps = history(g);
    return held(maps[0], a.faction).join() === held(maps[maps.length - 1], a.faction).join() && numbers(a.text)[0] === held(maps[0], a.faction).length;
  },
  boomerang: (a, g) => {
    const mine = history(g).map(m => m[zoneIn(a.text)] === a.faction);
    const away = Number(/back (\d+) turn/.exec(a.text)![1]);
    return mine.some((x, i) => x && mine[i + 1] === false && mine.slice(i + 1).indexOf(true) === away);
  },
  short_stay: (a, g) => {
    const mine = history(g).map(m => m[zoneIn(a.text)] === a.faction);
    const turn = Number(/turn (\d+)/.exec(a.text)![1]);
    return mine[turn] && !mine[turn - 1] && !mine[turn + 1];
  },
  estate: (a, g) => {
    const maps = history(g);
    const n = held(maps[maps.length - 1], a.faction).length;
    return n === numbers(a.text)[0] && Object.keys(FACTIONS).every(f => held(maps[maps.length - 1], f as FactionId).length <= n);
  },
  early_party: (a, g, r) => g.outcome!.winner !== a.faction && r.turns.slice(1).filter(t => lead(t.points) === a.faction).length === numbers(a.text)[0],
  so_close: (a, g) => g.outcome!.runnerUp === a.faction && g.outcome!.type === 'points' && g.outcome!.margin === numbers(a.text)[0],
  climber: (a, g, r) => {
    const [from, , turn, to] = numbers(a.text);
    const points = g.turnHistory!.find(t => t.turn === turn)!.points;
    const place = (['usa', 'russia', 'china', 'eu'] as const).filter(f => points[f] > points[a.faction]).length + 1;
    return place === from && r.table[to - 1].faction === a.faction && to < from;
  },
  headroom: (a, _g, r) => r.table[3].faction === a.faction && numbers(a.text)[2] === r.table[3].points,
  surveyor: topCount('claim', e => [e.actor]),
  persuader: (a, g) => events(a, g, 'capture').some(e => e.actor === a.faction && e.data.peaceful && a.text.includes(ZONES[e.zoneId!].name)),
  treaty_pen: topCount('policy', e => [e.actor, e.target], e => e.data.actionId === 'propose_treaty' && e.data.accepted),
  protester: topCount('policy', e => [e.actor], e => e.data.actionId === 'diplomatic_protest' && e.data.accepted),
  showman: topCount('policy', e => [e.actor], e => e.data.actionId === 'show_of_force' && e.data.accepted),
  sanctions: topCount('sanction', e => [e.actor], e => e.data.status === 'imposed'),
  volunteer: topCount('opportunity', e => [e.actor], e => e.data.status === 'taken'),
  driller: topCount('zone_action', e => [e.actor], e => e.data.actionId === 'extract'),
  traffic: topCount('zone_action', e => [e.actor], e => e.data.actionId === 'blockade'),
  expansionist: topCount('capture', e => [e.actor], e => !e.data.peaceful && e.data.previousOwner !== null),
  bad_host: topCount('battle', e => [e.data.defender], e => !e.data.success),
  harbour: topCount('build', e => [e.actor]),
  contests: topCount('flashpoint', e => [e.data.winner], e => e.data.status === 'settled'),
  scholar: topCount('research', e => [e.actor], e => e.data.status === 'completed'),
  inbox: topCount('crisis_resolved', e => [e.actor]),
  optimist: (a, g) => events(a, g, 'battle').some(e => e.data.attacker === a.faction && !e.data.success
    && a.text.includes(ZONES[e.data.zoneId].name) && a.text.includes(`turn ${e.turn} `) && a.text.includes(`${Math.round(e.data.odds)}%`)),
  long_shot: (a, g) => events(a, g, 'battle').some(e => e.data.attacker === a.faction && e.data.success && e.data.odds < 50
    && a.text.includes(ZONES[e.data.zoneId].name) && a.text.includes(`turn ${e.turn} `) && a.text.includes(`${Math.round(e.data.odds)}%`)),
  ribbon: (a, g) => events(a, g, 'project').some(e => e.actor === a.faction && e.data.status === 'finished' && a.text.includes(`turn ${e.turn}.`)),
  // The log drops small events of long ago, so these two ask the list of what stands.
  vanity: (a, g) => {
    const built = (f: string): number => (g.landmarks ?? []).filter(l => l.by === f).length;
    return built(a.faction) === numbers(a.text)[0] && Object.keys(FACTIONS).every(f => built(f) <= built(a.faction));
  },
  housewarming: (a, g) => (g.landmarks ?? []).some(l => l.by !== a.faction && g.zones[l.zoneId].controller === a.faction
    && a.text.includes(LANDMARKS.find(x => x.id === l.id)!.name) && a.text.includes(` that ${g.factions[l.by].shortName} built on turn ${l.turn}.`)),
  roadworks: (a, g) => {
    const [paid, stages, turn] = numbers(a.text);
    const mine = events(a, g, 'project').filter(e => e.actor === a.faction);
    return mine.some(e => e.turn === turn && e.data.paid === paid && e.data.stages === stages
      && !mine.some(x => x.data.projectId === e.data.projectId && x.turn > turn));
  },
  gambler: (a, g) => {
    const rolled = events(a, g, 'crisis_resolved').filter(e => e.data.rolled && e.actor === a.faction);
    return rolled.length === numbers(a.text)[0] && rolled.every(e => e.data.success === a.text.includes(' won every'));
  },
  steady_hand: (a, g) => {
    const n = events(a, g, 'nuclear').filter(e => e.actor === a.faction && e.data.to !== e.data.from && e.title.endsWith('agrees to step back')).length;
    return a.text.includes(n === 1 ? ' once' : ` ${n} times`);
  },
};
