/**
 * Workbench for the battle scene, not part of the game. Run `npx vite --port 5306` and open
 * /src/features/zone/dev.html. Query: ?op=strike&won=1&surprise=storm for one report, &strip=1 for film strips of all.
 */
import { StrictMode, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BattleReportModal } from '../../components/BattleReportModal';
import type { BattleReport } from '../../game/events';
import type { OperationType, UnitType } from '../../game/military';
import { factionColor } from '../../ui/factionVisuals';
import { groundOf, lineUp, planBattle } from './battlePlan';
import { createStage } from './battleStageDraw';
import '../../ui/tokens.css';
import '../../App.css';

type Op = 'invasion' | 'strike' | 'blockade' | 'intercept';
const OPS: Op[] = ['invasion', 'strike', 'blockade', 'intercept'];
const ZONE: Record<Op, string> = { invasion: 'greenland_south', strike: 'svalbard', blockade: 'giuk_gap', intercept: 'norwegian_sea' };
const FORCE: Record<Op, UnitType[]> = {
  invasion: ['ground_forces', 'surface_fleet', 'aircraft', 'icebreaker_combat'], strike: ['aircraft', 'aircraft', 'missile_battery'],
  blockade: ['surface_fleet', 'icebreaker_combat', 'submarine'], intercept: ['surface_fleet', 'aircraft'],
};
const SURPRISES: Record<string, [string, boolean]> = {
  critical: ['Critical hit', true], friendly: ['Friendly fire', false], ambush: ['Perfect ambush', true], storm: ['Arctic storm', false],
  heroic: ['Heroic stand', false], reinforced: ['Reinforcements arrive', false], failure: ['Equipment failure', true],
};

const make = (op: Op, success: boolean, surprise?: string, bare = false): BattleReport => {
  const defenderUnits: UnitType[] = bare ? [] : op === 'invasion' ? ['ground_forces', 'surface_fleet'] : op === 'strike' ? ['missile_battery', 'ground_forces'] : ['surface_fleet', 'submarine'];
  const twist = surprise ? SURPRISES[surprise] : undefined;
  return {
    attacker: 'usa', defender: 'russia', operation: op as OperationType, zoneId: ZONE[op], success, captured: op === 'invasion' && success,
    odds: 58, attackerUnits: FORCE[op], defenderUnits, stance: 'standard', garrisonLoss: op === 'invasion' || op === 'strike' ? (success ? 4 : 1) : undefined,
    losses: [
      ...defenderUnits.slice(0, 2).map((unitType, i) => ({ owner: 'russia' as const, unitId: `r${i}`, unitType, damage: success ? 31 + i * 4 : 9, destroyed: success && i === 0 })),
      { owner: 'usa' as const, unitId: 'u0', unitType: FORCE[op][0], damage: success ? 14 : 42, destroyed: !success },
      { owner: 'usa' as const, unitId: 'u1', unitType: FORCE[op][1], damage: success ? 8 : 27, destroyed: false },
    ],
    surprise: twist && { title: twist[0], description: 'Nobody had planned for this.', isPositive: twist[1] },
    description: 'The fight was short.', worldReaction: 'Neighbouring capitals call for restraint.', tensionChange: 15, legitimacyCost: 6,
  };
};

const query = new URLSearchParams(location.search);

const Strip = ({ battle, name }: { battle: BattleReport; name: string }) => {
  const canvas = useRef<HTMLCanvasElement>(null);
  const small = query.has('small');
  const [w, h] = small ? [180, 143] : [300, 160];
  useEffect(() => {
    const ctx = canvas.current?.getContext('2d');
    if (!ctx) return;
    const attackers = lineUp(battle, 'attacker');
    const defenders = lineUp(battle, 'defender');
    const plan = planBattle(battle, attackers, defenders);
    const paint = createStage({
      w, h, ground: groundOf(battle.zoneId), seed: 41, attackers, defenders, plan, operation: battle.operation, stance: 'standard',
      success: battle.success, captured: battle.captured, colors: { attacker: factionColor('usa'), defender: factionColor('russia') },
    });
    const times = [400, plan.volleys[0].at + 300, plan.surprise ? plan.surprise.at + 420 : plan.volleys[1].at + 330, plan.volleys[2].at + 380, plan.close - 180, plan.end];
    times.forEach((ms, i) => {
      ctx.setTransform(1, 0, 0, 1, (i % 6) * (w + 2), 0);
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, w, h);
      ctx.clip();
      paint(ctx, ms, { shake: false, flashes: true });
      ctx.restore();
    });
  }, [battle, w, h]);
  return <figure style={{ margin: 4 }}><figcaption>{name}</figcaption><canvas ref={canvas} width={6 * (w + 2)} height={h} /></figure>;
};

const Bench = () => {
  const [op, setOp] = useState<Op>((query.get('op') as Op) ?? 'invasion');
  const [won, setWon] = useState(query.get('won') !== '0');
  const [run, setRun] = useState(0);
  if (query.has('strip')) {
    return (
      <div style={{ color: '#fff', background: '#111' }}>
        {query.get('strip') === 'surprise'
          ? Object.keys(SURPRISES).map((k, i) => <Strip key={k} name={k} battle={make(OPS[i % 4], i % 2 === 0, k)} />)
          : [...OPS.flatMap(o => [true, false].map(w => <Strip key={`${o}${w}`} name={`${o} ${w ? 'won' : 'lost'}`} battle={make(o, w)} />)),
            <Strip key="bare" name="invasion, garrison only" battle={make('invasion', true, undefined, true)} />]}
      </div>
    );
  }
  const battle = make(op, won, query.get('surprise') ?? undefined);
  return (
    <div style={{ padding: 12 }}>
      <Report key={`${op}${won}${run}`} battle={battle} onClose={() => setRun(n => n + 1)} />
      <p>
        {OPS.map(o => <button key={o} onClick={() => setOp(o)}>{o}</button>)}
        <button onClick={() => setWon(w => !w)}>{won ? 'won' : 'lost'}</button>
      </p>
    </div>
  );
};

/** Holds on to one battle, so that the scene does not start over with every render. */
const Report = ({ battle, onClose }: { battle: BattleReport; onClose: () => void }) => {
  const [kept] = useState(battle);
  return <BattleReportModal battle={kept} playerFaction="usa" onClose={onClose} play />;
};

createRoot(document.getElementById('root')!).render(<StrictMode><Bench /></StrictMode>);
