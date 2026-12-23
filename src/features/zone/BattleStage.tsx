import { useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import type { BattleReport } from '../../game/events';
import { factionColor } from '../../ui/factionVisuals';
import { useSettings } from '../settings/settingsStore';
import { SURPRISE_MS, groundOf } from './battlePlan';
import type { BattlePlan, Fighter } from './battlePlan';
import { playFire, playHit, playTwist } from './battleSounds';
import { createStage } from './battleStageDraw';
import './BattleStage.css';

export interface BattleStageProps {
  battle: BattleReport;
  attackers: Fighter[];
  defenders: Fighter[];
  plan: BattlePlan;
  names: { attacker: string; defender: string };
  /** Short result from the player's side, e.g. "ZONE TAKEN". */
  stamp: string;
  tone: 'won' | 'lost' | 'watched';
  /** True shows the final picture at once. */
  done: boolean;
  onDone: () => void;
  /** The result has just landed. */
  onStamp: () => void;
  /** Called with a unit's key when the last hit on it lands. */
  onLanded: (key: string) => void;
}

type Cue = 'surprise' | 'calm' | 'stamp';

/** The picture stops for a blink when a heavy blow lands. */
const HIT_STOP_MS = 70;

const seedOf = (zoneId: string): number => [...zoneId].reduce((sum, ch) => (sum * 31 + ch.charCodeAt(0)) % 997, 7);

/** One battle in five seconds: the forces enter, trade blows, and the result lands. */
export const BattleStage: React.FC<BattleStageProps> = ({
  battle, attackers, defenders, plan, names, stamp, tone, done, onDone, onStamp, onLanded,
}) => {
  const canvas = useRef<HTMLCanvasElement>(null);
  const { shake, flashes, speed } = useSettings();
  const [cues, setCues] = useState<Record<Cue, boolean>>({ surprise: false, calm: false, stamp: false });
  const callbacks = useRef({ onDone, onStamp, onLanded });
  useEffect(() => { callbacks.current = { onDone, onStamp, onLanded }; });

  useEffect(() => {
    const node = canvas.current;
    const ctx = node?.getContext('2d');
    if (!node || !ctx) return;
    const view: { draw: (at: number) => void } = { draw: () => undefined };
    const fit = (): void => {
      const { clientWidth, clientHeight } = node;
      if (clientWidth === 0) return;
      const zoom = 2;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      node.width = Math.round(clientWidth * dpr);
      node.height = Math.round(clientHeight * dpr);
      const paint = createStage({
        w: Math.ceil(clientWidth / zoom), h: Math.ceil(clientHeight / zoom),
        ground: groundOf(battle.zoneId), seed: seedOf(battle.zoneId),
        attackers, defenders, plan, operation: battle.operation, stance: battle.stance ?? 'standard',
        success: battle.success, captured: battle.captured,
        colors: { attacker: factionColor(battle.attacker), defender: factionColor(battle.defender) },
      });
      view.draw = at => {
        ctx.setTransform(zoom * dpr, 0, 0, zoom * dpr, 0, 0);
        paint(ctx, at, { shake, flashes });
      };
    };
    let ms = done ? plan.end : 0;
    let last = 0;
    let frame = 0;
    let frozen = 0;
    // What has been heard and told already.
    let fired = 0;
    const flying = new Set(plan.shots);
    const told = new Set<Cue>();
    const cue = (id: Cue, at: number): void => {
      if (ms < at || told.has(id)) return;
      told.add(id);
      setCues(current => ({ ...current, [id]: true }));
      if (id === 'surprise') playTwist();
      if (id === 'stamp') callbacks.current.onStamp();
    };
    const tick = (now: number): void => {
      const passed = last ? Math.min(100, now - last) * (speed === 'fast' ? 1.7 : 1) : 0;
      last = now;
      const wait = Math.min(frozen, passed);
      frozen -= wait;
      ms += passed - wait;
      if (plan.surprise) {
        cue('surprise', plan.surprise.at);
        cue('calm', plan.surprise.at + SURPRISE_MS);
      }
      cue('stamp', plan.stamp);
      while (fired < plan.shots.length && plan.shots[fired].at <= ms) playFire(plan.shots[fired++]);
      flying.forEach(shot => {
        if (shot.land > ms) return;
        flying.delete(shot);
        playHit(shot);
        if (!shot.to || !shot.big) return;
        frozen = Math.max(frozen, HIT_STOP_MS);
        callbacks.current.onLanded(shot.to);
      });
      view.draw(Math.min(ms, plan.end));
      if (ms >= plan.end) callbacks.current.onDone();
      else frame = requestAnimationFrame(tick);
    };
    const observer = new ResizeObserver(() => {
      fit();
      view.draw(Math.min(ms, plan.end));
    });
    fit();
    observer.observe(node);
    if (done) view.draw(plan.end);
    else frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [battle, attackers, defenders, plan, done, speed, shake, flashes]);

  const on = (id: Cue): boolean => done || cues[id];
  const hidden = (list: Fighter[]): string => (list.length > 6 ? `+${list.length - 6} more` : '');

  return (
    <div className={`bstage bstage-${tone}${done ? ' bstage-done' : ''}`}>
      <canvas ref={canvas} className="bstage-canvas" aria-hidden="true" />
      <div className="bstage-names">
        {(['attacker', 'defender'] as const).map(side => (
          <div key={side} style={{ '--bstage-side': factionColor(battle[side]) } as CSSProperties}>
            <strong>{names[side]}</strong>
            <span>{side === 'attacker' ? 'Attacking' : 'Defending'} {hidden(side === 'attacker' ? attackers : defenders)}</span>
          </div>
        ))}
      </div>
      {battle.surprise && !done && cues.surprise && !cues.calm && (
        <div className={`bstage-surprise is-${plan.surprise?.helps}`}>{battle.surprise.title}!</div>
      )}
      {on('stamp') && <div className="bstage-stamp" aria-hidden="true">{stamp}</div>}
    </div>
  );
};
