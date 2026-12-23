import type { FactionId } from '../../types/game';
import type { VictoryType } from '../../game/victory';

/** How each playable power usually wins, from simulated matches. tests/title compares the names with the rules. */
export const WAYS: Partial<Record<FactionId, { goals: VictoryType[]; text: string }>> = {
  usa: {
    goals: ['points', 'hegemonic'],
    text: 'Usually wins on points: take zones with the fleet, then hold them to the end.',
  },
  russia: {
    goals: ['hegemonic', 'economic', 'military'],
    text: 'Usually wins early: by zones held, by income, or by outgunning both main rivals.',
  },
  china: {
    goals: ['points', 'diplomatic', 'scientific'],
    text: 'Wins on points, by signing treaties or by finishing the climate research.',
  },
  eu: {
    goals: ['points', 'hegemonic'],
    text: 'Usually wins on points: spend good will on zones, then keep every one of them.',
  },
};
