/**
 * The one place that names components owned by other parts of the game.
 * Screens import from here, so a moved or replaced component changes one line.
 * Anything a player may never open is loaded when it is first needed.
 */
import { lazy, useEffect } from 'react';
import type { SceneProps } from '../features/scenes/Scene';
import { preloadFinish } from '../features/finish';
import { fetchLateEffects } from '../features/map/lateEffects';
import { preloadUltimatum } from '../features/opportunities';

export { LivingMap } from '../features/map';
export { ZoneActionBar } from '../features/zone/ZoneActionBar';
export { ToastStack } from '../features/feedback/ToastStack';
export { NewsTicker } from '../features/news/NewsTicker';
export { AudioControls } from './titleSlots';
export { ActionPanel } from '../components/ActionPanel';
export { FlashpointCard, ProjectDone, preloadProjects } from '../features/projects';
export { GoalTray } from '../features/goals';
export { AmbitionPanel, CountdownCard } from '../features/finish';
export { replayGuide } from '../features/guide/progress';

// Every match needs these, but not for its first picture.
const importBriefing = () => import('../features/briefing/TurnBriefing');
const importSlip = () => import('../features/briefing/TurnSlip');
const importFrontPage = () => import('../features/news/FrontPage');
const importPlayback = () => import('./Playback');
const importLeader = () => import('../components/LeaderDialog');
const importBattle = () => import('../components/BattleReportModal');
const importCrisis = () => import('../components/CrisisModal');

/** Fetches what the first End Turn will open, so that it does not have to wait. */
export const preloadDialogs = (): void => {
  void fetchLateEffects();
  // Only a head start: if this fails, the real request reports the problem.
  Promise.all([importBriefing(), importSlip(), importPlayback()]).catch(() => undefined);
};

/** A crisis, a discovery, an ultimatum and the front page all need an order or a finished turn, so they set out with the first of either. */
export const preloadAnswers = (): void => {
  Promise.all([importFrontPage(), importCrisis(), importLeader()]).catch(() => undefined);
  preloadUltimatum();
};

/** The battle scene is the largest of them, and nobody can fight before opening the military section or ending a turn. */
export const preloadBattle = (): void => {
  void fetchLateEffects();
  importBattle().catch(() => undefined);
};

const importCards = () => import('../features/acts');

const importScene = () => import('../features/scenes/Scene');

/** Fetches the player of the cut scenes and their pictures. The first claim of a match can bring one. */
export const preloadScenes = (): void => {
  importScene().catch(() => undefined);
};

/** Fetches the full-screen cards for pacts and countdowns, shortly before the first of them is due. */
export const preloadCards = (): void => {
  importCards().catch(() => undefined);
  preloadScenes();
  preloadFinish();
};

/** Stands in for a scene that could not be fetched: the match goes on without it. */
const NoScene: React.FC<SceneProps> = ({ onDone }) => {
  useEffect(onDone, [onDone]);
  return null;
};

export const Scene = lazy(() => importScene().then(m => ({ default: m.Scene }), () => ({ default: NoScene })));
export const PactCard = lazy(() => importCards().then(m => ({ default: m.PactCard })));

const importMatchEnd = () => import('./MatchEnd');

/** Fetches the ending while the match is still running, so that it opens without a pause. */
export const preloadMatchEnd = (): void => {
  importMatchEnd().catch(() => undefined);
};

export const MatchEnd = lazy(() => importMatchEnd().then(m => ({ default: m.MatchEnd })));
/** The frame of the film. It sets out with the first order, long before the first End turn as a rule. */
export const Playback = lazy(() => importPlayback().then(m => ({ default: m.Playback })));
export const LeaderDialog = lazy(() => importLeader().then(m => ({ default: m.LeaderDialog })));
export const CareerPanel = lazy(() => import('../features/career').then(m => ({ default: m.CareerPanel })));
export const TurnBriefing = lazy(() => importBriefing().then(m => ({ default: m.TurnBriefing })));
export const FrontPage = lazy(() => importFrontPage().then(m => ({ default: m.FrontPage })));
export const BattleReportModal = lazy(() => importBattle().then(m => ({ default: m.BattleReportModal })));
export const CrisisModal = lazy(() => importCrisis().then(m => ({ default: m.CrisisModal })));
export const NuclearModal = lazy(() => importCrisis().then(m => ({ default: m.NuclearModal })));
export const DiscoveryPopup = lazy(() => importCrisis().then(m => ({ default: m.DiscoveryPopup })));
export const EnvironmentalEventPopup = lazy(() => importCrisis().then(m => ({ default: m.EnvironmentalEventPopup })));
export const AchievementPopup = lazy(() => importCrisis().then(m => ({ default: m.AchievementPopup })));
export const ResultPage = lazy(() => importCrisis().then(m => ({ default: m.ResultPage })));
export const AfterScene = lazy(() => importCrisis().then(m => ({ default: m.AfterScene })));
/** Fetched with the briefing, because either of them may follow a turn. */
export const TurnSlip = lazy(() => importSlip().then(m => ({ default: m.TurnSlip })));
export const Guide = lazy(() => import('../features/guide').then(m => ({ default: m.Guide })));
export const Tutorial = lazy(() => import('../components/Tutorial').then(m => ({ default: m.Tutorial })));
export const TurnLog = lazy(() => import('../features/feedback/TurnLog').then(m => ({ default: m.TurnLog })));
export const MilitaryPanel = lazy(() =>
  import('../components/MilitaryPanel').then(m => ({ default: m.MilitaryPanel })));
export const EconomicsPanel = lazy(() =>
  import('../components/EconomicsPanel').then(m => ({ default: m.EconomicsPanel })));
export const ObjectivesPanel = lazy(() =>
  import('../components/ObjectivesPanel').then(m => ({ default: m.ObjectivesPanel })));
export const SettingsPanel = lazy(() =>
  import('../features/settings/SettingsPanel').then(m => ({ default: m.SettingsPanel })));
export const SavePanel = lazy(() =>
  import('../features/save/SavePanel').then(m => ({ default: m.SavePanel })));
export const TechPanel = lazy(() =>
  import('../components/TechPanel').then(m => ({ default: m.TechPanel })));
export const SpacePanel = lazy(() => import('../features/space/SpacePanel').then(m => ({ default: m.SpacePanel })));
export const RivalDossier = lazy(() =>
  import('../features/leaders').then(m => ({ default: m.RivalDossier })));
export const ReputationPanel = lazy(() =>
  import('../components/ReputationPanel').then(m => ({ default: m.ReputationPanel })));
export const ShortcutList = lazy(() =>
  import('../features/shortcuts/ShortcutList').then(m => ({ default: m.ShortcutList })));
