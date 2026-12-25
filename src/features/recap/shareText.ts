import type { FactionId } from '../../types/game';
import { leaderOf } from './record';
import type { MatchRecord } from './record';
import { dayOf, difficultyName, endingName, headlineOf, howOf, modifierNames, nameOf, placeOf, plural, pointsOf } from './words';

const SQUARES: Partial<Record<FactionId, string>> = { usa: '🟦', russia: '🟥', china: '🟨', eu: '🟪' };
const LEVEL = '⬜';
const PER_LINE = 10;

/** One square per turn: the major power that led on points at its end. White when two were level. */
export const leaderStrip = (record: MatchRecord): string[] => {
  const squares = record.turns.filter(t => t.turn > 0).map(t => SQUARES[leaderOf(t) ?? 'nato'] ?? LEVEL);
  const lines: string[] = [];
  for (let i = 0; i < squares.length; i += PER_LINE) lines.push(squares.slice(i, i + PER_LINE).join(''));
  return lines;
};

/** How the match ended. A daily says only which ending it was and when: the next player has it still to come. */
export const endingLine = (record: MatchRecord): string =>
  record.daily ? `${endingName(record.outcome.type)} on turn ${record.outcome.turn}` : howOf(record);

/** Difficulty, ladder rank and modifiers. */
export const settingsLine = (record: MatchRecord): string =>
  [difficultyName(record), record.ladderRank ? `ladder rank ${record.ladderRank}` : '', ...modifierNames(record)].filter(Boolean).join(' · ');

/** The game's own address, unless it runs somewhere nobody else can reach. */
export const gameAddress = (place: Pick<Location, 'protocol' | 'hostname' | 'origin' | 'pathname'> = window.location): string | null => {
  const { protocol, hostname } = place;
  if (!/^https?:$/.test(protocol) || !hostname.includes('.') || /^[\d.]+$/.test(hostname) || hostname.endsWith('.local')) return null;
  return place.origin + place.pathname.replace(/index\.html$/, '');
};

/** The result as a few lines of plain text for a chat. */
export const shareText = (record: MatchRecord, address: string | null = null): string => [
  record.daily ? `Arctic Dominion, daily operation of ${dayOf(record.daily)}` : 'Arctic Dominion',
  `${headlineOf(record)}. ${endingLine(record)}.`,
  ...leaderStrip(record),
  `${nameOf(record.faction)}: ${plural(pointsOf(record), 'point')}, ${placeOf(record)} of ${record.table.length}`,
  settingsLine(record),
  `Seed ${record.seed}`,
  ...(address ? [address] : []),
].join('\n');

/** A name for a file on the player's disk. */
export const fileName = (record: MatchRecord, extension: string): string =>
  ['arctic-dominion', record.daily ?? record.seed, record.faction, record.outcome.result].join('-') + `.${extension}`;
