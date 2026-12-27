import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import type { GameSession } from '../game/session';
import type { Resources } from '../types/game';
import { LEADER_NAMES, PixelPortrait } from '../components/PixelArt';
import { FACTIONS } from '../data/factions';
import { useStep } from '../features/goals/step';
import { CountUp, FloatingDelta } from '../features/juice';
import { incomeForecast } from '../game/forecast';
import { readinessNote } from '../game/military';
import { RULES } from '../game/rules';
import type { NextStep } from '../game/nextStep';
import { MAJOR_POWERS } from '../game/victory';
import { Icon } from '../ui/Icon';
import type { IconName } from '../ui/Icon';
import { FACTION_VISUALS } from '../ui/factionVisuals';
import { LEVEL_COUNT, actName, nuclearStatus, rivalsOf, spillOf, treasuryFull, treasuryWaste, victoryStatus } from './hud';
import { MatchRulesChip } from './MatchRules';
import { AudioControls } from './slots';
import { openPanel, useApp } from './store';
import type { PanelId } from './store';
import './TopBar.css';

interface StatSpec {
  key: keyof Resources;
  icon: IconName;
  label: string;
  unit?: string;
  /** What the number is good for. The bar says it when the icon is pressed. */
  purpose: string;
}

/** Icebreakers stay in the bar because each one adds to what a zone yields (iceBonus in zoneActions) and opens frozen water (ice.ts). */
const STATS: StatSpec[] = [
  { key: 'influencePoints', icon: 'influence', label: 'Influence', purpose: 'Pays for claims, treaties and pressure.' },
  { key: 'economicOutput', icon: 'economy', label: 'Economy', purpose: 'Pays for units, surveys and investment.' },
  { key: 'legitimacy', icon: 'legitimacy', label: 'Legitimacy', unit: '%', purpose: 'At zero your government falls.' },
  { key: 'militaryReadiness', icon: 'military', label: 'Readiness', unit: '%', purpose: '' },
  { key: 'icebreakerCapacity', icon: 'icebreaker', label: 'Icebreakers', purpose: 'Each adds 2% to what you extract, up to 20%, and opens frozen zones.' },
];

const ABOUT_MS = 8000;

const signed = (n: number): string => (n > 0 ? `+${n}` : String(n));

interface StatProps {
  spec: StatSpec;
  value: number;
  income: number;
  /** Instead of the usual purpose. */
  note?: string;
  /** At its limit: what comes in on top is lost. */
  full?: boolean;
  open: boolean;
  onOpen: () => void;
}

const Stat: React.FC<StatProps> = ({ spec, value, income, note, full = false, open, onOpen }) => {
  const { icon, label, unit = '', purpose } = spec;
  const shown = Math.round(value);
  const next = Math.round(income);
  const previous = useRef(shown);
  const [change, setChange] = useState({ amount: 0, nonce: 0 });

  useEffect(() => {
    const amount = shown - previous.current;
    previous.current = shown;
    if (amount) setChange(last => ({ amount, nonce: last.nonce + 1 }));
  }, [shown]);

  const forecast = next === 0
    ? 'No change expected next turn.'
    : `${signed(next)}${unit} next turn, if nobody interferes.`;
  const about = note ?? `${label}: ${shown}${unit}. ${purpose}`;

  return (
    <button
      type="button" className={`stat-chip${full ? ' is-full' : ''}${open ? ' is-open' : ''}`} title={`${about}\n${forecast}`} onClick={onOpen}
      aria-expanded={open} aria-label={label} aria-description={`${about} ${forecast}`}
    >
      <Icon name={icon} size={18} />
      <span className="stat-chip__label">{label}</span>
      <span className="stat-chip__numbers">
        <CountUp className="stat-chip__value" value={shown} unit={unit} silent />
        {/* A change stands where the forecast is, which steps aside for it. */}
        <span className="stat-chip__side">
          {full ? <small className="stat-chip__full">Full</small> : (
            <small className={next > 0 ? 'is-up' : next < 0 ? 'is-down' : ''}>
              {next === 0 ? '±0' : signed(next)}
            </small>
          )}
          <FloatingDelta value={change.amount} nonce={change.nonce} unit={unit} />
        </span>
      </span>
      {open && !full && <span className="stat-chip__about" role="status"><b>{about}</b> {forecast}</span>}
    </button>
  );
};

