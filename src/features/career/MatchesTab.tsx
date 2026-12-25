import { useState } from 'react';
import { scenarioInfo } from '../../data/scenarios';
import { Icon } from '../../ui/Icon';
import { factionColor } from '../../ui/factionVisuals';
import { ENDING_NAMES, LEVEL_NAMES, dayName, ordinal, powerName } from './names';
import { frameOpen } from './profile';
import type { Profile } from './profile';
import type { RecapModule } from './useRecap';

interface MatchesTabProps {
  profile: Profile;
  /** Null while it loads. */
  recap: RecapModule | null;
  failed: boolean;
}

type Shown = { id: string; what: 'replay' | 'share' } | null;

export const MatchesTab: React.FC<MatchesTabProps> = ({ profile, recap, failed }) => {
  const [shown, setShown] = useState<Shown>(null);
  if (profile.recent.length === 0) return <p className="career-note">Your last five finished matches will be kept here.</p>;

  const toggle = (id: string, what: 'replay' | 'share'): void =>
    setShown(now => (now?.id === id && now.what === what ? null : { id, what }));
  const frame = frameOpen(profile, profile.frame) ? profile.frame : 'plain';

  return (
    <ul className="career-matches">
      {profile.recent.map(record => {
        // Stored or imported data: replayed only when it passes the full check.
        const sound = recap?.isRecord(record) ?? false;
        const place = record.table.findIndex(row => row?.faction === record.faction);
        const points = record.table[place]?.points;
        const scenario = scenarioInfo(profile.news[record.id]?.scenario?.id);
        const open = shown?.id === record.id ? shown.what : null;
        return (
          <li key={record.id} className="career-match" style={{ '--power': factionColor(record.faction) } as React.CSSProperties}>
            <div className="career-match__head">
              <strong>
                {powerName(record.faction)}: {record.outcome.result === 'victory' ? 'victory' : 'defeat'}
              </strong>
              <span>{ENDING_NAMES[record.outcome.type]}, turn {record.outcome.turn}</span>
              <small>
                {LEVEL_NAMES[record.difficulty]}
                {record.ladderRank ? `, rank ${record.ladderRank}` : ''}
                {scenario ? `, scenario ${scenario.name}` : ''}
                {record.daily ? `, daily of ${dayName(record.daily)}` : ''}
                {typeof points === 'number' ? `. ${Math.round(points)} points, ${ordinal(place + 1)}` : ''}
              </small>
            </div>
            {sound ? (
              <div className="career-row">
                <button type="button" className="career-btn" aria-expanded={open === 'replay'} onClick={() => toggle(record.id, 'replay')}>
                  <Icon name="play" size={16} />{open === 'replay' ? 'Close replay' : 'Watch replay'}
                </button>
                <button type="button" className="career-btn" aria-expanded={open === 'share'} onClick={() => toggle(record.id, 'share')}>
                  <Icon name="news" size={16} />{open === 'share' ? 'Close picture' : 'Share picture'}
                </button>
              </div>
            ) : (
              <p className="career-note" role="status">
                {recap ? 'This match cannot be replayed.' : failed ? 'The replay could not be loaded.' : 'Loading…'}
              </p>
            )}
            {sound && recap && open === 'replay' && <recap.Replay record={record} />}
            {sound && recap && open === 'share' && <recap.ShareCard record={record} frame={frame} />}
          </li>
        );
      })}
    </ul>
  );
};
