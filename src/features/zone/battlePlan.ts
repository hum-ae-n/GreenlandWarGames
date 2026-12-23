import { ZONES } from '../../data/zones';
import { UNIT_SPECS } from '../../game/military';
import type { BattleLoss, BattleReport } from '../../game/events';
import type { UnitType } from '../../game/military';
import { hash } from '../map/util';

/** Who stands where in a battle scene, and when each shot lands. Worked out from the report, so it tells what happened. */

export type Ground = 'water' | 'ice' | 'coast';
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

export const ENTER_MS = 720;
/** Room for the unexpected: nobody fires while it is told. */
export const SURPRISE_MS = 900;
const GAP_MS = 470;
const HOLD_MS = 400;
const AFTER_MS = 600;
const FLIGHT: Record<ShotKind, number> = { shell: 250, missile: 430, bomb: 340, torpedo: 470 };

/** Pairs each unit in the line-up with what it lost. */
export const lineUp = (battle: BattleReport, side: SideId): Fighter[] => {
  const types = side === 'attacker' ? battle.attackerUnits : battle.defenderUnits;
  const left = battle.losses.filter(l => l.owner === battle[side]);
  return types.map((type, i) => {
    const index = left.findIndex(l => l.unitType === type);
    return { key: `${side}${i}`, side, type, loss: index >= 0 ? left.splice(index, 1)[0] : undefined };
  });
};

export const groundOf = (zoneId: string): Ground => {
  const zone = ZONES[zoneId];
  if (!zone) return 'water';
  if (zone.type === 'territorial') return 'coast';
  return zone.iceMonths >= 9 ? 'ice' : 'water';
};

/** The garrison only shows when it had a part in the fight. */
export const hasFort = (battle: BattleReport): boolean =>
  (battle.operation === 'invasion' || battle.operation === 'strike')
  && ((battle.garrisonLoss ?? 0) > 0 || battle.defenderUnits.length === 0 || battle.captured);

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
      surpriseAt = clock + 120;
      clock += SURPRISE_MS + 100;
    }
    // A breath before the blow that decides it.
    if (i === order.length - 1) clock += 160;
    const at = clock;
    clock += GAP_MS;
    return { at, side };
  });

  const shots: Shot[] = [];
  const kindOf = (from: string, side: SideId): ShotKind => {
    const type = (side === 'attacker' ? attackers : defenders).find(f => f.key === from)?.type;
    if (type === 'missile_battery') return 'missile';
    if (type === 'submarine') return groundOf(battle.zoneId) === 'water' ? 'torpedo' : 'missile';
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
        const kind = kindOf(from, side);
        const at = round.at + i * 65 + hash(i + r * 9, s + 3) * 30;
        const stopped = hit.to === null && side === 'attacker' && kind !== 'shell' && kind !== 'torpedo'
          && (battle.success ? i % 3 === 2 : true);
        shots.push({ at, land: at + FLIGHT[kind], from, side, kind, stopped, ...hit });
      });
    });
  });
  shots.sort((a, b) => a.at - b.at);

  const ends = new Map<string, number>();
  shots.forEach(({ to, land }) => { if (to) ends.set(to, Math.max(ends.get(to) ?? 0, land)); });
  const close = Math.max(clock, ...shots.map(shot => shot.land)) + 80;
  const stamp = close + HOLD_MS;
  return {
    fort, volleys, shots, ends, close, stamp, end: stamp + AFTER_MS + (battle.surprise ? 0 : 200),
    surprise: battle.surprise
      ? { at: surpriseAt, kind: surpriseKind(battle.surprise.title), helps: battle.surprise.isPositive ? 'attacker' : 'defender' }
      : null,
  };
};