/** Keeps the last value while `hold` is on. */
const useHeld = <T,>(value: T, hold: boolean): T => {
  const held = useRef(value);
  if (!hold) held.current = value;
  return held.current;
};

const TOOLS: { panel: PanelId; icon: IconName; label: string }[] = [
  { panel: 'save', icon: 'save', label: 'Saved games' },
  { panel: 'settings', icon: 'settings', label: 'Settings' },
  { panel: 'help', icon: 'help', label: 'How to play' },
  { panel: 'leave', icon: 'leave', label: 'Leave match' },
];

/** Tension, nuclear alert and place at a glance, for screens without the World column. */
const WorldGlance: React.FC<{ session: GameSession; onOpen: () => void }> = ({ session, onOpen }) => {
  const { game } = session;
  const rivals = rivalsOf(game);
  const nuclear = nuclearStatus(game);
  const { goal, percent, place } = useMemo(() => victoryStatus(session), [session]);
  const spoken = [
    ...rivals.map(r => `${r.name}: ${r.level}`),
    `Nuclear readiness: ${nuclear.label}`,
    `${place} of ${MAJOR_POWERS.length} on points`,
    ...(percent === null ? [] : [`${goal.name} ${percent}%`]),
  ].join('. ');

  return (
    <button className="glance" onClick={onOpen} title={spoken} aria-label="World at a glance" aria-description={spoken}>
      {rivals.map(({ faction, step }) => (
        <span key={faction} className={`glance__rival level-${step}`}>
          <b style={{ color: FACTION_VISUALS[faction].color }}>{FACTION_VISUALS[faction].code}</b>
          <span className="glance__steps">
            {Array.from({ length: LEVEL_COUNT }, (_, i) => <i key={i} className={i <= step ? 'is-on' : ''} />)}
          </span>
        </span>
      ))}
      <span className={`glance__nuclear step-${nuclear.step}`} data-guide="tension"><Icon name="nuclear" size={20} /></span>
      <span className="glance__goal" data-guide="standing">
        <b>{place}</b>
        {percent === null
          ? <small>of {MAJOR_POWERS.length}</small>
          : <span className="glance__bar"><i style={{ transform: `scaleX(${percent / 100})` }} /></span>}
      </span>
    </button>
  );
};

/** What is lost, and the best thing to buy with it, in the same numbers as on End turn. The buttons beside it lead to the two that take most. */
const fullNote = (session: GameSession, step: NextStep | null): string => {
  const spill = spillOf(session, step);
  if (spill) return `Full. ${spill.text}.${spill.use ? ` Best use: ${spill.use}.` : ''}`;
  const waste = treasuryWaste(session.game);
  return waste > 0 ? `Full. ${waste} economy a turn runs down the drain.` : 'Full. Whatever comes in runs down the drain.';
};

