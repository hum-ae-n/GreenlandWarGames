import { Suspense, useEffect, useState } from 'react';
import type { ComponentType, ReactNode } from 'react';
import { ACHIEVEMENTS } from '../game/drama';
import type { GameSession } from '../game/session';
import type { FactionId } from '../types/game';
import { LeaderDialog } from '../components/LeaderDialog';
import { Dialog } from './Dialog';
import { showZone } from './hud';
import { talkTo } from './leaderLines';
import { MatchRulesPanel } from './MatchRules';
import { EndTurnPrompt, LeavePrompt } from './prompts';
import { isCard, isDecision, isPage, pendingDecisions } from './moments';
import type { CardKind, Moment } from './moments';
import {
  AchievementPopup, AmbitionPanel, CountdownCard, AfterScene, BattleReportModal, CareerPanel, CrisisModal, DiscoveryPopup, EconomicsPanel, EnvironmentalEventPopup, FrontPage,
  NuclearModal, ObjectivesPanel, PactCard, ProjectDone, ReputationPanel, ResultPage, RivalDossier, SavePanel, SettingsPanel, ShortcutList, SpacePanel, TechPanel,
  Scene, TurnBriefing, Tutorial, preloadScenes, replayGuide,
} from './slots';
import {
  closeMoment, closePanel, dispatch, getAppState, loadSession, openDossier, openFrontPage, reviewBattle, showMoment, startMatch,
  useApp,
} from './store';
import type { PanelId } from './store';
import { sceneWanted } from '../features/scenes';

/** The walkthrough starts over on this map, in any match that is still running. */
const guideAgain = (session: GameSession | null): (() => void) | undefined =>
  session && !session.game.outcome
    ? () => {
      replayGuide(session);
      closePanel();
    }
    : undefined;

/** A match on the gentlest level with the walkthrough on. There is nothing in it to lose. */
const practise = (): void => {
  closePanel();
  startMatch('usa', undefined, { difficulty: 'observer', guided: true });
};

/** Closes the briefing and brings the zone into view. A waiting decision opens over it. */
const continueAt = (zoneId: string): void => {
  closeMoment();
  showZone(zoneId);
};

const NewsPanel: React.FC<{ session: GameSession }> = ({ session }) => {
  const [turn, setTurn] = useState(() => getAppState().newsTurn);
  return <FrontPage session={session} turn={turn} onTurn={setTurn} />;
};

const DossierPanel: React.FC<{ session: GameSession }> = ({ session }) => {
  const faction = useApp(app => app.dossierOf);
  const talk = (to: FactionId): void => {
    const moment = talkTo(session.game, to);
    if (!moment) return;
    closePanel();
    showMoment(moment);
  };
  return (
    <RivalDossier
      session={session}
      dispatch={dispatch}
      // The dossier itself passes over a power that is no rival, the player's own included.
      faction={faction ?? session.game.playerFaction}
      onFaction={openDossier}
      onTalk={talk}
      onShowZone={zoneId => { closePanel(); showZone(zoneId); }}
    />
  );
};

interface PanelSpec {
  label: string;
  width: number;
  /** Panels marked here also work on the title screen. */
  render: (session: GameSession | null) => ReactNode;
  onClose?: () => void;
  /** Does not fade out, because the film starts in the same moment. */
  leavesAtOnce?: boolean;
}

const inMatch = (render: (session: GameSession) => ReactNode) => (session: GameSession | null): ReactNode =>
  session && render(session);

