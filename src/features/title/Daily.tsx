import { useEffect, useRef, useState } from 'react';
import { LEADER_NAMES, PixelPortrait } from '../../components/PixelArt';
import { FACTIONS } from '../../data/factions';
import { DIFFICULTIES } from '../../game/difficulty';
import { MODIFIERS } from '../../game/modifiers';
import { Icon } from '../../ui/Icon';
import { FACTION_VISUALS } from '../../ui/factionVisuals';
import { dailyMatch, dailySpec, utcDate } from '../career/daily';
import { dailyNews } from '../career/headlines';
import { ENDING_NAMES, dayName, ordinal, powerName } from '../career/names';
import { readProfile } from '../career/profile';
import type { DailyResult } from '../career/profile';
import { LevelPoints } from './LevelPoints';
import { PixelStage } from './PixelStage';
import { moveByArrow } from './arrowKeys';
import type { NewMatch } from './types';
import { makeVignette } from './vignettes';
import './Daily.css';

interface DailyProps {
  onStart(match: NewMatch): void;
  onBack(): void;
}

const HISTORY_SHOWN = 14;
const grain = (): number => 2;

const outcomeLine = (r: DailyResult): string =>
  `${r.result === 'victory' ? 'Victory' : 'Defeat'} by ${ENDING_NAMES[r.type]} on turn ${r.turn}`;

/** Today's operation, today's result and the player's own history. */
export const Daily: React.FC<DailyProps> = ({ onStart, onBack }) => {
  // The date is fixed when the page opens: what is shown is what starts.
  const [spec] = useState(() => dailySpec(utcDate()));
  const [make] = useState(() => (w: number, h: number) => makeVignette(spec.faction, w, h));
  const [{ dailies }] = useState(readProfile);
  const start = useRef<HTMLButtonElement>(null);

  useEffect(() => start.current?.focus({ preventScroll: true }), []);

  const { headline, briefing } = dailyNews(spec);
  const { color, leader } = FACTION_VISUALS[spec.faction];
  const level = DIFFICULTIES.find(d => d.id === spec.difficulty);
  const today = dailies[spec.date];
  // Played on an older version, a date may have had another headline. The day has not noticed.
  const history = Object.values(dailies)
    .filter(d => d.date !== spec.date)
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, HISTORY_SHOWN);

  return (
    <div
      className="daily"
      style={{ '--power': color } as React.CSSProperties}
      onKeyDown={event => {
        if (event.key === 'Escape') onBack();
        else moveByArrow(event);
      }}
    >
      <header className="daily-head">
        <button type="button" className="title-back" onClick={onBack}><Icon name="chevronLeft" size={20} />Back</button>
        <h2>Daily operation</h2>
        <p>{dayName(spec.date)} (UTC)</p>
      </header>

      <div className="daily-body">
        <article className="daily-orders" aria-label="Today's operation">
          <div className="daily-art">
            <PixelStage className="daily-scene" make={make} stillAt={5} grain={grain} fps={14} />
            <span className="daily-stamp" aria-hidden="true">Orders</span>
          </div>
          <div className="daily-news">
            <h3>{headline}</h3>
            <p>{briefing}</p>
          </div>
          <div className="daily-who">
            {leader && <span className="daily-face"><PixelPortrait leader={leader} size={72} /></span>}
            <div>
              <h4>{FACTIONS[spec.faction].name}</h4>
              {leader && <p>{LEADER_NAMES[leader]}</p>}
            </div>
          </div>
          <div className="daily-rules">
            <div className="daily-level">
              <p><strong>{level?.name}.</strong></p>
              {level && <LevelPoints points={level.points} />}
            </div>
            {spec.modifiers.length > 0 ? (
              <ul aria-label="Modifiers">
                {MODIFIERS.filter(m => spec.modifiers.includes(m.id)).map(m => (
                  <li key={m.id}><Icon name="dice" size={16} /><span><strong>{m.name}.</strong> {m.text}</span></li>
                ))}
              </ul>
            ) : <p>No modifiers today.</p>}
            <p className="daily-same">Everyone who plays this date on this version of the game gets the same match.</p>
          </div>
          <button ref={start} type="button" className="daily-start" onClick={() => onStart(dailyMatch(spec))}>
            <span>{today ? 'Play again for practice' : 'Start the operation'}</span><Icon name="chevronRight" size={22} />
          </button>
        </article>

        <section className="daily-scores" aria-labelledby="daily-scores-title">
          <h3 id="daily-scores-title">Your result for this date</h3>
          {today ? (
            <div className={`daily-today is-${today.result}`}>
              <p className="daily-points">{today.points}<small> points</small></p>
              <p>{outcomeLine(today)}. {ordinal(today.place)} of the four powers.</p>
              <p className="daily-quiet">Further attempts are practice and do not change it.</p>
            </div>
          ) : <p className="daily-quiet">None yet. The first attempt you finish is the result of the day.</p>}

          <h3>Earlier operations</h3>
          {history.length > 0 ? (
            <ul className="daily-history">
              {history.map(d => (
                <li key={d.date}>
                  <i style={{ background: FACTION_VISUALS[d.faction].color }} aria-hidden="true" />
                  <span>
                    <strong>{dayName(d.date)}, {powerName(d.faction)}</strong>
                    <em>{dailyNews(dailySpec(d.date)).headline}</em>
                    <small>{outcomeLine(d)}</small>
                  </span>
                  <b>{d.points}<small> pts, {ordinal(d.place)}</small></b>
                </li>
              ))}
            </ul>
          ) : <p className="daily-quiet">Finished operations are listed here.</p>}
          <p className="daily-quiet">Scores are kept on this device. They are not checked or ranked.</p>
        </section>
      </div>
    </div>
  );
};
