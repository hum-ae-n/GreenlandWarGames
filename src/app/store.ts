import { useSyncExternalStore } from 'react';
import type { FactionId } from '../types/game';
import { playEventSound, playSound } from '../audio/eventSounds';
import { replayGuide } from '../features/guide/progress';
import { intensityOf } from '../audio/intensity';
import { autosave, clearAutosave } from '../features/save/saveStore';
import { runCommand } from '../game/commands';
import type { BattleReport, EventKind, GameEvt } from '../game/events';
import { apOf } from '../game/rules';
import { syncTechs } from '../game/technology';
import { createSession } from '../game/session';
import type { CommandResult, GameCommand, GameSession, MatchOptions } from '../game/session';
import { automaticLine, crisisLine, greetingFor } from './leaderLines';
import { briefingOf, cardOf, enqueue, isDecision, momentsFromEvents, openCrisis, pendingDecisions } from './moments';
import type { LeaderTone, Moment } from './moments';
import { followTension, matchMusic, menuMusic } from './music';
import { hasSeenTutorial } from './tutorialSeen';
import type { LeaderId } from '../components/PixelArt';

declare module '../types/game' {
  interface GameState {
    /** When the match ended, in milliseconds since 1970. The career tells finished matches apart by it. */
    endedAt?: number;
  }
}

export type Screen = 'select' | 'playing' | 'over';

export type PanelId =
  | 'economy' | 'tech' | 'reputation' | 'objectives' | 'save' | 'settings' | 'help' | 'leave' | 'endTurn' | 'news'
  | 'dossier' | 'career' | 'rules' | 'shortcuts';

export interface Notice {
  id: number;
  text: string;
}

export type Presentation = 'order' | 'turn';

export interface AppState {
  screen: Screen;
  session: GameSession | null;
  /** Events of the most recent accepted command, in order. */
  lastEvents: GameEvt[];
  /** The most recent refusal. */
  notice: Notice | null;
  /** Changes whenever a match starts or loads. Key per-match components on it. */
  matchId: number;
  /** Set while the map shows the player's battle or the rivals' turn. Nothing else can happen until it ends. */
  presenting: Presentation | null;
  /** The open panel. Never set while a moment is showing. */
  panel: PanelId | null;
  /** The full-screen moment on show, and the ones waiting behind it. */
  moment: Moment | null;
  queue: Moment[];
  lastLineTurn: number;
  /** The turn whose front page the news panel opens on. */
  newsTurn: number;
  /** The power whose file the dossier shows. Null until one has been opened; the dossier then picks the first rival. */
  dossierOf: FactionId | null;
}

/**
 * Shows a battle or a finished turn on the map. Resolves when it is over or has been skipped,
 * with false when nothing could be shown, as when the speed is set to instant.
 */
export type Presenter = (events: GameEvt[], what: Presentation) => Promise<boolean>;

const NO_EVENTS: GameEvt[] = [];
/** Kinds the film gives a picture and a sound of their own. */
const IN_THE_FILM: EventKind[] = [
  'claim', 'capture', 'battle', 'build', 'move', 'threat', 'opportunity', 'income', 'world', 'environment', 'crisis',
  'discovery', 'nuclear', 'goal', 'policy', 'deal', 'sanction', 'tension', 'zone_action', 'intel',
  'project', 'flashpoint', 'reaction', 'intent', 'support',
];
const FIRST_LINE_TURN = 1;

const freshMatch = {
  lastEvents: NO_EVENTS,
  notice: null,
  presenting: null,
  panel: null,
  moment: null,
  queue: [] as Moment[],
  lastLineTurn: FIRST_LINE_TURN,
  newsTurn: 0,
  dossierOf: null,
};

let state: AppState = { screen: 'select', session: null, matchId: 0, ...freshMatch };
let presenter: Presenter | null = null;
let noticeId = 0;
const listeners = new Set<() => void>();

