import { Suspense, useCallback, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { FactionId } from '../types/game';
import { Advisor } from '../components/Advisor';
import { Dashboard } from '../components/Dashboard';
import type { MapHandle } from '../features/map/types';
import type { GameSession } from '../game/session';
import { Icon } from '../ui/Icon';
import type { IconName } from '../ui/Icon';
import { useCompact, useNarrow } from '../ui/useMediaQuery';
import { CommandBar, MoreMenu, TabBar } from './CommandBar';
import type { DockTab, SheetId } from './CommandBar';
import { talkTo } from './leaderLines';
import { MapStage } from './MapStage';
import { getsDialog } from './moments';
import { Playback } from './Playback';
import { ActionPanel, MilitaryPanel, ToastStack, TurnLog } from './slots';
import { dispatch, showMoment, useApp } from './store';
import { TopBar } from './TopBar';
import { usePlayback } from './usePlayback';
import type { GameEvt } from '../game/events';
import './GameLayout.css';

const DOCK_TABS: { id: DockTab; icon: IconName; label: string }[] = [
  { id: 'actions', icon: 'actions', label: 'Actions' },
  { id: 'military', icon: 'military', label: 'Military' },
  { id: 'log', icon: 'log', label: 'Log' },
];
const WORLD_TAB = { id: 'world', icon: 'world', label: 'World' } as const;

const SHEET_TITLES: Record<SheetId, string> = {
  world: 'World', actions: 'Actions', military: 'Military', log: 'Log', more: 'More',
};

const NO_TARGETS: string[] = [];
const NO_EVENTS: GameEvt[] = [];
const FOLLOW_MS = 500;

const sameList = (a: string[], b: string[]): boolean => a.length === b.length && a.every((id, i) => id === b[i]);

/** The whole match screen. Mount it with a new key for each match and it starts clean. */
export const GameLayout: React.FC<{ session: GameSession }> = ({ session }) => {
  const { game } = session;
  const compact = useCompact();
  const narrow = useNarrow();
  const presenting = useApp(app => app.presenting);
  const lastEvents = useApp(app => app.lastEvents);
  const notice = useApp(app => app.notice);
  const news = useMemo(
    () => (presenting ? NO_EVENTS : lastEvents.filter(evt => !getsDialog(evt, game.playerFaction))),
    [presenting, lastEvents, game.playerFaction],
  );

  const mapRef = useRef<MapHandle>(null);
  const skipPlayback = usePlayback(mapRef);

  const [selectedZone, setSelectedZone] = useState<string | null>(null);
  const [dockTab, setDockTab] = useState<DockTab>('actions');
  const [sheet, setSheet] = useState<SheetId | null>(null);
  const [planTarget, setPlanTarget] = useState<string | null>(null);
  const [validTargets, setTargets] = useState(NO_TARGETS);

  const onValidTargets = useCallback(
    (zoneIds: string[]) => setTargets(current => (sameList(current, zoneIds) ? current : zoneIds)),
    [],
  );

  // The World tab only exists while the left column does not.
  const tab: DockTab = dockTab === 'world' && !narrow ? 'actions' : dockTab;
  const planning = (compact ? sheet : tab) === 'military';

  // While targets are marked the planner is what a target opens; any other zone still shows its orders.
  const zoneBar = compact ? !sheet : !selectedZone || !validTargets.includes(selectedZone);

  const showSection = (next: SheetId | null): void => {
    if (next !== 'military') {
      setPlanTarget(null);
      setTargets(NO_TARGETS);
    }
    if (compact) setSheet(next);
    else if (next && next !== 'more') setDockTab(next);
  };

  const findZone = (zoneId: string): void => {
    void mapRef.current?.focusZone(zoneId, { durationMs: FOLLOW_MS });
  };

  const selectZone = (zoneId: string | null): void => {
    setSelectedZone(zoneId);
    if (!zoneId) return;
    if (planning) {
      if (validTargets.includes(zoneId)) setPlanTarget(zoneId);
      return;
    }
    if (compact) {
      setSheet(null);
      // The zone bar takes the lower part of a phone screen, so bring the zone out from under it.
      findZone(zoneId);
    }
  };

  const focusFromLog = (zoneId: string): void => {
    if (compact) setSheet(null);
    setSelectedZone(zoneId);
    findZone(zoneId);
  };

  const planOperation = (zoneId: string): void => {
    showSection('military');
    setPlanTarget(zoneId);
  };

  const talk = (faction: FactionId): void => {
    const moment = talkTo(game, faction);
    if (moment) showMoment(moment);
  };

  const world = (
    <>
      <Dashboard game={game} onTalk={talk} />
      <Advisor session={session} selectedZone={selectedZone} startOpen={!compact} />
    </>
  );

  const section = (id: SheetId): ReactNode => {
    switch (id) {
      case 'world': return world;
      case 'actions': return <ActionPanel session={session} dispatch={dispatch} selectedZone={selectedZone} />;
      case 'military':
        return (
          <MilitaryPanel
            session={session}
            dispatch={dispatch}
            selectedZone={selectedZone}
            planTarget={planTarget}
            onPlanTargetChange={setPlanTarget}
            onValidTargets={onValidTargets}
          />
        );
      case 'log': return <TurnLog log={game.log ?? NO_EVENTS} currentTurn={game.turn} onZoneFocus={focusFromLog} />;
      case 'more': return <MoreMenu session={session} onPick={() => setSheet(null)} />;
    }
  };

  const loading = <p className="shell__loading">Loading…</p>;

  return (
    <div className={`shell${presenting ? ' is-presenting' : ''}${compact ? ' shell--compact' : narrow ? ' shell--narrow' : ''}`}>
      <TopBar session={session} compact={compact} />

      {!narrow && !compact && <aside className="shell__left" aria-label="World">{world}</aside>}

      <MapStage
        ref={mapRef}
        session={session}
        selectedZone={selectedZone}
        onZoneSelect={selectZone}
        validTargets={validTargets}
        onPlanOperation={planOperation}
        onFindZone={findZone}
        showZoneBar={zoneBar}
      />

      {!compact && (
        <aside className="shell__dock">
          <div className="shell__tabs" role="tablist" aria-label="Sections">
            {(narrow ? [...DOCK_TABS, WORLD_TAB] : DOCK_TABS).map(({ id, icon, label }) => (
              <button key={id} role="tab" aria-selected={tab === id} onClick={() => showSection(id)}>
                <Icon name={icon} size={18} />
                {label}
              </button>
            ))}
          </div>
          <div className="shell__section" role="tabpanel" aria-label={SHEET_TITLES[tab]}>
            <Suspense fallback={loading}>{section(tab)}</Suspense>
          </div>
        </aside>
      )}

      {compact && sheet && (
        <section className="shell__sheet" aria-label={SHEET_TITLES[sheet]}>
          <div className="shell__sheet-head">
            <h2>{SHEET_TITLES[sheet]}</h2>
            <button className="ui-icon-btn" onClick={() => showSection(null)} aria-label={`Close ${SHEET_TITLES[sheet]}`}>
              <Icon name="close" />
            </button>
          </div>
          <div className="shell__section">
            <Suspense fallback={loading}>{section(sheet)}</Suspense>
          </div>
        </section>
      )}

      {compact
        ? <TabBar session={session} open={sheet} onOpen={showSection} />
        : <CommandBar session={session} />}

      {presenting && <Playback game={game} what={presenting} onSkip={skipPlayback} />}
      <div className={`shell__toasts${zoneBar && selectedZone ? ' is-raised' : ''}${presenting ? ' is-away' : ''}`}>
        <ToastStack events={news} notice={notice} />
      </div>
    </div>
  );
};

export default GameLayout;
