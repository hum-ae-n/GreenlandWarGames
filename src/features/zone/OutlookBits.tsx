import type { CSSProperties } from 'react';
import type { BattleReason } from '../../game/military';
import type { FactionId, GameState } from '../../types/game';
import { factionColor } from '../../ui/factionVisuals';
import type { OrderOutlook, RelationShift } from './outlook';
import './OutlookBits.css';

/** How orders are previewed: the same pieces in the zone bar, the policy panel and the operation planner. */

const paint = (faction: FactionId): CSSProperties => ({ '--look-faction': factionColor(faction) }) as CSSProperties;

export const RelationChips: React.FC<{ game: GameState; relations: RelationShift[] }> = ({ game, relations }) => {
  const groups = [
    { label: 'Objects', list: relations.filter(r => r.worse) },
    { label: 'Welcomes', list: relations.filter(r => !r.worse) },
  ].filter(group => group.list.length > 0);
  return (
    <>
      {groups.map(({ label, list }) => (
        <span key={label} className="look-relations">
          <span className="look-label">{label}</span>
          {list.map(r => (
            <span key={r.faction} className="look-power" style={paint(r.faction)}>
              {game.factions[r.faction].shortName}{' '}
              {[r.amount === null ? '' : `${r.amount > 0 ? '+' : ''}${r.amount}`, r.level ? `to ${r.level}` : ''].filter(Boolean).join(', ')}
              {r.amount !== null && !r.level && <span className="look-sr"> tension</span>}
            </span>
          ))}
        </span>
      ))}
    </>
  );
};

/** Expected change, chance and objections of one zone action or policy. */
export const OutlookRow: React.FC<{ game: GameState; outlook: OrderOutlook }> = ({ game, outlook }) => {
  const { chips, chance, relations } = outlook;
  if (chips.length === 0 && !chance && relations.length === 0) return null;
  return (
    <span className="look-row">
      {chance && (
        <span className={`look-chance${chance.risk ? ' look-risk' : ''}`}>
          <b>{chance.percent}%</b> {chance.risk ? 'risk of exposure' : 'chance'}
          <i aria-hidden="true"><i style={{ width: `${chance.percent}%` }} /></i>
        </span>
      )}
      {chips.map(chip => (
        <span key={chip.text} className={`look-chip ${chip.good ? 'look-good' : 'look-bad'}`}>{chip.text}</span>
      ))}
      <RelationChips game={game} relations={relations} />
    </span>
  );
};

export type OddsTone = 'good' | 'warn' | 'bad';

export const oddsWord = (odds: number): { word: string; tone: OddsTone } =>
  odds >= 80 ? { word: 'Strong', tone: 'good' }
    : odds >= 60 ? { word: 'Favourable', tone: 'good' }
      : odds >= 45 ? { word: 'Even', tone: 'warn' }
        : odds >= 25 ? { word: 'Risky', tone: 'bad' }
          : { word: 'Desperate', tone: 'bad' };

/** "47%" or "30 to 60%". */
export const percentText = ([low, high]: [number, number]): string => (low === high ? `${low}%` : `${low} to ${high}%`);

/** The chance as a large number and a bar. A range shows its sure part solid and the rest striped. */
export const OddsMeter: React.FC<{ odds: number; range?: [number, number] }> = ({ odds, range }) => {
  const [low, high] = range ?? [odds, odds];
  const { word, tone } = oddsWord(odds);
  return (
    <div className={`look-odds look-${tone}`} role="img" aria-label={`Chance to win: ${percentText([low, high])}. ${word}.`}>
      <strong>{percentText([low, high])}</strong>
      <span>{range ? 'to win' : `to win. ${word}`}</span>
      <div className="look-bar">
        <i style={{ width: `${low}%` }} />
        {high > low && <i className="look-maybe" style={{ left: `${low}%`, width: `${high - low}%` }} />}
        <b />
      </div>
    </div>
  );
};

/** Up to three things that decide the battle, each with its sign. */
export const ReasonList: React.FC<{ reasons: BattleReason[] }> = ({ reasons }) => (
  <ul className="look-reasons">
    {reasons.map(({ label, change, helps }) => (
      <li key={label} className={helps ? 'look-good' : 'look-bad'}>
        <b>{change === null ? (helps ? '+' : '\u2212') : `${change > 0 ? '+' : ''}${change}`}</b>
        <span>{label}</span>
      </li>
    ))}
  </ul>
);

/** Share of its strength a side can expect to lose. */
export const LossBar: React.FC<{ faction: FactionId; label: string; loss: [number, number]; note?: string }> = (
  { faction, label, loss: [low, high], note },
) => (
  <div className="look-loss" style={paint(faction)}>
    <span>{label}</span>
    <b>{note ?? (low === high ? `${low}%` : `${low}-${high}%`)}</b>
    <div className="look-bar">
      <i style={{ width: `${low}%` }} />
      {high > low && <i className="look-maybe" style={{ left: `${low}%`, width: `${high - low}%` }} />}
    </div>
  </div>
);
