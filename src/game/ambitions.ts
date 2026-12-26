// What each great power has declared it wants to win by: the speech, the three steps, and what it does to a rival's plans.
// The numbers live in rules.ts, because the judge needs them too. Interfaces: docs/v3/CONTRACTS.md, section 9.
import type { FactionId, GameState, Resources } from '../types/game';
import { nameInText } from './acts';
import { deltaParts, joinList, refuse } from './commands/effects';
import { planningOf } from './difficulty';
import { emit } from './events';
import { trackOf } from './history';
import type { IntentKind } from './rivalMind';
import { AMBITIONS, RULES, ambitionOf, needOf, ownGoalOf, peaceTalksOf } from './rules';
import type { Ambition, AmbitionId, EndNeeds } from './rules';
import type { CommandPreview, GameSession } from './session';
import { addResources, newTreaties, thawOf } from './state';
import { MAJOR_POWERS, endName, forceStrength, progressTo } from './victory';
import type { GoalProgress } from './victory';

export { AMBITIONS, ambitionOf } from './rules';
export type { Ambition, AmbitionId } from './rules';

export const AMBITION_IDS: readonly AmbitionId[] = ['hegemonic', 'economic', 'diplomatic', 'military', 'scientific', 'nobel_peace'];

const count = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;
const upper = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

/** The same match with this goal declared. Shares everything, changes nothing. */
const as = (session: GameSession, faction: FactionId, id: AmbitionId): GameSession => {
  const { game } = session;
  const declared: Ambition = { id, declaredTurn: game.turn, stepsDone: 0 };
  return { ...session, game: { ...game, ambitions: { ...game.ambitions, [faction]: declared } } };
};

const prospectOf = (session: GameSession, faction: FactionId, id: AmbitionId): GoalProgress => progressTo(as(session, faction, id), faction, id);

/** Peace asks for all three. A rival with fewer friends than this has other things on its mind. The player may start from one: hope is a plan if somebody works at it. */
const PEACE_FROM = { rival: 2, player: 1 } as const;

/** Whether a power could still win this way after declaring it. Nobody is offered a goal, or declares one, that has no road left. */
const isOpen = (session: GameSession, faction: FactionId, id: AmbitionId, prospect: GoalProgress): boolean =>
  prospect.reachable && (id !== 'nobel_peace' || standOf(session, faction, id) >= PEACE_FROM[faction === session.game.playerFaction ? 'player' : 'rival']);

/** Peace suits whoever has been working on it: for each point that relations with the great powers have warmed since turn 1. */
const THAW = { perPoint: 0.8, most: 70 } as const;

/** What is realistic, for the player's own list: turns to spare first, then how much of the way is done. A goal of one's own only breaks a tie: it is worth little more than one turn. */
const FIT = { spare: 10, progress: 0.25, held: 25, own: 14, thaw: 0.4 } as const;

/** Turns to spare from which nobody is in a hurry any more: a sixth evening of slack makes no goal more realistic. */
const PLENTY = 5;

/** A goal that can be won no sooner than this many turns before the end has no room for a single bad evening. */
const ROOM = 2;

/** Turns that are left over when everything goes well. */
const spareOf = (bestTurn: number | null): number => (bestTurn === null ? 0 : RULES.maxTurns - bestTurn);

/** Turns that a zone takes when nobody has to be shot for it: two orders and a vote, and in the meantime another zone votes the other way. */
const TURNS_A_ZONE = 4;
/** And a treaty: one signature an evening, and nearly as many that come in the post. */
const TURNS_A_TREATY = 0.6;

/** The judge counts zones as fast as an army takes them, and treaties as fast as pens allow. A player who gives an order or two an evening is told an earliest turn that can be kept. */
const earliestOf = ({ game }: GameSession, id: AmbitionId, { bestTurn, held }: GoalProgress, need: EndNeeds): number | null => {
  if ((id !== 'hegemonic' && id !== 'diplomatic') || bestTurn === null || held > 0) return bestTurn;
  const me = game.playerFaction;
  const work = id === 'hegemonic' ? (need.hegemonicZones - Object.values(game.zones).filter(z => z.controller === me).length) * TURNS_A_ZONE
    : (need.diplomaticTreaties - newTreaties(game, me)) * TURNS_A_TREATY;
  return Math.min(RULES.maxTurns, Math.max(bestTurn, game.turn + Math.ceil(work) + need.turns[id] - 1));
};

