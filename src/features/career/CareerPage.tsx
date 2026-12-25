// The career page. Content only: the dialog frame and its close button belong to whoever shows it.
import { useState } from 'react';
import { SCENARIOS, scenarioLength } from '../../data/scenarios';
import { MODIFIERS } from '../../game/modifiers';
import { Icon } from '../../ui/Icon';
import { factionColor } from '../../ui/factionVisuals';
import { MAP_STYLES, mapStyleOpen } from '../map/styles';
import { Stars } from '../scenario/Stars';
import { careerAchievements, progressHint } from './achievements';
import { CareerData } from './CareerData';
import { EndingArt } from './EndingArt';
import type { CareerPanelProps } from './index';
import { LadderTab } from './LadderTab';
import { MatchesTab } from './MatchesTab';
import { ENDINGS, ENDING_NAMES, POWERS, WAYS_TO_WIN, dayName, ordinal, powerName } from './names';
import {
  FRAMES, frameOpen, howToOpen, modifierUnlocks, readProfile, writeProfile,
} from './profile';
import type { Profile } from './profile';
import { useRecap } from './useRecap';
import './CareerPage.css';

const TABS = ['Record', 'Achievements', 'Unlocks', 'Ladder', 'Matches'] as const;
type Tab = (typeof TABS)[number];

const RecordTab: React.FC<{ profile: Profile }> = ({ profile }) => {
  const dailies = Object.values(profile.dailies).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 7);
  return (
    <>
      <dl className="career-totals">
        {([
          ['Matches', profile.played],
          ['Wins', profile.won],
          ['Win share', profile.played ? `${Math.round((profile.won / profile.played) * 100)}%` : '0%'],
          ['Dailies', profile.counts.dailies ?? 0],
        ] as const).map(([label, value]) => (
          <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
        ))}
      </dl>

      <h3>By power</h3>
      <ul className="career-factions">
        {POWERS.map(id => {
          const byType = profile.wins[id] ?? {};
          const wins = Object.values(byType).reduce((sum, n) => sum + (n ?? 0), 0);
          const best = profile.best[id];
          return (
            <li key={id} style={{ '--power': factionColor(id) } as React.CSSProperties}>
              <p>
                <strong>{powerName(id)}</strong>
                <span>{wins} {wins === 1 ? 'win' : 'wins'}{best ? `, best ${best.points} points` : ''}</span>
              </p>
              <ul aria-label={`Ways ${powerName(id)} has won`}>
                {WAYS_TO_WIN.map(type => (
                  <li key={type} className={byType[type] ? 'on' : undefined}>
                    {ENDING_NAMES[type]}{byType[type] ? ` x${byType[type]}` : <span className="career-sr"> not yet</span>}
                  </li>
                ))}
              </ul>
            </li>
          );
        })}
      </ul>

      <h3>Scenarios</h3>
      <ul className="career-scenarios">
        {SCENARIOS.map(info => {
          const stars = profile.scenarios[info.id];
          return (
            <li key={info.id} style={{ '--power': factionColor(info.faction) } as React.CSSProperties}>
              <span>
                <strong>{info.name}</strong>
                <small>{powerName(info.faction)}, {scenarioLength(info)}{stars === undefined ? '. Not played yet' : ''}</small>
              </span>
              <Stars count={stars ?? 0} />
            </li>
          );
        })}
      </ul>

      <h3>Endings seen: {profile.endings.length} of {ENDINGS.length}</h3>
      <ul className="career-gallery">
        {ENDINGS.map(type => {
          const seen = profile.endings.includes(type);
          return (
            <li key={type} className={seen ? undefined : 'unseen'}>
              <EndingArt type={type} seen={seen} />
              <span>{seen ? ENDING_NAMES[type] : 'Not yet seen'}</span>
            </li>
          );
        })}
      </ul>

      {dailies.length > 0 && (
        <>
          <h3>Daily operations</h3>
          <ul className="career-dailies">
            {dailies.map(d => (
              <li key={d.date}>
                <span>{dayName(d.date)}</span>
                <span>{powerName(d.faction)}, {d.result === 'victory' ? 'won' : 'lost'}</span>
                <span>{d.points} points, {ordinal(d.place)}</span>
              </li>
            ))}
          </ul>
          <p className="career-note">Scores are kept on this device. They are not checked or ranked.</p>
        </>
      )}
    </>
  );
};

const AchievementsTab: React.FC<{ profile: Profile }> = ({ profile }) => {
  const all = careerAchievements();
  const earned = all.filter(a => a.id in profile.achievements);
  return (
    <>
      <p className="career-note">{earned.length} of {all.length} earned.</p>
      <ul className="career-achievements">
        {all.map(a => {
          const at = profile.achievements[a.id];
          const done = at !== undefined;
          const share = done ? 1 : Math.min(1, a.value(profile) / a.goal);
          return (
            <li key={a.id} className={done ? 'done' : undefined}>
              <Icon name={a.icon} size={24} />
              <span>
                <strong>{a.name}</strong>
                <span>{a.text}</span>
                <small>{done ? `Earned ${new Date(at).toLocaleDateString(undefined, { dateStyle: 'medium' })}` : progressHint(a, profile)}</small>
                <i className="career-bar" aria-hidden="true"><i style={{ width: `${share * 100}%` }} /></i>
              </span>
            </li>
          );
        })}
      </ul>
    </>
  );
};

