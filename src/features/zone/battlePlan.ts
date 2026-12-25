import { ZONES } from '../../data/zones';
import { UNIT_SPECS } from '../../game/military';
import type { BattleLoss, BattleReport } from '../../game/events';
import type { OperationStance, OperationType, UnitType } from '../../game/military';
import type { Season } from '../../types/game';
import { clamp, easeIn, easeInOut, easeOut, hash, lerp, span } from '../map/util';

/** Who stands where in a battle scene, and when each shot lands. Worked out from the report, so it tells what happened. */

/** What lies behind the water in front: more sea, land, or a field of pack ice. */
export type Ground = 'water' | 'pack' | 'coast';

export interface Terrain {
  ground: Ground;
  /** How much ice drifts in the water, 0 to 1. */
  ice: number;
  /** Summer is daylight and thaw, winter is polar night. */
  season: Season;
}

/** The state of the Arctic when the battle was fought. */
export interface Climate {
  season: Season;
  /** Sea ice of the match, 0 to 100. */
  iceExtent: number;
}
export type SideId = 'attacker' | 'defender';

export interface Fighter {
  key: string;
  side: SideId;
  type: UnitType;
  loss?: BattleLoss;
}

/** What flies: it decides the path a shot takes and how it lands. */
export type ShotKind = 'shell' | 'missile' | 'bomb' | 'torpedo';

export interface Shot {
  /** Milliseconds from the start of the scene. */
  at: number;
  land: number;
  from: string;
  /** Unit hit, or the fort. Null for a miss. */
  to: string | null;
  side: SideId;
  kind: ShotKind;
  /** The last and heaviest hit on its target. */
  big: boolean;
  /** Points this hit takes off. The hits on one unit add up to its loss. */
  amount: number;
  /** Shot down on its way. */
  stopped: boolean;
}

export interface Volley {
  at: number;
  side: SideId;
}

export type SurpriseKind = 'critical' | 'friendly' | 'ambush' | 'storm' | 'heroic' | 'reinforced' | 'failure';

export interface BattlePlan {
  fort: boolean;
  volleys: Volley[];
  shots: Shot[];
  /** When the last hit on each target lands. */
  ends: Map<string, number>;
  surprise: { at: number; kind: SurpriseKind; helps: SideId } | null;
  /** When the shooting is over, the result lands, and the scene ends. */
  close: number;
  stamp: number;
  end: number;
}

export const FORT = 'fort';

/** The establishing shot and the approach. */
export const ENTER_MS = 900;
/** Room for the unexpected: nobody fires while it is told. */
export const SURPRISE_MS = 900;
/** The picture stops for a blink when a heavy blow lands, longest for the last one, and never for more than this in all. */
export const FREEZE = { blow: 55, last: 170, most: 340 } as const;
const GAP_MS = 430;
/** The breath between the last blow and the result. */
const HOLD_MS = 240;
/** The beaten side turns away and the flag changes. After that the picture only idles. */
const AFTER_MS = 900;
const FLIGHT: Record<ShotKind, number> = { shell: 230, missile: 430, bomb: 340, torpedo: 470 };

/** Pairs each unit in the line-up with what it lost. */
export const lineUp = (battle: BattleReport, side: SideId): Fighter[] => {
  const types = side === 'attacker' ? battle.attackerUnits : battle.defenderUnits;
  const left = battle.losses.filter(l => l.owner === battle[side]);
  return types.map((type, i) => {
    const index = left.findIndex(l => l.unitType === type);
    return { key: `${side}${i}`, side, type, loss: index >= 0 ? left.splice(index, 1)[0] : undefined };
  });
};

/** Which rows of a side's list to show in the room there is: the worst first, and the rest as a number. */
export const shortenLosses = (units: Fighter[], garrison: boolean, rows: number): { shown: Fighter[]; more: number } => {
  const weight = (u: Fighter): number => (u.loss?.destroyed ? 2 : u.loss ? 1 : 0);
  const ranked = [...units].sort((a, b) => weight(b) - weight(a));
  if (units.length + (garrison ? 1 : 0) <= rows) return { shown: ranked, more: 0 };
  // The garrison keeps its row, and "+3 more" needs one.
  const shown = ranked.slice(0, Math.max(0, rows - 1 - (garrison ? 1 : 0)));
  return { shown, more: units.length - shown.length };
};

