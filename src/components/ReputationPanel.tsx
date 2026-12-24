import type { GameState } from '../types/game';
import {
  BROKEN_WORD, diplomacyPrice, namePoints, reputationTitle, tensionPremium, tensionReasons,
} from '../game/reputation';
import type { Trait } from '../game/reputation';
import './ReputationPanel.css';

/** Higher is better, except for militarism, which is judged the other way round. */
const TRAITS: { key: Trait; name: string; ends: [string, string] }[] = [
  { key: 'reliability', name: 'Reliability', ends: ['Breaks its word', 'Keeps its word'] },
  { key: 'diplomacy', name: 'Diplomacy', ends: ['Isolated', 'Sought after'] },
  { key: 'economicFairness', name: 'Fair trade', ends: ['Exploits partners', 'Trusted partner'] },
  { key: 'environmentalism', name: 'Environment', ends: ['Polluter', 'Protector'] },
  { key: 'humanRights', name: 'Human rights', ends: ['Condemned', 'Respected'] },
  { key: 'militarism', name: 'Militarism', ends: ['Peaceful', 'Warlike'] },
];

const quality = (value: number): string => (value >= 65 ? 'good' : value >= 40 ? 'fair' : 'poor');
const signed = (value: number): string => `${value > 0 ? '+' : ''}${value}`;

interface Effect {
  name: string;
  value: string;
  /** Where it comes from. */
  why: string;
  tone: 'good' | 'poor' | 'none';
}

const tone = (gain: number): Effect['tone'] => (gain > 0 ? 'good' : gain < 0 ? 'poor' : 'none');

/** What the name changes, each number from the rule that uses it. */
const effectsOf = (game: GameState, rep: NonNullable<GameState['playerReputation']>): Effect[] => {
  const me = game.playerFaction;
  const unreliable = rep.reliability < BROKEN_WORD.unreliableBelow ? BROKEN_WORD.unreliable : 0;
  const treaty = namePoints(rep) - rep.treatiesBroken * BROKEN_WORD.treaty - unreliable;
  const deal = Math.round((rep.economicFairness - 50) * 0.3) - rep.treatiesBroken * BROKEN_WORD.deal;
  const price = diplomacyPrice(game, me);
  const own = tensionPremium(game, me, false);
  const military = tensionPremium(game, me, true);
  const why = tensionReasons(game, me, true).map(r => `${r.label} ${signed(r.percent)}%`).join('. ');
  const broken = rep.treatiesBroken > 0 ? `${rep.treatiesBroken} broken ${rep.treatiesBroken === 1 ? 'agreement counts' : 'agreements count'} against you` : '';
  return [
    { name: 'Odds of a treaty', value: `${signed(treaty)} points`, tone: tone(treaty),
      why: [broken, unreliable ? 'Your word counts for little' : '', broken || unreliable ? '' : 'From your overall name and diplomacy'].filter(Boolean).join('. ') },
    { name: 'Odds of a trade deal', value: `${signed(deal)} points`, tone: tone(deal), why: broken || 'From fair trade' },
    { name: 'Influence price of diplomatic orders', value: `${signed(price)}%`, tone: tone(-price), why: 'From diplomacy. 60 is the usual price' },
    { name: 'Tension from your policies', value: `${signed(own)}%`, tone: tone(-own), why: 'From militarism and technology. 50 is usual' },
    { name: 'Tension from your military orders', value: `${signed(military)}%`, tone: tone(-military), why: why || 'From militarism and technology' },
  ];
};

export const ReputationPanel: React.FC<{ gameState: GameState }> = ({ gameState }) => {
  const reputation = gameState.playerReputation;
  if (!reputation) return <p className="rep">The world has no opinion of you yet.</p>;

  const record: [string, number][] = [
    ['Treaties signed', reputation.peaceTreatiesSigned],
    ['Agreements broken', reputation.treatiesBroken],
    ['Strikes and invasions', reputation.warsDeclared],
    ['Zones conquered', reputation.zonesConquered],
  ];

  return (
    <div className="rep">
      <header className="rep__head">
        <div className={`rep__score is-${quality(reputation.overallReputation)}`}>
          <strong>{reputation.overallReputation}</strong>
          <span>of 100</span>
        </div>
        <div>
          <h2>{reputationTitle(reputation.overallReputation)}</h2>
          <p>Every order you give changes one or more of these. All six make up your overall name.</p>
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

      <div className="rep__columns">
        <section>
          <h3>What it changes now</h3>
          <dl>
            {effectsOf(gameState, reputation).map(({ name, value, why, tone: t }) => (
              <div key={name}><dt>{name}<small>{why}</small></dt><dd className={`is-${t}`}>{value}</dd></div>
            ))}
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
