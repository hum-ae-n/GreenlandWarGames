/**
 * Workbench for the battle scene, not part of the game. Run `npx vite --port 5306` and open
 * /src/features/zone/dev.html. Query: ?op=strike&won=1&surprise=storm&zone=north_pole&season=winter&ice=60&many=1 for one
 * report, &strip=1 for film strips of all, &strip=surprise for the surprises, &strip=places for the terrain, &small=1 for
 * the size of a phone, &time=1 to measure the drawing.
 */
import { StrictMode, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { penOf } from '../map/util';
import { BattleReportModal } from '../../components/BattleReportModal';
import type { Climate } from './battlePlan';
import type { BattleReport } from '../../game/events';
import type { OperationType, UnitType } from '../../game/military';
import { factionColor } from '../../ui/factionVisuals';
import { lineUp, planBattle, terrainOf } from './battlePlan';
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

const MANY: UnitType[] = ['surface_fleet', 'ground_forces', 'submarine', 'aircraft', 'icebreaker_combat', 'missile_battery', 'surface_fleet'];
const query = new URLSearchParams(location.search);
const climate: Climate = { season: query.get('season') === 'winter' ? 'winter' : 'summer', iceExtent: Number(query.get('ice') ?? 75) };

const make = (op: Op, success: boolean, surprise?: string, bare = false, many = false): BattleReport => {
  const attackerUnits = many ? MANY : FORCE[op];
  const defenderUnits: UnitType[] = many ? [...MANY].reverse() : bare ? [] : op === 'invasion' ? ['ground_forces', 'surface_fleet'] : op === 'strike' ? ['missile_battery', 'ground_forces'] : ['surface_fleet', 'submarine'];
  const twist = surprise ? SURPRISES[surprise] : undefined;
  return {
    attacker: 'usa', defender: 'russia', operation: op as OperationType, zoneId: query.get('zone') ?? ZONE[op], success, captured: op === 'invasion' && success,
    odds: 58, attackerUnits, defenderUnits, stance: 'standard', garrisonLoss: op === 'invasion' || op === 'strike' ? (success ? 4 : 1) : undefined,
    losses: [
      ...defenderUnits.slice(0, 2).map((unitType, i) => ({ owner: 'russia' as const, unitId: `r${i}`, unitType, damage: success ? 31 + i * 4 : 9, destroyed: success && i === 0 })),
      { owner: 'usa' as const, unitId: 'u0', unitType: attackerUnits[0], damage: success ? 14 : 42, destroyed: !success },
      { owner: 'usa' as const, unitId: 'u1', unitType: attackerUnits[1], damage: success ? 8 : 27, destroyed: false },
    ],
    surprise: twist && { title: twist[0], description: 'Nobody had planned for this.', isPositive: twist[1] },
    description: 'The fight was short.', worldReaction: 'Neighbouring capitals call for restraint.', tensionChange: 15, legitimacyCost: 6,
  };
};

const Strip = ({ battle, name, weather = climate }: { battle: BattleReport; name: string; weather?: Climate }) => {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [cost, setCost] = useState('');
  const small = query.has('small');
  // The size on screen, and the size it is drawn at.
  const [w, h, zoom] = small ? [364, 312, 1.5] : [858, 430, 2];
  useEffect(() => {
    const ctx = canvas.current && penOf(canvas.current);
    if (!ctx) return;
    const attackers = lineUp(battle, 'attacker');
    const defenders = lineUp(battle, 'defender');
    const plan = planBattle(battle, attackers, defenders);
    const paint = createStage({
      w: Math.ceil(w / zoom), h: Math.ceil(h / zoom), terrain: terrainOf(battle.zoneId, weather), seed: 41, attackers, defenders, plan,
      operation: battle.operation, stance: 'standard', success: battle.success, captured: battle.captured,
      colors: { attacker: factionColor('usa'), defender: factionColor('russia') },
    });
    const times = [420, plan.volleys[0].at + 300, plan.surprise ? plan.surprise.at + 420 : plan.volleys[1].at + 330, plan.volleys[2].at + 330, plan.stamp - 60, plan.end + 700];
    times.forEach((ms, i) => paint(ctx, ms, { shake: false, flashes: true }, { x: (i % 3) * (w + 4), y: Math.floor(i / 3) * (h + 4), w, h, dpr: 1 }));
    if (!query.has('time')) return;
    const spent: number[] = [];
    for (let ms = 0; ms < plan.end + 500; ms += 16) {
      const start = performance.now();
      paint(ctx, ms, { shake: true, flashes: true }, { x: 0, y: 0, w, h, dpr: 1 });
      // Reading a pixel makes the browser finish the drawing.
      ctx.getImageData(0, 0, 1, 1);
      spent.push(performance.now() - start);
    }
    spent.sort((a, b) => a - b);
    setCost(` mean ${(spent.reduce((a, b) => a + b, 0) / spent.length).toFixed(2)} ms, 95% ${spent[Math.floor(spent.length * 0.95)].toFixed(2)} ms, most ${spent[spent.length - 1].toFixed(2)} ms`);
  }, [battle, weather, w, h, zoom]);
  return <figure className="strip" style={{ margin: 4 }}><figcaption>{name}{cost}</figcaption><canvas ref={canvas} width={3 * (w + 4)} height={2 * (h + 4)} /></figure>;
};

const PLACES: [string, string, Climate][] = [
  ['Norwegian Sea, summer', 'norwegian_sea', { season: 'summer', iceExtent: 75 }], ['Norwegian Sea, winter', 'norwegian_sea', { season: 'winter', iceExtent: 60 }],
  ['North Pole, winter', 'north_pole', { season: 'winter', iceExtent: 75 }], ['North Pole, late summer', 'north_pole', { season: 'summer', iceExtent: 35 }],
  ['South Greenland, summer', 'greenland_south', { season: 'summer', iceExtent: 70 }], ['Murmansk, winter', 'murmansk', { season: 'winter', iceExtent: 70 }],
];

const Bench = () => {
  const [op, setOp] = useState<Op>((query.get('op') as Op) ?? 'invasion');
  const [won, setWon] = useState(query.get('won') !== '0');
  const [run, setRun] = useState(0);
  if (query.has('strip')) {
    return (
      <div style={{ color: '#fff', background: '#111' }}>
        {query.get('strip') === 'places' ? PLACES.map(([name, zoneId, weather], i) => (
          <Strip key={name} name={name} weather={weather} battle={{ ...make(OPS[i % 4], i % 2 === 0, undefined, false, true), zoneId }} />
        )) : query.get('strip') === 'surprise'
          ? Object.keys(SURPRISES).map((k, i) => <Strip key={k} name={k} battle={make(OPS[i % 4], i % 2 === 0, k)} />)
          : [...OPS.flatMap(o => [true, false].map(w => <Strip key={`${o}${w}`} name={`${o} ${w ? 'won' : 'lost'}`} battle={make(o, w)} />)),
            <Strip key="bare" name="invasion, garrison only" battle={make('invasion', true, undefined, true)} />]}
      </div>
    );
  }
  const battle = make(op, won, query.get('surprise') ?? undefined, query.has('bare'), query.has('many'));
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
  return <BattleReportModal battle={kept} playerFaction="usa" onClose={onClose} play climate={climate} />;
};

createRoot(document.getElementById('root')!).render(<StrictMode><Bench /></StrictMode>);
