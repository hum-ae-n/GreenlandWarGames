import { Fragment, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, ReactNode, RefObject } from 'react';
import { Advisor } from '../components/Advisor';
import { Dashboard } from '../components/Dashboard';
import { LANDMARKS_NEAR, LandmarkCard, preloadLandmarks } from '../features/landmarks';
import type { MapHandle } from '../features/map/types';
import { OpportunityCards } from '../features/opportunities';
import { ScenarioCard } from '../features/scenario';
import { lastFinishedTurn } from '../features/news/calendar';
import { knownLog } from '../features/feedback/knownLog';
import { TurnVoice, focusInto, stepZone, useShortcuts, zonesOfInterest } from '../features/shortcuts';
import type { ShortcutSection } from '../features/shortcuts';
import { NoActionsNote } from '../features/zone/OrderBits';
import { ACT_STARTS } from '../game/acts';
import type { GameEvt } from '../game/events';
import { openOffers } from '../game/opportunities';
import { apAllowance, apOf } from '../game/rules';
import type { GameSession } from '../game/session';
import { claimableZones, threatsTo } from '../game/threats';
import { Icon } from '../ui/Icon';
import type { IconName } from '../ui/Icon';
import { useDragHandle } from '../ui/useDragHandle';
import { useCompact, useNarrow, useTickerRoom } from '../ui/useMediaQuery';
import { CommandBar, MoreMenu, OfferBadge, TabBar, offersWaiting, requestEndTurn } from './CommandBar';
import type { SectionId } from './CommandBar';
import { useGuideOn } from '../features/guide/progress';
import type { GuideScene } from '../features/guide/steps';
import { endIsNear, onShowZone } from './hud';
import { MapStage } from './MapStage';
import type { BarInset } from './MapStage';
import { MatchRulesList } from './MatchRules';
import { getsDialog } from './moments';
import {
  ActionPanel, FlashpointCard, GoalTray, Guide, MilitaryPanel, NewsTicker, Playback, ToastStack, TurnLog, TurnSlip, preloadMatchEnd,
  preloadAnswers, preloadBattle, preloadCards, preloadDialogs, preloadProjects,
} from './slots';
import { dismissSlip, dispatch, openBriefing, openDossier, openFrontPage, openPanel, undoOrder, useApp } from './store';
import { TopBar } from './TopBar';
import { useBattlePending, usePlayback } from './usePlayback';
import './GameLayout.css';

const DOCK_TABS: { id: SectionId; icon: IconName; label: string }[] = [
  { id: 'actions', icon: 'actions', label: 'Actions' },
  { id: 'military', icon: 'military', label: 'Military' },
  { id: 'log', icon: 'log', label: 'Log' },
];
/** Without the World column and the tools in the top bar, the dock takes both in. */
const NARROW_TABS: typeof DOCK_TABS = [
  { id: 'world', icon: 'world', label: 'World' },
  ...DOCK_TABS,
  { id: 'more', icon: 'more', label: 'More' },
];

const SECTION_TITLES: Record<SectionId, string> = {
  world: 'World', actions: 'Actions', military: 'Military', log: 'Log', more: 'More',
};

const NO_TARGETS: string[] = [];
const NO_EVENTS: GameEvt[] = [];
const FOLLOW_MS = 500;
const NEWS_TURNS = 3;
/** Two turns before the first act that has a card. */
const CARDS_FROM = ACT_STARTS[2] - 2;

/** Puts the keyboard back on the map when it was in the slip. */
const closeSlip = (): void => {
  const inside = document.activeElement?.closest('.slip');
  dismissSlip();
  if (inside) focusInto('.living-map');
};

const GHOST_MS = 400;

/**
 * The map answers when the finger leaves it, and the browser sends the click of the same tap a moment later. By then the
 * card of the zone is open and another button can lie under the finger, so that one click is dropped.
 */
const dropGhostClick = (): void => {
  if (window.event?.type !== 'pointerup') return;
  const stop = (): void => {
    window.clearTimeout(timer);
    document.removeEventListener('click', onClick, true);
  };
  const onClick = (event: MouseEvent): void => {
    stop();
    event.preventDefault();
    event.stopPropagation();
  };
  const timer = window.setTimeout(stop, GHOST_MS);
  document.addEventListener('click', onClick, true);
};

