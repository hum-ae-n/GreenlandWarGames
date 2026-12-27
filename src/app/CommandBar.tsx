import { useMemo } from 'react';
import { MessageSlot } from '../features/feedback/MessageSlot';
import { isWalking } from '../features/guide/progress';
import { getSettings } from '../features/settings/settingsStore';
import { apAllowance, apOf } from '../game/rules';
import type { GameSession } from '../game/session';
import { regretOf } from '../game/unspent';
import type { Unspent } from '../game/unspent';
import { Icon } from '../ui/Icon';
import type { IconName } from '../ui/Icon';
import { useStep } from '../features/goals/step';
import { endingNext, panelStatus, spillOf, winsWithEndTurn } from './hud';
import { dispatch, getAppState, openPanel, undoOrder, useApp } from './store';
import type { PanelId } from './store';
import './CommandBar.css';

/** Turns before the same thing is worth asking about again. A zone that is about to be lost always is. */
const ASK_AGAIN = 6;
/** What was asked about in this match, and when. */
let asked: { match: number; turns: Partial<Record<Unspent['kind'], number>> } = { match: -1, turns: {} };

/** Ends the turn. Asks first only when something that can be paid for would be lost or missed, and the player wants to be asked. */
export const requestEndTurn = (session: GameSession): void => {
  const { game } = session;
  const { matchId } = getAppState();
  if (asked.match !== matchId) asked = { match: matchId, turns: {} };
  const regret = getSettings().confirmEndTurn && !isWalking(session) ? regretOf(game) : null;
  const before = regret && asked.turns[regret.kind];
  if (!regret || (regret.kind !== 'answer' && before !== undefined && before !== null && before < game.turn && game.turn - before < ASK_AGAIN)) {
    dispatch({ type: 'end_turn' });
    return;
  }
  asked.turns[regret.kind] = game.turn;
  openPanel('endTurn');
};

/** Three a turn, and one more each from the polar research city and from a prize. */
const ActionPips: React.FC<{ left: number; total: number }> = ({ left, total }) => (
  <div className="pips" role="img" data-guide="points" aria-label={`${left} of ${total} action points left`}>
    <span className="pips__row">
      {Array.from({ length: Math.max(left, total) }, (_, i) => (
        <i key={i} className={i < left ? 'is-full' : ''} />
      ))}
    </span>
    <span className="pips__text">{left} of {total} actions</span>
  </div>
);

/** Takes back the last order. When it cannot, the button stays, looks off, and says why when pressed. */
const UndoButton: React.FC = () => {
  const { before, what, why } = useApp(app => app.undo);
  const presenting = useApp(app => app.presenting);
  const off = !before || presenting !== null;
  return (
    <button
      type="button" className="undo" aria-disabled={off} disabled={presenting !== null}
      title={off ? why : `Take back: ${what} (U)`} aria-label="Undo" aria-description={off ? why : `Takes back: ${what}`}
      onClick={() => undoOrder()}
    >
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M8 4L4 8.5 8 13M4.5 8.5H14a5.5 5.5 0 0 1 0 11H8" />
      </svg>
      <span>Undo</span>
    </button>
  );
};

const EndTurn: React.FC<{ session: GameSession; children?: React.ReactNode }> = ({ session, children }) => {
  const presenting = useApp(app => app.presenting);
  const left = apOf(session.game, session.game.playerFaction);
  const warning = useMemo(() => winsWithEndTurn(session), [session]);
  const { step } = useStep(session);
  const spill = useMemo(() => (warning || left === 0 ? null : spillOf(session, step)), [session, step, warning, left]);
  const unused = spill ? `${spill.text}. ${spill.use ? `Best use: ${spill.use}.` : ''}` : left > 0 ? `${left} ${left === 1 ? 'action' : 'actions'} unused` : undefined;
  return (
    <div className="endturn">
      <ActionPips left={left} total={apAllowance(session.game, session.game.playerFaction)} />
      {children}
      <UndoButton />
      <button
        className={`endturn__btn${left === 0 ? ' is-ready' : ''}${warning ? ' is-warning' : ''}`}
        data-guide="end-turn" aria-label="End turn" aria-description={warning ?? unused}
        onClick={() => requestEndTurn(session)} title={spill ? unused : undefined}
        disabled={presenting !== null}
      >
        <span>
          End turn
          {warning
            ? <small className="endturn__warning">{warning}</small>
            : spill ? <small className="endturn__spill">{spill.short}</small> : unused && <small>{unused}</small>}
        </span>
        <Icon name="chevronRight" size={20} />
      </button>
    </div>
  );
};

