import { forwardRef, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { useStep } from '../features/goals/step';
import { flashpointMarks, intentMarks, projectMarks, supportMarks } from '../features/map/objectiveMarks';
import type { MapHandle } from '../features/map/types';
import { finishLinesOf } from '../game/finishLine';
import type { GameSession } from '../game/session';
import type { Threat } from '../game/threats';
import { Icon } from '../ui/Icon';
import { useDragHandle } from '../ui/useDragHandle';
import { useSideOrders } from '../ui/useMediaQuery';
import { MapErrorBoundary } from './ErrorBoundary';
import { LivingMap, ZoneActionBar } from './slots';
import { dispatch } from './store';
import { useBattlePending } from './usePlayback';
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
  /** False while a sheet is using the space the zone bar needs. */
  showZoneBar: boolean;
  /** Phones: the card can be dragged up for more and down to close it. */
  compact: boolean;
  /** A 26 px strip above the map. */
  ticker?: ReactNode;
  /** Brings that strip back when it is folded. */
  onNews?: () => void;
  /** What the card of the open zone covers from the bottom and the right of the stage, for messages that float over the map. */
  onBarSize: (size: BarInset) => void;
}

export interface BarInset {
  bottom: number;
  right: number;
}

const NO_INSET: BarInset = { bottom: 0, right: 0 };

export const MapStage = forwardRef<MapHandle, MapStageProps>(function MapStage(
  {
    session, selectedZone, onZoneSelect, validTargets, claimable, threatened, onPlanOperation,
    showZoneBar, compact, ticker, onNews, onBarSize,
  },
  mapRef,
) {
  const [attempt, setAttempt] = useState(0);
  /** The full list of orders is open instead of the card. */
  const [full, setFull] = useState(false);
  const bar = useRef<HTMLDivElement>(null);
  const zone = selectedZone ? session.game.zones[selectedZone] : null;
  const open = !!zone && showZoneBar;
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
  const nextZones = useStep(session).step?.zones;

  // How a battle ended is told by its scene. The card says nothing before that.
  const pending = useBattlePending();
  const told = useRef(session);
  if (!pending) told.current = session;

  const map = useRef<MapHandle | null>(null);
  const covered = useRef(NO_INSET);
  const setMap = useCallback((handle: MapHandle | null) => {
    map.current = handle;
    // The map may arrive after the card, or be drawn again after a failure.
    handle?.setRoom(covered.current);
    if (typeof mapRef === 'function') mapRef(handle);
    else if (mapRef) mapRef.current = handle;
  }, [mapRef]);

  const drag = useDragHandle(bar, direction => {
    if (direction === 'up') setFull(true);
    else if (full) setFull(false);
    else onZoneSelect(null);
  });

  const body = useRef<HTMLDivElement>(null);
  useEffect(() => {
    setFull(false);
    // Another zone starts at the top, or its first order can be above what shows.
    body.current?.scrollTo?.(0, 0);
    // And so does one that comes back from behind a sheet.
  }, [selectedZone, showZoneBar]);
  useEffect(() => {
    // In braces: scrollTo hands back a promise in some browsers, and React would call it.
    body.current?.scrollTo?.(0, 0);
  }, [full]);

  // The card lies on the map, which keeps its size. The map is told what is covered before the card is ever seen, so that its
  // flight ends in the middle of the rest.
  useLayoutEffect(() => {
    const element = bar.current;
    const stage = element?.offsetParent;
    const cover = (size: BarInset): void => {
      if (covered.current.bottom === size.bottom && covered.current.right === size.right) return;
      covered.current = size;
      map.current?.setRoom(size);
      onBarSize(size);
    };
    const tell = (): void => {
      if (!element) return;
      const { offsetLeft, offsetTop, offsetWidth, offsetHeight } = element;
      // On the right on wide screens and on a phone on its side, otherwise along the lower edge. No size while a film plays.
      cover(!stage || !offsetWidth ? NO_INSET
        : offsetLeft > 0 ? { bottom: 0, right: stage.clientWidth - offsetLeft } : { bottom: Math.min(offsetHeight, stage.clientHeight - offsetTop), right: 0 });
    };
    if (!open || !element) return;
    tell();
    const observer = new ResizeObserver(tell);
    observer.observe(element);
    return () => {
      observer.disconnect();
      cover(NO_INSET);
    };
  }, [open, onBarSize]);

  return (
    <section className={`stage${beside ? ' stage--beside' : ''}`} aria-label="Map of the Arctic">
      {ticker && <div className="stage__ticker">{ticker}</div>}

      <div className="stage__field">
        {onNews && <button type="button" className="stage__news" onClick={onNews}><Icon name="news" size={16} />News</button>}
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
              ref={setMap}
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
      </div>

      {open && selectedZone && (
        <div ref={bar} className={`stage__zone${full ? ' is-full' : ''}`}>
          {compact && <span className="stage__grip" aria-hidden="true" {...drag} />}
          <div ref={body} className="stage__zone-body" role="group" aria-label={zone.name} tabIndex={-1}>
            <ZoneActionBar
              key={selectedZone}
              session={told.current}
              dispatch={dispatch}
              zoneId={selectedZone}
              onPlanOperation={onPlanOperation}
              onClose={() => onZoneSelect(null)}
              full={full}
              onFull={setFull}
              handle={compact ? drag : undefined}
            />
          </div>
        </div>
      )}
    </section>
  );
});
