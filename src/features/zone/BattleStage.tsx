import { useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import type { BattleReport } from '../../game/events';
import { factionColor } from '../../ui/factionVisuals';
import { onPicturesLost, penOf, sizeCanvas, watchSize } from '../map/util';
import { useSettings } from '../settings/settingsStore';
import { FREEZE, MOST_SHOWN, SURPRISE_MS } from './battlePlan';
import type { BattlePlan, Fighter, Terrain } from './battlePlan';
import { playApproach, playFire, playHit, playTwist } from './battleSounds';
import { createStage } from './battleStageDraw';
import type { Painter, Room } from './battleStageDraw';
import './BattleStage.css';

export interface BattleStageProps {
  battle: BattleReport;
  attackers: Fighter[];
  defenders: Fighter[];
  plan: BattlePlan;
  terrain: Terrain;
  names: { attacker: string; defender: string };
  /** Short result from the player's side, e.g. "ZONE TAKEN". */
  stamp: string;
  tone: 'won' | 'lost' | 'watched';
  /** True shows the final picture at once. */
  done: boolean;
  /** Nothing moves: one complete picture. */
  still: boolean;
  onDone: () => void;
  /** The result has just landed. */
  onStamp: () => void;
  /** Called with a unit's key when the last hit on it lands. */
  onLanded: (key: string) => void;
}

type Cue = 'surprise' | 'calm' | 'stamp';

/** The picture after the scene keeps moving, but does not need every frame. */
const IDLE_FRAME_MS = 40;
/** Pixels of the scene are this many on screen. Finer on phones, where the same ships have half the room. */
const zoomFor = (width: number): number => (width < 560 ? 1.5 : 2);

/** The box of the stamp in pixels of the canvas. It is centred on its own middle and tilted by four degrees. */
const stampRoom = ({ offsetLeft, offsetTop, offsetWidth, offsetHeight }: HTMLElement, dpr: number): Room => {
  const height = offsetHeight + offsetWidth * Math.sin((4 * Math.PI) / 180);
  return { x: (offsetLeft - offsetWidth / 2) * dpr, y: (offsetTop - height / 2) * dpr, w: offsetWidth * dpr, h: height * dpr };
};

const seedOf = (zoneId: string): number => [...zoneId].reduce((sum, ch) => (sum * 31 + ch.charCodeAt(0)) % 997, 7);

/** One battle in five seconds: the place, the approach, the exchange, a held breath, and the result. */
export const BattleStage: React.FC<BattleStageProps> = ({
  battle, attackers, defenders, plan, terrain, names, stamp, tone, done, still, onDone, onStamp, onLanded,
}) => {
  const canvas = useRef<HTMLCanvasElement>(null);
  const { shake, flashes, speed } = useSettings();
  const [cues, setCues] = useState<Record<Cue, boolean>>({ surprise: false, calm: false, stamp: false });
  const callbacks = useRef({ onDone, onStamp, onLanded });
  useEffect(() => { callbacks.current = { onDone, onStamp, onLanded }; });
  /** Read by the loop, so that skipping does not start the scene over. */
  const skipped = useRef(done);
  skipped.current = done;
  /** The stamp before it lands, unseen, so that the numbers can stay out of its way from the start. */
  const room = useRef<HTMLDivElement>(null);
  /** Where the scene is. A change of settings or size goes on from here. */
  const clock = useRef(done ? plan.end : 0);

  useEffect(() => {
    const node = canvas.current;
    const ctx = node && penOf(node);
    if (!node || !ctx) return;
    let paint: Painter | null = null;
    let dpr = 1;
    let keep: Room | null = null;
    const draw = (): void => paint?.(ctx, clock.current, { shake, flashes, keep }, { x: 0, y: 0, w: node.width, h: node.height, dpr });
    const fit = (): void => {
      const { clientWidth, clientHeight } = node;
      if (clientWidth === 0 || clientHeight === 0) return;
      const zoom = zoomFor(clientWidth);
      dpr = Math.min(2, window.devicePixelRatio || 1);
      if (!sizeCanvas(node, clientWidth * dpr, clientHeight * dpr) && paint) return;
      keep = room.current && stampRoom(room.current, dpr);
      paint = createStage({
        w: Math.ceil(clientWidth / zoom), h: Math.ceil(clientHeight / zoom), terrain, seed: seedOf(battle.zoneId),
        attackers, defenders, plan, operation: battle.operation, stance: battle.stance ?? 'standard',
        success: battle.success, captured: battle.captured,
        colors: { attacker: factionColor(battle.attacker), defender: factionColor(battle.defender) },
      });
    };

    let last = 0;
    let drawn = 0;
    let frame = 0;
    let frozen = 0;
    let frozenInAll = 0;
    // What has been heard and told already.
    let fired = plan.shots.filter(shot => shot.at <= clock.current).length;
    const flying = new Set(plan.shots.filter(shot => shot.land > clock.current));
    const closing = plan.shots.filter(shot => shot.to).reduce((latest, shot) => Math.max(latest, shot.land), 0);
    const told = new Set<Cue>();
    let finished = false;
    const cue = (id: Cue, at: number): void => {
      if (clock.current < at || told.has(id)) return;
      told.add(id);
      setCues(current => ({ ...current, [id]: true }));
      if (id === 'surprise') playTwist();
      if (id === 'stamp') callbacks.current.onStamp();
    };

    const advance = (passed: number): void => {
      if (skipped.current && clock.current < plan.end) {
        clock.current = plan.end;
        flying.clear();
        fired = plan.shots.length;
        finished = true;
      }
      const wait = Math.min(frozen, passed);
      frozen -= wait;
      clock.current += passed - wait;
      if (finished) return;
      if (plan.surprise) {
        cue('surprise', plan.surprise.at);
        cue('calm', plan.surprise.at + SURPRISE_MS);
      }
      cue('stamp', plan.stamp);
      while (fired < plan.shots.length && plan.shots[fired].at <= clock.current) playFire(plan.shots[fired++]);
      flying.forEach(shot => {
        if (shot.land > clock.current) return;
        flying.delete(shot);
        playHit(shot);
        if (!shot.to || !shot.big) return;
        const hold = Math.min(shot.land === closing ? FREEZE.last : FREEZE.blow, FREEZE.most - frozenInAll);
        frozen += hold;
        frozenInAll += hold;
        callbacks.current.onLanded(shot.to);
      });
      if (clock.current >= plan.end) {
        finished = true;
        callbacks.current.onDone();
      }
    };

    const tick = (now: number): void => {
      frame = requestAnimationFrame(tick);
      const idle = clock.current >= plan.end;
      if (idle && now - drawn < IDLE_FRAME_MS) return;
      const passed = last ? Math.min(100, now - last) * (speed === 'fast' && !idle ? 1.7 : 1) : 0;
      last = now;
      drawn = now;
      advance(passed);
      draw();
    };

    fit();
    const unwatch = watchSize(node, () => {
      fit();
      draw();
    });
    const unlose = onPicturesLost([node], draw);
    if (still) {
      // Late enough for the smoke of the last blow to stand.
      clock.current = plan.end + 900;
      draw();
    } else {
      if (clock.current === 0) playApproach(battle.operation);
      if (skipped.current) finished = true;
      frame = requestAnimationFrame(tick);
    }
    return () => {
      cancelAnimationFrame(frame);
      unwatch();
      unlose();
    };
  }, [battle, attackers, defenders, plan, terrain, still, speed, shake, flashes]);

  const on = (id: Cue): boolean => done || cues[id];

  return (
    <div className={`bstage bstage-${tone}${done ? ' bstage-done' : ''}${on('stamp') ? ' bstage-told' : ''}`}>
      <canvas ref={canvas} className="bstage-canvas" aria-hidden="true" />
      <div className="bstage-names">
        {(['attacker', 'defender'] as const).map(side => {
          const more = (side === 'attacker' ? attackers : defenders).length - MOST_SHOWN;
          return (
            <div key={side} style={{ '--bstage-side': factionColor(battle[side]) } as CSSProperties}>
              <strong>{names[side]}{more > 0 && <em aria-label={`and ${more} more ${more === 1 ? 'unit' : 'units'}`}>+{more}</em>}</strong>
              <span>{side === 'attacker' ? 'Attacking' : 'Defending'}</span>
            </div>
          );
        })}
      </div>
      {battle.surprise && !done && cues.surprise && !cues.calm && (
        <div className={`bstage-surprise is-${plan.surprise?.helps}`}>{battle.surprise.title}!</div>
      )}
      <div ref={room} className="bstage-stamp is-room" aria-hidden="true">{stamp}</div>
      {on('stamp') && <div className="bstage-stamp" aria-hidden="true">{stamp}</div>}
    </div>
  );
};
