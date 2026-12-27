import { useSyncExternalStore } from 'react';
import type { FactionId } from '../types/game';
import { playEventSound, playSound } from '../audio/eventSounds';
import { replayGuide } from '../features/guide/progress';
import { intensityOf } from '../audio/intensity';
import { autosave, clearAutosave } from '../features/save/saveStore';
import { runCommand } from '../game/commands';
import type { BattleReport, EventKind, GameEvt } from '../game/events';
import { RULES, apOf } from '../game/rules';
import { undoProblem } from '../game/undo';
import { syncTechs } from '../game/technology';
import { createSession } from '../game/session';
import type { CommandResult, GameCommand, GameSession, MatchOptions } from '../game/session';
import { freshSeed, noteCrises } from './freshSeed';
import { automaticLine, crisisLine, forgetLines } from './leaderLines';
import { briefingOf, cardOf, enqueue, isCard, isDecision, momentsFromEvents, openCrisis, pendingDecisions } from './moments';
import type { LeaderLine, LeaderTone, Moment, Slip } from './moments';
import { isQuietButForQuestions } from '../features/briefing/quiet';
import { isAnswer, needsPage, oneScene, resultOf } from '../features/briefing/results';
import type { AnswerCommand } from '../features/briefing/results';
import { lastTurnEvents } from '../features/briefing/summary';
import { lastFinishedTurn } from '../features/news/calendar';
import { actIn, sceneAfter, sceneKey, sceneWanted } from '../features/scenes';
import type { SceneSpec } from '../features/scenes';
import { getSettings } from '../features/settings/settingsStore';
import { followTension, matchMusic, menuMusic } from './music';
import type { LeaderId } from '../components/PixelArt';

declare module '../types/game' {
  interface GameState {
    /** When the match ended, in milliseconds since 1970. The career tells finished matches apart by it. */
    endedAt?: number;
    /** How the last finished turn was told, and whether the player is done with it, so that a reload does not tell it anew. */
    heard?: { turn: number; by: 'slip' | 'page'; closed?: boolean };
  }
}

export type Screen = 'select' | 'playing' | 'over';

export type PanelId =
  | 'economy' | 'tech' | 'reputation' | 'objectives' | 'save' | 'settings' | 'help' | 'leave' | 'endTurn' | 'news'
  | 'dossier' | 'career' | 'rules' | 'shortcuts' | 'ambition' | 'space';

export interface Notice {
  id: number;
  text: string;
  /** Good news, such as an order taken back, has a heading of its own. Without one it is a refusal. */
  title?: string;
}

/** What Undo would do now. */
export interface Undo {
  /** The match before the last order. Null while there is nothing that can be taken back. */
  before: GameSession | null;
  /** What was ordered: "USA claims Fram Strait". */
  what: string;
  /** Why the button is off. Empty when it is on. */
  why: string;
  lastLineTurn: number;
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
  /** Lies over the map once nothing else is open, until the first order. */
  slip: Slip | null;
  /** Pages the player has turned since the last End Turn or order. */
  pages: number;
  /** A finished turn is being told: the film, at most one scene, and one page or question at the end. One bar leads through all of it. */
  flow: boolean;
  lastLineTurn: number;
  /** The turn whose front page the news panel opens on. */
  newsTurn: number;
  /** The power whose file the dossier shows. Null until one has been opened; the dossier then picks the first rival. */
  dossierOf: FactionId | null;
  undo: Undo;
  /** Counts orders taken back. Lists that remember the result of an order start clean with it. */
  undone: number;
}

/**
 * Shows a battle or a finished turn on the map. Resolves when it is over or has been skipped,
 * with false when nothing could be shown, as when the speed is set to instant.
 * `staged` when a cut scene takes the place of the film: the map then only keeps quiet about how it ended.
 */
export type Presenter = (events: GameEvt[], what: Presentation, staged: boolean) => Promise<boolean>;

