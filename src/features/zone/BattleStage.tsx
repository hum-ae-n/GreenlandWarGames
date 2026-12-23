import { useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { playSound } from '../../audio/eventSounds';
import type { BattleReport } from '../../game/events';
import { factionColor } from '../../ui/factionVisuals';
import { useSettings } from '../settings/settingsStore';
import { CUES, groundOf, hasFort, lastHits, planShots } from './battlePlan';
import type { Fighter } from './battlePlan';
import { createStage } from './battleStageDraw';
import './BattleStage.css';

export interface BattleStageProps {
  battle: BattleReport;
  attackers: Fighter[];
  defenders: Fighter[];
  names: { attacker: string; defender: string };
  /** The chance shown before the clash, from the player's side, e.g. "You had a 47% chance". */
  odds: { text: string; percent: number };
  /** Short result from the player's side, e.g. "ZONE TAKEN". */
  stamp: string;
  tone: 'won' | 'lost' | 'watched';
  /** True shows the final picture at once. */
  done: boolean;
  onDone: () => void;
  /** Called with a unit's key when the last hit on it lands. */
  onLanded: (key: string) => void;
}

type Cue = 'open' | 'surprise' | 'stamp';

const seedOf = (zoneId: string): number => [...zoneId].reduce((sum, ch) => (sum * 31 + ch.charCodeAt(0)) % 997, 7);

/** One battle in four seconds: the forces enter, trade fire, and the result lands. */
export const BattleStage: React.FC<BattleStageProps> = ({
  battle, attackers, defenders, names, odds, stamp, tone, done, onDone, onLanded,
}) => {
  const canvas = useRef<HTMLCanvasElement>(null);
  const { shake, flashes } = useSettings();
  const [cues, setCues] = useState<Record<Cue, boolean>>({ open: false, surprise: false, stamp: false });
  const callbacks = useRef({ onDone, onLanded });
  useEffect(() => { callbacks.current = { onDone, onLanded }; });

  const plan = useMemo(() => {
    const fort = hasFort(battle);
    const shots = planShots(battle, attackers, defenders, fort);
    return { fort, shots, ends: lastHits(shots) };
  }, [battle, attackers, defenders]);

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
        attackers, defenders, shots: plan.shots, fort: plan.fort,
        success: battle.success, captured: battle.captured,
        colors: { attacker: factionColor(battle.attacker), defender: factionColor(battle.defender) },
      });
      view.draw = at => {
        ctx.setTransform(zoom * dpr, 0, 0, zoom * dpr, 0, 0);
        paint(ctx, at, { shake, flashes });
      };
    };
    let ms = done ? CUES.end : 0;
    let last = 0;
    let frame = 0;
    const landed = new Set<string>();
    const fired = new Set<Cue>();
    const cue = (id: Cue, at: number): void => {
      if (ms < at || fired.has(id)) return;
      fired.add(id);
      setCues(current => ({ ...current, [id]: true }));
      if (id === 'stamp' && !done) playSound('stamp');
    };
    const tick = (now: number): void => {
      ms += last ? Math.min(100, now - last) : 0;
      last = now;
      cue('open', 250);
      cue('surprise', CUES.surprise);
      cue('stamp', CUES.stamp);
      plan.ends.forEach((at, key) => {
        if (ms < at || landed.has(key)) return;
        landed.add(key);
        callbacks.current.onLanded(key);
      });
      view.draw(Math.min(ms, CUES.end));
      if (ms >= CUES.end) callbacks.current.onDone();
      else frame = requestAnimationFrame(tick);
    };
    const observer = new ResizeObserver(() => {
      fit();
      view.draw(Math.min(ms, CUES.end));
    });
    fit();
    observer.observe(node);
    if (done) view.draw(CUES.end);
    else frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [battle, attackers, defenders, plan, done, shake, flashes]);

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
      {on('open') && !on('stamp') && (
        <div className="bstage-odds">
          <span>{odds.text}</span>
          <i aria-hidden="true"><i style={{ width: `${odds.percent}%` }} /></i>
        </div>
      )}
      {battle.surprise && on('surprise') && !on('stamp') && (
        <div className="bstage-surprise">{battle.surprise.title}!</div>
      )}
      {on('stamp') && <div className="bstage-stamp" aria-hidden="true">{stamp}</div>}
    </div>
  );
};
