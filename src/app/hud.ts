import type { FactionId, GameState, NuclearReadinessLevel, TensionLevel } from '../types/game';
import { FACTIONS } from '../data/factions';
import { actOf, nameInText } from '../game/acts';
import { tensionPercent } from '../game/drama';
import type { GameEvt } from '../game/events';
import { finishLinesOf } from '../game/finishLine';
import { withFreshLandmark } from '../game/landmarks';
import { SPACE, jamsOn, tierOf } from '../game/orbit';
import { RULES } from '../game/rules';
import type { GameSession } from '../game/session';
import type { NextStep } from '../game/nextStep';
import { bestUse, moneyLost } from '../game/unspent';
import { getResearchSummary } from '../game/technology';
import { treatiesOf } from '../game/treaties';
import { MAJOR_POWERS, dangerLevels, goalProgress, leadingGoal, placeOf, standings } from '../game/victory';
import type { GoalProgress } from '../game/victory';

const ALARM = 75;

export interface NuclearStatus {
  label: string;
  /** 0 calm to 4 at the brink. */
  step: number;
  /** The whole sentence. */
  cause: string;
  /** What fits beside the label in the column. */
  short: string;
}

const READINESS: Record<NuclearReadinessLevel, [string, number]> = {
  peacetime: ['Peacetime', 0],
  elevated: ['Elevated', 1],
  defcon3: ['DEFCON 3', 2],
  defcon2: ['DEFCON 2', 3],
  defcon1: ['DEFCON 1', 4],
};

/** In the column there is room for a mood, and the sentence is one press away. */
const MOODS = ['All quiet', 'Keys have been found', 'Bunkers are aired', 'Phones off the hook', 'Nobody may sneeze'];

export const nuclearStatus = (game: GameState): NuclearStatus => {
  const [label, step] = READINESS[game.nuclearReadiness];
  const base = { label, step, short: MOODS[step] };
  if (step === 0) return { ...base, cause: 'No nuclear alert' };
  const last = [...(game.log ?? [])]
    .reverse()
    .find((evt): evt is GameEvt<'nuclear'> => evt.kind === 'nuclear');
  return { ...base, cause: last && last.data.to === game.nuclearReadiness ? last.data.cause : 'Tension between the great powers' };
};

const LEVELS: TensionLevel[] = ['cooperation', 'competition', 'confrontation', 'crisis', 'conflict'];
const LEVEL_NAMES: Record<TensionLevel, string> = {
  cooperation: 'Cooperation',
  competition: 'Competition',
  confrontation: 'Confrontation',
  crisis: 'Crisis',
  conflict: 'Conflict',
};
export const LEVEL_COUNT = LEVELS.length;

export interface RelationView {
  faction: FactionId;
  name: string;
  level: string;
  /** 0 cooperation to 4 conflict. */
  step: number;
  /** 0 calm to 100 war, across all levels. */
  value: number;
  /** How far through that level, 0 to 1. */
  filled: number;
}

/** Tension with every other power, worst first. */
export const relationsOf = (game: GameState): RelationView[] =>
  game.relations
    .filter(r => r.factions.includes(game.playerFaction))
    .map(r => {
      const faction = r.factions[0] === game.playerFaction ? r.factions[1] : r.factions[0];
      return {
        faction,
        name: FACTIONS[faction].shortName,
        level: LEVEL_NAMES[r.tensionLevel],
        step: LEVELS.indexOf(r.tensionLevel),
        value: tensionPercent(r.tensionLevel, r.tensionValue),
        filled: r.tensionValue / 100,
      };
    })
    .sort((a, b) => b.step - a.step || b.value - a.value);

/** The three other powers that can win the match, always in the same order. */
export const rivalsOf = (game: GameState): RelationView[] => {
  const all = relationsOf(game);
  return MAJOR_POWERS.flatMap(id => all.filter(r => r.faction === id));
};

