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
import { LevelPoints, More } from './LevelPoints';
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
  const [open, setOpen] = useState(false);
  const [past, setPast] = useState(false);
  const start = useRef<HTMLButtonElement>(null);

  useEffect(() => start.current?.focus({ preventScroll: true }), []);

  const { headline, briefing } = dailyNews(spec);
  const { color, leader } = FACTION_VISUALS[spec.faction];
  const level = DIFFICULTIES.find(d => d.id === spec.difficulty);
  const modifiers = MODIFIERS.filter(m => spec.modifiers.includes(m.id));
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
        <p title="The day changes at midnight UTC">{dayName(spec.date)}</p>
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
              <h4>{FACTIONS[spec.faction].shortName}</h4>
              {leader && <p>{LEADER_NAMES[leader]}</p>}
            </div>
          </div>
          <div className="daily-rules">
            <p className="daily-chips">
              <span><Icon name="shield" size={16} />{level?.name}</span>
              {modifiers.map(m => <span key={m.id}><Icon name="dice" size={16} />{m.name}</span>)}
              <More open={open} onToggle={() => setOpen(!open)} about="today's rules" controls="daily-more" />
            </p>
            {open && (
              <div id="daily-more" className="daily-more">
                {level && <LevelPoints points={level.points} />}
                {modifiers.length > 0 ? (
                  <ul aria-label="Modifiers">
                    {modifiers.map(m => <li key={m.id}><Icon name="dice" size={16} /><span><strong>{m.name}.</strong> {m.text}</span></li>)}
                  </ul>
                ) : <p>No modifiers today.</p>}
                <p className="daily-same">
                  Everyone who plays this date on this version of the game gets the same match. The first attempt you finish is the
                  result of the day; the rest are practice. Scores stay on this device, unchecked and unranked.
                </p>
              </div>
            )}
          </div>
          <button ref={start} type="button" className="daily-start" aria-label={today ? 'Practise this operation' : 'Start the operation'} onClick={() => onStart(dailyMatch(spec))}>
            <span>{today ? 'Practise' : 'Start'}</span><Icon name="chevronRight" size={22} />
          </button>
        </article>

        <section className="daily-scores" aria-labelledby="daily-scores-title">
          <h3 id="daily-scores-title">Your result today</h3>
          {today ? (
            <div className={`daily-today is-${today.result}`}>
              <p className="daily-points">{today.points}<small> points</small></p>
              <p>{outcomeLine(today)}, {ordinal(today.place)} of four.</p>
            </div>
          ) : <p className="daily-quiet">None. The first try counts.</p>}

          {history.length > 0 && (
            <>
              <h3 className="daily-past">Earlier<More open={past} onToggle={() => setPast(!past)} about="earlier operations" controls="daily-history" /></h3>
              <ul className="daily-history" id="daily-history">
                {history.slice(0, past ? HISTORY_SHOWN : 3).map(d => (
                  <li key={d.date}>
                    <i style={{ background: FACTION_VISUALS[d.faction].color }} aria-hidden="true" />
                    <span>
                      <strong>{dailyNews(dailySpec(d.date)).headline}</strong>
                      {past && <small>{dayName(d.date)}, {powerName(d.faction)}. {outcomeLine(d)}.</small>}
                    </span>
                    <b>{d.points}<small> pts, {ordinal(d.place)}</small></b>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      </div>
    </div>
  );
};
