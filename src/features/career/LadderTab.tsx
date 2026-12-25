import { useState } from 'react';
import { LADDER } from '../../game/modifiers';
import type { FactionId } from '../../types/game';
import { Icon } from '../../ui/Icon';
import { factionColor } from '../../ui/factionVisuals';
import type { NewMatch } from '../title/types';
import { POWERS, powerName } from './names';
import type { Profile } from './profile';

interface LadderTabProps {
  profile: Profile;
  onStart?(match: NewMatch): void;
}

export const LadderTab: React.FC<LadderTabProps> = ({ profile, onStart }) => {
  const [faction, setFaction] = useState<FactionId>('usa');
  const open = profile.ladder;
  const won = profile.counts.rank ?? 0;

  return (
    <>
      <p className="career-note">
        {open === 0
          ? 'Win a match on Commander to open rank 1.'
          : 'A match at a rank is on Commander with that rule and every rule below it. Losing never takes a rank away.'}
      </p>
      {onStart && open > 0 && (
        <div className="career-powers" role="group" aria-label="Power for a ladder match">
          {POWERS.map(id => (
            <button
              key={id}
              type="button"
              className="career-chip"
              aria-pressed={id === faction}
              style={{ '--power': factionColor(id) } as React.CSSProperties}
              onClick={() => setFaction(id)}
            >
              <i aria-hidden="true" />{powerName(id)}
            </button>
          ))}
        </div>
      )}
      {LADDER.length === 0 ? (
        <p className="career-note">The ladder has no ranks in this version.</p>
      ) : (
        <ol className="career-ladder">
          {[...LADDER].reverse().map(({ rank, name, text }) => {
            const state = rank <= won ? 'won' : rank <= open ? 'open' : 'locked';
            return (
              <li key={rank} className={`career-rank is-${state}`}>
                <span className="career-rank__number" aria-hidden="true">{rank}</span>
                <span className="career-rank__words">
                  <strong><span className="career-sr">Rank {rank}: </span>{name}</strong>
                  <span>{text}</span>
                  <small>
                    <Icon name={state === 'won' ? 'check' : state === 'open' ? 'chevronUp' : 'lock'} size={14} />
                    {state === 'won' ? 'Won' : state === 'open' ? 'Open' : rank === 1 ? 'Win on Commander to open' : `Win rank ${rank - 1} to open`}
                  </small>
                </span>
                {onStart && state !== 'locked' && (
                  <button
                    type="button"
                    className="career-btn career-btn--go"
                    aria-label={`Start rank ${rank}, ${name}, as ${powerName(faction)}`}
                    onClick={() => onStart({ faction, difficulty: 'commander', guided: false, ladderRank: rank })}
                  >
                    <Icon name="play" size={16} />Start
                  </button>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </>
  );
};
