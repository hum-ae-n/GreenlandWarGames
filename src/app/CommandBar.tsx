import { getSettings } from '../features/settings/settingsStore';
import { RULES, apOf } from '../game/rules';
import type { GameSession } from '../game/session';
import { Icon } from '../ui/Icon';
import type { IconName } from '../ui/Icon';
import { panelStatus } from './hud';
import { dispatch, openPanel, useApp } from './store';
import type { PanelId } from './store';
import './CommandBar.css';

const requestEndTurn = (pointsLeft: number): void => {
  if (pointsLeft > 0 && getSettings().confirmEndTurn) openPanel('endTurn');
  else dispatch({ type: 'end_turn' });
};

const ActionPips: React.FC<{ left: number }> = ({ left }) => (
  <div className="pips" role="img" aria-label={`${left} of ${RULES.actionPoints} action points left`}>
    <span className="pips__row">
      {Array.from({ length: Math.max(left, RULES.actionPoints) }, (_, i) => (
        <i key={i} className={i < left ? 'is-full' : ''} />
      ))}
    </span>
    <span className="pips__text">{left === 0 ? 'No actions left' : `${left} ${left === 1 ? 'action' : 'actions'} left`}</span>
  </div>
);

const EndTurn: React.FC<{ session: GameSession }> = ({ session }) => {
  const presenting = useApp(app => app.presenting);
  const left = apOf(session.game, session.game.playerFaction);
  return (
    <div className="endturn">
      <ActionPips left={left} />
      <button
        className={`endturn__btn${left === 0 ? ' is-ready' : ''}`}
        onClick={() => requestEndTurn(left)}
        disabled={presenting !== null}
      >
        End turn
        <Icon name="chevronRight" size={20} />
      </button>
    </div>
  );
};

const PANEL_BUTTONS: { panel: 'economy' | 'tech' | 'reputation' | 'objectives'; icon: IconName; label: string }[] = [
  { panel: 'economy', icon: 'economy', label: 'Economy' },
  { panel: 'tech', icon: 'tech', label: 'Technology' },
  { panel: 'reputation', icon: 'reputation', label: 'Reputation' },
  { panel: 'objectives', icon: 'objectives', label: 'Objectives' },
];

/** Desktop: every panel one click away, and End turn always in the same corner. */
export const CommandBar: React.FC<{ session: GameSession }> = ({ session }) => {
  const status = panelStatus(session);
  return (
    <footer className="cmdbar">
      <nav className="cmdbar__panels" aria-label="Panels">
        {PANEL_BUTTONS.map(({ panel, icon, label }) => (
          <button key={panel} className="cmdbar__btn" onClick={() => openPanel(panel)}>
            <Icon name={icon} size={22} />
            <span>
              <strong>{label}</strong>
              <small>{status[panel]}</small>
            </span>
          </button>
        ))}
      </nav>
      <EndTurn session={session} />
    </footer>
  );
};

export type DockTab = 'actions' | 'military' | 'log' | 'world';
export type SheetId = DockTab | 'more';

const TABS: { id: SheetId; icon: IconName; label: string }[] = [
  { id: 'world', icon: 'world', label: 'World' },
  { id: 'actions', icon: 'actions', label: 'Actions' },
  { id: 'military', icon: 'military', label: 'Military' },
  { id: 'log', icon: 'log', label: 'Log' },
  { id: 'more', icon: 'more', label: 'More' },
];

/** Phones: End turn within thumb reach above a row of tabs. */
export const TabBar: React.FC<{ session: GameSession; open: SheetId | null; onOpen: (sheet: SheetId | null) => void }> = ({
  session, open, onOpen,
}) => (
  <footer className="tabbar">
    <EndTurn session={session} />
    <nav className="tabbar__tabs" aria-label="Sections">
      {TABS.map(({ id, icon, label }) => (
        <button
          key={id}
          className={open === id ? 'is-open' : ''}
          aria-expanded={open === id}
          onClick={() => onOpen(open === id ? null : id)}
        >
          <Icon name={icon} size={22} />
          {label}
        </button>
      ))}
    </nav>
  </footer>
);

const MORE: { panel: PanelId; icon: IconName; label: string }[] = [
  ...PANEL_BUTTONS,
  { panel: 'save', icon: 'save', label: 'Saved games' },
  { panel: 'settings', icon: 'settings', label: 'Settings' },
  { panel: 'help', icon: 'help', label: 'How to play' },
  { panel: 'leave', icon: 'leave', label: 'Leave match' },
];

export const MoreMenu: React.FC<{ session: GameSession; onPick: () => void }> = ({ session, onPick }) => {
  const status: Partial<Record<PanelId, string>> = panelStatus(session);
  return (
    <div className="more">
      {MORE.map(({ panel, icon, label }) => (
        <button
          key={panel}
          onClick={() => {
            onPick();
            openPanel(panel);
          }}
        >
          <Icon name={icon} size={22} />
          <span>
            <strong>{label}</strong>
            {status[panel] && <small>{status[panel]}</small>}
          </span>
        </button>
      ))}
    </div>
  );
};