const sameList = (a: string[], b: string[]): boolean => a.length === b.length && a.every((id, i) => id === b[i]);

/**
 * On an upright phone a sheet takes the lower part of the screen. The map then ends where the sheet begins, however high
 * that is, and shows the zone that matters in what is left. On its side the sheet stands beside the map (the stylesheet).
 */
const useSheetRoom = (
  shell: RefObject<HTMLDivElement>, sheet: RefObject<HTMLElement>, map: RefObject<MapHandle>, up: boolean, zoneId: string | null,
): void => {
  useLayoutEffect(() => {
    const root = shell.current;
    if (!root) return;
    const element = sheet.current;
    const upright = window.matchMedia('(min-height: 501px)');
    const giveBack = (): void => {
      root.style.removeProperty('--sheet-room');
      map.current?.peek(null);
    };
    if (!up || !element) return giveBack();
    const take = (): void => {
      if (!upright.matches) return giveBack();
      root.style.setProperty('--sheet-room', `${element.offsetHeight}px`);
      // The map has its new size by now, so the camera can aim at what is left of it.
      map.current?.peek({ zoneId });
    };
    take();
    const observer = new ResizeObserver(take);
    observer.observe(element);
    return () => observer.disconnect();
  }, [shell, sheet, map, up, zoneId]);
};

/** The goals of a phone lie over the map. It is told how far, so that the camera keeps the board clear of them. */
const useGoalsCover = (shell: RefObject<HTMLDivElement>, map: RefObject<MapHandle>, active: boolean): void => {
  useEffect(() => {
    const root = shell.current;
    if (!root || !active) return;
    let watched: Element | null = null;
    let waiting = 0;
    const sizes = new ResizeObserver(() => tell());
    const tell = (): void => {
      window.cancelAnimationFrame(waiting);
      const field = root.querySelector('.stage__map');
      // The map is fetched after the screen is there.
      if (!map.current || !field) {
        waiting = window.requestAnimationFrame(tell);
        return;
      }
      const goals = root.querySelector(':scope > .gt--compact');
      if (goals !== watched) {
        if (watched) sizes.unobserve(watched);
        if (goals) sizes.observe(goals);
        watched = goals;
      }
      // Under a sheet, a film or their own open list the goals say nothing about the room of the board.
      const sheet = root.querySelector(':scope > .shell__sheet') !== null;
      if ((sheet && window.matchMedia('(min-height: 501px)').matches) || root.classList.contains('is-presenting')) return;
      if (goals?.classList.contains('is-open')) return;
      const under = field.getBoundingClientRect();
      const over = goals?.getBoundingClientRect();
      // Narrow ones stand beside the board, on a phone on its side. Wide ones lie on its upper edge.
      map.current.setCover(over && over.width >= under.width * 0.55 ? over.bottom - under.top : 0);
    };
    const children = new MutationObserver(tell);
    children.observe(root, { childList: true });
    tell();
    return () => {
      window.cancelAnimationFrame(waiting);
      children.disconnect();
      sizes.disconnect();
    };
  }, [shell, map, active]);
};