/** The real zone in the real season. A sea zone freezes over when its own ice, the match's ice and the winter add up. */
export const terrainOf = (zoneId: string, { season, iceExtent }: Climate): Terrain => {
  const zone = ZONES[zoneId];
  const ice = clamp(((zone?.iceMonths ?? 0) / 12) * (iceExtent / 75) + (season === 'winter' ? 0.2 : -0.12), 0, 1);
  return { ground: zone?.type === 'territorial' ? 'coast' : ice > 0.62 ? 'pack' : 'water', ice, season };
};

/** An invasion is always about the post with the flag. In a strike it only shows when it had a part in the fight. */
export const hasFort = (battle: BattleReport): boolean =>
  battle.operation === 'invasion'
  || (battle.operation === 'strike' && ((battle.garrisonLoss ?? 0) > 0 || battle.defenderUnits.length === 0));

export const isNaval = (type: UnitType): boolean => UNIT_SPECS[type].naval;

const SURPRISES: [RegExp, SurpriseKind][] = [
  [/critical/i, 'critical'], [/friendly/i, 'friendly'], [/ambush/i, 'ambush'], [/storm/i, 'storm'],
  [/heroic|stand/i, 'heroic'], [/reinforce/i, 'reinforced'],
];

const surpriseKind = (title: string): SurpriseKind => SURPRISES.find(([words]) => words.test(title))?.[1] ?? 'failure';

/** Hits on one unit: a scratch is one blow, a loss takes three. */
const blows = (f: Fighter): number => (!f.loss ? 0 : f.loss.destroyed ? 3 : f.loss.damage >= 18 ? 2 : 1);

/**
 * The course of the battle: volleys in turn, the last one from the side that wins. Every hit falls on a unit that
 * really lost strength, and the hits add up to what it lost. All other fire goes wide.
 */
export const planBattle = (battle: BattleReport, attackers: Fighter[], defenders: Fighter[]): BattlePlan => {
  const fort = hasFort(battle);
  const order: SideId[] = battle.success
    ? ['attacker', 'defender', 'attacker', 'defender', 'attacker']
    : ['attacker', 'defender', 'attacker', 'defender'];
  let clock = ENTER_MS + 80;
  let surpriseAt = 0;
  const volleys = order.map((side, i): Volley => {
    if (i === 2 && battle.surprise) {
      surpriseAt = clock + 80;
      clock += SURPRISE_MS + 60;
    }
    // A breath before the blow that decides it.
    if (i === order.length - 1) clock += 120;
    const at = clock;
    clock += GAP_MS;
    return { at, side };
  });

  const shots: Shot[] = [];
  const typeOf = (key: string | null): UnitType | undefined => [...attackers, ...defenders].find(f => f.key === key)?.type;
  const kindOf = (from: string, to: string | null, side: SideId): ShotKind => {
    const type = typeOf(from);
    const target = typeOf(to);
    if (type === 'missile_battery') return 'missile';
    // Torpedoes only run through water.
    if (type === 'submarine') return target && isNaval(target) ? 'torpedo' : 'missile';
    if (type === 'aircraft') return battle.operation === 'strike' && side === 'attacker' ? 'bomb' : 'missile';
    // A strike comes from far away.
    return battle.operation === 'strike' && side === 'attacker' ? 'missile' : 'shell';
  };

  (['attacker', 'defender'] as const).forEach((side, s) => {
    const own = side === 'attacker' ? attackers : defenders;
    const foes = side === 'attacker' ? defenders : attackers;
    const rounds = volleys.filter(v => v.side === side);
    const targets = foes.map(f => ({ key: f.key, hits: blows(f), total: f.loss?.destroyed ? 100 : f.loss?.damage ?? 0 }));
    if (side === 'attacker' && fort) {
      const lost = battle.garrisonLoss ?? 0;
      targets.push({ key: FORT, hits: battle.captured ? 3 : lost > 0 ? 2 : 0, total: lost });
    }
    // The last blow on a unit falls in the last round, so earlier ones build up to it. Spread out when many are hit.
    const falls = targets.map((t, i) => Array.from({ length: Math.min(t.hits, rounds.length) }, (_, h) =>
      rounds.length - 1 - h - (t.hits === 1 && i % 2 === 1 && rounds.length > 1 ? 1 : 0)));
    rounds.forEach((round, r) => {
      const hits = targets.flatMap((t, i) => {
        const count = falls[i].length;
        const nth = falls[i].indexOf(r);
        return nth < 0 ? [] : [{ to: t.key, big: nth === 0, amount: nth === 0 ? t.total - Math.floor(t.total / count) * (count - 1) : Math.floor(t.total / count) }];
      });
      const wide = Math.max(1, 4 - hits.length);
      const list = [...hits, ...Array.from({ length: wide }, () => ({ to: null, big: false, amount: 0 }))];
      // Units that are going down stop firing in the last round.
      const able = own.filter(f => !(f.loss?.destroyed && r === rounds.length - 1)).map(f => f.key);
      const guns = able.length > 0 ? able : side === 'defender' && fort ? [FORT] : own.map(f => f.key);
      if (guns.length === 0) return;
      if (side === 'defender' && fort && guns[0] !== FORT) guns.push(FORT);
      list.forEach((hit, i) => {
        const from = guns[(i + r) % guns.length];
        const kind = kindOf(from, hit.to, side);
        const at = round.at + Math.min(i * 65, 320) + hash(i + r * 9, s + 3) * 30;
        const stopped = hit.to === null && side === 'attacker' && kind !== 'shell' && kind !== 'torpedo' && i % 2 === 0;
        shots.push({ at, land: at + FLIGHT[kind], from, side, kind, stopped, ...hit });
      });
    });
  });
  shots.sort((a, b) => a.at - b.at);

  const ends = new Map<string, number>();
  shots.forEach(({ to, land }) => { if (to) ends.set(to, Math.max(ends.get(to) ?? 0, land)); });
  const close = Math.max(clock, ...shots.map(shot => shot.land)) + 60;
  const stamp = close + HOLD_MS;
  return {
    fort, volleys, shots, ends, close, stamp, end: stamp + AFTER_MS,
    surprise: battle.surprise
      ? { at: surpriseAt, kind: surpriseKind(battle.surprise.title), helps: battle.surprise.isPositive ? 'attacker' : 'defender' }
      : null,
  };
};