/** What stands on the card of a goal without room, by the turns to spare. */
const TIGHT = ['Works if nobody sneezes', 'Room for one mistake'] as const;

/** How well a goal suits a rival now. Higher is better. */
const appealOf = (p: GoalProgress, own: boolean, thaw = 0): number =>
  Math.max(0, Math.min(THAW.most, thaw * THAW.perPoint)) + p.progress * 0.8 + p.held * 10 + (p.bestTurn ? (RULES.maxTurns - p.bestTurn) * 3 : 0) + (own ? 40 : 0);

// --- The three steps ---

/** Where a power stands on the road to a goal, in the unit its steps are counted in. */
const standOf = ({ game, tech }: GameSession, faction: FactionId, id: AmbitionId): number => {
  switch (id) {
    case 'hegemonic': return Object.values(game.zones).filter(z => z.controller === faction).length;
    case 'economic': return Math.max(0, Math.round(trackOf(game).income[faction] ?? 0));
    case 'diplomatic': return newTreaties(game, faction);
    case 'military': {
      const top = Math.max(...MAJOR_POWERS.filter(f => f !== faction).map(f => forceStrength(game, f)));
      return Math.round((100 * top) / Math.max(1, forceStrength(game, faction)));
    }
    case 'scientific': return tech.researched.length;
    case 'nobel_peace': return game.relations.filter(r => r.tensionLevel === 'cooperation' && r.factions.includes(faction)
      && r.factions.every(f => MAJOR_POWERS.includes(f))).length;
  }
};

const targetOf = (need: EndNeeds, id: AmbitionId): number => ({
  hegemonic: need.hegemonicZones, economic: need.economicIncome, diplomatic: need.diplomaticTreaties,
  // A final technology and the two or three below it. Only the bar reads this.
  military: Math.round(need.militaryRivalShare * 100), nobel_peace: MAJOR_POWERS.length - 1, scientific: 3 + need.scientificTechs * 2,
})[id];

/** The shortest road that still has two stops on it, in each unit. */
const SHORTEST: Record<AmbitionId, number> = { hegemonic: 3, economic: 30, diplomatic: 3, military: 15, scientific: 3, nobel_peace: 3 };

/** What the first two steps ask for: a third and two thirds of the way from here. */
const marksFor = (session: GameSession, faction: FactionId, id: AmbitionId): [number, number] => {
  const now = standOf(session, faction, id);
  if (id === 'scientific') {
    // The road to a final technology is counted in technologies, whatever they are called.
    const last = Math.max(now + SHORTEST.scientific, targetOf(needOf(session.game, faction), id));
    return [now + Math.ceil((last - now) / 3), now + Math.ceil(((last - now) * 2) / 3)];
  }
  const goal = targetOf(needOf(as(session, faction, id).game, faction), id);
  if (id === 'military') {
    const from = Math.max(goal + SHORTEST.military, Math.min(now, 150));
    return [Math.round(from - (from - goal) / 3), Math.round(from - ((from - goal) * 2) / 3)];
  }
  const from = Math.min(now, goal - SHORTEST[id]);
  const at = (share: number): number => {
    const mark = from + (goal - from) * share;
    return id === 'economic' ? Math.round(mark / 5) * 5 : Math.round(mark);
  };
  return [at(1 / 3), at(2 / 3)];
};

const reached = (session: GameSession, faction: FactionId, id: AmbitionId, mark: number): boolean =>
  (id === 'military' ? standOf(session, faction, id) <= mark : standOf(session, faction, id) >= mark);