/** The whole match screen. Mount it with a new key for each match and it starts clean. */
export const GameLayout: React.FC<{ session: GameSession }> = ({ session }) => {
  const { game } = session;
  const tickerRoom = useTickerRoom();
  const compact = useCompact();
  /** The strip with the news runs through the first turns. After that it is a button, unless the player has opened it. */
  const [news, setNews] = useState<boolean | null>(null);
  const newsOpen = news ?? game.turn <= NEWS_TURNS;
  const narrow = useNarrow();
  const presenting = useApp(app => app.presenting);
  const lastEvents = useApp(app => app.lastEvents);
  const notice = useApp(app => app.notice);
  const slip = useApp(app => app.slip);
  const undone = useApp(app => app.undone);
  /** Nothing else has the stage: no film, no moment, no panel. */
  const free = useApp(app => app.presenting === null && app.moment === null && app.panel === null);
  const guided = useGuideOn(session);
  /** What the walkthrough may talk about. A cut scene, a leader, a question and a panel have the player to themselves. */
  const guideScene = useApp((app): GuideScene => {
    if (app.presenting) return app.presenting === 'turn' ? 'film' : 'none';
    if (app.moment) return app.moment.kind === 'briefing' ? 'briefing' : 'none';
    return app.panel ? 'none' : 'map';
  });
  // How a battle ended is told by its scene. Until then the lists keep their old numbers and nothing pops up.
  const pending = useBattlePending();
  const told = useRef(session);
  if (!pending) told.current = session;
  const messages = useMemo(
    () => (presenting || pending ? NO_EVENTS : lastEvents.filter(evt => !getsDialog(evt, game.playerFaction))),
    [presenting, pending, lastEvents, game.playerFaction],
  );

  const mapRef = useRef<MapHandle>(null);
  const shellRef = useRef<HTMLDivElement>(null);
  const playback = usePlayback(mapRef);

  const [selectedZone, setSelectedZone] = useState<string | null>(null);
  const [dockTab, setDockTab] = useState<SectionId>('actions');
  const [sheet, setSheet] = useState<SectionId | null>(null);
  const [planTarget, setPlanTarget] = useState<string | null>(null);
  const [validTargets, setTargets] = useState(NO_TARGETS);
  const [bar, setBar] = useState<BarInset>({ bottom: 0, right: 0 });
  /** The top bar has sent the player to the landmarks, and the list is not there yet. */
  const [seekLandmark, setSeekLandmark] = useState(false);
  const sheetRef = useRef<HTMLElement>(null);

  const claimable = useMemo(() => claimableZones(game, game.playerFaction), [game]);
  const offers = useMemo(() => openOffers(game), [game]);
  const log = useMemo(
    () => knownLog(game.log ?? NO_EVENTS, game.playerFaction, Object.fromEntries(Object.values(game.zones).map(z => [z.id, z.controller]))),
    [game],
  );
  const threats = useMemo(() => threatsTo(game, game.playerFaction), [game]);

  const underway = game.turn > 1 || apOf(game, game.playerFaction) < apAllowance(game, game.playerFaction);
  useEffect(() => {
    if (!underway) return;
    preloadDialogs();
    preloadAnswers();
    preloadProjects();
  }, [underway]);
  const cardsNear = game.turn >= CARDS_FROM;
  useEffect(() => {
    if (cardsNear) preloadCards();
  }, [cardsNear]);
  const landmarksNear = game.turn >= LANDMARKS_NEAR;
  useEffect(() => {
    if (!landmarksNear) return;
    preloadLandmarks();
  }, [landmarksNear]);
  useEffect(() => {
    if (endIsNear(session)) preloadMatchEnd();
  }, [session]);

  const onValidTargets = useCallback(
    (zoneIds: string[]) => setTargets(current => (sameList(current, zoneIds) ? current : zoneIds)),
    [],
  );

  // World and More are only tabs while the column and the tools they replace are missing.
  const tabs = narrow ? NARROW_TABS : DOCK_TABS;
  const tab = tabs.some(t => t.id === dockTab) ? dockTab : 'actions';
  const planning = (compact ? sheet : tab) === 'military';

  const mayFight = planning || game.turn > 1;
  useEffect(() => {
    if (mayFight) preloadBattle();
  }, [mayFight]);

  // While targets are marked the planner is what a target opens; any other zone still shows its orders.
  const zoneBar = compact ? !sheet : !selectedZone || !validTargets.includes(selectedZone);

  const showSection = (next: SectionId | null): void => {
    if (next !== 'military') {
      setPlanTarget(null);
      setTargets(NO_TARGETS);
    }
    if (compact) setSheet(next);
    else if (next) setDockTab(next);
  };

  const findZone = (zoneId: string): void => {
    void mapRef.current?.focusZone(zoneId, { durationMs: FOLLOW_MS });
  };

  const selectZone = (zoneId: string | null): void => {
    dropGhostClick();
    setSelectedZone(zoneId);
    if (!zoneId) return;
    // Whoever has moved on has read the note.
    closeSlip();
    if (planning) {
      if (validTargets.includes(zoneId)) setPlanTarget(zoneId);
      return;
    }
    // The map flies there by itself.
    if (compact) setSheet(null);
  };

  const goToZone = (zoneId: string): void => {
    if (compact) showSection(null);
    setSelectedZone(zoneId);
    closeSlip();
    // The map flies to a new choice by itself. This brings back one that was chosen before.
    findZone(zoneId);
  };

  // On a phone the walkthrough starts a new turn at the bare map, where its next lights are.
  const ending = presenting === 'turn';
  useEffect(() => {
    if (!ending || !guided || !compact) return;
    setSheet(null);
    setSelectedZone(null);
  }, [ending, guided, compact]);

  // Dialogs over the map can point at a zone too. The latest version is kept, so it registers only once.
  const latestGoTo = useRef(goToZone);
  latestGoTo.current = goToZone;
  useEffect(() => onShowZone(zoneId => latestGoTo.current(zoneId)), []);

  // No window opens after a quiet turn, so nothing gives the keyboard its place back. The map takes it.
  const slipShown = slip !== null && free;
  useEffect(() => {
    if (slipShown && document.activeElement === document.body) focusInto('.living-map');
  }, [slipShown]);

  const sheetDrag = useDragHandle(sheetRef, direction => {
    if (direction === 'down') showSection(null);
  });

  const planOperation = (zoneId: string): void => {
    showSection('military');
    setPlanTarget(zoneId);
  };

  // The target of an attack goes before the zone that was chosen on the map.
  useSheetRoom(shellRef, sheetRef, mapRef, compact && sheet !== null && !presenting, (sheet === 'military' ? planTarget : null) ?? selectedZone);
  useGoalsCover(shellRef, mapRef, compact);

  const openByKey = (id: ShortcutSection): void => {
    if (id !== 'actions' && id !== 'military' && id !== 'log') return openPanel(id);
    showSection(id);
    focusInto('.shell__section');
  };

  useShortcuts({
    endTurn: () => requestEndTurn(session),
    undo: undoOrder,
    zone: step => {
      const zoneId = stepZone(zonesOfInterest(game, threats, claimable), selectedZone, step);
      if (!zoneId) return;
      goToZone(zoneId);
      focusInto('.stage__zone-body');
    },
    section: openByKey,
    photo: () => mapRef.current?.openPhoto(),
    list: () => openPanel('shortcuts'),
    close: () => {
      if (slip && !sheet) return closeSlip();
      if (sheet) showSection(null);
      else selectZone(null);
      focusInto('.living-map');
    },
  }, free);

  const world = (
    <>
      {(compact || narrow) && <MatchRulesList game={game} />}
      <Dashboard
        session={told.current}
        onRival={openDossier}
        onShowZone={goToZone}
        onOpenOffers={() => showSection('actions')}
      />
      <Advisor session={told.current} selectedZone={selectedZone} onShowZone={goToZone} />
    </>
  );

  const section = (id: SectionId): ReactNode => {
    switch (id) {
      case 'world': return world;
      case 'actions':
        return (
          // What these lists say about the last order goes when it is taken back.
          <Fragment key={undone}>
            <ScenarioCard session={session} />
            <NoActionsNote game={game} dispatch={dispatch} />
            <FlashpointCard session={session} onShowZone={goToZone} />
            <OpportunityCards session={session} dispatch={dispatch} onShowZone={goToZone} />
            <LandmarkCard session={session} dispatch={dispatch} onShowZone={goToZone} wanted={seekLandmark} onFound={() => setSeekLandmark(false)} />
            <ActionPanel session={session} dispatch={dispatch} selectedZone={selectedZone} onShowZone={goToZone} />
          </Fragment>
        );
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
      case 'log':
        return (
          <>
            {lastFinishedTurn(game) > 0 && (
              <button type="button" className="ui-btn shell__briefing" onClick={openBriefing}>
                <Icon name="log" size={16} />Briefing of turn {lastFinishedTurn(game)}
              </button>
            )}
            <TurnLog log={log} currentTurn={game.turn} onZoneFocus={goToZone} onOpenFrontPage={openFrontPage} />
          </>
        );
      case 'more': return <MoreMenu session={session} withPanels={compact} onPick={() => setSheet(null)} />;
    }
  };

  const loading = <p className="shell__loading">Loading…</p>;

  return (
    <div
      ref={shellRef}
      className={`shell${presenting ? ' is-presenting' : ''}${compact ? ' shell--compact' : narrow ? ' shell--narrow' : ''}`}
      style={{ '--bar-bottom': `${bar.bottom}px`, '--bar-right': `${bar.right}px` } as CSSProperties}
    >
      <TopBar
        session={told.current}
        small={compact || narrow}
        onOpenWorld={() => showSection(compact && sheet === 'world' ? null : 'world')}
        onOpenLandmarks={() => { setSeekLandmark(true); showSection('actions'); }}
      />

      {!narrow && !compact && <aside className="shell__left" aria-label="World">{world}</aside>}

      <MapStage
        ref={mapRef}
        session={session}
        selectedZone={selectedZone}
        onZoneSelect={selectZone}
        validTargets={validTargets}
        claimable={claimable}
        threatened={threats}
        onPlanOperation={planOperation}
        showZoneBar={zoneBar}
        compact={compact}
        // The strip would tell the turn's news before the map does.
        ticker={tickerRoom && !presenting && newsOpen ? (
          <>
            <NewsTicker session={session} />
            <button type="button" className="stage__news-off" aria-label="Fold the news" title="Fold the news" onClick={() => setNews(false)}><Icon name="close" size={14} /></button>
          </>
        ) : undefined}
        onNews={tickerRoom && !presenting && !newsOpen ? () => setNews(true) : undefined}
        onBarSize={setBar}
      />

      {(compact || narrow) && !sheet && !presenting && (
        <GoalTray
          session={told.current}
          compact
          hold={!free}
          onShowZone={goToZone}
          onOpenRace={() => openPanel('objectives')}
          onOpenPlace={place => (place === 'actions' ? showSection('actions') : openPanel(place))}
        />
      )}

      {!compact && (
        <aside className="shell__dock">
          <div className="shell__tabs" role="tablist" aria-label="Sections">
            {tabs.map(({ id, icon, label }) => (
              <button
                key={id} role="tab" aria-selected={tab === id} aria-label={label} aria-description={id === 'actions' ? offersWaiting(offers.length) : undefined}
                data-guide={id === 'actions' ? 'actions' : undefined} onClick={() => showSection(id)}
              >
                <Icon name={icon} size={18} />
                {label}
                {id === 'actions' && <OfferBadge count={offers.length} />}
              </button>
            ))}
          </div>
          <div className="shell__section" role="tabpanel" aria-label={SECTION_TITLES[tab]}>
            <Suspense fallback={loading}>{section(tab)}</Suspense>
          </div>
        </aside>
      )}

      {compact && sheet && (
        <section ref={sheetRef} className="shell__sheet" aria-label={SECTION_TITLES[sheet]}>
          <div className="shell__sheet-head" {...sheetDrag}>
            <h2>{SECTION_TITLES[sheet]}</h2>
            <button className="ui-icon-btn" onClick={() => showSection(null)} aria-label={`Close ${SECTION_TITLES[sheet]}`}>
              <Icon name="close" />
            </button>
          </div>
          <div className="shell__section">
            <Suspense fallback={loading}>{section(sheet)}</Suspense>
          </div>
        </section>
      )}

      {compact
        ? <TabBar session={session} offers={offers.length} open={sheet} onOpen={showSection} />
        : <CommandBar session={session} />}

      {slip && (
        <Suspense fallback={null}>
          <TurnSlip
            key={slip.key} slip={slip} session={session} visible={free && !sheet}
            onDismiss={closeSlip} onOpenBriefing={openBriefing} onShowZone={goToZone}
          />
        </Suspense>
      )}
      <TurnVoice session={session} hold={presenting !== null} />
      {presenting && <Suspense fallback={null}><Playback game={game} what={presenting} controls={playback} /></Suspense>}
      <div className={`shell__toasts${presenting ? ' is-away' : ''}`}>
        {/* A new turn starts clean: what the last orders did is old news by then. */}
        <ToastStack key={game.turn} events={messages} notice={notice} />
      </div>
      {guided && (
        <Suspense fallback={null}>
          <Guide session={session} scene={guideScene} section={compact ? sheet ?? 'map' : tab} onShowZone={goToZone} onFindZone={findZone} />
        </Suspense>
      )}
    </div>
  );
};
