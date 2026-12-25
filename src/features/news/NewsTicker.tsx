import { useEffect, useMemo, useState } from 'react';
import type { CSSProperties } from 'react';
import type { GameSession } from '../../game/session';
import { dateOf, dateText, lastFinishedTurn } from './calendar';
import { editionFor, press } from './edition';
import { useLate } from './late';
import { OUTLETS } from './outlets';
import { useStill } from './useStill';
import './NewsTicker.css';

interface Item {
  id: string;
  label: string;
  color: string;
  text: string;
}

const READ_MS = 6000;
/** About 40 pixels a second at the ticker's type size. */
const SECONDS_PER_LETTER = 0.19;
const MIN_SECONDS = 24;

/** The last turn's smaller stories. The lead was already told in the briefing. Closes with the ice report. */
export const tickerItems = (session: GameSession): Item[] => {
  const { game } = session;
  const turn = lastFinishedTurn(game);
  const stories = turn > 0 ? editionFor(session, turn).rest : [];
  return [
    ...stories.map(story => ({
      id: story.id,
      label: OUTLETS[story.outlet].short,
      color: OUTLETS[story.outlet].color,
      text: story.headline,
    })),
    {
      id: 'ice',
      label: 'Ice report',
      color: 'var(--accent)',
      text: `${dateText(dateOf(game, game.turn))}: sea ice at ${Math.round(game.globalIceExtent)}%`,
    },
  ];
};

const Line = ({ items }: { items: Item[] }) => (
  <span className="ticker__run">
    {items.map(item => (
      <span key={item.id} className="ticker__item">
        <b style={{ color: item.color }}>{item.label}</b>
        {item.text}
      </span>
    ))}
  </span>
);

/** One quiet line of news. Everything in it is also in the log and on the front page, so screen readers skip it. */
export const NewsTicker: React.FC<{ session: GameSession }> = ({ session }) => {
  const still = useStill();
  const words = useLate(press);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the same turn reads better once the headlines have come
  const items = useMemo(() => tickerItems(session), [session, words]);
  const [index, setIndex] = useState(0);
  const [held, setHeld] = useState(false);

  useEffect(() => {
    if (!still || held || items.length < 2) return;
    const timer = window.setInterval(() => setIndex(i => i + 1), READ_MS);
    return () => window.clearInterval(timer);
  }, [still, held, items.length]);

  const letters = items.reduce((sum, item) => sum + item.label.length + item.text.length + 6, 0);
  const seconds = Math.max(MIN_SECONDS, Math.round(letters * SECONDS_PER_LETTER));

  return (
    <div
      className={`ticker${still ? ' ticker--still' : ''}`}
      aria-hidden="true"
      // A tap holds the line still. It is not a stop for the Tab key, since assistive technology cannot see it.
      tabIndex={-1}
      onPointerEnter={() => setHeld(true)}
      onPointerLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
    >
      <span className="ticker__tag">News</span>
      <div className="ticker__window">
        {still ? (
          <Line items={[items[index % items.length]]} />
        ) : (
          <div
            // A new turn starts the line from the beginning.
            key={items.map(item => item.id).join()}
            className="ticker__track"
            style={{ animationDuration: `${seconds}s`, animationPlayState: held ? 'paused' : 'running' } as CSSProperties}
          >
            <Line items={items} />
            <Line items={items} />
          </div>
        )}
      </div>
    </div>
  );
};