/* --- Staging: where everything stands, moves and ends up. No drawing here, so that tests can look at it. --- */

/** Units drawn on each side. The others are told as a number. */
export const MOST_SHOWN = 5;

/** What carries a unit: the air, open water, a hole broken in the ice, solid ground, or a landing craft on the water. */
export type Surface = 'air' | 'water' | 'hole' | 'land' | 'craft';

/** Size of the artwork in units of the stage at scale 1. `line` is the water line or the ground, counted from the top. */
export const ART: Record<UnitType, { w: number; h: number; line: number }> = {
  surface_fleet: { w: 100, h: 46, line: 39 },
  icebreaker_combat: { w: 96, h: 52, line: 43 },
  submarine: { w: 98, h: 34, line: 23 },
  aircraft: { w: 84, h: 34, line: 17 },
  ground_forces: { w: 80, h: 38, line: 37 },
  missile_battery: { w: 78, h: 48, line: 47 },
};

export interface SceneInput {
  w: number;
  h: number;
  terrain: Terrain;
  attackers: Fighter[];
  defenders: Fighter[];
  plan: BattlePlan;
  operation: OperationType;
  stance: OperationStance;
  success: boolean;
  captured: boolean;
}

export interface Pose {
  x: number;
  /** The water line, the ground under it, or the middle of an aircraft. */
  y: number;
  /** Scale of the artwork. */
  size: number;
  /** Facing left. */
  flip: boolean;
  surface: Surface;
  /** Lost: 0 to 1 on its way down. A wreck at 1 still shows. */
  down: number;
  /** A submarine comes up from below: 0 is under water. */
  risen: number;
}

export interface Scene {
  horizon: number;
  /** Where the water in front begins. Behind it lies the ground, if there is any. */
  shore: number;
  /** The rock a garrison stands on where there is only sea. */
  islet: { from: number } | null;
  fort: { x: number; y: number; size: number } | null;
  shown: Fighter[];
  hidden: Record<SideId, number>;
  poseAt(fighter: Fighter, ms: number): Pose;
  /** Whether a spot on the picture is water. */
  isWater(x: number, y: number): boolean;
}

type Lane = 'air' | 'land' | 'sea';

/** Places in a lane, for one unit up to five: depth (0 far, 1 near) and distance from the middle (0 near it, 1 at the edge). */
const PLACES: Record<Lane, [number, number][][]> = {
  sea: [
    [[0.5, 0.35]],
    [[0.12, 0.2], [0.88, 0.62]],
    [[0, 0.42], [0.45, 0], [1, 0.72]],
    [[0, 0.75], [0.1, 0.05], [0.62, 0.45], [1, 0.95]],
    [[0, 0.8], [0.05, 0.1], [0.5, 0.5], [0.72, 0], [1, 0.95]],
  ],
  land: [
    [[0.7, 0.35]],
    [[0.35, 0.7], [0.9, 0.1]],
    [[0.1, 0.4], [0.6, 0.95], [1, 0.05]],
    [[0, 0.1], [0.1, 0.8], [1, 0.45], [0.9, 1]],
    [[0, 0], [0.1, 0.55], [0.2, 1], [1, 0.25], [0.95, 0.8]],
  ],
  air: [
    [[0.6, 0.4]],
    [[0, 0.15], [1, 0.7]],
    [[0, 0.5], [0.55, 0], [1, 0.95]],
    [[0, 0.8], [0.1, 0.1], [0.9, 0.45], [1, 1]],
    [[0, 0.9], [0, 0.3], [0.5, 0], [0.9, 0.6], [1, 1]],
  ],
};

