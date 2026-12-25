// What an answer brought, put together on one page. Pure: the match before the answer and the events after it go in.
import type { Aftermath, LeaderLine, Moment, Result } from '../../app/moments';
import type { GameEvt } from '../../game/events';
import type { GameCommand, GameSession } from '../../game/session';

/** The commands that answer a question the game has asked. */
export type AnswerCommand = Extract<GameCommand, { type: 'resolve_crisis' | 'resolve_nuclear' | 'defer_crisis' }>;

export const isAnswer = (command: GameCommand): command is AnswerCommand =>
  command.type === 'resolve_crisis' || command.type === 'resolve_nuclear' || command.type === 'defer_crisis';

const find = <K extends GameEvt['kind']>(events: GameEvt[], kind: K): GameEvt<K> | undefined =>
  events.find(evt => evt.kind === kind) as GameEvt<K> | undefined;

const achievementsIn = (events: GameEvt[]): string[] =>
  events.flatMap(evt => (evt.kind === 'achievement' && evt.scope !== 'rival' ? [evt.data.achievementId] : []));

/** Headlines of what else changed. Shots fired have their own place on the page, with a button to the scene. */
const headlines = (events: GameEvt[], except: GameEvt | undefined): string[] =>
  events.filter(evt => evt !== except && evt.importance > 1 && ['tension', 'capture', 'nuclear'].includes(evt.kind)).map(evt => evt.title);

const afterCrisis = ({ game }: GameSession, choiceId: string, events: GameEvt[]): Omit<Result, keyof Aftermath> => {
  const crisis = game.activeCrisis;
  const choice = crisis?.choices.find(c => c.id === choiceId);
  const outcome = find(events, 'crisis_resolved');
  const { success = true, rolled = false } = outcome?.data ?? {};
  const battle = find(events, 'battle');
  const applied = success ? choice?.consequences : choice?.failureConsequences;
  return {
    subject: crisis?.title ?? 'Crisis',
    // Only a won roll "worked". Without a roll the order was simply carried out.
    tone: !rolled ? 'plain' : success ? 'good' : 'bad',
    stamp: !rolled ? 'Decided' : success ? 'It worked' : 'It backfired',
    title: choice?.label ?? outcome?.title ?? 'Your order has gone out',
    details: [outcome?.text ?? '', ...headlines(events, outcome), battle?.text ?? ''].filter(Boolean),
    ...(battle ? { battle: battle.data } : {}),
    big: rolled || !!battle || !!applied?.unitLoss || events.some(evt => evt.kind === 'capture'),
  };
};

const afterWaiting = ({ game }: GameSession, events: GameEvt[]): Omit<Result, keyof Aftermath> => {
  const crisis = game.activeCrisis;
  const last = (crisis?.dueTurn ?? game.turn) <= game.turn;
  return {
    subject: crisis?.title ?? 'Crisis', tone: 'plain', big: false,
    stamp: last ? 'No answer' : 'Not yet', title: last ? 'You let time run out' : 'You wait another turn',
    details: [find(events, 'crisis')?.text ?? ''].filter(Boolean),
  };
};

const afterStandoff = (choice: 'escalate' | 'maintain' | 'deescalate', events: GameEvt[]): Omit<Result, keyof Aftermath> => {
  if (choice === 'escalate') return {
    subject: 'First strike', tone: 'bad', big: true, stamp: 'Launch confirmed',
    title: 'The order cannot be recalled', details: ['The other side has launched too.'],
  };
  const outcome = events.find(evt => evt.kind === 'nuclear' && evt.scope === 'you') ?? events[0];
  return {
    subject: 'Nuclear standoff', tone: choice === 'maintain' ? 'plain' : 'good', big: false,
    stamp: choice === 'maintain' ? 'Holding' : 'It is over',
    title: outcome?.title ?? 'Your order has gone out', details: outcome?.text ? [outcome.text] : [],
  };
};

/** Everything that followed an answer. `before` is the match as it was when the question was open. */
export const resultOf = (before: GameSession, command: AnswerCommand, events: GameEvt[], leaderLine?: LeaderLine): Result => ({
  ...(command.type === 'resolve_crisis' ? afterCrisis(before, command.choiceId, events)
    : command.type === 'defer_crisis' ? afterWaiting(before, events) : afterStandoff(command.choice, events)),
  achievements: achievementsIn(events),
  ...(leaderLine ? { leaderLine } : {}),
});

/** An answer that did just what its card said is told by a slip over the map. Luck, a loss, a new owner or a reward has a page. */
export const needsPage = (result: Result): boolean => result.big || result.achievements.length > 0;

/**
 * What an order brought, in as few windows as there are scenes: achievements and the leader's line join the first of them.
 * Without a scene the first achievement is the window.
 */
export const oneScene = (moments: Moment[], line: Moment | null): Moment[] => {
  const scenes = moments.filter(moment => moment.kind !== 'achievement');
  const achievements = moments.flatMap(moment => (moment.kind === 'achievement' ? [moment] : []));
  const leaderLine = line?.kind === 'leader' ? { leaderId: line.leaderId, message: line.message, tone: line.tone } : undefined;
  const [first, ...rest] = scenes.length > 0 ? scenes : achievements.slice(0, 1);
  if (!first) return line ? [line] : [];
  const more = (scenes.length > 0 ? achievements : achievements.slice(1)).map(moment => moment.achievementId);
  if (more.length === 0 && !leaderLine) return [first, ...rest];
  return [{ ...first, more: { achievements: more, ...(leaderLine ? { leaderLine } : {}) } }, ...rest];
};
