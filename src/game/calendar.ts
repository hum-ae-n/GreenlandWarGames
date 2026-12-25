/** The year of turn 1. Every turn is half a year, and every match starts in summer. */
export const START_YEAR = 2027;
/** Matches recorded before round 6 say nothing about their year. */
export const OLD_START_YEAR = 2030;
/** The year of a turn: 1 and 2 are the first year, 3 and 4 the second. */
export const yearOf = (turn: number, start: number = START_YEAR): number => start + Math.floor((turn - 1) / 2);
/** When this match started, whatever version it was begun in. */
export const startYearOf = ({ turn, year }: { turn: number; year: number }): number => year - Math.floor((turn - 1) / 2);