const markText = (id: AmbitionId, mark: number): string => {
  switch (id) {
    case 'hegemonic': return `Hold ${mark} zones`;
    case 'economic': return `Earn ${mark} economy a turn`;
    case 'diplomatic': return `Sign ${count(mark, 'treaty', 'treaties')}`;
    case 'military': return `Strongest rival at ${mark}% or less`;
    case 'scientific': return `Finish ${count(mark, 'technology', 'technologies')}`;
    case 'nobel_peace': return `Cooperation with ${count(mark, 'great power')}`;
  }
};

const lastStep = (id: AmbitionId, need: EndNeeds): string => {
  switch (id) {
    case 'hegemonic': return `Hold ${need.hegemonicZones} zones`;
    case 'economic': return `Earn ${need.economicIncome} economy, more than anybody`;
    case 'diplomatic': return `Sign ${need.diplomaticTreaties} treaties`;
    case 'military': return `Both strongest rivals below ${Math.round(need.militaryRivalShare * 100)}%`;
    case 'scientific': return `${count(need.scientificTechs, 'final technology', 'final technologies')} and ${need.scientificLegitimacy} legitimacy`;
    case 'nobel_peace': return 'Cooperation with all three';
  }
};

const rewardText = (step: number): string => joinList(deltaParts(AMBITIONS.steps[step] as Partial<Resources>));

export interface AmbitionStep {
  /** "Hold 8 zones". */
  text: string;
  /** "+20 influence". Paid once. */
  pays: string;
  done: boolean;
  /** Where it stands, for a bar. */
  have: number;
  need: number;
}

const stepsFor = (id: AmbitionId, marks: readonly [number, number], need: EndNeeds, done: number, now = 0): AmbitionStep[] =>
  [markText(id, marks[0]), markText(id, marks[1]), lastStep(id, need)].map((text, i) => {
    const mark = marks[i] ?? targetOf(need, id);
    // Military strength is a share that has to come down, so its bar shows how much of the way down is done.
    const [have, of] = id === 'military' ? [Math.min(100, Math.round((100 * mark) / Math.max(1, now))), 100] : [Math.min(now, mark), mark];
    return { text, pays: rewardText(i), done: i < done, have, need: of };
  });

/** The three steps of what a power has declared. Empty when it has declared nothing. */
export const ambitionSteps = (session: GameSession, faction: FactionId): AmbitionStep[] => {
  const mine = ambitionOf(session.game, faction);
  return mine ? stepsFor(mine.id, mine.marks ?? marksFor(session, faction, mine.id), needOf(session.game, faction), mine.stepsDone,
    standOf(session, faction, mine.id)) : [];
};

/** How far along a declared goal is, as the race shows it. */
export const ambitionProgress = (session: GameSession, faction: FactionId): GoalProgress | null => {
  const mine = ambitionOf(session.game, faction);
  return mine ? progressTo(session, faction, mine.id) : null;
};

// --- The choice ---

/** Why it fits: where things stand comes first, and the remark after it is about the business, never the numbers. */
const WHY: Record<AmbitionId, string> = {
  hegemonic: 'The flags have been ordered, and the printer does not take returns.',
  economic: 'Nobody has ever been voted out for owning the harbour the voters work in.',
  diplomatic: 'Most of them signed without reading, which is how the good ones get signed.',
  military: 'Deterrence is when the parade is so long that nobody stays to count it.',
  scientific: 'The scientists have asked for this for thirty years. They are asking who died.',
  nobel_peace: 'It takes three handshakes, and all three hands are currently holding something.',
};

const givesOf = (state: GameState, faction: FactionId, id: AmbitionId): string => {
  const before = needOf({ ...state, ambitions: {} }, faction);
  const after = needOf({ ...state, ambitions: { ...state.ambitions, [faction]: { id, declaredTurn: 0, stepsDone: 0 } } }, faction);
  const turns = `for ${after.turns[id]} turns`;
  const instead = after.turns[id] < before.turns[id] ? ` for ${before.turns[id]}` : '';
  const percent = (share: number): string => `${Math.round(share * 100)}%`;
  switch (id) {
    case 'hegemonic': return `${after.hegemonicZones} zones ${turns} will do instead of ${before.hegemonicZones}${instead}.`;
    case 'economic': return `${after.economicIncome} economy a turn ${turns} will do instead of ${before.economicIncome}${instead}.`;
    case 'diplomatic': return `${after.diplomaticTreaties} treaties ${turns} will do instead of ${before.diplomaticTreaties}${instead}.`;
    case 'military': return `Rivals below ${percent(after.militaryRivalShare)} of your forces ${turns} will do instead of ${percent(before.militaryRivalShare)}${instead}.`;
    case 'scientific': return `Legitimacy ${after.scientificLegitimacy} ${turns} will do instead of ${before.scientificLegitimacy}${instead}.`;
    case 'nobel_peace': return `Peace ${turns} will do instead of ${before.turns[id]}, and whatever calms a great power counts ${peaceTalksOf(faction)} times.`;
  }
};

