import type { MatchRecord } from '../../src/features/recap/record';
import type { MatchOutcome } from '../../src/game/events';
import { createSession } from '../../src/game/session';
import type { GameSession } from '../../src/game/session';
import type { FactionId } from '../../src/types/game';

export class Storage {
  data = new Map<string, string>();
  full = false;
  getItem(key: string): string | null { return this.data.get(key) ?? null; }
  setItem(key: string, value: string): void {
    if (this.full) throw new Error('quota');
    this.data.set(key, value);
  }
  removeItem(key: string): void { this.data.delete(key); }
}

interface Options {
  id?: string;
  faction?: FactionId;
  result?: MatchOutcome['result'];
  type?: MatchOutcome['type'];
  difficulty?: MatchRecord['difficulty'];
  ladderRank?: number;
  daily?: string;
  points?: number;
  modifiers?: string[];
}

export const match = (options: Options = {}): { record: MatchRecord; session: GameSession } => {
  const {
    id = 'm1', faction = 'usa', result = 'victory', type = 'points', difficulty = 'diplomat', points = 100,
    modifiers = [], ladderRank, daily,
  } = options;
  const others = (['usa', 'russia', 'china', 'eu'] as const).filter(f => f !== faction);
  const session = createSession(faction, 7);
  const record: MatchRecord = {
    v: 1, id, playedAt: 1000, faction, difficulty, seed: 7, modifiers,
    ...(ladderRank ? { ladderRank } : {}),
    ...(daily ? { daily } : {}),
    outcome: { result, type, winner: result === 'victory' ? faction : others[0], runnerUp: null, margin: 5, turn: 20 },
    table: [faction, ...others].map((f, i) => ({ faction: f, points: points - i * 10, zones: 2 })),
    turns: [{ turn: 0, owners: '', points: {}, ice: 60, notes: [] }],
    awards: [],
    turningPoint: null,
  };
  return { record, session };
};
