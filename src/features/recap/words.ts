import { FACTIONS } from '../../data/factions';
import { OLD_START_YEAR, yearOf } from '../../game/calendar';
import { DIFFICULTIES } from '../../game/difficulty';
import type { EndType } from '../../game/events';
import { MODIFIERS } from '../../game/modifiers';
import type { FactionId } from '../../types/game';
import type { MatchRecord } from './record';

export const nameOf = (id: FactionId): string => FACTIONS[id].shortName;

export const plural = (n: number, word: string): string => `${n} ${word}${n === 1 ? '' : 's'}`;

const ORDINALS = ['1st', '2nd', '3rd', '4th'];
export const placeOf = (record: MatchRecord, faction: FactionId = record.faction): string =>
  ORDINALS[record.table.findIndex(row => row.faction === faction)] ?? '';

/** How the match ended, as a short name. The career page shows records without the rules engine, so these are kept here. */
const END_NAMES: Record<EndType, string> = {
  hegemonic: 'Arctic Hegemony',
  economic: 'Economic Leadership',
  diplomatic: 'Grand Alliance',
  military: 'Military Supremacy',
  scientific: 'Climate Science Leadership',
  nobel_peace: 'Arctic Peace',
  points: 'Arctic Leadership',
  nuclear_apocalypse: 'Nuclear War',
  regime_collapse: 'Regime Collapse',
  total_defeat: 'Total Defeat',
  climate_catastrophe: 'Climate Catastrophe',
};
export const endingName = (type: EndType): string => END_NAMES[type];

/** Goals somebody can complete before the last turn, in the past tense. */
const COMPLETED: Partial<Record<EndType, string>> = {
  hegemonic: 'held most of the map',
  economic: 'out-earned every other major power',
  diplomatic: 'kept its new treaties alive',
  military: 'outgunned both main rivals',
  scientific: 'finished the final technologies',
  nobel_peace: 'stayed friends with every major power',
};
export const completed = (type: EndType): string | undefined => COMPLETED[type];

/** The result in a few words, from the player's side. */
export const headlineOf = (record: MatchRecord): string => {
  const { outcome } = record;
  if (outcome.result === 'victory') return `${nameOf(record.faction)} wins`;
  switch (outcome.type) {
    case 'nuclear_apocalypse': return 'Nobody wins';
    case 'climate_catastrophe': return 'The ice is gone';
    case 'regime_collapse': return 'The government falls';
    case 'total_defeat': return 'Driven from the Arctic';
    default: return outcome.winner ? `${nameOf(outcome.winner)} wins` : 'Nobody wins';
  }
};

/** One line on how it was won or lost. Says nothing about single events, so a daily may carry it. */
export const howOf = (record: MatchRecord): string => {
  const { outcome: o, table } = record;
  const winner = o.winner ? nameOf(o.winner) : '';
  switch (o.type) {
    case 'nuclear_apocalypse': return `Nuclear war on turn ${o.turn}`;
    case 'climate_catastrophe': return `No Arctic ice left on turn ${o.turn}`;
    case 'regime_collapse': return `Legitimacy hit zero on turn ${o.turn}. ${winner} is left leading`;
    case 'total_defeat': return `No zones, no forces by turn ${o.turn}. ${winner} is left leading`;
    case 'points': return `On points after ${o.turn} turns, ${o.margin === 0 ? 'level with' : `${o.margin} ahead of`} ${nameOf(o.runnerUp ?? table[1].faction)}`;
    default: return `${END_NAMES[o.type]} on turn ${o.turn}: ${winner} ${COMPLETED[o.type]}`;
  }
};

export const difficultyName = (record: MatchRecord): string =>
  DIFFICULTIES.find(d => d.id === record.difficulty)?.name ?? '';

/** A modifier that a later version dropped still reads as words. */
export const modifierNames = (record: MatchRecord): string[] =>
  record.modifiers.map(id => MODIFIERS.find(m => m.id === id)?.name ?? id.replace(/[_-]+/g, ' '));

export const pointsOf = (record: MatchRecord, faction: FactionId = record.faction): number =>
  record.table.find(row => row.faction === faction)?.points ?? 0;

/** The year the match began. A record from before round 6 does not say. */
export const firstYearOf = (record: MatchRecord): number => record.startYear ?? OLD_START_YEAR;

/** Every turn is half a year, and every match starts in summer. Turn 0 is the opening. */
export const dateOf = (record: MatchRecord, turn: number): string => {
  const start = firstYearOf(record);
  return turn <= 0 ? `Opening, ${start}` : `${turn % 2 === 1 ? 'Summer' : 'Winter'} ${yearOf(turn, start)}`;
};

export const dayOf = (iso: string): string =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