const set = (patch: Partial<AppState>): void => {
  state = { ...state, ...patch };
  listeners.forEach(fn => fn());
};

/** Brings the next moment on stage when nothing else is, and ends the match once all have been seen. */
const settled = (next: AppState): AppState => {
  if (next.screen !== 'playing' || next.presenting || next.moment || next.panel) return next;
  if (next.queue.length > 0) return { ...next, moment: next.queue[0], queue: next.queue.slice(1) };
  if (next.session?.game.outcome) return { ...next, screen: 'over' };
  return next;
};

const update = (patch: Partial<AppState>): void => set(settled({ ...state, ...patch }));

const isWaiting = (key: string): boolean =>
  state.moment?.key === key || state.queue.some(moment => moment.key === key);

/** The answer to an order. What the film showed was heard there; the sound player limits how many play at once. */
const playOrderSounds = ({ game }: GameSession, events: GameEvt[], filmed: boolean): void =>
  events
    .filter(evt => !filmed || !IN_THE_FILM.includes(evt.kind))
    .forEach(evt => playEventSound(evt, game.playerFaction));

/** The briefing has a stamp and a news sting of its own, so at most one more sound joins them: the event that matters most. */
const playTurnSound = ({ game }: GameSession, events: GameEvt[], filmed: boolean): void => {
  const me = game.playerFaction;
  const [first] = events
    // The goal tray plays a reward's own sound when it comes into view.
    .filter(evt => evt.kind !== 'milestone')
    .filter(evt => evt.importance > 1 && (evt.scope === 'you' || evt.target === me || evt.kind === 'end'))
    .filter(evt => !filmed || !IN_THE_FILM.includes(evt.kind))
    .sort((a, b) => b.importance - a.importance);
  if (first) playEventSound(first, me);
};

/** Saves, and says so once if the browser will not keep it. */
const save = (session: GameSession): void => {
  const { message } = autosave(session);
  if (message) set({ notice: { id: ++noticeId, text: message } });
};

const refuse = (session: GameSession, text: string): CommandResult => {
  set({ notice: { id: ++noticeId, text } });
  playSound('refusal');
  return { session, ok: false, reason: text, events: [] };
};

const enterMatch = (session: GameSession, opening: Moment[]): void => {
  matchMusic(session.game.playerFaction);
  followTension(session.game, intensityOf(session.game));
  set(settled({
    ...state,
    ...freshMatch,
    screen: 'playing',
    session,
    matchId: state.matchId + 1,
    // The guide shows the same things on the real map, so the pages stay closed.
    panel: hasSeenTutorial() || session.game.guided || session.game.outcome ? null : 'help',
    queue: enqueue([], [...pendingDecisions(session), ...opening]),
    lastLineTurn: session.game.turn,
  }));
};

const FIRST_ACT: Moment = { key: 'card:act_1:0', kind: 'act' };

export const startMatch = (faction: FactionId, seed?: number, options?: MatchOptions): void => {
  const session = createSession(faction, seed, options);
  // Clean even when the same seed was played with the guide before.
  if (session.game.guided) replayGuide(session);
  // A first match has the long intro and the guide. Everyone else gets the title card of the first act.
  enterMatch(session, [...(session.game.guided ? [] : [FIRST_ACT]), greetingFor(faction)]);
  save(session);
};

/** Saved with the match, so that a reload on the end screen does not make it another one. */
const noteEnd = ({ game }: GameSession): void => {
  if (game.outcome) game.endedAt ??= Date.now();
};

/** Resumes a saved match: first what the last turn brought, then any decision that was still open. */
export const loadSession = (session: GameSession): void => {
  noteEnd(session);
  // An older save has its finished technologies in one place only.
  syncTechs(session.game, session.tech);
  const card = cardOf(session);
  const briefing = briefingOf(session, { resumed: true });
  enterMatch(session, [...(card ? [card] : []), ...(briefing ? [briefing] : [])]);
};

