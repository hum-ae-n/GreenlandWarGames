import { useState } from 'react';
import { previewCommand } from '../game/commands';
import type { PanelProps } from '../game/session';
import { TECH_TREE, getAvailableTechs, getResearchSummary, hasTech, turnsLeft, turnsToResearch } from '../game/technology';
import type { TechCategory, TechState, TechTier, Technology } from '../game/technology';
import { Icon } from '../ui/Icon';
import type { IconName } from '../ui/Icon';
import './TechPanel.css';

const CATEGORIES: { id: TechCategory; name: string; icon: IconName }[] = [
  { id: 'military', name: 'Military', icon: 'military' },
  { id: 'economic', name: 'Economy', icon: 'economy' },
  { id: 'diplomatic', name: 'Diplomacy', icon: 'legitimacy' },
  { id: 'infrastructure', name: 'Infrastructure', icon: 'icebreaker' },
];
const TIERS: TechTier[] = [1, 2, 3];
const ALL_TECHS = Object.values(TECH_TREE);

const turns = (n: number): string => `${n} ${n === 1 ? 'turn' : 'turns'}`;

const nameOf = (id: string): string => {
  const words = id.replace(/_/g, ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
};

const effectLines = ({ effects: e }: Technology): string[] => {
  const lines: [number | undefined, string][] = [
    [e.militaryBonus, '% military strength'],
    [e.combatBonus, '% in combat'],
    [e.defenseBonus, '% in defence'],
    [e.stealthBonus, '% stealth'],
    [e.economicBonus, '% economy'],
    [e.resourceExtraction, '% from resources'],
    [e.supplyChainResilience, '% supply resilience'],
    [e.influenceBonus, '% influence'],
    [e.treatyBonus, '% treaty acceptance'],
    [e.legitimacyBonus, ' legitimacy each turn'],
    [e.icebreakerBonus, ' icebreaker capacity'],
  ];
  return [
    ...lines.filter(([value]) => value).map(([value, text]) => `+${value}${text}`),
    ...(e.tensionReduction ? [`${e.tensionReduction}% less tension from your actions`] : []),
    ...[e.unitUnlock, e.actionUnlock, e.buildingUnlock].filter((id): id is string => !!id).map(id => `Unlocks ${nameOf(id).toLowerCase()}`),
  ];
};

type Status = 'done' | 'current' | 'open' | 'locked';

const statusOf = (tech: Technology, state: TechState, open: Set<string>): Status =>
  hasTech(state, tech.id) ? 'done' : state.currentResearch === tech.id ? 'current' : open.has(tech.id) ? 'open' : 'locked';

export const TechPanel: React.FC<PanelProps> = ({ session, dispatch }) => {
  const { game, tech } = session;
  const summary = getResearchSummary(tech);
  const open = new Set(getAvailableTechs(tech).map(t => t.id));
  const [picked, setPicked] = useState<string>(() => tech.currentResearch ?? [...open][0] ?? ALL_TECHS[0].id);
  const [category, setCategory] = useState<TechCategory>(TECH_TREE[picked].category);

  const selected = TECH_TREE[picked];
  const status = statusOf(selected, tech, open);
  const preview = previewCommand(session, { type: 'start_research', techId: picked });

  const showCategory = (id: TechCategory): void => {
    setCategory(id);
    const inCategory = ALL_TECHS.filter(t => t.category === id);
    setPicked((inCategory.find(t => t.id === tech.currentResearch) ?? inCategory.find(t => open.has(t.id)) ?? inCategory[0]).id);
  };

  return (
    <div className="tech">
      <header className="tech__head">
        <h2>Technology</h2>
        <p>
          {summary.currentTech
            ? <>Working on <strong>{summary.currentTech.name}</strong>, {turns(summary.turnsRemaining)} left</>
            : 'Nothing in progress. Pick a project: it does not cost an action point.'}
          <span>{summary.totalResearched} of {summary.totalTechs} complete</span>
        </p>
      </header>

      <div className="tech__cats" role="tablist" aria-label="Fields">
        {CATEGORIES.map(({ id, name, icon }) => (
          <button key={id} role="tab" aria-selected={category === id} onClick={() => showCategory(id)}>
            <Icon name={icon} size={18} />
            {name}
          </button>
        ))}
      </div>

      <div className="tech__main">
        <div className="tech__tree">
          {TIERS.map(tier => (
            <section key={tier}>
              <h3>{tier === 3 ? 'Final tier' : `Tier ${tier}`}</h3>
              {ALL_TECHS.filter(t => t.category === category && t.tier === tier).map(t => {
                const s = statusOf(t, tech, open);
                return (
                  <button
                    key={t.id}
                    className={`tech__card is-${s}`}
                    aria-pressed={picked === t.id}
                    onClick={() => setPicked(t.id)}
                  >
                    <strong>{t.name}</strong>
                    <span>
                      {s === 'done' && <><Icon name="check" size={14} />Complete</>}
                      {s === 'current' && <><Icon name="tech" size={14} />{turns(summary.turnsRemaining)} left</>}
                      {s === 'open' && `${t.cost.influencePoints} influence, ${t.cost.economicOutput} economy`}
                      {s === 'locked' && <><Icon name="lock" size={14} />Locked</>}
                    </span>
                  </button>
                );
              })}
            </section>
          ))}
        </div>

        <aside className="tech__detail" key={picked}>
          <h3>{selected.name}</h3>
          <p>{selected.description}.</p>
          <p className="tech__flavor">{selected.flavor}</p>
          <ul className="tech__effects">
            {effectLines(selected).map(line => <li key={line}>{line}</li>)}
          </ul>
          {selected.prerequisites.length > 0 && (
            <p className="tech__needs">
              Builds on{' '}
              {selected.prerequisites.map((id, i) => (
                <span key={id}>
                  {i > 0 && ', '}
                  <b className={hasTech(tech, id) ? 'is-met' : ''}>{TECH_TREE[id]?.name ?? nameOf(id)}</b>
                </span>
              ))}
            </p>
          )}
          {status !== 'done' && (
            <p className="tech__cost">
              {selected.cost.influencePoints} influence, {selected.cost.economicOutput} economy, {turns(turnsToResearch(game, selected))}
            </p>
          )}
          {status === 'done' && <p className="tech__done"><Icon name="check" size={18} />Complete and in effect</p>}
          {status === 'current' && (
            <>
              <div className="tech__progress">
                <i style={{ transform: `scaleX(${1 - turnsLeft(tech) / turnsToResearch(game, selected)})` }} />
              </div>
              <div className="tech__action">
                <button className="ui-btn" onClick={() => dispatch({ type: 'cancel_research' })}>Cancel research</button>
              </div>
            </>
          )}
          {(status === 'open' || status === 'locked') && (
            <div className="tech__action">
              {!preview.ok && <p className="tech__reason">{preview.reason}</p>}
              <button
                className="ui-btn ui-btn--primary"
                disabled={!preview.ok}
                onClick={() => dispatch({ type: 'start_research', techId: picked })}
              >
                Start research
              </button>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
};

export default TechPanel;
