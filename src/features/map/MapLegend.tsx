import { Suspense, lazy, useState } from 'react';
import type { ComponentType } from 'react';
import type { LegendProps } from './LegendBody';

/** Fetched when somebody opens it. Without a connection it stays empty, and the map goes on. */
const LegendBody = lazy((): Promise<{ default: ComponentType<LegendProps> }> =>
  import('./LegendBody').then(m => ({ default: m.LegendBody }), () => ({ default: () => null })));

export const MapLegend = ({ startOpen, ...props }: LegendProps & { startOpen: boolean }) => {
  const [open, setOpen] = useState(startOpen);
  return (
    <section className={`map-legend${open ? ' is-open' : ''}`} data-map-ui aria-label="Map legend">
      <button type="button" className="map-legend__toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span>Legend</span>
        <span className="map-legend__chevron" aria-hidden="true" />
      </button>
      {open && <Suspense fallback={null}><LegendBody {...props} /></Suspense>}
    </section>
  );
};
