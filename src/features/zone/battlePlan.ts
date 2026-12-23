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

export interface Shot {
  /** Milliseconds from the start of the scene. */
  at: number;
  land: number;
  from: string;
  /** Unit hit, or the fort. Null for a miss. */
  to: string | null;
  side: SideId;
  big: boolean;
}

export const FORT = 'fort';

/** The scene in milliseconds. */
export const CUES = { enter: 750, open: 1050, surprise: 1700, close: 3050, stamp: 3400, end: 4300 };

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

/** Hits fall in proportion to the real losses; the rest of the fire goes wide. */
export const planShots = (battle: BattleReport, attackers: Fighter[], defenders: Fighter[], fort: boolean): Shot[] => {
  const shots: Shot[] = [];
  const window = CUES.close - CUES.open;
  let n = 0;
  const fire = (side: SideId, to: string | null, share: number, big: boolean): void => {
    const own = side === 'attacker' ? attackers : defenders;
    // Units that are lost stop firing before the end.
    const able = own.filter(f => !(f.loss?.destroyed && share > 0.7)).map(f => f.key);
    const guns = able.length > 0 ? able : side === 'defender' && fort ? [FORT] : own.map(f => f.key);
    if (guns.length === 0) return;
    const from = guns[Math.floor(hash(n, 3) * guns.length)];
    const land = CUES.open + 300 + share * (window - 320);
    shots.push({ at: land - (big ? 420 : 300), land, from, to, side, big });
    n++;
  };
  const punish = (list: Fighter[], by: SideId): void =>
    list.forEach((f, i) => {
      if (!f.loss) return;
      const hits = f.loss.destroyed ? 4 : Math.max(1, Math.min(4, Math.round(f.loss.damage / 10)));
      for (let h = 0; h < hits; h++) {
        const share = Math.min(0.98, (h + 1) / hits - 0.12 + hash(i * 7 + h, by === 'attacker' ? 1 : 2) * 0.1);
        fire(by, f.key, Math.max(0.05, share), h === hits - 1);
      }
    });
  punish(defenders, 'attacker');
  punish(attackers, 'defender');
  if (fort) {
    const hits = Math.max(battle.captured ? 4 : 1, Math.min(5, battle.garrisonLoss ?? 1));
    for (let h = 0; h < hits; h++) fire('attacker', FORT, (h + 0.8) / hits, h === hits - 1);
  }
  (['attacker', 'defender'] as const).forEach((side, s) => {
    const missing = 9 - shots.filter(shot => shot.side === side).length;
    for (let i = 0; i < missing; i++) fire(side, null, (i + hash(i, s + 5)) / Math.max(1, missing), false);
  });
  return shots.sort((a, b) => a.at - b.at);
};

/** When the last hit on each unit lands. */
export const lastHits = (shots: Shot[]): Map<string, number> => {
  const at = new Map<string, number>();
  shots.forEach(({ to, land }) => { if (to) at.set(to, Math.max(at.get(to) ?? 0, land)); });
  return at;
};