/** The price of a public ambition, for every screen that offers one. */
export const AMBITION_PRICE = `Everybody hears it. While your clock runs, each campaign order against you wins ${AMBITIONS.exposed} more support.`;

const mayDeclare = ({ game }: GameSession): string | null =>
  game.outcome ? 'The match is over.'
    : ambitionOf(game, game.playerFaction) ? `You have declared ${endName(ambitionOf(game, game.playerFaction)!.id)}. A speech cannot be taken back, only denied.`
      : game.turn < AMBITIONS.fromTurn ? `Ambitions are declared from turn ${AMBITIONS.fromTurn}. Until then, call it a vision.` : null;

/** The player may choose an ambition now, and there is one left to choose. */
export const mayChoose = (session: GameSession): boolean =>
  mayDeclare(session) === null && AMBITION_IDS.some(id => isOpen(session, session.game.playerFaction, id, prospectOf(session, session.game.playerFaction, id)));

interface Prospect { id: AmbitionId; prospect: GoalProgress; earliest: number | null }

/** The goals that the player can still win, the most realistic first. Whatever has no room to spare comes after everything that has. */
const realistic = (session: GameSession): Prospect[] => {
  const { game } = session;
  const me = game.playerFaction;
  const fit = ({ id, prospect, earliest }: Prospect): number =>
    Math.min(PLENTY, spareOf(earliest)) * FIT.spare + prospect.progress * FIT.progress + prospect.held * FIT.held + (ownGoalOf(me) === id ? FIT.own : 0)
    + (id === 'nobel_peace' ? Math.max(0, Math.min(THAW.most, thawOf(game, me) * THAW.perPoint)) * FIT.thaw : 0) - (spareOf(earliest) < ROOM ? 1000 : 0);
  return AMBITION_IDS.map(id => ({ id, prospect: prospectOf(session, me, id) })).filter(({ id, prospect }) => isOpen(session, me, id, prospect))
    .map(row => ({ ...row, earliest: earliestOf(session, row.id, row.prospect, needOf(as(session, me, row.id).game, me)) }))
    .map(row => ({ ...row, fit: fit(row) })).sort((a, b) => b.fit - a.fit || AMBITION_IDS.indexOf(a.id) - AMBITION_IDS.indexOf(b.id));
};

/** The goals that a rival can still win, the best fit first. */
const ranked = (session: GameSession, faction: FactionId, ids: readonly AmbitionId[]): { id: AmbitionId; prospect: GoalProgress; appeal: number }[] =>
  ids.map(id => ({ id, prospect: prospectOf(session, faction, id) })).filter(({ id, prospect }) => isOpen(session, faction, id, prospect))
    .map(row => ({ ...row, appeal: appealOf(row.prospect, ownGoalOf(faction) === row.id, row.id === 'nobel_peace' ? thawOf(session.game, faction) : 0) })).sort((a, b) => b.appeal - a.appeal || AMBITION_IDS.indexOf(a.id) - AMBITION_IDS.indexOf(b.id));