interface TopBarProps {
  session: GameSession;
  /** Phones and tablets have no World column, so the bar carries its headline and the tools move to More. */
  small: boolean;
  onOpenWorld: () => void;
  /** Leads to what a full treasury could buy. */
  onOpenLandmarks: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({ session, small, onOpenWorld, onOpenLandmarks }) => {
  const { game } = session;
  const me = game.playerFaction;
  const { color, leader } = FACTION_VISUALS[me];
  // The numbers move when the film and the briefing are over, where the player can see them do it.
  const covered = useApp(app =>
    app.presenting !== null || app.moment?.kind === 'briefing' || app.queue[0]?.kind === 'briefing');
  const res = useHeld(game.factions[me].resources, covered);
  const income = useMemo(() => incomeForecast(session), [session]);
  const { step } = useStep(session);
  const full = treasuryFull(game, res.economicOutput);
  const nuclear = nuclearStatus(game);
  const season = game.season === 'summer' ? 'Summer' : 'Winter';
  const [asked, ask] = useState<keyof Resources | null>(null);
  const stats = useRef<HTMLDivElement>(null);
  // Any press beside it puts the explanation away, and so does time.
  useEffect(() => {
    if (!asked) return;
    const close = (event: Event): void => { if (!stats.current?.contains(event.target as Node)) ask(null); };
    const onKey = (event: KeyboardEvent): void => { if (event.key === 'Escape') ask(null); };
    const timer = window.setTimeout(() => ask(null), ABOUT_MS);
    document.addEventListener('pointerdown', close, true);
    document.addEventListener('keydown', onKey, true);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('pointerdown', close, true);
      document.removeEventListener('keydown', onKey, true);
    };
  }, [asked]);

  return (
    <header className={`topbar${small ? ' topbar--small' : ''}`}>
      <div className="topbar__me" style={{ borderColor: color }} title={FACTIONS[me].name}>
        {leader && <PixelPortrait leader={leader} size={small ? 32 : 38} />}
        <div className="topbar__names">
          <strong style={{ color }}>{FACTIONS[me].shortName}</strong>
          {leader && <span>{LEADER_NAMES[leader]}</span>}
        </div>
      </div>

      <div className="topbar__date">
        <strong>{season} {game.year}</strong>
        <span className="topbar__turn">
          <span aria-hidden="true">{!small && `${actName(game.turn)}, `}{small ? 'Turn' : 'turn'} {game.turn} of {RULES.maxTurns}</span>
          <span className="topbar__sr">Turn {game.turn} of {RULES.maxTurns}, {actName(game.turn)}</span>
        </span>
        <div className="topbar__track" aria-hidden="true">
          <i style={{ transform: `scaleX(${Math.min(1, game.turn / RULES.maxTurns)})` }} />
        </div>
      </div>

      {!small && <MatchRulesChip game={game} />}

      <div className="topbar__stats" data-guide="resources" ref={stats}>
        {STATS.map(spec => {
          const brim = full && spec.key === 'economicOutput';
          const open = asked === spec.key;
          return (
            <Fragment key={spec.key}>
              <Stat
                spec={spec} value={res[spec.key]} income={income[spec.key] ?? 0} full={brim}
                note={spec.key === 'militaryReadiness' ? readinessNote(game, me) : brim ? fullNote(session, step) : undefined}
                open={open} onOpen={() => ask(open ? null : spec.key)}
              />
              {/* Beside the chip and not in it, because it has a button of its own. */}
              {brim && open && (
                <span className="stat-chip__about stat-full" role="status">
                  <b>{fullNote(session, step)}</b>
                  <button type="button" onClick={() => { ask(null); onOpenLandmarks(); }}>Landmarks<Icon name="chevronRight" size={16} /></button>
                  <button type="button" onClick={() => { ask(null); openPanel('space'); }}>Space<Icon name="chevronRight" size={16} /></button>
                </span>
              )}
            </Fragment>
          );
        })}
      </div>

      {small ? <WorldGlance session={session} onOpen={onOpenWorld} /> : (
        <>
          <div
            className={`topbar__nuclear step-${nuclear.step}`} data-guide="tension"
            title={`Nuclear readiness: ${nuclear.label}. ${nuclear.cause}`}
          >
            <Icon name="nuclear" size={24} />
            <div>
              <strong>{nuclear.label}</strong>
              <span>{nuclear.cause}</span>
            </div>
          </div>
          <div className="topbar__tools">
            <AudioControls />
            {TOOLS.map(tool => (
              <button
                key={tool.panel}
                className="ui-icon-btn"
                onClick={() => openPanel(tool.panel)}
                aria-label={tool.label}
                title={tool.label}
              >
                <Icon name={tool.icon} size={20} />
              </button>
            ))}
          </div>
        </>
      )}
    </header>
  );
};
