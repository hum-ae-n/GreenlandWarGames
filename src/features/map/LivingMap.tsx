import { forwardRef, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react';
import type { FactionId, GameState } from '../../types/game';
import { ICE, SEA_ROUTES, iceView, isRush, routeOpenedOn } from '../../game/ice';
import { isBlocked } from '../../game/rules';
import { canSee } from '../../game/visibility';
import { Icon } from '../../ui/Icon';
import { factionColor } from '../../ui/factionVisuals';
import { useSettings } from '../settings/settingsStore';
import { MapEngine } from './engine';
import { MapLegend } from './MapLegend';
import { INTENT_WORDS } from './objectiveMarks';
import type { PhotoModeProps } from './PhotoMode';
import type { FlashpointMark, IntentMark, LivingMapProps, MapHandle, ProjectMark, SupportMark, ThreatMark } from './types';
import './LivingMap.css';

const NO_ZONES: string[] = [];
const NO_THREATS: ThreatMark[] = [];
const NO_INTENTS: IntentMark[] = [];
const NO_PROJECTS: ProjectMark[] = [];
const NO_FLASHPOINTS: FlashpointMark[] = [];
const NO_SUPPORTS: SupportMark[] = [];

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
    () => engineRef.current?.setMarks({ selected: selectedZone, targets: validTargets, claimable, threatened, intents, projects, flashpoints, supports }),
    [selectedZone, validTargets, claimable, threatened, intents, projects, flashpoints, supports],
  );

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
    openPhoto,
  }), [openPhoto]);

  const ownerOf = useCallback(
    (id: string) => (engineRef.current ? engineRef.current.scene.ownerOf(id) : (gameState.zones[id]?.controller ?? null)),
    [gameState],
  );
  /** A battle is over whose result the player has yet to see: nothing here may give it away. */
  const veiled = engineRef.current?.scene.veiled ?? false;
  /** What a zone is part of besides its owner, in words. */
  const objectivesIn = (id: string): string[] => (veiled ? [] : [
    ...flashpoints.filter(f => f.zoneId === id).map(f =>
      `Contested: ${f.turnsLeft} ${f.turnsLeft === 1 ? 'turn' : 'turns'} left, ${f.leader ? `${ownerName(gameState, f.leader)} leads` : 'nobody leads'}`),
    ...supports.filter(s => s.zoneId === id).map(s =>
      `${ownerName(gameState, s.by)} has ${s.support}% support here, ${s.voteTurn === null ? 'too late for a vote' : `vote on turn ${s.voteTurn} at the earliest`}`),
    ...projects.filter(p => p.zoneId === id).map(p =>
      `Grand project of ${ownerName(gameState, p.faction)}, ${p.finished ? 'finished' : `stage ${p.paid} of ${p.stages}`}`),
    ...intents.filter(m => m.zoneId === id).map(m =>
      `${ownerName(gameState, m.by)} ${INTENT_WORDS[m.kind]}${m.exact ? ' here' : ', exact place unknown'}`),
  ]);
  /** Ice and sea routes, in words. */
  const waterIn = (id: string): string[] => {
    const { text } = iceView(gameState, gameState.playerFaction, id);
    const route = SEA_ROUTES.find(r => r.zones.includes(id) && routeOpenedOn(gameState, r.id) !== undefined);
    return [
      ...(text ? [text] : []),
      ...(route ? [`${route.name}, open all year: shipping pays ${Math.round((ICE.routes.shipping - 1) * 100)}% more${isRush(gameState, id) ? ', and everybody has noticed' : ''}`] : []),
    ];
  };
  const tip = hovered && !playing && !inPhoto ? gameState.zones[hovered] : undefined;
  const tipOwner = tip ? ownerOf(tip.id) : null;
  const tipThreat = tip && threatened.find(t => t.zoneId === tip.id);
  const tipNote = !tip ? null
    : isBlocked(gameState, tip.id) ? 'Closed by weather'
      : tipThreat ? `${ownerName(gameState, tipThreat.by)} ${tipThreat.level === 'danger' ? 'is about to attack' : 'has forces in reach'}`
        : claimable.includes(tip.id) ? 'You can claim it'
          : !canSee(gameState, gameState.playerFaction, tip.id) ? 'Forces unknown' : null;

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
          {tipNote && <em>{tipNote}</em>}
          {[...waterIn(tip.id), ...objectivesIn(tip.id)].map(line => <em key={line}>{line}</em>)}
        </div>
      )}

      {legendOpen !== null && <MapLegend gameState={gameState} ownerOf={ownerOf} startOpen={legendOpen} />}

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
          <li key={z.id}>
            <button
              type="button"
              aria-pressed={selectedZone === z.id}
              onFocus={() => {
                engineRef.current?.hover(z.id);
                engineRef.current?.reveal(z.id);
              }}
              onBlur={() => engineRef.current?.hover(null)}
              onClick={() => onZoneSelect(selectedZone === z.id ? null : z.id)}
            >
              {z.name}, {ownerName(gameState, ownerOf(z.id))}
              {validTargets.includes(z.id) ? ', valid target' : !veiled && claimable.includes(z.id) ? ', you can claim it' : ''}
              {!veiled && threatened.some(t => t.zoneId === z.id && t.level === 'danger') ? ', attack expected' : ''}
              {isBlocked(gameState, z.id) ? ', closed by weather' : ''}
              {[...waterIn(z.id), ...objectivesIn(z.id)].map(line => `. ${line}`).join('')}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
});
