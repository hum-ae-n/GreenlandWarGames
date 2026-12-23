import { useSyncExternalStore } from 'react';
import type { FactionId } from '../types/game';
import { playEventSound, playSound } from '../audio/eventSounds';
import { autosave, clearAutosave } from '../features/save/saveStore';
import { runCommand } from '../game/commands';
import type { EventKind, GameEvt } from '../game/events';
import { createSession } from '../game/session';
import type { CommandResult, GameCommand, GameSession } from '../game/session';
import { automaticLine, greetingFor, leaderMoment } from './leaderLines';
import { enqueue, isDecision, momentsFromEvents, pendingDecisions } from './moments';
import type { LeaderTone, Moment } from './moments';
import { followTension, matchMusic, menuMusic } from './music';
import { hasSeenTutorial } from './tutorialSeen';
import type { LeaderId } from '../components/PixelArt';

export type Screen = 'select' | 'playing' | 'over';

export type PanelId =
  | 'economy' | 'tech' | 'reputation' | 'objectives' | 'save' | 'settings' | 'help' | 'leave' | 'endTurn';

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
}

/** Shows a battle or a finished turn on the map. Resolves when it is over or has been skipped. */
export type Presenter = (events: GameEvt[], what: Presentation) => Promise<void>;

const NO_EVENTS: GameEvt[] = [];
/** Kinds the map gives a picture and a sound of their own. */
const SHOWN_ON_MAP: EventKind[] = ['claim', 'capture', 'battle', 'build', 'move'];
const FIRST_LINE_TURN = 1;

const freshMatch = {
  lastEvents: NO_EVENTS,
  notice: null,
  presenting: null,
  panel: null,
  moment: null,
  queue: [] as Moment[],
  lastLineTurn: FIRST_LINE_TURN,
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

/** Playback has its own sounds for what the map shows. The rest is heard here; the sound player limits how many. */
const playSounds = ({ game }: GameSession, events: GameEvt[], played: boolean): void => {
  const me = game.playerFaction;
  events
    .filter(evt => !played || !SHOWN_ON_MAP.includes(evt.kind) || (evt.scope === 'rival' && evt.target === me))
    .forEach(evt => playEventSound(evt, me));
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
  followTension(session.game);
  set(settled({
    ...state,
    ...freshMatch,
    screen: 'playing',
    session,
    matchId: state.matchId + 1,
    panel: hasSeenTutorial() || session.game.outcome ? null : 'help',
    queue: enqueue([], [...pendingDecisions(session), ...opening]),
    lastLineTurn: session.game.turn,
  }));
};

export const startMatch = (faction: FactionId, seed?: number): void => {
  const session = createSession(faction, seed);
  enterMatch(session, [greetingFor(faction)]);
  save(session);
};

/** Resumes a saved match. A decision that was still open is asked again. */
export const loadSession = (session: GameSession): void => enterMatch(session, []);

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
  return reaction ? leaderMoment(reaction.leader, reaction.context) : null;
};

const present = (session: GameSession, events: GameEvt[], what: Presentation): void => {
  const match = state.matchId;
  const release = (): void => {
    if (state.matchId !== match || !state.presenting) return;
    update({ presenting: null });
    playSounds(session, events, true);
  };
  if (!presenter) return release();
  presenter(events, what)
    .catch(error => console.error('Playback failed:', error))
    .then(release);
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
  const line = crisisReaction(before, events) ?? automaticLine(session, events, state.lastLineTurn, endsTurn);
  const added = [
    ...pendingDecisions(session).filter(moment => !isWaiting(moment.key)),
    ...momentsFromEvents(events, session),
    ...(line ? [line] : []),
  ];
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
  followTension(session.game);
  if (endsTurn) playSound('turnEnd');
  if (presenting) present(session, events, presenting);
  else playSounds(session, events, false);
  return result;
};

/** The mounted map registers how things are shown. Without one, moments follow at once. */
export const setPresenter = (next: Presenter | null): void => {
  presenter = next;
};

export const openPanel = (panel: PanelId): void => {
  if (!state.moment && !state.presenting) set({ panel });
};

export const closePanel = (): void => update({ panel: null });

/** Called by the moment itself when it is finished. An unanswered decision comes straight back. */
export const closeMoment = (): void => {
  const open = state.moment;
  if (!open || !state.session) return;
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