/** Back to the title screen. Everything that belonged to the match is dropped except its save. */
export const quit = (): void => {
  // A finished match has nothing left to continue.
  if (state.session?.game.outcome) clearAutosave();
  menuMusic();
  set({ ...freshMatch, screen: 'select', session: null });
};

/** What a crisis choice made a leader say. The author picked the line, so it ignores the usual gap. */
const crisisReaction = (before: GameSession, events: GameEvt[]): Moment | null => {
  const crisis = before.game.activeCrisis;
  const done = events.find((evt): evt is GameEvt<'crisis_resolved'> => evt.kind === 'crisis_resolved');
  const choice = crisis && done && crisis.choices.find(c => c.id === done.data.choiceId);
  if (!choice || !done) return null;
  const consequences = done.data.success ? choice.consequences : choice.failureConsequences ?? choice.consequences;
  const reaction = consequences.leaderReaction as { leader: LeaderId; context: LeaderTone } | undefined;
  return reaction ? crisisLine(before, reaction.leader, reaction.context, crisis.title, choice.label) : null;
};

const present = (session: GameSession, events: GameEvt[], what: Presentation): void => {
  const match = state.matchId;
  const release = (filmed: boolean): void => {
    if (state.matchId !== match || !state.presenting) return;
    update({ presenting: null });
    (what === 'turn' ? playTurnSound : playOrderSounds)(session, events, filmed);
  };
  if (!presenter) return release(false);
  presenter(events, what)
    .catch(error => {
      console.error('Playback failed:', error);
      return false;
    })
    .then(release);
};

/** What stops the game after a command. After a turn that is the card of an act or a pact, the briefing and any decision, and nothing else. */
const momentsAfter = (session: GameSession, events: GameEvt[], line: Moment | null, endsTurn: boolean): Moment[] => {
  const decisions = pendingDecisions(session).filter(moment => !isWaiting(moment.key));
  if (!endsTurn) {
    const shown = momentsFromEvents(events, session);
    // The unveiling and the rival's answer to it are one scene, not two dialogs.
    const finished = shown.find(moment => moment.kind === 'project');
    if (finished?.kind === 'project' && line?.kind === 'leader') {
      finished.leaderLine = line;
      return [...decisions, ...shown];
    }
    return [...decisions, ...shown, ...(line ? [line] : [])];
  }
  const briefing = briefingOf(session, line?.kind === 'leader' ? { leaderLine: line } : {});
  const card = cardOf(session);
  return [...(card ? [card] : []), ...(briefing ? [briefing] : []), ...decisions];
};

export const dispatch = (command: GameCommand): CommandResult => {
  const before = state.session;
  if (!before) throw new Error('No match is running.');
  const endsTurn = command.type === 'end_turn';
  // What is on screen is already settled in the rules, so orders wait until the player has caught up.
  if (state.presenting) return { session: before, ok: false, events: [] };

  let result: CommandResult;
  try {
    result = runCommand(before, command);
  } catch (error) {
    // The rules work on a copy, so the match is still exactly as it was.
    console.error(`Command ${command.type} failed:`, error);
    return refuse(before, 'That did not work. Nothing was changed.');
  }
  if (!result.ok) return refuse(before, result.reason ?? 'That is not possible right now.');

  const { session, events } = result;
  noteEnd(session);
  // One big scene a turn: with a card to show, the leaders keep quiet.
  const line = endsTurn && cardOf(session) ? null
    : crisisReaction(before, events) ?? automaticLine(session, events, state.lastLineTurn, endsTurn);
  const added = momentsAfter(session, events, line, endsTurn);
  // A battle or a decision comes straight after the order that caused it, so it takes the panel's place.
  const fights = command.type === 'operation' && events.some(e => e.kind === 'battle');
  const presenting = endsTurn ? 'turn' : fights ? 'order' : null;
  const urgent = added.some(m => m.kind === 'battle' || m.kind === 'crisis' || m.kind === 'nuclear');
  update({
    session,
    lastEvents: events,
    notice: null,
    presenting,
    panel: urgent || endsTurn || session.game.outcome ? null : state.panel,
    // A match that is over takes no more answers, so an open question would never close.
    queue: enqueue(session.game.outcome ? state.queue.filter(m => !isDecision(m)) : state.queue, added),
    lastLineTurn: line ? session.game.turn : state.lastLineTurn,
  });
  save(session);
  followTension(session.game, intensityOf(session.game));
  if (endsTurn) playSound('turnEnd');
  else if (apOf(session.game, session.game.playerFaction) < apOf(before.game, before.game.playerFaction)) playSound('spend');
  if (presenting) present(session, events, presenting);
  else playOrderSounds(session, events, false);
  return result;
};

