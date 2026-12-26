/**
 * Workbench for the pictures of the places, not part of the game. Run `npx vite --port 5306` and open
 * /src/features/place/dev.html. Every place in summer and winter; ?still=1 holds them, ?ships=1 adds a warship and a crane.
 */
import { createRoot } from 'react-dom/client';
import { ZONE_LINES } from '../../data/zoneFacts';
import { ZONES } from '../../data/zones';
import { Vignette } from './Vignette';
import { PLACE_SCENES } from './scenes';
import '../../ui/tokens.css';
import './PlaceCard.css';

const query = new URLSearchParams(location.search);
const busy = query.has('ships');

const Sheet = () => (
  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 270px)', gap: 8, padding: 8, background: '#101b2d', color: '#e6eef8', font: '12px system-ui' }}>
    {Object.values(ZONES).map(({ id, name, controller, iceMonths }) => (
      <figure key={id} style={{ margin: 0 }}>
        <div style={{ display: 'flex', gap: 4 }}>
          {[false, true].map(winter => (
            <Vignette
              key={String(winter)} scene={PLACE_SCENES[id]} still={query.has('still')}
              moment={{ owner: controller, winter, ice: Math.min(1, Math.max(0, iceMonths / 12 - (winter ? 0 : 0.35))), navy: busy ? 'usa' : null, site: busy, storm: false }}
            />
          ))}
        </div>
        <figcaption><b>{name}</b><br />{ZONE_LINES[id]}</figcaption>
      </figure>
    ))}
  </div>
);

createRoot(document.getElementById('root')!).render(<Sheet />);