const NO_EVENTS: GameEvt[] = [];
/** Kinds the film gives a picture and a sound of their own. */
const IN_THE_FILM: EventKind[] = [
  'claim', 'capture', 'battle', 'build', 'move', 'threat', 'opportunity', 'income', 'world', 'environment', 'crisis',
  'discovery', 'nuclear', 'goal', 'policy', 'deal', 'sanction', 'tension', 'zone_action', 'intel',
  'project', 'flashpoint', 'reaction', 'intent', 'support', 'space',
];
const FIRST_LINE_TURN = 1;
/** Nobody turns more pages than this between End turn and the next order. What is left is told by the slip. */
export const MAX_PAGES = 3;
/** After the account of the turn and its question, how a throw of the dice fell is told by the slip. Shots fired and rewards still get a page. */
const ENOUGH_PAGES = 2;
/** After the film one more screen is enough: a scene, a page or a question. */
const ONE_MORE = 1;
/** The first turns of a guided match show the whole briefing, so that the player learns what is in it. */
const GUIDED_BRIEFINGS = 3;

const NO_UNDO: Undo = { before: null, what: '', why: 'Nothing to regret yet. Give it time.', lastLineTurn: 0 };
const UNDONE: Undo = { ...NO_UNDO, why: 'One regret at a time. That was it.' };