const PANELS: Record<PanelId, PanelSpec> = {
  economy: {
    label: 'Economy',
    width: 860,
    render: inMatch(session => <EconomicsPanel session={session} dispatch={dispatch} />),
  },
  tech: {
    label: 'Technology',
    width: 1080,
    render: inMatch(session => <TechPanel session={session} dispatch={dispatch} />),
  },
  space: { label: 'Space', width: 760, render: inMatch(session => <SpacePanel session={session} dispatch={dispatch} />) },
  reputation: {
    label: 'Reputation',
    width: 640,
    render: inMatch(session => <ReputationPanel gameState={session.game} />),
  },
  objectives: {
    label: 'Objectives',
    width: 700,
    render: inMatch(session => <ObjectivesPanel session={session} onClose={closePanel} />),
  },
  ambition: { label: 'Your ambition', width: 860, render: inMatch(session => <AmbitionPanel session={session} dispatch={dispatch} onClose={closePanel} />) },
  save: {
    label: 'Saved games',
    width: 570,
    render: session => <SavePanel session={session} onLoad={loadSession} onClose={closePanel} />,
  },
  settings: { label: 'Settings', width: 510, render: () => <SettingsPanel onClose={closePanel} /> },
  help: { label: 'How to play', width: 640, render: session => <Tutorial onComplete={closePanel} onReplayGuide={guideAgain(session)} onPractice={session ? undefined : practise} /> },
  career: {
    label: 'Career',
    width: 980,
    // Only the title opens it, so starting a match here never throws one away unasked.
    render: () => (
      <CareerPanel
        onClose={closePanel}
        onStart={({ faction, seed, ...options }) => startMatch(faction, seed, options)}
      />
    ),
  },
  rules: { label: 'Rules of this match', width: 560, render: inMatch(({ game }) => <MatchRulesPanel game={game} />) },
  shortcuts: { label: 'Keyboard shortcuts', width: 560, render: () => <ShortcutList onClose={closePanel} /> },
  leave: { label: 'Leave match', width: 440, render: () => <LeavePrompt /> },
  dossier: { label: 'Rival powers', width: 980, render: inMatch(session => <DossierPanel session={session} />) },
  news: { label: 'Front page', width: 860, render: inMatch(session => <NewsPanel session={session} />) },
  endTurn: { label: 'End turn', width: 440, render: inMatch(session => <EndTurnPrompt session={session} />), leavesAtOnce: true },
};

/** Everything that stands in a dialog. A card and a scene bring a screen of their own. */
type Framed = Exclude<Moment, { kind: CardKind | 'scene' }>;

const CARDS: Record<CardKind, ComponentType<{ session: GameSession; onDone: () => void }>> = {
  pact: PactCard, countdown: CountdownCard,
};

const MOMENT_LABELS: Record<Framed['kind'], string> = {
  briefing: 'Turn briefing',
  nuclear: 'Nuclear decision',
  crisis: 'Crisis',
  battle: 'Battle report',
  discovery: 'Discovery',
  environment: 'Environmental event',
  achievement: 'Achievement unlocked',
  project: 'Grand project finished',
  leader: 'Message from a leader',
  result: 'What your answer brought',
};

/** The question the briefing leads to, in the words of its own page. */
const questionOf = (moment: Moment | undefined): string | undefined =>
  moment?.kind === 'crisis' ? moment.crisis.title : moment?.kind === 'nuclear' ? 'the nuclear standoff' : undefined;

const renderMoment = (moment: Framed, session: GameSession, next: Moment | undefined): ReactNode => {
  switch (moment.kind) {
    case 'briefing':
      return (
        <TurnBriefing
          session={session}
          events={moment.events}
          resumed={moment.resumed}
          leaderLine={moment.leaderLine}
          read={moment.read}
          question={questionOf(next)}
          onContinue={closeMoment}
          onShowBattle={reviewBattle}
          onShowZone={continueAt}
          onOpenFrontPage={openFrontPage}
        />
      );
    case 'nuclear':
      return <NuclearModal prompt={moment.prompt} session={session} dispatch={dispatch} onClose={closeMoment} told={moment.told} />;
    case 'crisis':
      return <CrisisModal crisis={moment.crisis} session={session} dispatch={dispatch} onClose={closeMoment} told={moment.told} />;
    case 'result':
      return <ResultPage result={moment.result} read={moment.read} onShowBattle={reviewBattle} onClose={closeMoment} />;
    case 'battle':
      return (
        <>
          <BattleReportModal battle={moment.battle} playerFaction={moment.playerFaction} onClose={closeMoment} />
          {moment.more && <AfterScene after={moment.more} />}
        </>
      );
    case 'discovery':
      return <DiscoveryPopup discovery={moment.discovery} zoneName={moment.zoneName} more={moment.more} onClose={closeMoment} />;
    case 'environment':
      return <EnvironmentalEventPopup event={moment.event} more={moment.more} onClose={closeMoment} />;
    case 'achievement': {
      const achievement = ACHIEVEMENTS[moment.achievementId];
      return achievement
        ? <AchievementPopup achievement={achievement} more={moment.more} onClose={closeMoment} />
        : <button className="ui-btn" onClick={closeMoment}>Achievement unlocked. Continue</button>;
    }
    case 'project':
      return (
        <>
          <ProjectDone
            projectId={moment.projectId}
            zoneName={moment.zoneName}
            faction={session.game.playerFaction}
            leaderLine={moment.more?.leaderLine}
            onClose={closeMoment}
          />
          {moment.more && <AfterScene after={{ achievements: moment.more.achievements }} />}
        </>
      );
    case 'leader':
      return (
        <LeaderDialog leaderId={moment.leaderId} tone={moment.tone} message={moment.message} onDismiss={closeMoment} />
      );
  }
};