/** At most three that can still be won, best first. Empty before Act II, after the match, once the player has chosen, and when the turns have run out. */
export const ambitionChoices = (session: GameSession): AmbitionChoice[] => {
  if (mayDeclare(session)) return [];
  const { game } = session;
  const me = game.playerFaction;
  const all = realistic(session);
  const best = all.slice(0, AMBITIONS.choices);
  // The goal that history has in mind for this power is always on the list, as the last one if need be.
  const own = all.find(c => c.id === ownGoalOf(me));
  if (own && !best.includes(own)) best[best.length - 1] = own;
  return best.map(({ id, prospect, earliest }) => ({
    id, name: prospect.name,
    why: `${prospect.detail}. ${WHY[id]}`,
    gives: givesOf(game, me, id),
    steps: stepsFor(id, marksFor(session, me, id), needOf(as(session, me, id).game, me), 0).map(s => `${s.text}: ${s.pays}`),
    bestTurn: earliest,
    ...(spareOf(earliest) < ROOM ? { tight: TIGHT[spareOf(earliest)] } : {}),
  }));
};

export interface AmbitionChoice {
  id: AmbitionId;
  name: string;
  /** Why it fits now, with a number, dry. */
  why: string;
  /** What declaring it changes. */
  gives: string;
  /** The three steps and what each pays. */
  steps: string[];
  /** The earliest turn it could be won, played well. */
  bestTurn: number | null;
  /** Set when fewer than two turns are to spare: five words at most, for the card. */
  tight?: string;
}

const FREE = { ap: 0 };

export const checkAmbition = (session: GameSession, id: AmbitionId): CommandPreview => {
  const problem = mayDeclare(session);
  if (problem) return refuse(FREE, problem);
  const drafts = ambitionChoices(session);
  return drafts.some(c => c.id === id) ? { cost: FREE, ok: true }
    : refuse(FREE, drafts.length === 0 ? 'No goal can be reached in the turns that are left. The speechwriters have gone over to memoirs.'
      : `Your speechwriters have ${count(drafts.length, 'draft')}, and that is not ${drafts.length === 1 ? 'it' : 'one of them'}.`);
};

/** What each speech sounded like. The one who gives it is named before, the numbers as well. */
const SPEECHES: Record<AmbitionId, string> = {
  hegemonic: 'The speech used the word "historic" nine times and the word "neighbours" once, in the past tense.',
  economic: 'The speech was sponsored. So were the applause, the lectern and the pause for effect.',
  diplomatic: 'The speech was agreed by all sides in advance, which is why it ended in the middle of a',
  military: 'The speech was drowned out by the fly-past, and everybody agreed that this was the speech.',
  scientific: 'The speech had footnotes. Two of the footnotes have since been peer reviewed.',
  nobel_peace: 'The speech asked everybody to put their weapons down first, and then looked around the room.',
};

/** What this power now has to do, as a sentence with its numbers. */
const taskOf = (need: EndNeeds, id: AmbitionId): string => {
  const turns = `${need.turns[id]} turns from turn ${RULES.end.fromTurn} on`;
  switch (id) {
    case 'hegemonic': return `${need.hegemonicZones} zones, held for ${turns}, and the match is over.`;
    case 'economic': return `${need.economicIncome} economy a turn, more than anybody else, for ${turns}, and the match is over.`;
    case 'diplomatic': return `${need.diplomaticTreaties} treaties, held for ${turns}, and the match is over.`;
    case 'military': return `Both strongest rivals below ${Math.round(need.militaryRivalShare * 100)}% of its forces for ${turns}, and the match is over.`;
    case 'scientific': return `${count(need.scientificTechs, 'final technology', 'final technologies')} at ${need.scientificLegitimacy} legitimacy for ${turns}, and the match is over.`;
    case 'nobel_peace': return `Cooperation with every great power for ${turns}, and the match is over.`;
  }
};

export const declareAmbition = (session: GameSession, faction: FactionId, id: AmbitionId): void => {
  const { game } = session;
  const marks = marksFor(session, faction, id);
  game.ambitions = { ...game.ambitions, [faction]: { id, declaredTurn: game.turn, stepsDone: 0, marks } };
  const need = needOf(game, faction);
  // The speech may shorten a clock that is already running, but it never stops it at zero: the last turn is always announced.
  const streaks = trackOf(game).streaks[faction];
  if (streaks?.[id]) streaks[id] = Math.min(streaks[id]!, need.turns[id] - 1);
  const you = faction === game.playerFaction;
  const task = taskOf(need, id);
  emit(game, {
    kind: 'world', actor: faction, importance: 2,
    title: you ? `You declare your ambition: ${endName(id)}` : `${upper(nameInText(game, faction))} declares its ambition: ${endName(id)}`,
    text: `${you ? task.replace('its forces', 'yours') : task} ${SPEECHES[id]}`,
    data: { eventId: 'ambition_declared' },
  });
};

