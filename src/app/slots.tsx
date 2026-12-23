/**
 * The one place that names components owned by other parts of the game.
 * Screens import from here, so a moved or replaced component changes one line.
 * Anything a player may never open is loaded when it is first needed.
 */
import { lazy } from 'react';

export { LivingMap } from '../features/map';
export { ZoneActionBar } from '../features/zone/ZoneActionBar';
export { ToastStack } from '../features/feedback/ToastStack';
export { TurnLog } from '../features/feedback/TurnLog';
export { AudioControls } from './titleSlots';
export { ActionPanel } from '../components/ActionPanel';
export {
  AchievementPopup, CrisisModal, DiscoveryPopup, EnvironmentalEventPopup, NuclearModal,
} from '../components/CrisisModal';

export const MilitaryPanel = lazy(() =>
  import('../components/MilitaryPanel').then(m => ({ default: m.MilitaryPanel })));
export const BattleReportModal = lazy(() =>
  import('../components/BattleReportModal').then(m => ({ default: m.BattleReportModal })));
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
export const ReputationPanel = lazy(() =>
  import('../components/ReputationPanel').then(m => ({ default: m.ReputationPanel })));
export const ArcticMap3D = lazy(() => import('../components/ArcticMap3D'));