/** The mounted map registers how things are shown. Without one, moments follow at once. */
export const setPresenter = (next: Presenter | null): void => {
  presenter = next;
};

export const openPanel = (panel: PanelId): void => {
  if (!state.moment && !state.presenting) set({ panel });
};

/** Opens the file on another power, or turns to it when the dossier is already open. */
export const openDossier = (faction: FactionId): void => {
  if (!state.moment && !state.presenting) set({ panel: 'dossier', dossierOf: faction });
};

/** Brings back a crisis the player has put off this turn. It can be answered or closed again. */
export const reopenCrisis = (): void => {
  const crisis = state.session && !state.session.game.outcome && openCrisis(state.session);
  if (crisis && !state.presenting && !isWaiting(crisis.key)) update({ panel: null, queue: enqueue(state.queue, [crisis]) });
};

/** The briefing waits, already read, while the player looks at something it points at. It comes back by itself. */
const withBriefingAside = (): Moment[] =>
  state.moment?.kind === 'briefing' ? [{ ...state.moment, read: true }, ...state.queue] : state.queue;

/** Opens a turn's front page, from the log or from the briefing. */
export const openFrontPage = (turn: number): void => {
  if (state.presenting || (state.moment && state.moment.kind !== 'briefing')) return;
  set({ moment: null, panel: 'news', newsTurn: turn, queue: withBriefingAside() });
};

/** Opens a battle report from the briefing. */
export const reviewBattle = (battle: BattleReport): void => {
  if (!state.session || state.moment?.kind !== 'briefing') return;
  const playerFaction = state.session.game.playerFaction;
  set({
    moment: { key: `review:${battle.zoneId}:${battle.attacker}`, kind: 'battle', battle, playerFaction },
    queue: withBriefingAside(),
  });
};

export const closePanel = (): void => update({ panel: null });

/** Kept with the match, so that a reload does not show the card again. */
const noteSeen = (session: GameSession, key: string): void => {
  session.game.cardsSeen = [...(session.game.cardsSeen ?? []), key];
  save(session);
};

/** Called by the moment itself when it is finished. An unanswered decision comes straight back. */
export const closeMoment = (): void => {
  const open = state.moment;
  if (!open || !state.session) return;
  if (open.kind === 'act' || open.kind === 'pact') noteSeen(state.session, open.key);
  const unanswered = pendingDecisions(state.session).filter(
    m => m.key === open.key || !state.queue.some(waiting => waiting.key === m.key),
  );
  update({ moment: null, queue: enqueue(state.queue, unanswered) });
};

/** Shows a moment the player asked for, such as talking to a leader. */
export const showMoment = (moment: Moment): void => update({ queue: enqueue(state.queue, [moment]) });

export const getAppState = (): AppState => state;

export const subscribeApp = (fn: () => void): (() => void) => {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
};

/** The selector must return something already in the state, not a new object. */
export const useApp = <T,>(selector: (app: AppState) => T): T =>
  useSyncExternalStore(subscribeApp, () => selector(state));
