import type { GameState } from '../types/game';
import { getReputationAssessment, getReputationModifiers } from '../game/reputation';
import type { ReputationProfile } from '../game/reputation';
import { Icon } from '../ui/Icon';
import './ReputationPanel.css';

/** Traits read as "more is better" except militarism, so that one is judged the other way round. */
const TRAITS: { key: 'reliability' | 'diplomacy' | 'environmentalism' | 'humanRights' | 'economicFairness' | 'militarism'; name: string; ends: [string, string] }[] = [
  { key: 'reliability', name: 'Reliability', ends: ['Breaks its word', 'Keeps its word'] },
  { key: 'diplomacy', name: 'Diplomacy', ends: ['Isolated', 'Sought after'] },
  { key: 'economicFairness', name: 'Fair trade', ends: ['Exploits partners', 'Trusted partner'] },
  { key: 'environmentalism', name: 'Environment', ends: ['Polluter', 'Protector'] },
  { key: 'humanRights', name: 'Human rights', ends: ['Condemned', 'Respected'] },
  { key: 'militarism', name: 'Militarism', ends: ['Peaceful', 'Warlike'] },
];

const quality = (value: number): string => (value >= 65 ? 'good' : value >= 40 ? 'fair' : 'poor');
const signed = (value: number, unit = ''): string => `${value > 0 ? '+' : ''}${value}${unit}`;

export const ReputationPanel: React.FC<{ gameState: GameState }> = ({ gameState }) => {
  const reputation = gameState.playerReputation;
  if (!reputation) return <p className="rep">The world has no opinion of you yet.</p>;

  const profile: ReputationProfile = { ...reputation, decisionsHistory: [] };
  const assessment = getReputationAssessment(profile);
  const effects = getReputationModifiers(profile);
  const overall = quality(reputation.overallReputation);

  const record: [string, number][] = [
    ['Treaties honoured', reputation.treatiesHonored],
    ['Treaties broken', reputation.treatiesBroken],
    ['Peace treaties', reputation.peaceTreatiesSigned],
    ['Wars started', reputation.warsDeclared],
    ['Zones conquered', reputation.zonesConquered],
    ['Zones liberated', reputation.zonesLiberated],
  ];

  return (
    <div className="rep">
      <header className="rep__head">
        <div className={`rep__score is-${overall}`}>
          <strong>{reputation.overallReputation}</strong>
          <span>of 100</span>
        </div>
        <div>
          <h2>{assessment.title}</h2>
          <p>{assessment.description}</p>
        </div>
      </header>

      <ul className="rep__traits">
        {TRAITS.map(({ key, name, ends }) => {
          const value = Math.round(reputation[key]);
          return (
            <li key={key}>
              <div className="rep__trait-top"><strong>{name}</strong><b>{value}</b></div>
              <div className={`rep__bar is-${quality(key === 'militarism' ? 100 - value : value)}`}>
                <i style={{ transform: `scaleX(${value / 100})` }} />
              </div>
              <div className="rep__ends"><span>{ends[0]}</span><span>{ends[1]}</span></div>
            </li>
          );
        })}
      </ul>

      {(assessment.warnings.length > 0 || assessment.opportunities.length > 0) && (
        <ul className="rep__notes">
          {assessment.warnings.map(text => (
            <li key={text} className="is-poor"><Icon name="warning" size={16} />{text}</li>
          ))}
          {assessment.opportunities.map(text => (
            <li key={text} className="is-good"><Icon name="check" size={16} />{text}</li>
          ))}
        </ul>
      )}

      <div className="rep__columns">
        <section>
          <h3>What it does</h3>
          <dl>
            <div><dt>Treaty acceptance</dt><dd>{signed(effects.treatyAcceptanceBonus, '%')}</dd></div>
            <div><dt>Tension</dt><dd>{signed(-effects.tensionReduction)}</dd></div>
            <div><dt>Economy</dt><dd>{signed(effects.economicBonus, '%')}</dd></div>
            <div><dt>Alliance chance</dt><dd>{signed(effects.allianceChance, '%')}</dd></div>
          </dl>
        </section>
        <section>
          <h3>Your record</h3>
          <dl>
            {record.map(([label, count]) => (
              <div key={label}><dt>{label}</dt><dd>{count}</dd></div>
            ))}
          </dl>
        </section>
      </div>
    </div>
  );
};

export default ReputationPanel;