// --- The end of a turn ---

/** One rival after the other, the one that is nearest to a goal first. */
const declareNext = (session: GameSession): void => {
  const { game } = session;
  if (game.turn < AMBITIONS.fromTurn || game.turn > AMBITIONS.lastTurn || !planningOf(game).declares) return;
  const taken = Object.values(game.ambitions ?? {}).map(a => a.id);
  const ids = AMBITION_IDS.filter(id => id !== 'scientific');
  const [next] = MAJOR_POWERS.filter(f => f !== game.playerFaction && !ambitionOf(game, f))
    .flatMap(faction => {
      // Two powers with one speech look like a printing error, so the second takes its next best unless it is far worse.
      const [best] = ranked(session, faction, ids)
        .map(c => ({ ...c, appeal: c.appeal - (taken.includes(c.id) ? 15 : 0) })).sort((a, b) => b.appeal - a.appeal);
      return best ? [{ faction, ...best }] : [];
    })
    .sort((a, b) => b.appeal - a.appeal || MAJOR_POWERS.indexOf(a.faction) - MAJOR_POWERS.indexOf(b.faction));
  if (next) declareAmbition(session, next.faction, next.id);
};

const STEP_JOKES = ['It is a start, and has been announced as a finish.', 'Two thirds of the way. The other third is usually the point.',
  'The clock is running, and for once everybody can hear it.'];

const paySteps = (session: GameSession, faction: FactionId): void => {
  const { game } = session;
  const ambition = ambitionOf(game, faction);
  if (!ambition) return;
  const running = (trackOf(game).streaks[faction]?.[ambition.id] ?? 0) > 0;
  const marks = (ambition.marks ??= marksFor(session, faction, ambition.id));
  while (ambition.stepsDone < AMBITIONS.steps.length) {
    const step = ambition.stepsDone;
    if (!running && (step >= marks.length || !reached(session, faction, ambition.id, marks[step]))) return;
    const { text } = ambitionSteps(session, faction)[step];
    const reward: Partial<Resources> = AMBITIONS.steps[step];
    ambition.stepsDone++;
    addResources(game, faction, reward);
    if (faction === game.playerFaction) emit(game, {
      kind: 'milestone', actor: faction, importance: 2,
      title: `Step ${step + 1} of ${AMBITIONS.steps.length} to ${endName(ambition.id)}`,
      text: `${text}: ${rewardText(step)}. ${STEP_JOKES[step]}`,
      data: { goalId: `ambition:${ambition.id}:${step + 1}`, span: 'match', delta: reward },
    });
    else emit(game, {
      kind: 'world', actor: faction, importance: 1,
      title: `${upper(nameInText(game, faction))}: step ${step + 1} of ${AMBITIONS.steps.length} to ${endName(ambition.id)}`,
      text: `It gains ${rewardText(step).replace('+', '')}. ${STEP_JOKES[step]}`,
      data: { eventId: 'ambition_step' },
    });
  }
};

/** Called by resolveTurn after updateStreaks. Steps are paid here, and then one more rival makes up its mind. */
export const stepAmbitions = (session: GameSession): void => {
  MAJOR_POWERS.forEach(faction => paySteps(session, faction));
  declareNext(session);
};

// --- What it does to others ---

/** Turns this power still has to hold its nearest goal, or null when no clock of its own is running. */
export const clockOf = (state: GameState, faction: FactionId): { type: AmbitionId; left: number; held: number; needed: number } | null => {
  const streaks = state.track?.streaks[faction];
  if (!streaks) return null;
  const need = needOf(state, faction);
  return AMBITION_IDS.filter(id => (streaks[id] ?? 0) > 0)
    .map(type => ({ type, held: streaks[type]!, needed: need.turns[type], left: Math.max(1, need.turns[type] - streaks[type]!) }))
    .sort((a, b) => a.left - b.left)[0] ?? null;
};