/** Those the battle was hard on come first, in the order of the report. */
const pickShown = (list: Fighter[]): Fighter[] => {
  const weight = (f: Fighter): number => (f.loss?.destroyed ? 2 : f.loss ? 1 : 0);
  const best = new Set([...list].sort((a, b) => weight(b) - weight(a)).slice(0, MOST_SHOWN));
  return list.filter(f => best.has(f));
};

export const stageScene = (s: SceneInput): Scene => {
  const { w, h, terrain, plan, operation } = s;
  const { ground } = terrain;
  const horizon = Math.round(h * 0.35);
  const shore = Math.round(h * 0.585);
  const raid = operation === 'strike';
  const chase = operation === 'intercept';
  const landing = operation === 'invasion';
  const attackers = pickShown(s.attackers);
  const defenders = pickShown(s.defenders);
  const shown = [...attackers, ...defenders];
  const base = Math.min(w / 415, h / 172);

  const needsGround = (f: Fighter): boolean => f.type === 'ground_forces' || f.type === 'missile_battery';
  const islet = ground === 'water' && (plan.fort || defenders.some(needsGround)) ? { from: w * 0.5 } : null;
  const fort = plan.fort
    ? { x: w * 0.87, y: lerp(horizon, shore, ground === 'water' ? 0.62 : 0.5), size: base * (defenders.length === 0 ? 1.12 : 0.88) }
    : null;

  const isWater = (x: number, y: number): boolean => {
    if (y <= horizon) return false;
    if (y >= shore) return true;
    return ground === 'water' && !(islet && x > islet.from);
  };

  const surfaceOf = (f: Fighter): Surface => {
    if (f.type === 'aircraft') return 'air';
    if (f.type === 'submarine' && ground === 'pack') return 'hole';
    if (isNaval(f.type)) return 'water';
    // Without ground under them, or on their way to a beach, they come by sea.
    if (ground === 'water' && f.side === 'attacker') return 'craft';
    return landing && ground === 'coast' && f.side === 'attacker' ? 'craft' : 'land';
  };
  const laneOf = (surface: Surface): Lane => (surface === 'air' ? 'air' : surface === 'land' || surface === 'hole' ? 'land' : 'sea');

  const halfOf = (f: Fighter, size: number): number => (ART[f.type].w * size) / 2 + 3;
  const keep = (f: Fighter, size: number, x: number): number => clamp(x, halfOf(f, size), w - halfOf(f, size));

  const spots = new Map<string, { x: number; y: number; size: number; surface: Surface }>();
  [attackers, defenders].forEach((list, side) => {
    const lanes = new Map<Lane, Fighter[]>();
    list.forEach(f => {
      const lane = laneOf(surfaceOf(f));
      lanes.set(lane, [...(lanes.get(lane) ?? []), f]);
    });
    // Few units may fill the picture, many have to share it.
    const crowd = list.length <= 1 ? 1.22 : list.length === 2 ? 1.1 : list.length === 3 ? 1 : 0.9;
    lanes.forEach((members, lane) => members.forEach((f, i) => {
      const [depth, away] = PLACES[lane][members.length - 1][i];
      const size = base * crowd * (lane === 'sea' ? lerp(0.86, 1.16, depth) : lane === 'land' ? lerp(0.72, 0.86, depth) : lerp(0.74, 0.92, depth));
      const y = lane === 'sea' ? lerp(shore + (h - shore) * 0.3, h * 0.94, depth)
        : lane === 'land' ? lerp(lerp(horizon, shore, 0.42), shore - 3, depth)
          : lerp(h * 0.24, h * 0.38, depth);
      const bold = side === 0 ? (s.stance === 'all_out' ? 0.03 : s.stance === 'cautious' ? -0.03 : 0) : 0;
      const range = side === 1 && fort && lane === 'land' ? [islet ? 0.17 : 0.1, 0.26] : side === 1 && islet && lane === 'land' ? [0.19, 0.38] : operation === 'blockade' && side === 0 ? [0.12, 0.3] : [0.12, 0.38];
      const off = lerp(range[0], range[1], away) - bold;
      spots.set(f.key, { x: keep(f, size, w * (side === 0 ? 0.5 - off : 0.5 + off)), y, size, surface: surfaceOf(f) });
    }));
  });

  const raids = plan.volleys.filter(v => v.side === 'attacker').map(v => v.at);
  const lostAt = (f: Fighter): number => (f.loss?.destroyed ? plan.ends.get(f.key) ?? plan.close : Infinity);
  const indexOf = (f: Fighter): number => (f.side === 'attacker' ? attackers : defenders).findIndex(o => o.key === f.key);

  /** Until the result lands both sides fight on alike. Only what the report says about single units shows before that. */
  const poseAt = (f: Fighter, ms: number): Pose => {
    const spot = spots.get(f.key)!;
    const mine = f.side === 'attacker';
    const won = mine === s.success;
    const gone = lostAt(f);
    const t = Math.min(ms, gone);
    let { x, y, size, surface } = spot;
    let flip = mine ? false : !chase;

    x -= mine || chase ? (1 - easeOut(span(t, 100, ENTER_MS))) * w * (chase && !mine ? 0.3 : 0.62) : 0;

    if (landing && mine) {
      raids.slice(0, 2).forEach(at => { x += easeOut(span(t, at + 40, at + 380)) * w * 0.03; });
      if (surface === 'craft' && ground === 'coast') {
        // Across the water, up the beach.
        const ashore = easeInOut(span(t, plan.volleys[0].at + 60, plan.volleys[2].at));
        y = lerp(y, lerp(horizon, shore, 0.86), ashore);
        size *= lerp(1, 0.82, ashore);
        x += ashore * w * 0.06;
        if (y < shore) surface = 'land';
      }
    }
    if (raid && mine && surface === 'air') {
      // Over the target and back, once for each volley.
      raids.forEach(at => {
        const u = span(t, at - 340, at + 480);
        if (u <= 0 || u >= 1) return;
        const reach = Math.sin(u * Math.PI);
        x += reach * (w * 0.72 - spot.x);
        y -= Math.sin(u * Math.PI * 2) * h * 0.035;
        flip = u > 0.56;
      });
    }
    if (chase) {
      const lead = easeInOut(span(t, ENTER_MS, plan.close));
      x += Math.sin(t / 420 + spot.y) * w * 0.008 + (mine ? lead * 0.04 * w : 0);
    }

    const after = easeInOut(span(t, plan.stamp + 40, plan.end));
    if (after > 0) {
      const order = indexOf(f);
      if (!won && !(raid && !mine)) {
        // The beaten turn away, but stay in the picture.
        const edge = halfOf(f, size * 0.8) + (order % 3) * w * 0.055;
        x = lerp(x, mine ? edge : w - edge, after);
        if (surface === 'water' || surface === 'craft') y = lerp(y, Math.max(shore + (h - shore) * 0.24, y - (y - shore) * 0.45), after);
        size *= lerp(1, 0.8, after);
        flip = mine;
      } else if (won && mine) {
        const gain = s.captured ? (surface === 'land' || surface === 'craft' ? 0.62 + (order % 2) * 0.1 - x / w : 0.12) : chase ? 0.1 : raid ? 0 : 0.03;
        x += after * w * gain;
        if (surface === 'craft' && s.captured && islet) {
          y = lerp(y, lerp(horizon, shore, 0.9), after);
          size *= lerp(1, 0.8, after);
          if (y < shore) surface = 'land';
        }
      } else if (won && !raid) x -= after * w * (chase ? -0.04 : 0.05);
    }

    const down = gone === Infinity ? 0 : span(ms, gone, gone + 760);
    if (down > 0 && surface === 'air') {
      // It comes down in the water, never on top of anyone.
      x += (mine ? 1 : -1) * easeOut(down) * w * 0.05;
      y = lerp(y, shore + (h - shore) * 0.16, easeIn(down));
      if (down > 0.9) surface = 'water';
    }
    // On the way in, and only then, a unit may be beyond the edge.
    if (t >= ENTER_MS) x = keep(f, size, x);
    return {
      x, y, size, flip, surface, down,
      risen: f.type === 'submarine' ? easeOut(span(ms, 260, ENTER_MS + 80)) : 1,
    };
  };

  return {
    horizon, shore, islet, fort, shown, poseAt, isWater,
    hidden: { attacker: s.attackers.length - attackers.length, defender: s.defenders.length - defenders.length },
  };
};
