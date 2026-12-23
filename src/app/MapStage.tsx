import { Suspense, forwardRef, useEffect, useState } from 'react';
import type { MapHandle } from '../features/map/types';
import type { GameSession } from '../game/session';
import { Icon } from '../ui/Icon';
import { MapErrorBoundary } from './ErrorBoundary';
import { ArcticMap3D, LivingMap, ZoneActionBar } from './slots';
import { dispatch } from './store';
import './MapStage.css';

interface MapStageProps {
  session: GameSession;
  selectedZone: string | null;
  onZoneSelect: (zoneId: string | null) => void;
  validTargets: string[];
  onPlanOperation: (zoneId: string) => void;
  onFindZone: (zoneId: string) => void;
  /** False while a sheet is using the space the zone bar needs. */
  showZoneBar: boolean;
}

type ViewMode = '2d' | '3d';

export const MapStage = forwardRef<MapHandle, MapStageProps>(function MapStage(
  { session, selectedZone, onZoneSelect, validTargets, onPlanOperation, onFindZone, showZoneBar },
  mapRef,
) {
  const [view, setView] = useState<ViewMode>('2d');
  const [failed3D, setFailed3D] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [folded, setFolded] = useState(false);
  const zone = selectedZone ? session.game.zones[selectedZone] : null;

  useEffect(() => setFolded(false), [selectedZone]);

  const flatMap = (
    <MapErrorBoundary
      key={attempt}
      fallback={
        <div className="stage__notice" role="alert">
          <p>The map could not be drawn. The match itself is fine.</p>
          <button className="ui-btn ui-btn--primary" onClick={() => setAttempt(n => n + 1)}>Draw it again</button>
        </div>
      }
    >
      <LivingMap
        ref={mapRef}
        gameState={session.game}
        selectedZone={selectedZone}
        onZoneSelect={onZoneSelect}
        validTargets={validTargets}
      />
    </MapErrorBoundary>
  );

  return (
    <section className="stage" aria-label="Map of the Arctic">
      <div className="stage__map">
        {view === '2d' ? flatMap : (
          <MapErrorBoundary
            fallback={flatMap}
            onFail={() => {
              setFailed3D(true);
              setView('2d');
            }}
          >
            <Suspense fallback={<div className="stage__notice" role="status">Loading the 3D view…</div>}>
              <ArcticMap3D gameState={session.game} selectedZone={selectedZone} onZoneSelect={onZoneSelect} />
            </Suspense>
          </MapErrorBoundary>
        )}
      </div>

      <div className="stage__views" role="group" aria-label="Map view">
        {(['2d', '3d'] as const).map(mode => (
          <button
            key={mode}
            aria-pressed={view === mode}
            onClick={() => setView(mode)}
            disabled={mode === '3d' && failed3D}
            title={mode === '3d' && failed3D ? 'The 3D view does not work on this device' : undefined}
          >
            {mode.toUpperCase()}
          </button>
        ))}
      </div>

      {zone && selectedZone && showZoneBar && (
        <div className={`stage__zone${folded ? ' is-folded' : ''}`}>
          <div className="stage__zone-tabs">
            <button onClick={() => setFolded(!folded)} aria-expanded={!folded}>
              <Icon name={folded ? 'chevronUp' : 'chevronDown'} size={16} />
              {folded ? zone.name : 'Fold'}
            </button>
            {view === '2d' && (
              <button onClick={() => onFindZone(selectedZone)} title="Show this zone on the map">
                <Icon name="locate" size={16} />
                Find
              </button>
            )}
          </div>
          {!folded && (
            <div className="stage__zone-body">
              <ZoneActionBar
                key={selectedZone}
                session={session}
                dispatch={dispatch}
                zoneId={selectedZone}
                onPlanOperation={onPlanOperation}
                onClose={() => onZoneSelect(null)}
              />
            </div>
          )}
        </div>
      )}
    </section>
  );
});