export interface PowerRow {
  faction: FactionId;
  /** 1 for the leader. */
  place: number;
  points: number;
  zones: number;
  /** Points won or lost in the last turn. Null before there is a turn to compare with. */
  trend: number | null;
}

/** The four powers that can win, leader first. */
export const powerTable = (game: GameState): PowerRow[] => {
  const before = game.turnHistory?.[game.turnHistory.length - 2]?.points;
  return standings(withFreshLandmark(game)).map(({ faction, points, zones }, i) => ({
    faction, place: i + 1, points: Math.round(points), zones,
    trend: before?.[faction] === undefined ? null : Math.round(game.factions[faction].victoryPoints - before[faction]!),
  }));
};

const ACT_NAMES = { 1: 'Act I', 2: 'Act II', 3: 'Act III' } as const;

/** "Act II" */
export const actName = (turn: number): string => ACT_NAMES[actOf(turn)];

export interface PactLine {
  /** "China and EU vs you": short enough for the column. */
  text: string;
  /** "Pact against you: China and EU. They work together against the leader." */
  full: string;
  onYou: boolean;
}

const together = (names: string[]): string =>
  names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;

/** Who has joined against whom. Null while there is none. */
export const pactLine = (game: GameState): PactLine | null => {
  const { pact, playerFaction: me } = game;
  if (!pact || pact.members.length === 0) return null;
  const name = (id: FactionId): string => (id === me ? 'you' : FACTIONS[id].shortName);
  const members = [...pact.members].sort((a, b) => Number(b === me) - Number(a === me));
  const onYou = pact.against === me;
  const names = together(members.map(name));
  const capital = names.charAt(0).toUpperCase() + names.slice(1);
  return {
    onYou, text: `${capital} vs ${name(pact.against)}`,
    full: `Pact against ${name(pact.against)}: ${names}. They work together against the leader.`,
  };
};

/** Why a goal cannot be counted yet, such as "Counts from turn 12". */
export const waitingFor = (goal: GoalProgress): string | null =>
  goal.waiting ? goal.note ?? 'Not counted yet' : null;

export interface VictoryStatus {
  goal: GoalProgress;
  /** The goal's own progress. Null while it cannot be counted, and for points, where the place says it all. */
  percent: number | null;
  /** "2nd" */
  place: string;
}

/** How the match is going for the player. Every number comes from victory.ts. */
export const victoryStatus = (session: GameSession): VictoryStatus => {
  const goal = leadingGoal(goalProgress(session));
  return {
    goal,
    percent: goal.type === 'points' || waitingFor(goal) ? null : goal.progress,
    place: placeOf(withFreshLandmark(session.game), session.game.playerFaction),
  };
};

const LAST_TURNS = 2;

/** The match may end within a turn or two: the last turn, a goal already being held, or a disaster close by. */
export const endIsNear = (session: GameSession): boolean => {
  const { game } = session;
  return !!game.outcome || game.turn >= RULES.maxTurns - LAST_TURNS
    || dangerLevels(game).some(d => d.danger >= ALARM)
    || MAJOR_POWERS.some(id => goalProgress(session, id).some(g => g.type !== 'points' && g.held > 0));
};

/** The treasury is at its limit, and by now there is something to spend it on. */
export const treasuryFull = (game: GameState, economy: number): boolean =>
  game.turn >= RULES.landmarks.fromTurn && !game.outcome && Math.round(economy) >= RULES.economyCap;

/** What a full treasury lets run over the edge every turn, by what the last one brought in. */
export const treasuryWaste = (game: GameState): number => Math.max(0, Math.round(game.track?.income[game.playerFaction] ?? 0));

type ZoneListener = (zoneId: string) => void;
let zoneListener: ZoneListener | null = null;

/** Selects a zone and brings it into view, from anywhere: a briefing, a dialog, a news page. */
export const showZone: ZoneListener = zoneId => zoneListener?.(zoneId);

/** The mounted match screen registers how a zone is shown. */
export const onShowZone = (listener: ZoneListener): (() => void) => {
  zoneListener = listener;
  return () => {
    if (zoneListener === listener) zoneListener = null;
  };
};