const UnlocksTab: React.FC<{ profile: Profile; onFrame(frame: Profile['frame']): void }> = ({ profile, onFrame }) => {
  const chosen = frameOpen(profile, profile.frame) ? profile.frame : 'plain';
  return (
    <>
      <p className="career-note">Unlocks add choices and never give an advantage. Every power and difficulty is always open.</p>
      <h3>Frames for your share picture</h3>
      <div className="career-frames" role="group" aria-label="Share picture frame">
        {FRAMES.map(frame => {
          const open = frameOpen(profile, frame.id);
          return (
            <button
              key={frame.id}
              type="button"
              className={`career-frame career-frame--${frame.id}`}
              aria-pressed={frame.id === chosen}
              aria-disabled={!open}
              onClick={() => { if (open) onFrame(frame.id); }}
            >
              <i aria-hidden="true">{!open && <Icon name="lock" size={18} />}</i>
              <strong>{frame.name}</strong>
              <small>
                {open
                  ? frame.id === chosen ? 'In use' : 'Choose'
                  : `${frame.how} (${Math.min(frame.goal, frame.value(profile))} of ${frame.goal})`}
              </small>
            </button>
          );
        })}
      </div>

      <h3>Looks for the map</h3>
      <p className="career-note">Choose one under Settings. The ice looks different, and is just as cold.</p>
      <ul className="career-modifiers">
        {MAP_STYLES.map(style => {
          const open = mapStyleOpen(profile, style.id);
          return (
            <li key={style.id} className={open ? undefined : 'locked'}>
              <Icon name={open ? 'check' : 'lock'} size={18} />
              <span>
                <strong>{style.name}</strong>
                <small>{open ? 'Open' : `${style.how} (${Math.min(style.goal, style.value(profile))} of ${style.goal})`}</small>
              </span>
            </li>
          );
        })}
      </ul>

      {MODIFIERS.length > 0 && (
        <>
          <h3>Modifiers for a new game</h3>
          <ul className="career-modifiers">
            {modifierUnlocks().map(({ info, needs }) => {
              const open = profile.played >= needs;
              return (
                <li key={info.id} className={open ? undefined : 'locked'}>
                  <Icon name={open ? 'check' : 'lock'} size={18} />
                  <span>
                    <strong>{info.name}</strong>
                    <span>{info.text}</span>
                    {!open && <small>{howToOpen(needs)} ({profile.played} so far)</small>}
                  </span>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </>
  );
};

export const CareerPage: React.FC<CareerPanelProps> = ({ onClose, onStart }) => {
  const [profile, setProfile] = useState(readProfile);
  const [tab, setTab] = useState<Tab>('Record');
  const { recap, failed } = useRecap();

  const chooseFrame = (frame: Profile['frame']): void => {
    const next = { ...readProfile(), frame };
    writeProfile(next);
    setProfile(next);
  };

  const onTabKey = (event: React.KeyboardEvent<HTMLDivElement>): void => {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const next = TABS[(TABS.indexOf(tab) + step + TABS.length) % TABS.length];
    setTab(next);
    event.currentTarget.querySelector<HTMLButtonElement>(`#career-tab-${next}`)?.focus();
  };

  return (
    <div className="career">
      <h2>Career</h2>
      <div className="career-tabs" role="tablist" aria-label="Career" onKeyDown={onTabKey}>
        {TABS.map(name => (
          <button
            key={name}
            id={`career-tab-${name}`}
            type="button"
            role="tab"
            aria-selected={name === tab}
            aria-controls="career-view"
            tabIndex={name === tab ? 0 : -1}
            onClick={() => setTab(name)}
          >
            {name}
          </button>
        ))}
      </div>
      <div key={tab} className="career-view" id="career-view" role="tabpanel" aria-labelledby={`career-tab-${tab}`}>
        {tab === 'Record' && (
          <>
            <RecordTab profile={profile} />
            <CareerData profile={profile} recap={recap} onChange={setProfile} />
          </>
        )}
        {tab === 'Achievements' && <AchievementsTab profile={profile} />}
        {tab === 'Unlocks' && <UnlocksTab profile={profile} onFrame={chooseFrame} />}
        {tab === 'Ladder' && (
          <LadderTab profile={profile} onStart={onStart && (match => { onClose(); onStart(match); })} />
        )}
        {tab === 'Matches' && <MatchesTab profile={profile} recap={recap} failed={failed} />}
      </div>
    </div>
  );
};
