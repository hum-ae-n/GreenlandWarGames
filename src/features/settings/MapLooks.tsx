import { useMemo } from 'react';
import { Icon } from '../../ui/Icon';
import { factionColor } from '../../ui/factionVisuals';
import { readProfile } from '../career/profile';
import { MAP_STYLES, mapStyleOpen } from '../map/styles';
import type { MapStyleId } from '../map/styles';

/** What a small picture of each look is made of. */
const PAINT: Record<MapStyleId, { sea: string; land: string; shore: string; wash: string; tint: number; font: string; ink: string; halo: string }> = {
  usual: { sea: '#13496c', land: '#566f44', shore: '#7fbcc4', wash: '#06101e', tint: 0.44, font: 'system-ui, sans-serif', ink: '#fff', halo: '#030912' },
  chart: { sea: '#dfdfc6', land: '#dcc089', shore: '#2f3b46', wash: '#d6cdb0', tint: 0.62, font: 'Georgia, serif', ink: '#1d1a18', halo: '#faf3df' },
  night: { sea: '#061222', land: '#121a24', shore: '#12314b', wash: '#01040c', tint: 0.36, font: 'system-ui, sans-serif', ink: '#fff', halo: '#030912' },
  war: { sea: '#020d07', land: '#0a2417', shore: '#3bd880', wash: '#000603', tint: 0.34, font: 'ui-monospace, Consolas, monospace', ink: '#f4fff8', halo: '#000804' },
};

const hex = (x: number, y: number, r: number): string =>
  Array.from({ length: 6 }, (_, i) => `${x + r * Math.cos((i * Math.PI) / 3)},${y + r * Math.sin((i * Math.PI) / 3)}`).join(' ');

const LAND = 'M0 0H30L36 9 27 20 31 33 17 41 20 54 8 62 0 60Z M120 72H70L74 62 88 58 92 44 107 40 105 22 120 14Z';
/** Lights of towns nobody admits to. */
const LAMPS = [[7, 9], [13, 13], [20, 7], [10, 27], [18, 32], [6, 45], [12, 52], [82, 66], [96, 62], [100, 50], [112, 30], [110, 58], [104, 68]];

const ZONES = [
  { at: [47, 27], owner: 'usa' }, { at: [68, 39], owner: 'russia' }, { at: [68, 15], owner: 'china' },
] as const;

const Preview = ({ id }: { id: MapStyleId }) => {
  const p = PAINT[id];
  return (
    <svg className="set-look__pic" viewBox="0 0 120 72" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect width="120" height="72" fill={p.sea} />
      {id === 'chart' && <path d={LAND} fill="none" stroke="#b9d3cb" strokeWidth="11" />}
      {id === 'chart' && <path d={LAND} fill="none" stroke="#8fa9a4" strokeWidth="7" />}
      {id === 'chart' && <path d={LAND} fill="none" stroke="#b9d3cb" strokeWidth="5.6" />}
      <path d={LAND} fill={p.land} stroke={p.shore} strokeWidth="1.6" />
      {id === 'usual' && <path d="M4 6 14 3 20 12 10 18Z M100 52 114 44 116 62 104 66Z" fill="#c6d7e1" />}
      {id === 'chart' && <path d="M6 10h9M5 14h7M8 28h9M6 32h7M98 56h11M100 60h9M110 30h7" stroke="#a98a55" strokeWidth="1.2" />}
      {id === 'night' && LAMPS.map(([x, y]) => <rect key={`${x}-${y}`} x={x} y={y} width="1.8" height="1.8" fill="#ffd98a" />)}
      {id === 'night' && <path d="M30 0C50 6 88 2 112 12" fill="none" stroke="#28f096" strokeOpacity="0.34" strokeWidth="7" />}
      {id === 'war' && <path d="M60 36 118 6A62 62 0 0 1 122 44Z" fill="#6effaa" fillOpacity="0.16" />}
      {id === 'war' && <g fill="none" stroke="#50f096" strokeOpacity="0.5" strokeWidth="0.8"><circle cx="60" cy="36" r="24" /><circle cx="60" cy="36" r="46" /><path d="M60 0V72M0 36H120" /></g>}
      {ZONES.map(({ at: [x, y], owner }) => (
        <g key={owner}>
          <polygon points={hex(x, y, 13.4)} fill={p.wash} fillOpacity="0.5" />
          <polygon points={hex(x, y, 12.8)} fill={factionColor(owner)} fillOpacity={p.tint} stroke={factionColor(owner)} strokeWidth="1.5" />
        </g>
      ))}
      <text x="58" y="66" textAnchor="middle" fontFamily={p.font} fontSize="7.5" fontWeight="700" fill={p.ink} stroke={p.halo} strokeWidth="1.8" paintOrder="stroke">Arctic</text>
      {id === 'war' && Array.from({ length: 24 }, (_, i) => <rect key={i} y={i * 3} width="120" height="1" fill="#000a04" fillOpacity="0.32" />)}
    </svg>
  );
};

/** Looks for the map: every one is shown, the locked ones with how they are opened. */
export const MapLooks = ({ value, onPick }: { value: MapStyleId; onPick: (id: MapStyleId) => void }) => {
  const profile = useMemo(readProfile, []);
  // A look that is no longer open is drawn as the usual one, so that is the one in use.
  const current = mapStyleOpen(profile, value) ? value : 'usual';
  return (
    <fieldset className="set-row set-looks">
      <legend className="set-title">Look of the map</legend>
      <div className="set-looks__list">
        {MAP_STYLES.map(({ id, name, line, how, goal, value: count }) => {
          const open = mapStyleOpen(profile, id);
          return (
            <label key={id} className={`set-look${id === current ? ' set-look--picked' : ''}${open ? '' : ' set-look--locked'}`}>
              <input type="radio" name="set-look" value={id} checked={id === current} disabled={!open} onChange={() => onPick(id)} />
              <span className="set-look__frame">
                <Preview id={id} />
                {!open && <Icon name="lock" size={18} />}
              </span>
              <strong>{name}</strong>
              <small>{line}</small>
              {!open && <small className="set-look__how">{how} ({Math.min(goal, count(profile))} of {goal})</small>}
            </label>
          );
        })}
      </div>
      <p className="set-help">Repaints the board at once and changes nothing else. The borders stay exactly as disputed.</p>
    </fieldset>
  );
};