/** "Ends next turn: Shipping Rights", the soonest first. Null when everything runs on. A deal with nothing left on its clock has no end. */
export const endingNext = ({ game, economy }: GameSession): string | null => {
  const me = game.playerFaction;
  const soon = [
    ...economy.tradeDeals.filter(d => d.isActive && d.factions.includes(me)).map(d => ({ name: d.name.split(' with ')[0], left: d.turnsRemaining })),
    ...treatiesOf(game, me).map(({ name, turnsLeft }) => ({ name, left: turnsLeft ?? 0 })),
  ].filter(({ left }) => left === 1 || left === 2).sort((a, b) => a.left - b.left);
  if (soon.length === 0) return null;
  // The last of them sets the date for all.
  const when = soon[soon.length - 1].left === 1 ? 'this turn' : 'next turn';
  return soon.length === 1 ? `Ends ${when}: ${soon[0].name}` : `${soon.length} papers end by ${when}`;
};

export interface Spill {
  /** "39 economy is lost tonight". */
  text: string;
  /** "Loses 39 economy", for the button. */
  short: string;
  /** What to buy instead, with its price. */
  use: string | null;
}

/** What runs over the edge when this turn ends, and the best thing to buy with it. The line to win by knows better than the general rule, once it is here. */
export const spillOf = ({ game }: GameSession, step: NextStep | null): Spill | null => {
  if (game.outcome || game.turn >= RULES.maxTurns) return null;
  const brim = step?.brim;
  if (brim) return { short: `Loses ${brim.spill} ${brim.what}`, text: `${brim.spill} ${brim.what} is lost tonight`, use: brim.order.price ? `${brim.order.label} (${brim.order.price})` : brim.order.label };
  const lost = moneyLost(game);
  return lost > 0 ? { short: `Loses ${lost} economy`, text: `${lost} economy is lost tonight`, use: bestUse(game) } : null;
};

/** The one-line state shown under each panel button. */
export const panelStatus = (session: GameSession): Record<'economy' | 'tech' | 'space' | 'reputation' | 'objectives', string> => {
  const { game, economy, tech } = session;
  const deals = economy.tradeDeals.filter(d => d.isActive && d.factions.includes(game.playerFaction)).length;
  const research = getResearchSummary(tech);
  const { goal, percent, place } = victoryStatus(session);
  const aim = percent === null ? `${place} of ${MAJOR_POWERS.length} on points` : `${goal.name} ${percent}%`;
  const danger = dangerLevels(game).reduce((worst, d) => (d.danger > worst.danger ? d : worst));
  return {
    economy: endingNext(session) ?? (deals === 0 ? 'No trade deals' : `${deals} trade ${deals === 1 ? 'deal' : 'deals'}`),
    tech: research.currentTech
      ? `${research.turnsRemaining} ${research.turnsRemaining === 1 ? 'turn' : 'turns'} left`
      : 'Nothing in progress',
    space: jamsOn(game, game.playerFaction).length > 0 ? 'Jammed'
      : tierOf(game, game.playerFaction) > 0 ? `Tier ${tierOf(game, game.playerFaction)} of ${SPACE.tiers.length}` : 'Nothing up there',
    reputation: game.playerReputation ? `Standing ${game.playerReputation.overallReputation} of 100` : 'Not rated',
    // About to lose matters more than how the winning goes.
    objectives: danger.danger >= ALARM ? `Danger: ${danger.name.toLowerCase()}` : aim,
  };
};

/**
 * The line under End turn when a rival's clock is on its last turn: ending the turn is what lets it win.
 * Null otherwise. `session` must be one that the store has published.
 */
export const winsWithEndTurn = (session: GameSession): string | null => {
  const last = finishLinesOf(session).find(line => !line.mine && line.running && line.turnsLeft === 1);
  if (!last) return null;
  const who = nameInText(session.game, last.faction);
  return `${who.charAt(0).toUpperCase()}${who.slice(1)} wins when you do`;
};