const PANEL_BUTTONS: { panel: 'economy' | 'tech' | 'space' | 'reputation' | 'objectives'; icon: IconName; label: string }[] = [
  { panel: 'economy', icon: 'economy', label: 'Economy' },
  { panel: 'tech', icon: 'tech', label: 'Technology' },
  { panel: 'space', icon: 'space', label: 'Space' },
  { panel: 'reputation', icon: 'reputation', label: 'Reputation' },
  { panel: 'objectives', icon: 'objectives', label: 'Objectives' },
];

/** Desktop: every panel one click away, and End turn always in the same corner. */
export const CommandBar: React.FC<{ session: GameSession }> = ({ session }) => {
  const status = panelStatus(session);
  const ending = endingNext(session) !== null;
  return (
    <footer className="cmdbar">
      <nav className="cmdbar__panels" aria-label="Panels">
        {PANEL_BUTTONS.map(({ panel, icon, label }) => (
          <button
            key={panel} className="cmdbar__btn" aria-label={label} aria-description={status[panel]}
            data-guide={panel === 'objectives' ? 'standing' : undefined} onClick={() => openPanel(panel)}
          >
            <Icon name={icon} size={22} />
            <span>
              <strong>{label}</strong>
              <small className={ending && panel === 'economy' ? 'is-ending' : undefined} title={status[panel]}>{status[panel]}</small>
            </span>
          </button>
        ))}
      </nav>
      <MessageSlot />
      <EndTurn session={session} />
    </footer>
  );
};

/** World and More are tabs of the dock on tablets, and sheets on phones. */
export type SectionId = 'actions' | 'military' | 'log' | 'world' | 'more';

const TABS: { id: SectionId; icon: IconName; label: string }[] = [
  { id: 'world', icon: 'world', label: 'World' },
  { id: 'actions', icon: 'actions', label: 'Actions' },
  { id: 'military', icon: 'military', label: 'Military' },
  { id: 'log', icon: 'log', label: 'Log' },
  { id: 'more', icon: 'more', label: 'More' },
];

/** For the description of the tab. Its name stays the same whatever waits there. */
export const offersWaiting = (count: number): string | undefined =>
  count === 0 ? undefined : `${count} ${count === 1 ? 'opportunity' : 'opportunities'} waiting`;

/** How many offers wait in the Actions section. */
export const OfferBadge: React.FC<{ count: number }> = ({ count }) =>
  count === 0 ? null : (
    <span key={count} className="offer-count" title={offersWaiting(count)} aria-hidden="true">
      {count}
    </span>
  );

interface TabBarProps {
  session: GameSession;
  offers: number;
  open: SectionId | null;
  onOpen: (section: SectionId | null) => void;
}

/** Phones: End turn within thumb reach above a row of tabs. */
export const TabBar: React.FC<TabBarProps> = ({ session, offers, open, onOpen }) => (
  <footer className="tabbar">
    <EndTurn session={session}><MessageSlot /></EndTurn>
    <nav className="tabbar__tabs" aria-label="Sections">
      {TABS.map(({ id, icon, label }) => (
        <button
          key={id}
          className={open === id ? 'is-open' : ''}
          aria-expanded={open === id}
          aria-label={label}
          aria-description={id === 'actions' ? offersWaiting(offers) : undefined}
          data-guide={id === 'actions' ? 'actions' : undefined}
          onClick={() => onOpen(open === id ? null : id)}
        >
          <Icon name={icon} size={22} />
          {label}
          {id === 'actions' && <OfferBadge count={offers} />}
        </button>
      ))}
    </nav>
  </footer>
);

const TOOLS: { panel: PanelId; icon: IconName; label: string }[] = [
  { panel: 'save', icon: 'save', label: 'Saved games' },
  { panel: 'settings', icon: 'settings', label: 'Settings' },
  { panel: 'help', icon: 'help', label: 'How to play' },
  { panel: 'leave', icon: 'leave', label: 'Leave match' },
];

interface MoreMenuProps {
  session: GameSession;
  /** False where the command bar already shows the panels. */
  withPanels: boolean;
  onPick: () => void;
}

export const MoreMenu: React.FC<MoreMenuProps> = ({ session, withPanels, onPick }) => {
  const status: Partial<Record<PanelId, string>> = panelStatus(session);
  return (
    <div className="more">
      {(withPanels ? [...PANEL_BUTTONS, ...TOOLS] : TOOLS).map(({ panel, icon, label }) => (
        <button
          key={panel} aria-label={label} aria-description={status[panel]}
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
