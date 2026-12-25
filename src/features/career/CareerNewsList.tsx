import { scenarioInfo } from '../../data/scenarios';
import { Icon } from '../../ui/Icon';
import type { IconName } from '../../ui/Icon';
import { ENDING_NAMES, dayName, ordinal, powerName } from './names';
import { Stars } from '../scenario/Stars';
import { STAR_REMARKS } from '../scenario/remarks';
import type { CareerNews, ScenarioResult } from './profile';
import './CareerNewsList.css';

interface Line {
  key: string;
  icon: IconName;
  title: string;
  text: string;
  tone: 'gold' | 'ice' | 'plain';
}

const linesOf = ({ achievements, unlocked, ladder, daily, best }: CareerNews): Line[] => {
  const lines: Line[] = [];
  if (daily) {
    const { date, result, type, points, place, faction } = daily.result;
    const summary = `${powerName(faction)}: ${result === 'victory' ? 'won' : 'lost'} by ${ENDING_NAMES[type]}, `
      + `${points} points, ${ordinal(place)} place.`;
    lines.push({
      key: 'daily',
      icon: 'season',
      tone: daily.counted ? 'ice' : 'plain',
      title: daily.counted ? `Daily operation of ${dayName(date)} recorded` : 'Practice run',
      text: daily.counted ? summary : `The result of the day stays. ${summary}`,
    });
  }
  if (best) lines.push({ key: 'best', icon: 'trophy', tone: 'gold', title: 'New best score', text: 'Your best with this power so far.' });
  if (ladder) lines.push({ key: 'ladder', icon: 'chevronUp', tone: 'gold', title: 'Challenge ladder', text: ladder });
  achievements.forEach(a => lines.push({ key: a.id, icon: 'crown', tone: 'gold', title: `Achievement: ${a.name}`, text: a.text }));
  unlocked.forEach(what => lines.push({ key: what, icon: 'check', tone: 'ice', title: 'Unlocked', text: what }));
  return lines;
};

const ScenarioStars: React.FC<{ result: ScenarioResult }> = ({ result }) => {
  const info = scenarioInfo(result.id);
  if (!info) return null;
  return (
    <section className="career-stars" aria-label={`Scenario ${info.name}`}>
      <Stars count={result.stars} size={46} landing />
      <h3>{info.name}: {result.stars} of 3{result.best && <em>Your best so far</em>}</h3>
      <p>{STAR_REMARKS[info.id]?.[result.stars]}</p>
      <ul>
        {info.orders.map((order, i) => (
          <li key={order} className={result.done[i] ? 'is-done' : undefined}>
            <Icon name={result.done[i] ? 'check' : 'close'} size={16} />
            <span>{order}<span className="career-stars__sr">{result.done[i] ? ': done' : ': not done'}</span></span>
          </li>
        ))}
      </ul>
    </section>
  );
};

/** The lines on the end screen about what this match added. */
export const CareerNewsList: React.FC<{ news: CareerNews }> = ({ news }) => {
  const lines = linesOf(news);
  const stars = news.scenario && <ScenarioStars result={news.scenario} />;
  if (lines.length === 0) return stars ?? <p className="career-news__none">This match is in your career.</p>;
  return (
    <>
    {stars}
    <ul className="career-news" aria-label="Added to your career">
      {lines.map((line, i) => (
        <li key={line.key} className={`career-news__item is-${line.tone}`} style={{ '--n': i } as React.CSSProperties}>
          <Icon name={line.icon} size={22} />
          <span>
            <strong>{line.title}</strong>
            <small>{line.text}</small>
          </span>
        </li>
      ))}
    </ul>
    </>
  );
};
