import './LevelPoints.css';

/** The rules of a level one by one. Spans, so that the list can stand inside the label of a radio button. */
export const LevelPoints: React.FC<{ points: readonly string[] }> = ({ points }) => (
  <span className="level-points" role="list">
    {points.map(point => <span key={point} role="listitem">{point}</span>)}
  </span>
);
