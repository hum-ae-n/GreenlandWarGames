import { useCallback, useState } from 'react';
import { CareerNewsList, chosenFrame, recordMatch } from '../features/career';
import type { CareerNews } from '../features/career';
import { Ending } from '../features/ending';
import { Recap, Replay, ShareCard, buildRecord } from '../features/recap';
import type { MatchRecord } from '../features/recap';
import type { GameSession } from '../game/session';

interface Settled {
  record: MatchRecord | null;
  news: CareerNews | null;
}

/** One entry for each finished match, so that a screen drawn twice counts it once. */
const settled = new WeakMap<GameSession, Settled>();

/** Writes the match down and adds it to the career. Neither may ever stand between the player and the ending. */
const settle = (session: GameSession): Settled => {
  const known = settled.get(session);
  if (known) return known;
  const result: Settled = { record: null, news: null };
  settled.set(session, result);
  try {
    result.record = buildRecord(session, session.game.endedAt ?? Date.now());
    if (result.record) result.news = recordMatch(result.record, session);
  } catch (error) {
    console.warn('The match could not be written down:', error);
  }
  return result;
};

interface MatchEndProps {
  session: GameSession;
  onNewGame(): void;
  onRematch(seed: number): void;
}

/** Everything after the last turn: the ending, what the career gained, and the film, replay and picture of the match. */
export const MatchEnd: React.FC<MatchEndProps> = ({ session, onNewGame, onRematch }) => {
  const [{ record, news }] = useState(() => settle(session));
  const [frame] = useState(chosenFrame);
  const [filming, setFilming] = useState(false);
  const openFilm = useCallback(() => setFilming(true), []);
  const closeFilm = useCallback(() => setFilming(false), []);

  return (
    <>
      <Ending
        session={session}
        onNewGame={onNewGame}
        onRematch={onRematch}
        news={news && <CareerNewsList news={news} />}
        onRecap={record ? openFilm : undefined}
        extras={record && (
          <>
            <Replay record={record} />
            <ShareCard record={record} frame={frame} />
          </>
        )}
      />
      {filming && record && <Recap record={record} onDone={closeFilm} />}
    </>
  );
};
