/**
 * Workbench for the map and the turn film, not part of the game. Run `npx vite --port 5201` and open
 * /src/features/map/dev.html. Query: ?faction=norway&season=winter&ice=60&bare=1&marks=1&routes=nsr&breakers=9&winner=russia
 * &crowd=1 (the fullest board of turn 17) &next=svalbard,fram_strait &style=chart
 */
import { StrictMode, useCallback, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { FactionId, GameState } from '../../types/game';
import type { EventData, EventInput, EventKind, GameEvt } from '../../game/events';
import { Playback } from '../../app/Playback';
import type { PlaybackControls } from '../../app/usePlayback';
import { createInitialGameState } from '../../game/state';
import { CAREER_KEY, emptyProfile } from '../career/profile';
import { updateSettings, useSettings } from '../settings/settingsStore';
import { CROWDED_MARKS, crowdedState } from './devCrowd';
import { LivingMap } from './index';
import type { LivingMapProps, MapEffect, MapHandle } from './index';
import type { RichEffect } from './effects';
import type { MapStyleId } from './styles';
import '../../ui/tokens.css';
import '../../App.css';

const query = new URLSearchParams(location.search);
const player = (query.get('faction') ?? 'usa') as FactionId;

const start = (): GameState => {
  if (query.has('crowd')) return crowdedState(player);
  const s = createInitialGameState(player, 7);
  s.season = query.get('season') === 'winter' ? 'winter' : 'summer';
  s.globalIceExtent = Number(query.get('ice') ?? s.globalIceExtent);
  if (query.has('ice') || query.has('season')) s.zones.kara.contestedBy = ['china'];
  // ?routes=nsr,nwp: open for good. ?breakers=9: icebreakers of the player.
  const routes = query.get('routes')?.split(',') ?? [];
  if (routes.length > 0) s.routesOpened = Object.fromEntries(routes.map(r => [r, 1]));
  if (query.has('breakers')) s.factions[player].resources.icebreakerCapacity = Number(query.get('breakers'));
  if (query.has('marks')) s.blockedZones = { high_arctic_east: 2, lomonosov_ridge: 1 };
  return s;
};

const EFFECTS: Record<string, RichEffect> = {
  claim: { kind: 'claim', zoneId: 'fram_strait', faction: 'russia' },
  capture: { kind: 'capture', zoneId: 'barents_no', faction: 'russia', previousOwner: 'norway', fromZoneId: 'kara' },
  build: { kind: 'build', zoneId: 'alaska', faction: 'usa', unitType: 'surface_fleet' },
  ship: { kind: 'move', path: ['bering_us', 'alaska', 'nsr_east', 'north_pole'], faction: 'usa', unitType: 'icebreaker_combat' },
  plane: { kind: 'move', path: ['norwegian_sea', 'svalbard', 'fram_strait', 'high_arctic_west'], faction: 'norway', unitType: 'aircraft' },
  battle: { kind: 'battle', zoneId: 'barents_no', attacker: 'russia', defender: 'norway', success: true, fromZoneId: 'kara' },
  repelled: { kind: 'battle', zoneId: 'alaska', attacker: 'russia', defender: 'usa', success: false, fromZoneId: 'chukchi_ru' },
  crisis: { kind: 'alert', zoneId: 'giuk_gap', tone: 'crisis' },
  discovery: { kind: 'alert', zoneId: 'greenland_south', tone: 'discovery' },
  environment: { kind: 'alert', zoneId: 'high_arctic_east', tone: 'environment' },
  float: { kind: 'float', zoneId: 'alaska', text: '+25 economy', tone: 'good' },
  tank: { kind: 'build', zoneId: 'kara', faction: 'russia', unitType: 'ground_forces' },
  wing: { kind: 'build', zoneId: 'svalbard', faction: 'norway', unitType: 'aircraft' },
  threat: { kind: 'threat', zoneId: 'alaska', fromZoneId: 'chukchi_ru', faction: 'russia' },
  pact: { kind: 'link', fromZoneId: 'nwp_west', zoneId: 'alaska', faction: 'canada', tone: 'good' },
  pressure: { kind: 'link', fromZoneId: 'kara', zoneId: 'alaska', faction: 'russia', tone: 'bad' },
  work: { kind: 'work', zoneId: 'kara', faction: 'russia' },
  chance: { kind: 'chance', zoneId: 'fram_strait' },
  income: { kind: 'income', zoneIds: ['alaska', 'beaufort_us', 'bering_us'], text: '+61 economy, +15 influence', faction: 'usa' },
  ice: { kind: 'wide', picture: 'ice', rising: false },
  frost: { kind: 'frost', freezes: ['lomonosov_ridge', 'high_arctic_east', 'greenland_north', 'canadian_archipelago'], thaws: ['nsr_east', 'nwp_west', 'kara'] },
  routeNsr: { kind: 'route', routeId: 'nsr' },
  routeNwp: { kind: 'route', routeId: 'nwp' },
  routePole: { kind: 'route', routeId: 'pole' },
  storm: { kind: 'wide', picture: 'storm', rising: false },
  siteStage: { kind: 'project', zoneId: 'beaufort_us', faction: 'usa', paid: 2, stages: 3, status: 'stage' },
  siteDone: { kind: 'project', zoneId: 'beaufort_us', faction: 'usa', paid: 3, stages: 3, status: 'finished' },
  prizeOpen: { kind: 'flashpoint', zoneId: 'high_arctic_east', faction: null, status: 'opened' },
  prizeLead: { kind: 'flashpoint', zoneId: 'high_arctic_east', faction: 'russia', status: 'lead' },
  prizeWon: { kind: 'flashpoint', zoneId: 'high_arctic_east', faction: 'usa', status: 'settled' },
  support: { kind: 'support', zoneId: 'kara', faction: 'china', from: 0.35, to: 0.7 },
  vote: { kind: 'vote', zoneId: 'kara', faction: 'china', previousOwner: 'russia' },
  muster: {
    kind: 'muster', zoneId: 'chukchi_ru', faction: 'usa', defender: 'russia', operation: 'invasion',
    routes: [{ path: ['alaska', 'bering_us', 'chukchi_ru'], units: ['surface_fleet', 'ground_forces'] }, { path: ['nsr_east', 'chukchi_ru'], units: ['aircraft'] }],
  },
  musterBlockade: {
    kind: 'muster', zoneId: 'fram_strait', faction: 'norway', defender: 'russia', operation: 'blockade',
    routes: [{ path: ['svalbard', 'fram_strait'], units: ['surface_fleet', 'submarine', 'icebreaker_combat'] }],
  },
  nuclear: { kind: 'wide', picture: 'nuclear', rising: true },
  ambition: { kind: 'realm', faction: 'russia', zoneIds: ['murmansk', 'kara', 'laptev', 'east_siberian', 'chukchi_ru', 'nsr_west', 'nsr_east'], mood: 'ambition' },
  countdown: { kind: 'realm', faction: 'russia', zoneIds: ['murmansk', 'kara', 'laptev', 'east_siberian', 'chukchi_ru', 'nsr_west', 'nsr_east'], mood: 'countdown' },
};

const evt = <K extends EventKind>(i: number, e: Omit<EventInput<K>, 'text'> & { data: EventData[K] }): GameEvt => ({
  id: `dev_${i}`, turn: 2, scope: e.actor === 'world' ? 'world' : 'rival', importance: 2, text: '', ...e,
}) as unknown as GameEvt;

const demoTurn = (): GameEvt[] => [
  evt<'build'>(1, { kind: 'build', actor: 'canada', title: '', zoneId: 'beaufort_ca', data: { unitId: 'x', unitType: 'submarine' } }),
  evt<'claim'>(2, { kind: 'claim', actor: 'russia', title: '', zoneId: 'north_pole', data: { previousOwner: null } }),
  evt<'claim'>(3, { kind: 'claim', actor: 'russia', title: '', zoneId: 'high_arctic_east', data: { previousOwner: null } }),
  evt<'move'>(4, { kind: 'move', actor: 'russia', title: '', zoneId: 'nsr_east', data: { unitIds: [], unitType: 'aircraft', path: ['laptev', 'east_siberian', 'chukchi_ru', 'nsr_east'] } }),
  evt<'battle'>(5, {
    kind: 'battle', actor: 'russia', target: 'norway', title: '', zoneId: 'barents_no', importance: 3,
    data: {
      attacker: 'russia', defender: 'norway', operation: 'invasion', zoneId: 'barents_no', success: true, captured: true, odds: 60,
      attackerUnits: ['surface_fleet', 'ground_forces', 'aircraft'], defenderUnits: ['surface_fleet', 'submarine'], losses: [],
      description: '', worldReaction: '', tensionChange: 0, legitimacyCost: 0,
    },
  }),
  evt<'capture'>(6, { kind: 'capture', actor: 'russia', target: 'norway', title: '', zoneId: 'barents_no', data: { previousOwner: 'norway', fromZoneId: 'kara' } }),
  evt<'claim'>(7, { kind: 'claim', actor: 'denmark', title: '', zoneId: 'fram_strait', data: { previousOwner: null } }),
  evt<'environment'>(8, { kind: 'environment', actor: 'world', title: 'A polar storm closes the Lomonosov Ridge', zoneId: 'lomonosov_ridge', data: { name: 'storm', iceChange: 0 } }),
  evt<'threat'>(9, { kind: 'threat', actor: 'russia', target: 'usa', title: '', zoneId: 'alaska', data: { by: 'russia', zoneId: 'alaska' } }),
  evt<'income'>(10, { kind: 'income', actor: 'usa', title: 'Income: +61 economy, +15 influence', data: { delta: {} } }),
];

const marks: Pick<LivingMapProps, 'claimable' | 'threatened' | 'intents' | 'projects' | 'flashpoints' | 'supports'> = query.has('crowd') ? CROWDED_MARKS : query.has('marks') ? {
  claimable: ['north_pole', 'high_arctic_west'],
  threatened: [{ zoneId: 'alaska', by: 'russia', level: 'danger' }, { zoneId: 'beaufort_us', by: 'canada', level: 'watch' }],
  intents: [
    { by: 'russia', kind: 'strike', zoneId: 'svalbard', exact: true }, { by: 'china', kind: 'court', zoneId: 'nsr_west', exact: false },
    { by: 'canada', kind: 'project', zoneId: 'nwp_west', exact: true }, { by: 'denmark', kind: 'fortify', zoneId: 'greenland_south', exact: false },
    { by: 'eu', kind: 'contest', zoneId: 'giuk_gap', exact: false },
  ],
  projects: [
    { projectId: 'a', zoneId: 'kara', faction: 'russia', paid: 1, stages: 3, finished: false },
    { projectId: 'b', zoneId: 'beaufort_us', faction: 'usa', paid: 2, stages: 3, finished: false },
    { projectId: 'c', zoneId: 'norwegian_sea', faction: 'norway', paid: 3, stages: 3, finished: true },
  ],
  flashpoints: [{ zoneId: 'high_arctic_east', leader: 'russia', turnsLeft: 3 }, { zoneId: 'giuk_gap', leader: null, turnsLeft: 1 }],
  supports: [
    { zoneId: 'kara', by: 'china', support: 70, voteTurn: 6, mine: false }, { zoneId: 'kara', by: 'eu', support: 35, voteTurn: 8, mine: false },
    { zoneId: 'bering_us', by: 'russia', support: 35, voteTurn: 7, mine: true }, { zoneId: 'nsr_east', by: 'usa', support: 90, voteTurn: 5, mine: true },
  ],
} : {};

const NEXT = query.get('next')?.split(',') ?? [];
// The workbench has a career in which everything is open.
if (query.has('style')) {
  localStorage.setItem(CAREER_KEY, JSON.stringify({ ...emptyProfile(), played: 9, won: 3, endings: ['points', 'economic', 'military'] }));
  updateSettings({ mapStyle: query.get('style') as MapStyleId });
}

const Bench = () => {
  const [state, setState] = useState(start);
  const [zone, setZone] = useState<string | null>(null);
  const [targets, setTargets] = useState<string[]>([]);
  const [on, setOn] = useState(true);
  const map = useRef<MapHandle>(null);
  const abort = useRef<AbortController | null>(null);
  const [playing, setPlaying] = useState(false);
  const settings = useSettings();
  const controls = useMemo<PlaybackControls>(() => ({
    next: () => map.current?.nextBeat(),
    setFast: fast => map.current?.setFast(fast),
    skipAll: () => abort.current?.abort(),
  }), []);

  const play = useCallback(async (e: RichEffect) => map.current?.playEffect(e as MapEffect), []);
  const turn = useCallback(async () => {
    const next: GameState = structuredClone(state);
    next.turn++;
    next.season = next.season === 'summer' ? 'winter' : 'summer';
    next.globalIceExtent -= 4;
    const own = (id: string, f: FactionId) => {
      next.zones[id].controller = f;
      next.zones[id].militaryPresence = { [f]: 10 };
    };
    own('north_pole', 'russia');
    own('high_arctic_east', 'russia');
    own('barents_no', 'russia');
    own('fram_strait', 'denmark');
    setState(next);
    setPlaying(true);
    abort.current = new AbortController();
    await new Promise(r => setTimeout(r, 0));
    const t = performance.now();
    await map.current?.playTurn(demoTurn(), abort.current.signal, { state: next });
    setPlaying(false);
    return performance.now() - t;
  }, [state]);

  Object.assign(window, { bench: { play, turn, map, abort: () => abort.current?.abort(), setOn, setState, setTargets, setZone, updateSettings, EFFECTS } });

  return (
    <div style={{ position: 'fixed', inset: 0, display: 'flex', flexDirection: 'column', background: '#000', font: '13px system-ui' }}>
      {!query.has('bare') && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, padding: 6 }}>
          {Object.entries(EFFECTS).map(([k, e]) => <button key={k} onClick={() => void play(e)}>{k}</button>)}
          <button onClick={() => void turn()}>play turn</button>
          <button onClick={() => abort.current?.abort()}>abort</button>
          <button onClick={() => setTargets(t => (t.length ? [] : ['north_pole', 'high_arctic_west', 'nsr_east']))}>targets</button>
          <button onClick={() => void map.current?.focusZone('svalbard', { zoom: 2 })}>focus</button>
          <button onClick={() => setState(s => ({ ...s, season: s.season === 'summer' ? 'winter' : 'summer' }))}>season</button>
          <button onClick={() => updateSettings({ reducedMotion: !settings.reducedMotion })}>reduced motion: {String(settings.reducedMotion)}</button>
          <button onClick={() => updateSettings({ speed: settings.speed === 'normal' ? 'fast' : settings.speed === 'fast' ? 'instant' : 'normal' })}>speed: {settings.speed}</button>
          <button onClick={() => setOn(!on)}>mount</button>
        </div>
      )}
      <div style={{ position: 'relative', flex: 1 }}>
        {on && <LivingMap ref={map} gameState={state} selectedZone={zone} onZoneSelect={setZone} validTargets={targets} frontRunner={query.get('winner') as FactionId | null} nextZones={NEXT} {...marks} />}
      </div>
      {playing && <Playback game={state} what="turn" controls={controls} />}
    </div>
  );
};

createRoot(document.getElementById('root')!).render(<StrictMode><Bench /></StrictMode>);