/** Longer than this nobody waits for a scene that is still on its way. */
const SCENE_WAIT_MS = 900;

const SceneOnItsWay: React.FC = () => {
  useEffect(() => {
    const timer = window.setTimeout(closeMoment, SCENE_WAIT_MS);
    return () => window.clearTimeout(timer);
  }, []);
  return null;
};

/** The scenes set out with the first touch of a match: too late to weigh on its first picture, and early enough for the first claim. */
const useScenesAhead = (playing: boolean): void => {
  useEffect(() => {
    if (!playing) return;
    const fetchThem = (): void => {
      stop();
      if (sceneWanted('zone') || sceneWanted('battle')) preloadScenes();
    };
    const stop = (): void => {
      window.removeEventListener('pointerdown', fetchThem, true);
      window.removeEventListener('keydown', fetchThem, true);
    };
    window.addEventListener('pointerdown', fetchThem, true);
    window.addEventListener('keydown', fetchThem, true);
    return stop;
  }, [playing]);
};

/** Shows the one panel or moment that is on stage. The store decides which, so two can never overlap. */
export const ModalHost: React.FC = () => {
  const moment = useApp(app => app.moment);
  const panel = useApp(app => app.panel);
  const session = useApp(app => app.session);
  const next = useApp(app => app.queue[0]);
  const loading = <p className="dlg__loading">Loading…</p>;
  useScenesAhead(useApp(app => app.screen === 'playing'));

  if (moment && session) {
    if (moment.kind === 'scene') {
      return <Suspense fallback={<SceneOnItsWay />}><Scene key={moment.key} spec={moment.scene} onDone={closeMoment} /></Suspense>;
    }
    if (isCard(moment)) {
      const Show = CARDS[moment.kind];
      return <Suspense fallback={null}><Show key={moment.key} session={session} onDone={closeMoment} /></Suspense>;
    }
    // Once answered, a decision only shows its result and closes like anything else.
    const open = isDecision(moment) && pendingDecisions(session).some(m => m.key === moment.key);
    return (
      <Dialog
        // The pages of a turn share a frame. Only what is in it changes, so it feels like turning a page.
        key={isPage(moment) ? 'turn' : moment.key}
        page={isPage(moment) ? moment.key : undefined}
        label={MOMENT_LABELS[moment.kind]}
        look={moment.kind === 'leader' ? 'scene' : 'moment'}
        width={moment.kind === 'briefing' ? 1080 : moment.kind === 'battle' ? 860 : 640}
        dismissible={!open}
        onClose={closeMoment}
      >
        <Suspense fallback={loading}>{renderMoment(moment, session, next)}</Suspense>
      </Dialog>
    );
  }
  if (!panel) return null;
  const spec = PANELS[panel];
  return (
    <Dialog
      key={panel}
      label={spec.label}
      width={spec.width}
      onClose={spec.onClose ?? closePanel}
      leavesAtOnce={spec.leavesAtOnce}
    >
      <Suspense fallback={loading}>{spec.render(session)}</Suspense>
    </Dialog>
  );
};
