import { forwardRef, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import type { FactionId, GameState } from '../../types/game';
import { ICE, SEA_ROUTES, breakersNeeded, closedSeasonLine, iceView, isRush, routeOpenedOn } from '../../game/ice';
import { landmarkIn, landmarkInfo, landmarkWorth } from '../../game/landmarks';
import { UNIT_SPECS } from '../../game/military';
import { Icon } from '../../ui/Icon';
import { factionColor } from '../../ui/factionVisuals';
import { useSettings } from '../settings/settingsStore';
import { MapEngine } from './engine';
import { Board } from './geometry';
import { LOW } from './labelLayout';
import { MapLegend } from './MapLegend';
import { NO_MARKS } from './marks';
import type { MarkState } from './marks';
import type { PhotoModeProps } from './PhotoMode';
import { Scene } from './scene';
import { factsOf, signWords, signsOf } from './signs';
import type { ZoneSign } from './signs';
import type { FlashpointMark, IntentMark, LivingMapProps, MapHandle, ProjectMark, SupportMark, ThreatMark } from './types';
import './LivingMap.css';

const NO_ZONES: string[] = [];
const NO_THREATS: ThreatMark[] = [];
const NO_INTENTS: IntentMark[] = [];
const NO_PROJECTS: ProjectMark[] = [];
const NO_FLASHPOINTS: FlashpointMark[] = [];
const NO_SUPPORTS: SupportMark[] = [];
/** For the legend while a battle's result is still secret. */
const NOTHING_KNOWN: ReadonlyMap<string, ZoneSign[]> = new Map();

const TYPE_NAMES: Record<string, string> = {
  territorial: 'Territory', eez: 'Economic zone', continental_shelf: 'Continental shelf',
  international: 'International waters', chokepoint: 'Chokepoint',
};

const ownerName = (state: GameState, id: FactionId | null): string =>
  id ? (state.factions[id]?.shortName ?? id) : 'Unclaimed';

/** The main map. Fills its parent; the parent decides the size. */
export const LivingMap = forwardRef<MapHandle, LivingMapProps>(function LivingMap(
  {
    gameState, selectedZone, onZoneSelect,
    validTargets = NO_ZONES, claimable = NO_ZONES, threatened = NO_THREATS,
    intents = NO_INTENTS, projects = NO_PROJECTS, flashpoints = NO_FLASHPOINTS, supports = NO_SUPPORTS,
    frontRunner = null, nextZones = NO_ZONES,
  }, ref,
) {
  const rootRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<MapEngine | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  /** Open the legend from the start only where it covers no zone. */
  const [legendOpen, setLegendOpen] = useState<boolean | null>(null);
  const [, setOwnersVersion] = useState(0);
  /** Photo mode, once its code is here. Null while it is closed. */
  const [Photo, setPhoto] = useState<React.FC<PhotoModeProps> | null>(null);
  const [photoFailed, setPhotoFailed] = useState(false);
  const photoButton = useRef<HTMLButtonElement>(null);
  const { reducedMotion } = useSettings();
  const latest = useRef({ gameState, selectedZone, onZoneSelect, validTargets, claimable, threatened });
  latest.current = { gameState, selectedZone, onZoneSelect, validTargets, claimable, threatened };

  // The engine lives as long as the component; props reach it through the effects below.
  useLayoutEffect(() => {
    if (!rootRef.current || !stageRef.current) return;
    const engine = new MapEngine(rootRef.current, stageRef.current, latest.current.gameState, {
      onTap: id => {
        const { selectedZone: current, onZoneSelect: select } = latest.current;
        select(id === current ? null : id);
      },
      onHover: setHovered,
      onOwners: () => setOwnersVersion(v => v + 1),
      onPlaying: setPlaying,
    });
    engineRef.current = engine;
    const { w, h, fitZoom } = engine.camera;
    // Open only where it stands beside the board and is not taller than the map itself.
    setLegendOpen(h > 420 && w / 2 - 550 * fitZoom > 190);
    return () => {
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  useLayoutEffect(() => engineRef.current?.setState(gameState), [gameState]);
  useEffect(
    () => engineRef.current?.setMarks({ selected: selectedZone, targets: validTargets, claimable, threatened, intents, projects, flashpoints, supports, frontRunner, next: nextZones }),
    [selectedZone, validTargets, claimable, threatened, intents, projects, flashpoints, supports, frontRunner, nextZones],
  );

  // While targets are marked the player needs the board, so a target does not take the camera with it.
  const visited = selectedZone && !validTargets.includes(selectedZone) ? selectedZone : null;
  useEffect(() => engineRef.current?.setVisit(visited), [visited]);

  const openPhoto = useCallback(() => {
    // While a film plays, or a battle's result is still secret, the picture would not be the board.
    const allowed = (): boolean => !!engineRef.current?.photoReady;
    if (!allowed()) return;
    import('./PhotoMode').then(
      m => {
        setPhotoFailed(false);
        if (allowed()) setPhoto(() => m.PhotoMode);
      },
      () => setPhotoFailed(true),
    );
  }, []);
  const closePhoto = useCallback(() => setPhoto(null), []);

  const inPhoto = Photo !== null;
  const wasInPhoto = useRef(false);
  useEffect(() => {
    if (!inPhoto && wasInPhoto.current) {
      // Photo mode is gone from the page by now, and the buttons are back.
      engineRef.current?.setPhoto(null);
      photoButton.current?.focus({ preventScroll: true });
    }
    wasInPhoto.current = inPhoto;
  }, [inPhoto]);

  useImperativeHandle(ref, () => ({
    focusZone: async (id, o) => engineRef.current?.focusZone(id, o?.zoom, o?.durationMs),
    resetCamera: async o => engineRef.current?.resetCamera(o?.durationMs),
    playEffect: async effect => engineRef.current?.playEffect(effect),
    playTurn: async (events, signal, o) => engineRef.current?.playTurn(events, signal, o),
    screenOf: id => engineRef.current?.screenOf(id) ?? null,
    veil: state => engineRef.current?.veil(state),
    unveil: events => engineRef.current?.unveil(events),
    nextBeat: () => engineRef.current?.nextBeat(),
    setFast: fast => engineRef.current?.setFast(fast),
    peek: (on, o) => engineRef.current?.peek(on, o?.durationMs),
    setCover: top => engineRef.current?.setCover(top),
    setRoom: room => engineRef.current?.setRoom(room),
    openPhoto,
  }), [openPhoto]);

  const ownerOf = useCallback(
    (id: string) => (engineRef.current ? engineRef.current.scene.ownerOf(id) : (gameState.zones[id]?.controller ?? null)),
    [gameState],
  );
  /** A battle is over whose result the player has yet to see: nothing here may give it away. */
  const veiled = engineRef.current?.scene.veiled ?? false;
  /** Where each zone lies on the board. Zones never move. */
  const [places] = useState(() => new Map(new Board(gameState.zones).zones.map(({ id, c }) =>
    [id, { '--x': c.x.toFixed(1), '--y': c.y.toFixed(1) } as CSSProperties])));
  /** Every sign on the map, the same ones in the same order as the picture has them. */
  const signs = useMemo(() => {
    const marks: MarkState = { ...NO_MARKS, targets: validTargets, claimable, threatened, intents, projects, flashpoints, supports };
    return new Map(Object.keys(gameState.zones).map(id =>
      [id, signsOf(factsOf(gameState, id), marks, gameState.playerFaction, gameState.turn)]));
  }, [gameState, validTargets, claimable, threatened, intents, projects, flashpoints, supports]);
  /** The units in sight, one line for each owner. On the full board of the last act the picture has them as one marker. */
  const forces = useMemo(() => {
    return new Map(new Scene(gameState, new Board(gameState.zones)).views().filter(v => v.visible).map(({ geo, groups }) => [geo.id, [...new Set(groups.map(g => g.owner))].map(owner =>
      `${ownerName(gameState, owner)}: ${groups.filter(g => g.owner === owner).map(g => `${g.count} ${UNIT_SPECS[g.type].name.toLowerCase()}`).join(', ')}`)]));
  }, [gameState]);
  /** All there is to say about each zone besides its owner, the most important first. Choosing or pointing changes none of it. */
  const lines = useMemo(() => {
    /** Weather is seen by everybody, the rest waits until the result is out. */
    const known = (id: string): ZoneSign[] => (signs.get(id) ?? []).filter(s => !veiled || s.kind === 'storm' || s.kind === 'ice');
    const linesOf = (id: string): string[] => {
      const all = known(id).filter(s => s.kind !== 'choke');
      const watch = veiled ? undefined : threatened.find(t => t.zoneId === id && t.level === 'watch');
      // Ice that does not stop the player has no sign, only a line.
      const ice = breakersNeeded(gameState, id) > 0 && !all.some(s => s.kind === 'ice') ? iceView(gameState, gameState.playerFaction, id).text : '';
      const route = SEA_ROUTES.find(r => r.zones.includes(id) && routeOpenedOn(gameState, r.id) !== undefined);
      const news = all.filter(s => s.kind !== 'garrison');
      const landmark = veiled ? undefined : landmarkIn(gameState, id);
      return [
        ...(!veiled && nextZones.includes(id) ? [id === nextZones[0] ? 'Your next step is here' : 'Your next step works here too'] : []),
        ...news.map(s => signWords(gameState, id, s)),
        ...(landmark ? [`${landmarkInfo(landmark.id).name}: ${landmarkWorth(gameState, id)} points for whoever holds the zone`] : []),
        ...(watch ? [`${ownerName(gameState, watch.by)} has forces in reach, for the view`] : []),
        ...(!veiled && claimable.includes(id) ? ['You can claim it'] : []),
        ...(ice ? [ice] : []),
        ...(route ? [`${route.name}, open all year: ${closedSeasonLine(gameState) ? 'open for business that pays nothing' : `shipping pays ${Math.round((ICE.routes.shipping - 1) * 100)}% more`}${isRush(gameState, id) ? ', and everybody has noticed' : ''}`] : []),
        // Where ships are worth something and the season says they are not.
        ...(gameState.zones[id].resources.shipping >= 5 && closedSeasonLine(gameState) ? [closedSeasonLine(gameState)] : []),
        ...all.filter(s => s.kind === 'garrison').map(s => signWords(gameState, id, s)),
        ...(veiled ? [] : forces.get(id) ?? []),
      ];
    };
    return new Map(Object.keys(gameState.zones).map(id => [id, linesOf(id)]));
  }, [gameState, signs, forces, veiled, threatened, claimable, nextZones]);
  // The open zone has its card.
  const tip = hovered && hovered !== selectedZone && !playing && !inPhoto ? gameState.zones[hovered] : undefined;
  const tipOwner = tip ? ownerOf(tip.id) : null;

  return (
    <div
      ref={rootRef}
      className={`living-map${hovered ? ' is-over-zone' : ''}${playing ? ' is-playing' : ''}${reducedMotion ? ' is-still' : ''}${inPhoto ? ' is-photo' : ''}`}
      tabIndex={0}
      role="group"
      aria-label="Arctic map. Arrow keys move it, plus and minus zoom. The zones follow as buttons."
    >
      <div ref={stageRef} className="living-map__stage" />
      <div className="living-map__vignette" aria-hidden="true" />

      {tip && (
        <div className="living-map__tip" aria-hidden="true">
          <strong>{tip.name}</strong>
          <span>
            <i style={{ background: factionColor(tipOwner) }} />
            {ownerName(gameState, tipOwner)}, {TYPE_NAMES[tip.type]?.toLowerCase()}
          </span>
          {lines.get(tip.id)?.map(line => <em key={line}>{line}</em>)}
        </div>
      )}

      {legendOpen !== null && (
        <MapLegend
          gameState={gameState} ownerOf={ownerOf} startOpen={legendOpen} signs={veiled ? NOTHING_KNOWN : signs}
          claimable={claimable.length > 0} watched={threatened.some(t => t.level === 'watch')} frontRunner={frontRunner} next={nextZones.length > 0}
          calm={(engineRef.current?.camera.fitZoom ?? 1) * 100 < LOW}
        />
      )}

      <div className="living-map__zoom" data-map-ui>
        {!veiled && (
          <button ref={photoButton} type="button" aria-label="Photo mode" title="Photo mode (P)" onClick={openPhoto}>
            <Icon name="camera" size={20} />
          </button>
        )}
        <button type="button" aria-label="Zoom in" title="Zoom in (+)" onClick={() => engineRef.current?.zoomBy(1.45)}>
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M7 2h2v5h5v2H9v5H7V9H2V7h5z" /></svg>
        </button>
        <button type="button" aria-label="Zoom out" title="Zoom out (-)" onClick={() => engineRef.current?.zoomBy(1 / 1.45)}>
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 7h12v2H2z" /></svg>
        </button>
        <button type="button" aria-label="Show the whole map" title="Show the whole map" onClick={() => !playing && void engineRef.current?.resetCamera()}>
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 2h5v2H4v3H2zM9 2h5v5h-2V4H9zM2 9h2v3h3v2H2zM12 9h2v5H9v-2h3z" /></svg>
        </button>
      </div>

      {photoFailed && (
        <p className="living-map__tip" role="status" data-map-ui>
          Photo mode could not be loaded. Check your connection and try again.
        </p>
      )}
      {Photo && engineRef.current && <Photo engine={engineRef.current} gameState={gameState} onClose={closePhoto} />}

      <ul className="living-map__zones" data-map-ui aria-label="Zones">
        {Object.values(gameState.zones).map(z => (
          <li key={z.id} style={places.get(z.id)}>
            <button
              type="button"
              data-zone={z.id}
              aria-pressed={selectedZone === z.id}
              onFocus={() => {
                engineRef.current?.hover(z.id);
                engineRef.current?.reveal(z.id);
              }}
              onBlur={() => engineRef.current?.hover(null)}
              onClick={() => onZoneSelect(selectedZone === z.id ? null : z.id)}
            >
              {z.name}, {ownerName(gameState, ownerOf(z.id))}
              {z.type === 'chokepoint' ? ', chokepoint' : ''}
              {validTargets.includes(z.id) ? ', valid target' : ''}
              {lines.get(z.id)?.map(line => `. ${line}`).join('')}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
});
