import { forwardRef, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { flashpointMarks, intentMarks, projectMarks, supportMarks } from '../features/map/objectiveMarks';
import type { MapHandle } from '../features/map/types';
import { finishLinesOf } from '../game/finishLine';
import { nextStepOf } from '../game/nextStep';
import type { GameSession } from '../game/session';
import type { Threat } from '../game/threats';
import { Icon } from '../ui/Icon';
import { useDragHandle } from '../ui/useDragHandle';
import { useSideOrders } from '../ui/useMediaQuery';
import { MapErrorBoundary } from './ErrorBoundary';
import { LivingMap, ZoneActionBar } from './slots';
import { dispatch } from './store';
import './MapStage.css';

interface MapStageProps {
  session: GameSession;
  selectedZone: string | null;
  onZoneSelect: (zoneId: string | null) => void;
  validTargets: string[];
  /** Zones the player may claim now, and own zones that are in danger. */
  claimable: string[];
  threatened: Threat[];
  onPlanOperation: (zoneId: string) => void;
  onFindZone: (zoneId: string) => void;
  /** False while a sheet is using the space the zone bar needs. */
  showZoneBar: boolean;
  /** Phones: the bar is a sheet that can be dragged. */
  compact: boolean;
  /** A 26 px strip above the map. */
  ticker?: ReactNode;
  /** What the open zone bar takes from the bottom and the right of the stage, for messages that float over the map. */
  onBarSize: (size: BarInset) => void;
}

export interface BarInset {
  bottom: number;
  right: number;
}

const NO_INSET: BarInset = { bottom: 0, right: 0 };

/** How much of the zone bar is showing. Only phones have the full size. */
type BarSize = 'folded' | 'half' | 'full';

export const MapStage = forwardRef<MapHandle, MapStageProps>(function MapStage(
  {
    session, selectedZone, onZoneSelect, validTargets, claimable, threatened, onPlanOperation, onFindZone,
    showZoneBar, compact, ticker, onBarSize,
  },
  mapRef,
) {
  const [attempt, setAttempt] = useState(0);
  const [size, setSize] = useState<BarSize>('half');
  const bar = useRef<HTMLDivElement>(null);
  const zone = selectedZone ? session.game.zones[selectedZone] : null;
  const open = !!zone && showZoneBar;
  const folded = size === 'folded';
  const beside = useSideOrders();
  const { game } = session;
  const objectives = useMemo(
    () => ({
      intents: intentMarks(game),
      projects: projectMarks(game),
      flashpoints: flashpointMarks(game),
      supports: supportMarks(game),
    }),
    [game],
  );
  /** The rival who is nearest to a win, once its clock runs. */
  const frontRunner = useMemo(() => finishLinesOf(session).find(l => l.running && !l.mine)?.faction ?? null, [session]);
  /** Where the order stands that brings the player's goal closer. The same answer as the line in the left column. */
  const nextZones = useMemo(() => nextStepOf(session)?.zones, [session]);

  const drag = useDragHandle(bar, direction => {
    if (direction === 'up') setSize(folded ? 'half' : 'full');
    else setSize(size === 'full' ? 'half' : 'folded');
  });

  const body = useRef<HTMLDivElement>(null);
  useEffect(() => {
    setSize('half');
    // Another zone starts at the top, or its first order can be above what shows.
    body.current?.scrollTo?.(0, 0);
  }, [selectedZone]);

  useEffect(() => {
    const element = bar.current;
    if (!open || !element) return;
    const observer = new ResizeObserver(() => {
      // To the right of the map on wide screens and on a phone on its side, otherwise below it.
      const { offsetLeft, offsetWidth, offsetHeight } = element;
      onBarSize(offsetLeft > 0 ? { bottom: 0, right: offsetWidth } : { bottom: offsetHeight, right: 0 });
    });
    observer.observe(element);
    return () => {
      observer.disconnect();
      onBarSize(NO_INSET);
    };
  }, [open, onBarSize]);

  const find = selectedZone && (
    <button onClick={() => onFindZone(selectedZone)} title="Show this zone on the map">
      <Icon name="locate" size={16} />
      Find
    </button>
  );

  const fold = zone && (
    <button onClick={() => setSize(folded ? 'half' : 'folded')} aria-expanded={!folded}>
      <Icon name={beside ? (folded ? 'chevronLeft' : 'chevronRight') : folded ? 'chevronUp' : 'chevronDown'} size={16} />
      {!folded ? 'Fold' : compact ? 'Orders' : zone.name}
    </button>
  );

  const tabs = open && !compact && <div className="stage__zone-tabs">{fold}{find}</div>;

  return (
    <section className={`stage${beside ? ' stage--beside' : ''}`} aria-label="Map of the Arctic">
      {ticker && <div className="stage__ticker">{ticker}</div>}

      <div className="stage__field">
        <div className="stage__map" data-guide="map">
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
              claimable={claimable}
              threatened={threatened}
              {...objectives}
              frontRunner={frontRunner}
              nextZones={nextZones}
            />
          </MapErrorBoundary>
        </div>

        {(!beside || folded) && tabs}
      </div>

      {open && selectedZone && (
        <div ref={bar} className={`stage__zone is-${size}`}>
          {compact && (
            <div className="stage__handle" {...drag}>
              {find}
              <span className="stage__grip">{folded && <strong>{zone.name}</strong>}</span>
              {fold}
              {folded && (
                <button onClick={() => onZoneSelect(null)} aria-label="Close zone"><Icon name="close" size={16} /></button>
              )}
            </div>
          )}
          {beside && !folded && tabs}
          {!folded && (
            <div ref={body} className="stage__zone-body" role="group" aria-label={`Orders for ${zone.name}`} tabIndex={-1}>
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
