import { picturesNow } from '../map/util';
import type { Pictures } from '../map/util';
import { Segments } from './Segments';

const MODES: { value: Pictures; label: string }[] = [
  { value: 'auto', label: 'Automatic' },
  { value: 'memory', label: 'Safe' },
  { value: 'card', label: 'Fast' },
];

const NOW = { all: 'all in memory', most: 'memory and graphics card', none: 'graphics card' };

/**
 * Where the pictures of the game live. A canvas keeps the place it was born in, so a new choice needs a new page. The match
 * is saved after every order and waits on the title.
 */
export function PictureMode({ value, onPick }: { value: Pictures; onPick: (value: Pictures) => void }) {
  const { mode, by, memory } = picturesNow();
  const fixed = by === 'address';
  return (
    <>
      <Segments name="set-pictures" title="Pictures" options={MODES} value={value} onPick={onPick}
        help="Holes in the pictures? Try Safe. Fast uses the graphics card." />
      <div className="set-now">
        <p className="set-help" role="status">
          In use now: <b>{MODES.find(m => m.value === mode)!.label}</b> ({NOW[memory]}){fixed ? '. The address of this page decides' : ''}
        </p>
        {!fixed && value !== mode && (
          <button type="button" className="set-reload" onClick={() => location.reload()}>Reload to use it. Your match is saved</button>
        )}
      </div>
    </>
  );
}