const freshMatch = {
  lastEvents: NO_EVENTS,
  notice: null,
  presenting: null,
  panel: null,
  moment: null,
  queue: [] as Moment[],
  slip: null as Slip | null,
  pages: 0,
  flow: false,
  lastLineTurn: FIRST_LINE_TURN,
  newsTurn: 0,
  dossierOf: null,
  undo: NO_UNDO,
  undone: 0,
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
  if (next.queue.length > 0) {
    const [moment, ...queue] = next.queue;
    // A card covers the map like any page. One that comes back has been turned before.
    const isNew = !('read' in moment && moment.read);
    return { ...next, moment, queue, pages: next.pages + Number(isNew) };
  }
  if (next.session?.game.outcome) return { ...next, flow: false, screen: 'over' };
  return next.flow ? { ...next, flow: false } : next;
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

const enterMatch = (session: GameSession, opening: Moment[] = [], slip: Slip | null = null): void => {
  takenBack = new Set();
  matchMusic(session.game.playerFaction);
  followTension(session.game, intensityOf(session.game));
  set(settled({
    ...state,
    ...freshMatch,
    screen: 'playing',
    session,
    slip,
    matchId: state.matchId + 1,
    queue: enqueue([], [...pendingDecisions(session), ...opening]),
    lastLineTurn: session.game.turn,
  }));
};

/** The opening scene has shown the ice and let a rival say hello (features/intro). From here on the map is the player's, with nothing in the way. */
export const startMatch = (faction: FactionId, seed?: number, options?: MatchOptions): void => {
  const session = createSession(faction, seed ?? freshSeed(), options);
  // Clean even when the same seed was played with the guide before.
  if (session.game.guided) replayGuide(session);
  forgetLines();
  enterMatch(session);
  save(session);
};

/** Saved with the match, so that a reload on the end screen does not make it another one. */
const noteEnd = ({ game }: GameSession): void => {
  if (game.outcome) game.endedAt ??= Date.now();
};

/** The player is done with the turn's account. False when there was nothing to note. */
const closeTurn = ({ game }: GameSession): boolean => {
  if (!game.heard || game.heard.closed) return false;
  game.heard = { ...game.heard, closed: true };
  return true;
};

/** The note over the map, put together from the match alone. */
const slipOf = (session: GameSession, events: GameEvt[] = lastTurnEvents(session), leaderLine?: LeaderLine): Slip => {
  const found = events.find(evt => evt.kind === 'discovery' && evt.scope !== 'rival')?.title;
  return { key: `slip:${lastFinishedTurn(session.game)}`, turn: { events: lastTurnEvents(session), leaderLine, found } };
};

/**
 * Resumes a saved match. A turn that has not been closed is told as it was told before the reload, by its window or by the
 * note over the map, and a decision that was still open is asked again. A save that says neither gets the briefing.
 */
export const loadSession = (session: GameSession): void => {
  noteEnd(session);
  // An older save has its finished technologies in one place only.
  syncTechs(session.game, session.tech);
  const card = cardOf(session);
  const heard = session.game.heard?.turn === lastFinishedTurn(session.game) ? session.game.heard : undefined;
  const briefing = heard?.closed || heard?.by === 'slip' ? null : briefingOf(session, { resumed: true });
  // An order given over the note has put it away, as it did on the screen.
  const unspent = apOf(session.game, session.game.playerFaction) >= RULES.actionPoints;
  const slip = heard?.by === 'slip' && !heard.closed && unspent && !session.game.outcome ? slipOf(session) : null;
  enterMatch(session, [...(card ? [card] : []), ...(briefing ? [briefing] : [])], slip);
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

const present = (session: GameSession, events: GameEvt[], what: Presentation, staged = false): void => {
  const match = state.matchId;
  const release = (filmed: boolean): void => {
    if (state.matchId !== match || !state.presenting) return;
    update({ presenting: null });
    (what === 'turn' ? playTurnSound : playOrderSounds)(session, events, filmed);
  };
  if (!presenter) return release(false);
  presenter(events, what, staged)
    .catch(error => {
      console.error('Playback failed:', error);
      return false;
    })
    .then(release);
};

const lineOf = (line: Moment | null): LeaderLine | undefined =>
  line?.kind === 'leader' ? { leaderId: line.leaderId, message: line.message, tone: line.tone } : undefined;

/** The player wants, or in the first lessons gets, the whole briefing after every turn. */
const wantsPage = ({ game }: GameSession): boolean =>
  getSettings().briefing !== 'auto' || (!!game.guided && lastFinishedTurn(game) <= GUIDED_BRIEFINGS);

/**
 * Whether the slip will do. The guide's first turns, and players who want it that way, always get the whole briefing.
 * A new act alone needs none: its scene has told the rule, and the log keeps the long version. Without the scene the briefing does.
 */
const isSlipTurn = (session: GameSession, events: GameEvt[]): boolean =>
  !wantsPage(session)
  && !(actIn(events) && !sceneWanted('act'))
  && isQuietButForQuestions(session, events);

type Stage = Pick<AppState, 'moment' | 'queue' | 'slip' | 'pages'>;

/** Kinds that came with an order which was then taken back. The match has forgotten them, the player has not. */
let takenBack = new Set<string>();

/** The scene this command deserves. An answer has none: its result is on the way already. */
const sceneOf = (before: GameSession, session: GameSession, command: GameCommand, events: GameEvt[]): SceneSpec | null =>
  (isAnswer(command) ? null : sceneAfter(before, session, events, kind => sceneWanted(kind) && !takenBack.has(`scene:${kind}`)));

/** These may come between the film and a question. The others give way to it. */
const WORTH_A_PAGE: readonly SceneSpec['kind'][] = ['battle', 'tension', 'act'];

/** Puts a scene in front of what is waiting, as long as nobody has to turn too many pages for it. */
const withScene = (stage: Stage, scene: SceneSpec | null, session: GameSession): Stage => {
  if (!scene) return stage;
  const whole = wantsPage(session);
  const waits = stage.queue.filter(moment => whole || moment.kind !== 'briefing').length + Number(stage.moment !== null);
  if (waits >= (WORTH_A_PAGE.includes(scene.kind) ? ENOUGH_PAGES : ONE_MORE) + Number(whole)) return stage;
  // A new act matters more than a clock, which has the banner beside the map and the first line of the briefing.
  const kept = scene.kind === 'act' ? stage.queue.filter(moment => !isCard(moment)) : stage.queue;
  if (kept.some(isCard)) return stage;
  // The scene has the place of the report, which the slip then gives.
  const report = whole ? undefined : kept.find(moment => moment.kind === 'briefing');
  if (report?.kind === 'briefing') {
    session.game.heard = { turn: lastFinishedTurn(session.game), by: 'slip' };
    stage = { ...stage, slip: slipOf(session, report.events, report.leaderLine) };
  }
  const queue = kept.filter(moment => moment !== report);
  const key = sceneKey(scene);
  // Remembered from the start, so that a reload does not bring it back.
  session.game.cardsSeen = [...(session.game.cardsSeen ?? []), key];
  return { ...stage, queue: enqueue(queue, [{ key, kind: 'scene', scene }]) };
};

/** The first question also tells what the turn brought. */
const withAccount = (decisions: Moment[], events: GameEvt[]): Moment[] =>
  decisions.map((moment, i) => (i === 0 && isDecision(moment) ? { ...moment, turn: events } as Moment : moment));

/**
 * After a turn one page waits for the player, and it is the last: a question if there is one, with the account of the turn at
 * its head, otherwise the card of a pact or a countdown, otherwise the briefing. A quiet turn has none. What did not get the
 * page is told by the slip. Whoever wants the whole briefing every time has it in front of the question.
 */
const afterTurn = (session: GameSession, events: GameEvt[], line: Moment | null): Stage => {
  const { game } = session;
  const leaderLine = lineOf(line);
  // A match that is over takes no more answers, so an open question would never close.
  const waiting = game.outcome ? state.queue.filter(m => !isDecision(m)) : state.queue;
  const decisions = pendingDecisions(session).filter(moment => !isWaiting(moment.key));
  const base = { moment: state.moment, pages: 0 };
  const whole = wantsPage(session);
  // The account of the turn tells of a pact and of a clock as well, so with a question waiting the card gives way.
  const card = decisions.length + Number(whole) >= (whole ? ENOUGH_PAGES : 1) ? null : cardOf(session);
  const told = !game.outcome && (isSlipTurn(session, events) || (!whole && (decisions.length > 0 || card !== null)));
  game.heard = { turn: lastFinishedTurn(game), by: told ? 'slip' : 'page' };
  if (told) return { ...base, slip: slipOf(session, events, leaderLine), queue: enqueue(waiting, [...(card ? [card] : []), ...withAccount(decisions, events)]) };
  const briefing = briefingOf(session, leaderLine ? { leaderLine } : {});
  return { ...base, slip: null, queue: enqueue(waiting, [...(card ? [card] : []), ...(briefing ? [briefing] : []), ...decisions]) };
};

/**
 * After an answer everything it brought is told once: at the top of the next question when there is one,
 * on a page of its own when it is worth one, and otherwise by the slip.
 */
const afterAnswer = (before: GameSession, session: GameSession, command: AnswerCommand, events: GameEvt[], line: Moment | null): Stage => {
  const answered = command.type === 'resolve_nuclear' ? 'nuclear' : 'crisis';
  const isDone = (moment: Moment): boolean => moment.kind === answered || (!!session.game.outcome && isDecision(moment));
  const moment = state.moment && !isDone(state.moment) ? state.moment : null;
  const left = state.queue.filter(m => !isDone(m));
  const held = new Set([moment, ...left].map(m => m?.key));
  const queue = enqueue(left, pendingDecisions(session).filter(m => !held.has(m.key)));
  const result = resultOf(before, command, events, lineOf(line));
  const { slip, pages } = state;
  const next = queue.findIndex(isDecision);
  if (next >= 0) return { moment, slip, pages, queue: queue.map((m, i) => (i === next ? { ...m, told: result } as Moment : m)) };
  const key = `result:${session.game.turn}:${result.subject}`;
  const room = getSettings().briefing === 'full' || result.battle || result.achievements.length > 0 ? MAX_PAGES : ENOUGH_PAGES;
  if (session.game.outcome || (needsPage(result) && pages < room)) return { moment, slip, pages, queue: enqueue(queue, [{ key, kind: 'result', result }]) };
  return { moment, pages, queue, slip: { ...slip, key, result } };
};

/** An order stops the game for its scenes. What else it brought is told in the first of them. */
const afterOrder = (session: GameSession, events: GameEvt[], line: Moment | null): Stage => {
  const decisions = pendingDecisions(session).filter(moment => !isWaiting(moment.key));
  const waiting = session.game.outcome ? state.queue.filter(m => !isDecision(m)) : state.queue;
  return {
    moment: state.moment, slip: null, pages: 0,
    queue: enqueue(waiting, [...decisions, ...oneScene(momentsFromEvents(events, session), line)]),
  };
};

/** What the order is called when it is taken back. Some change so little that they have no headline. */
const headlineOf = (events: GameEvt[]): string =>
  (events.find(evt => evt.scope === 'you') ?? events[0])?.title ?? 'Your last order';

const undoAfter = (before: GameSession, after: GameSession, command: GameCommand, events: GameEvt[]): Undo => {
  if (command.type === 'end_turn') return NO_UNDO;
  const why = undoProblem(before, after, command, events);
  return { before: why ? null : before, what: headlineOf(events), why: why ?? '', lastLineTurn: state.lastLineTurn };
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
  if (endsTurn) noteCrises(session.game);
  const fights = command.type === 'operation' && events.some(e => e.kind === 'battle');
  const scene = sceneOf(before, session, command, events);
  // One big scene a turn: with a card or a new act to show, the leaders keep quiet. After an order a scene is enough,
  // unless there is a report in which somebody can join.
  const quiet = endsTurn ? cardOf(session) !== null || actIn(events) !== null : scene !== null && !fights;
  const line = quiet ? null : crisisReaction(before, events) ?? automaticLine(session, events, state.lastLineTurn, endsTurn);
  const stage = withScene(endsTurn ? afterTurn(session, events, line)
    : isAnswer(command) ? afterAnswer(before, session, command, events, line) : afterOrder(session, events, line), scene, session);
  // A battle or a decision comes straight after the order that caused it, so it takes the panel's place.
  const presenting = endsTurn ? 'turn' : fights ? 'order' : null;
  const urgent = stage.queue.some(m => !state.queue.includes(m) && ['scene', 'battle', 'crisis', 'nuclear', 'result'].includes(m.kind));
  update({
    session,
    lastEvents: events,
    notice: null,
    presenting,
    flow: endsTurn || state.flow,
    panel: urgent || endsTurn || session.game.outcome ? null : state.panel,
    ...stage,
    lastLineTurn: line ? session.game.turn : state.lastLineTurn,
    undo: undoAfter(before, session, command, events),
  });
  save(session);
  followTension(session.game, intensityOf(session.game));
  if (endsTurn) playSound('turnEnd');
  else if (apOf(session.game, session.game.playerFaction) < apOf(before.game, before.game.playerFaction)) playSound('spend');
  // A battle that opens with a scene goes from there straight to its report. The film would be the third telling.
  if (presenting) present(session, events, presenting, presenting === 'order' && stage.queue.some(m => m.kind === 'scene'));
  else playOrderSounds(session, events, false);
  return result;
};

const UNDO_LINES = [
  'The archive shows nothing. The archivist shows concern.',
  'Officially it never happened. Unofficially there is a T-shirt.',
  'The press release has been released back.',
  'Three ambassadors have been told that they misheard.',
  'The ink was wet, and so is the excuse.',
];

/** Takes the last order back: the match, its log and its save are as they were before it. False when that is not possible now. */
export const undoOrder = (): boolean => {
  const { undo, session } = state;
  // While something plays or asks, what is on screen belongs to the match as it is.
  if (!session || state.presenting || state.moment || state.queue.length > 0) return false;
  if (!undo.before) {
    refuse(session, undo.why);
    return false;
  }
  const { game } = undo.before;
  // The match is exactly as it was, so what has been shown since is noted beside it.
  session.game.cardsSeen?.filter(key => !game.cardsSeen?.includes(key)).forEach(key => takenBack.add(key));
  const text = UNDO_LINES[(game.turn * 3 + apOf(game, game.playerFaction)) % UNDO_LINES.length];
  update({
    session: undo.before, lastEvents: NO_EVENTS, lastLineTurn: undo.lastLineTurn, slip: null, undo: UNDONE, undone: state.undone + 1,
    notice: { id: ++noticeId, title: `Taken back: ${undo.what}`, text },
  });
  save(undo.before);
  followTension(game, intensityOf(game));
  playSound('tick');
  return true;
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

const lineFromSlip = (): { leaderLine?: LeaderLine } => {
  const leaderLine = state.slip?.turn?.leaderLine;
  return leaderLine ? { leaderLine } : {};
};

/** Brings back a crisis the player has put off this turn. It can be answered or closed again. */
export const reopenCrisis = (): void => {
  const crisis = state.session && !state.session.game.outcome && openCrisis(state.session);
  if (crisis && !state.presenting && !isWaiting(crisis.key)) update({ panel: null, pages: 0, queue: enqueue(state.queue, [crisis]) });
};

export const dismissSlip = (): void => {
  if (!state.slip) return;
  if (state.session && closeTurn(state.session)) save(state.session);
  set({ slip: null });
};

/** The whole briefing of the last finished turn, for a player who wants more than the slip. */
export const openBriefing = (): void => {
  const briefing = state.session && briefingOf(state.session, lineFromSlip());
  if (briefing && !state.moment && !state.presenting) update({ panel: null, slip: null, pages: 0, queue: enqueue(state.queue, [briefing]) });
};

/** The page waits, already read, while the player looks at something it points at. It comes back by itself. */
const withPageAside = (): Moment[] =>
  state.moment?.kind === 'briefing' || state.moment?.kind === 'result' ? [{ ...state.moment, read: true }, ...state.queue] : state.queue;

/** Opens a turn's front page, from the log or from the briefing. */
export const openFrontPage = (turn: number): void => {
  if (state.presenting || (state.moment && state.moment.kind !== 'briefing')) return;
  set({ moment: null, panel: 'news', newsTurn: turn, queue: withPageAside() });
};

/** Opens a battle report from the briefing, or from the result of a crisis. */
export const reviewBattle = (battle: BattleReport): void => {
  if (!state.session || (state.moment?.kind !== 'briefing' && state.moment?.kind !== 'result')) return;
  const playerFaction = state.session.game.playerFaction;
  set({
    moment: { key: `review:${battle.zoneId}:${battle.attacker}`, kind: 'battle', battle, playerFaction },
    queue: withPageAside(),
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
  if (isCard(open)) noteSeen(state.session, open.key);
  if (open.kind === 'briefing' && closeTurn(state.session)) save(state.session);
  const unanswered = pendingDecisions(state.session).filter(
    m => m.key === open.key || !state.queue.some(waiting => waiting.key === m.key),
  );
  update({ moment: null, queue: enqueue(state.queue, unanswered) });
};

/**
 * To the end of what is being told: straight to a question that needs an answer, or to the map, where the slip has the rest.
 * Nothing is lost by it, and a question is never skipped. False when no turn is being told.
 */
export const skipToEnd = (): boolean => {
  const { session, moment, queue, flow } = state;
  if (!session || !flow || (moment && isDecision(moment))) return false;
  const waiting = [...(moment ? [moment] : []), ...queue];
  // Shown counts from the start, so that a reload does not bring back what was skipped.
  waiting.filter(isCard).forEach(card => noteSeen(session, card.key));
  const briefing = waiting.find(m => m.kind === 'briefing');
  const left = waiting.filter(m => isDecision(m) || m.kind === 'result');
  if (briefing?.kind === 'briefing') {
    session.game.heard = { turn: lastFinishedTurn(session.game), by: 'slip' };
    save(session);
  }
  const slip = state.slip ?? (briefing?.kind === 'briefing' && !session.game.outcome ? slipOf(session, briefing.events, briefing.leaderLine) : null);
  update({ moment: null, queue: left, slip });
  return true;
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