/** Support that a campaign order against this power brings on top, because it has said what it wants and nearly has it. */
export const exposedBonus = (state: GameState, holder: FactionId): number => {
  const said = ambitionOf(state, holder)?.id;
  return said && (state.track?.streaks[holder]?.[said] ?? 0) > 0 ? AMBITIONS.exposed : 0;
};

type Idea = { key: string; kind: IntentKind; zoneId?: string; target?: FactionId; detail?: string };

const isWar = (key: string): boolean => key.startsWith('war_');

/** How much better an order looks to a power that works for this goal. */
const towards = (id: AmbitionId, { key, target }: Idea): number => {
  switch (id) {
    case 'hegemonic': return ['claim', 'campaign', 'war_invasion'].includes(key) ? 1.5 : ['answer_campaign', 'move'].includes(key) ? 1.25 : 1;
    case 'economic': return ['extract', 'toll', 'invest', 'shipping_investment', 'resource_extraction', 'silk_loan'].includes(key) ? 1.3
      : ['claim', 'explore', 'answer_campaign'].includes(key) ? 1.2 : 1;
    case 'diplomatic': return key === 'propose_treaty' ? 1.5 : ['arctic_council_motion', 'negotiate'].includes(key) ? 1.4 : isWar(key) ? 0.5 : 1;
    case 'military': return key === 'build' ? 1.8 : ['base_expansion', 'war_strike'].includes(key) ? 1.3 : 1;
    case 'nobel_peace': return target && MAJOR_POWERS.includes(target)
      ? (['propose_treaty', 'arctic_council_motion', 'negotiate'].includes(key) ? 1.9 : isWar(key) || ['pressure', 'diplomatic_protest', 'show_of_force', 'military_exercise', 'campaign'].includes(key) ? 0.4 : 1) : 1;
    default: return 1;
  }
};

/** How much better an order looks because it gets in the way of somebody about to win. */
const against = (id: AmbitionId, { key, target }: Idea, victim: FactionId): number => {
  if (id === 'military') return key === 'build' ? 1.6 : key === 'war_strike' && target === victim ? 1.5 : 1;
  if (target !== victim) return 1;
  // Signing with the winner is how one becomes a footnote in somebody else's victory speech.
  if (key === 'propose_treaty') return id === 'diplomatic' || id === 'nobel_peace' ? 0.2 : 0.8;
  if (['campaign', 'war_invasion'].includes(key)) return id === 'hegemonic' || id === 'economic' ? 1.6 : 1.25;
  if (key === 'war_blockade') return id === 'economic' ? 1.6 : 1.1;
  if (['diplomatic_protest', 'pressure'].includes(key)) return id === 'nobel_peace' || id === 'diplomatic' ? 1.6 : 1.1;
  return 1;
};

/** What a rival's own ambition, and the ambition of somebody close to winning, does to one of its ideas. 1 changes nothing. */
export const ambitionLean = (state: GameState, me: FactionId, idea: Idea): number => ambitionLeans(state, me)(idea);

/** The same for many ideas at once: the clocks are read once. */
export const ambitionLeans = (state: GameState, me: FactionId): ((idea: Idea) => number) => {
  const own = ambitionOf(state, me)?.id;
  const early = planningOf(state).looksAhead && state.turn >= RULES.end.fromTurn - 3;
  const closing = MAJOR_POWERS.flatMap(faction => {
    const clock = faction === me ? null : clockOf(state, faction);
    if (clock && clock.left <= 2) return [{ faction, type: clock.type }];
    // Whoever plans ahead has listened to the speech and does not wait for the clock.
    const said = early && faction !== me ? ambitionOf(state, faction)?.id : undefined;
    return said ? [{ faction, type: said }] : [];
  });
  return idea => closing.reduce((lean, { faction, type }) => lean * against(type, idea, faction), own ? towards(own, idea) : 1);
};
