import { useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import type { FactionId, GameState, MilitaryUnitState, TensionLevel } from '../types/game';
import {
  OPERATION_SPECS, UNIT_SPECS, UNIT_TYPES, garrisonOf, unitSpec,
} from '../game/military';
import type { OperationType, UnitType } from '../game/military';
import {
  blockadeAt, checkBuild, checkMove, checkOperation, eligibleUnits, hasTreaty, legalTargetZones, moveTargets,
  optionsFor, targetsIn, unitProblem, unitsAt, unitsOf,
} from '../game/operations';
import type { OperationPreview } from '../game/operations';
import { apOf, isBlocked } from '../game/rules';
import type { ActionCost } from '../game/rules';
import type { GameCommand, PanelProps } from '../game/session';
import { getTensionBetween } from '../game/state';
import { spriteUrl } from '../features/map/sprites';
import { factionColor } from '../ui/factionVisuals';
import './MilitaryPanel.css';

export type MilitaryPanelProps = PanelProps & {
  selectedZone: string | null;
  planTarget: string | null;
  onPlanTargetChange(zoneId: string | null): void;
  onValidTargets(zoneIds: string[]): void;
};

type Tab = 'plan' | 'forces' | 'build';

const TABS: { id: Tab; label: string }[] = [
  { id: 'plan', label: 'Operations' },
  { id: 'forces', label: 'Forces' },
  { id: 'build', label: 'Build' },
];

// ---------------------------------------------------------------- small pieces

const pictures = new Map<string, string>();

/** A unit's pixel sprite, the same one the map uses, in its owner's colour. */
export const UnitGlyph = ({ type, owner, size = 34 }: { type: UnitType; owner: FactionId; size?: number }) => {
  const key = `${type}|${owner}`;
  let url = pictures.get(key);
  if (!url) {
    url = spriteUrl(type, factionColor(owner));
    pictures.set(key, url);
  }
  return <img className="mil-glyph" src={url} alt="" width={size} draggable={false} />;
};

const paint = (faction: FactionId | null | undefined): CSSProperties =>
  ({ '--mil-faction': factionColor(faction) }) as CSSProperties;

const strengthTone = (strength: number): string => (strength >= 60 ? 'good' : strength >= 30 ? 'warn' : 'bad');

const unitState = (unit: MilitaryUnitState): string => {
  if (unit.status === 'damaged') return unit.acted ? 'Damaged, acted' : 'Damaged';
  if (unit.acted) return unit.entrenched ? 'Dug in' : 'Acted';
  return unit.entrenched ? 'Ready, dug in' : 'Ready';
};

const UnitRow = ({ unit, checked, note, onToggle }: {
  unit: MilitaryUnitState; checked: boolean; note: string; onToggle: () => void;
}) => (
  <label className={`mil-unit${checked ? ' mil-unit-on' : ''}`} style={paint(unit.owner)}>
    <input type="checkbox" checked={checked} onChange={onToggle} />
    <UnitGlyph type={unit.type as UnitType} owner={unit.owner} />
    <span className="mil-unit-main">
      <span className="mil-unit-name">{unitSpec(unit).name}</span>
      <span className="mil-unit-note">{note}</span>
    </span>
    <span className={`mil-strength mil-${strengthTone(unit.strength)}`}>
      <b>{unit.strength}</b>
      <i><span style={{ width: `${unit.strength}%` }} /></i>
      <span className="mil-sr">strength</span>
    </span>
  </label>
);

const oddsWord = (odds: number): { word: string; tone: string } =>
  odds >= 80 ? { word: 'Strong', tone: 'good' }
    : odds >= 60 ? { word: 'Favourable', tone: 'good' }
      : odds >= 45 ? { word: 'Even', tone: 'warn' }
        : odds >= 25 ? { word: 'Risky', tone: 'bad' }
          : { word: 'Desperate', tone: 'bad' };

const ARC = 'M10 60a50 50 0 0 1 100 0';
const ARC_LENGTH = 157;

const OddsDial = ({ odds }: { odds: number }) => {
  const { word, tone } = oddsWord(odds);
  return (
    <div className={`mil-dial mil-${tone}`} role="img" aria-label={`${odds}% chance to win. ${word}.`}>
      <svg viewBox="0 0 120 66">
        <path className="mil-dial-track" d={ARC} />
        <path className="mil-dial-fill" d={ARC} strokeDasharray={ARC_LENGTH} strokeDashoffset={ARC_LENGTH * (1 - odds / 100)} />
      </svg>
      <strong>{odds}%</strong>
      <span>{word}</span>
    </div>
  );
};

const costText = (cost: ActionCost): string =>
  [
    `${cost.ap} action ${cost.ap === 1 ? 'point' : 'points'}`,
    cost.eo ? `${cost.eo} economy` : '',
    cost.ip ? `${cost.ip} influence` : '',
    cost.legitimacy ? `${cost.legitimacy} legitimacy` : '',
  ].filter(Boolean).join(', ');

const Empty = ({ children }: { children: ReactNode }) => <p className="mil-empty">{children}</p>;

// ---------------------------------------------------------------- operations

interface SectionProps {
  game: GameState;
  me: FactionId;
  send: (command: GameCommand) => boolean;
}

const LEVELS: TensionLevel[] = ['conflict', 'crisis', 'confrontation', 'competition', 'cooperation'];

const relationWord = (game: GameState, me: FactionId, other: FactionId): string =>
  hasTreaty(game, me, other) ? 'treaty partner' : getTensionBetween(game, me, other)?.tensionLevel ?? 'no relations';

/** Open enemies first, treaty partners last. */
const byHostility = (game: GameState, me: FactionId, zoneIds: string[]): string[] => {
  const rank = (zoneId: string): number => {
    const foe = targetsIn(game, me, zoneId)[0];
    const level = getTensionBetween(game, me, foe)?.tensionLevel ?? 'competition';
    return LEVELS.indexOf(level) + (hasTreaty(game, me, foe) ? 10 : 0) + (game.zones[zoneId].controller ? 0 : 0.5);
  };
  return [...zoneIds].sort((a, b) => rank(a) - rank(b));
};

/** What stands in a zone, in the words a planner needs. */
const ZoneBrief = ({ game, me, zoneId }: { game: GameState; me: FactionId; zoneId: string }) => {
  const zone = game.zones[zoneId];
  const owner = zone.controller;
  const units = unitsAt(game, zoneId);
  const blockade = blockadeAt(game, zoneId);
  const name = (f: FactionId): string => (f === me ? 'You' : game.factions[f].shortName);
  const groups = [...new Set(units.map(u => u.owner))].map(f => ({ f, units: units.filter(u => u.owner === f) }));
  return (
    <header className="mil-brief" style={paint(owner)}>
      <h3>{zone.name}</h3>
      <p>
        {owner ? `${owner === me ? 'Yours' : `Held by ${name(owner)}`}, garrison ${garrisonOf(zone)}` : 'Unclaimed'}
        {owner && owner !== me && hasTreaty(game, me, owner) ? ', treaty partner' : ''}
      </p>
      {groups.length > 0 && (
        <ul className="mil-present">
          {groups.map(({ f, units: present }) => (
            <li key={f} style={paint(f)}>
              <span>{name(f)}</span>
              {present.map(u => (
                <span key={u.id} title={`${unitSpec(u).name}, ${u.strength}% strength`}>
                  <UnitGlyph type={u.type as UnitType} owner={f} size={27} />
                  <span className="mil-sr">{unitSpec(u).name}, {u.strength}% strength</span>
                </span>
              ))}
            </li>
          ))}
        </ul>
      )}
      {isBlocked(game, zoneId) && <p className="mil-alert">Closed by weather for {game.blockedZones![zoneId]} more turns.</p>}
      {blockade && (
        <p className="mil-alert">
          {blockade.by === me ? 'Your blockade' : `Blockaded by ${name(blockade.by)}`}: costs {name(blockade.target).replace('You', 'you')}{' '}
          {blockade.drain} economy a turn, {blockade.turnsLeft} {blockade.turnsLeft === 1 ? 'turn' : 'turns'} left.
        </p>
      )}
    </header>
  );
};

/** One sentence of advice when nothing can be done here right now. */
const adviceFor = (game: GameState, me: FactionId, zoneId: string, reasons: OperationPreview[]): string => {
  const zone = game.zones[zoneId];
  if (isBlocked(game, zoneId)) return `Weather has closed ${zone.name}. Plan again when it clears.`;
  if (apOf(game, me) < 1) return 'You have no action points left. End the turn to act again.';
  if (!zone.controller && targetsIn(game, me, zoneId).length === 0) {
    return `Nobody holds ${zone.name}. Claim it from the zone's own actions, or send units there first.`;
  }
  if (unitsOf(game, me).every(u => u.acted)) return 'All your units have acted. They are ready again next turn.';
  if (reasons.every(r => r.reason === 'Choose at least one unit.')) {
    return `None of your ready units reaches ${zone.name}. Move some closer, or build new ones in a zone nearby.`;
  }
  return `Nothing is possible in ${zone.name} yet. Each operation shows what it is missing.`;
};

const Planner = ({ game, me, send, zoneId, targets, onPick }: SectionProps & {
  zoneId: string | null; targets: string[]; onPick: (zoneId: string | null) => void;
}) => {
  const [choice, setChoice] = useState<{ zoneId: string; operation?: OperationType; target?: FactionId } | null>(null);
  const [force, setForce] = useState<{ key: string; unitIds: string[] } | null>(null);

  const mine = choice && choice.zoneId === zoneId ? choice : null;
  const options = useMemo(
    () => (zoneId ? optionsFor(game, me, zoneId, mine?.target) : []),
    [game, me, zoneId, mine?.target],
  );

  if (!zoneId) {
    return (
      <div className="mil-section">
        <p className="mil-lead">Pick a target here or on the map.</p>
        {targets.length === 0
          ? <Empty>{unitsOf(game, me).length === 0
            ? 'You have no units. Build some first.'
            : 'No enemy is within reach of a ready unit. Move your forces closer or build new ones.'}</Empty>
          : (
            <ul className="mil-targets">
              {byHostility(game, me, targets).map(id => {
                const zone = game.zones[id];
                const foe = targetsIn(game, me, id)[0];
                return (
                  <li key={id}>
                    <button className="mil-target" style={paint(zone.controller ?? foe)} onClick={() => onPick(id)}>
                      <strong>{zone.name}</strong>
                      <span>
                        {zone.controller
                          ? `${game.factions[zone.controller].shortName}, ${relationWord(game, me, zone.controller)}`
                          : `Unclaimed, forces of ${game.factions[foe].shortName}`}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
      </div>
    );
  }

  const anyLegal = options.some(o => o.preview.ok);
  const active = options.find(o => o.order.operation === mine?.operation) ?? options[0];
  const { operation } = active.order;
  const key = `${zoneId}|${operation}|${mine?.target ?? ''}`;
  const unitIds = (force?.key === key ? force.unitIds : active.order.unitIds)
    .filter(id => game.militaryUnits.some(u => u.id === id && u.status !== 'destroyed'));
  const order = { ...active.order, unitIds };
  const preview = checkOperation(game, me, order);
  const eligible = eligibleUnits(game, me, operation, zoneId);
  const unavailable = unitsOf(game, me)
    .map(u => ({ unit: u, problem: unitProblem(game, operation, u, zoneId) }))
    .filter((entry): entry is { unit: MilitaryUnitState; problem: string } => entry.problem !== null);
  const foes = targetsIn(game, me, zoneId);
  const objectors = preview.tension.filter(t => t.amount > 0);
  const calmer = preview.tension.filter(t => t.amount < 0);

  const toggle = (id: string): void =>
    setForce({ key, unitIds: unitIds.includes(id) ? unitIds.filter(x => x !== id) : [...unitIds, id] });

  const launch = (): void => {
    if (send({ type: 'operation', ...order, target: preview.target ?? undefined })) {
      setForce(null);
      setChoice(null);
      onPick(null);
    }
  };

  return (
    <div className="mil-section">
      <button className="mil-back" onClick={() => onPick(null)}>Choose another target</button>
      <ZoneBrief game={game} me={me} zoneId={zoneId} />
      {!anyLegal && <p className="mil-advice">{adviceFor(game, me, zoneId, options.map(o => o.preview))}</p>}

      {foes.length > 1 && (
        <fieldset className="mil-foes">
          <legend>Against</legend>
          {foes.map(f => (
            <button
              key={f}
              style={paint(f)}
              aria-pressed={(preview.target ?? foes[0]) === f}
              onClick={() => setChoice({ zoneId, operation: mine?.operation, target: f })}
            >
              {game.factions[f].shortName}
            </button>
          ))}
        </fieldset>
      )}

      <div className="mil-ops" role="radiogroup" aria-label="Operation">
        {options.filter(o => o.preview.ok || o === active).map(({ order: o, preview: p }) => (
          <button
            key={o.operation}
            role="radio"
            aria-checked={o.operation === operation}
            className={`mil-op${p.ok ? '' : ' mil-op-off'}`}
            onClick={() => setChoice({ zoneId, operation: o.operation, target: mine?.target })}
          >
            <span>{OPERATION_SPECS[o.operation].name}</span>
            {p.ok && p.battle && <em className={`mil-${oddsWord(p.odds).tone}`}>{p.odds}%</em>}
          </button>
        ))}
      </div>
      <p className="mil-what">{OPERATION_SPECS[operation].description}</p>

      {preview.battle && unitIds.length > 0 && (
        <div className="mil-odds">
          <OddsDial odds={preview.odds} />
          <ul>{preview.factors.map(f => <li key={f}>{f}</li>)}</ul>
        </div>
      )}
      {!preview.battle && preview.factors.length > 0 && (
        <ul className="mil-facts">{preview.factors.map(f => <li key={f}>{f}</li>)}</ul>
      )}

      <dl className="mil-bill">
        <div><dt>Cost</dt><dd>{costText(preview.cost)}</dd></div>
        {objectors.length > 0 && (
          <div>
            <dt>Objects</dt>
            <dd>
              {objectors.map(t => (
                <span key={t.faction} className="mil-objector" style={paint(t.faction)}>
                  {game.factions[t.faction].shortName} +{t.amount} tension
                </span>
              ))}
            </dd>
          </div>
        )}
        {calmer.length > 0 && (
          <div>
            <dt>Welcomes</dt>
            <dd>
              {calmer.map(t => (
                <span key={t.faction} className="mil-objector" style={paint(t.faction)}>
                  {game.factions[t.faction].shortName} {t.amount} tension
                </span>
              ))}
            </dd>
          </div>
        )}
      </dl>
      {preview.warnings.map(w => <p key={w} className="mil-alert">{w}</p>)}

      {eligible.length > 0 && (
        <>
          <h4>Units taking part</h4>
          {eligible.map(u => (
            <UnitRow
              key={u.id} unit={u} checked={unitIds.includes(u.id)} onToggle={() => toggle(u.id)}
              note={u.location === zoneId ? 'On the spot' : `From ${game.zones[u.location].name}`}
            />
          ))}
        </>
      )}
      {unavailable.length > 0 && (
        <details className="mil-more">
          <summary>{unavailable.length} {unavailable.length === 1 ? 'unit' : 'units'} not available</summary>
          <ul>{unavailable.map(({ unit, problem }) => <li key={unit.id}>{problem}</li>)}</ul>
        </details>
      )}

      {options.some(o => !o.preview.ok && o !== active) && (
        <details className="mil-more" open={!anyLegal || undefined}>
          <summary>Not possible here now</summary>
          <ul>
            {options.filter(o => !o.preview.ok && o !== active).map(({ order: o, preview: p }) => (
              <li key={o.operation}>
                <button className="mil-link" onClick={() => setChoice({ zoneId, operation: o.operation, target: mine?.target })}>
                  {OPERATION_SPECS[o.operation].name}
                </button>{' '}
                {p.reason}
              </li>
            ))}
          </ul>
        </details>
      )}

      <div className="mil-confirm">
        {!preview.ok && <p id="mil-why">{preview.reason}</p>}
        <button className="mil-go" disabled={!preview.ok} aria-describedby={preview.ok ? undefined : 'mil-why'} onClick={launch}>
          {preview.battle ? `Launch ${OPERATION_SPECS[operation].name.toLowerCase()}` : `Order ${OPERATION_SPECS[operation].name.toLowerCase()}`}
          <small>{costText(preview.cost)}</small>
        </button>
      </div>
    </div>
  );
};

// ---------------------------------------------------------------- forces

const Forces = ({ game, me, send, selected, onSelect, destination, onDestination, onBuild }: SectionProps & {
  selected: string[]; onSelect: (ids: string[]) => void;
  destination: string | null; onDestination: (zoneId: string | null) => void;
  onBuild: () => void;
}) => {
  const units = unitsOf(game, me);
  const chosen = selected.filter(id => units.some(u => u.id === id));
  const groups = [...new Set(units.map(u => u.location))]
    .map(zoneId => ({ zoneId, units: units.filter(u => u.location === zoneId) }))
    .sort((a, b) => b.units.length - a.units.length || a.zoneId.localeCompare(b.zoneId));
  const goals = moveTargets(game, me, chosen);
  const goal = destination && goals.includes(destination) ? destination : '';
  const digIn = { operation: 'defense' as const, unitIds: chosen, zoneId: units.find(u => u.id === chosen[0])?.location ?? '' };
  const digCheck = chosen.length > 0 ? checkOperation(game, me, digIn) : null;

  // The nearest home that takes all chosen units back.
  const homes = chosen.length > 0
    ? Object.values(game.zones).filter(z => z.controller === me)
      .filter(z => checkOperation(game, me, { operation: 'evacuation', unitIds: chosen, zoneId: z.id }).ok)
    : [];
  const home = homes.find(z => z.id === destination) ?? homes[0];

  if (units.length === 0) {
    return (
      <div className="mil-section">
        <Empty>You have no units left.</Empty>
        <button className="mil-go" onClick={onBuild}>Build a unit</button>
      </div>
    );
  }

  const stuck = chosen.length > 0 && goals.length === 0
    ? checkMove(game, me, chosen, Object.keys(game.zones).find(id => id !== units.find(u => u.id === chosen[0])!.location)!).reason
    : undefined;

  return (
    <div className="mil-section">
      <p className="mil-lead">Choose units to give them an order. One action point moves a whole group.</p>
      {groups.map(({ zoneId, units: here }) => {
        const ids = here.map(u => u.id);
        const all = ids.every(id => chosen.includes(id));
        return (
          <section key={zoneId} className="mil-group" style={paint(game.zones[zoneId].controller)}>
            <header>
              <h4>{game.zones[zoneId].name}</h4>
              {here.length > 1 && (
                <button
                  className="mil-link"
                  onClick={() => onSelect(all ? chosen.filter(id => !ids.includes(id)) : [...new Set([...chosen, ...ids])])}
                >
                  {all ? 'Clear' : 'Choose all'}
                </button>
              )}
            </header>
            {here.map(u => (
              <UnitRow
                key={u.id} unit={u} checked={chosen.includes(u.id)}
                note={`${unitState(u)}. Morale ${Math.round(u.morale)}, experience ${Math.round(u.experience)}`}
                onToggle={() => onSelect(chosen.includes(u.id) ? chosen.filter(id => id !== u.id) : [...chosen, u.id])}
              />
            ))}
          </section>
        );
      })}

      {chosen.length > 0 && (
        <div className="mil-orders" aria-label="Orders">
          <strong>{chosen.length} {chosen.length === 1 ? 'unit' : 'units'} chosen</strong>
          {goals.length > 0 ? (
            <div className="mil-move">
              <label>
                <span className="mil-sr">Destination</span>
                <select value={goal} onChange={e => onDestination(e.target.value || null)}>
                  <option value="">Move to… (or tap the map)</option>
                  {goals.map(id => <option key={id} value={id}>{game.zones[id].name}</option>)}
                </select>
              </label>
              <button
                className="mil-go" disabled={!goal}
                onClick={() => {
                  if (send({ type: 'move_units', unitIds: chosen, toZoneId: goal })) {
                    onSelect([]);
                    onDestination(null);
                  }
                }}
              >
                Move
              </button>
            </div>
          ) : <p className="mil-why">{stuck ?? 'There is nowhere they can all go this turn.'}</p>}
          <div className="mil-side-orders">
            <button
              disabled={!digCheck?.ok} title={digCheck?.reason}
              onClick={() => { if (send({ type: 'operation', ...digIn })) onSelect([]); }}
            >
              Dig in here
            </button>
            {home && (
              <button
                onClick={() => {
                  if (send({ type: 'operation', operation: 'evacuation', unitIds: chosen, zoneId: home.id })) onSelect([]);
                }}
              >
                Withdraw to {home.name}
              </button>
            )}
            <button onClick={() => onSelect([])}>Cancel</button>
          </div>
        </div>
      )}
    </div>
  );
};

// ---------------------------------------------------------------- build

const Build = ({ game, me, send, selectedZone }: SectionProps & { selectedZone: string | null }) => {
  const homes = Object.values(game.zones).filter(z => z.controller === me);
  const [picked, setPicked] = useState<string | null>(null);
  const onMap = homes.some(z => z.id === selectedZone) ? selectedZone : null;
  const zoneId = (picked && homes.some(z => z.id === picked) ? picked : null) ?? onMap ?? homes[0]?.id;

  // The latest tap on the map wins over an earlier choice in the list.
  useEffect(() => { setPicked(null); }, [selectedZone]);

  if (!zoneId) {
    return (
      <div className="mil-section">
        <Empty>
          Units are built in your own zones and you hold none yet. Claim an unclaimed zone next to your units, then come back.
        </Empty>
      </div>
    );
  }
  return (
    <div className="mil-section">
      <label className="mil-field">
        <span>Build in</span>
        <select value={zoneId} onChange={e => setPicked(e.target.value)}>
          {homes.map(z => <option key={z.id} value={z.id}>{z.name}</option>)}
        </select>
      </label>
      <ul className="mil-builds">
        {UNIT_TYPES.map(type => {
          const spec = UNIT_SPECS[type];
          const check = checkBuild(game, me, type, zoneId);
          return (
            <li key={type} className={check.ok ? '' : 'mil-build-off'} style={paint(me)}>
              <UnitGlyph type={type} owner={me} size={36} />
              <div>
                <strong>{spec.name}</strong>
                <span>{spec.specialAbility}</span>
                <span className="mil-stats">
                  Attack {spec.attack}, defence {spec.defense}, {spec.strikeRange ? `strikes ${spec.strikeRange}` : `range ${spec.mobility}`}
                </span>
                <span className="mil-price">{spec.costEO} economy, {spec.costIP} influence</span>
                {!check.ok && <span className="mil-why">{check.reason}</span>}
              </div>
              <button disabled={!check.ok} aria-label={`Build ${spec.name}`} onClick={() => send({ type: 'build_unit', unitType: type, zoneId })}>
                Build
              </button>
            </li>
          );
        })}
      </ul>
      <p className="mil-lead">Building takes 1 action point. New units can act from next turn.</p>
    </div>
  );
};

// ---------------------------------------------------------------- the panel

const NO_ZONES: string[] = [];

export const MilitaryPanel = ({
  session, dispatch, onClose, selectedZone, planTarget, onPlanTargetChange, onValidTargets,
}: MilitaryPanelProps) => {
  const { game } = session;
  const me = game.playerFaction;
  const [tab, setTab] = useState<Tab>('plan');
  const [selected, setSelected] = useState<string[]>([]);
  const [destination, setDestination] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  /** The zone the planner was closed on, so the same map selection does not reopen it. */
  const [dismissed, setDismissed] = useState<string | null>(null);

  const targets = useMemo(() => legalTargetZones(game, me), [game, me]);
  const moving = tab === 'forces' && selected.length > 0;
  const marked = useMemo(
    () => (moving ? moveTargets(game, me, selected) : tab === 'plan' ? targets : NO_ZONES),
    [moving, tab, game, me, selected, targets],
  );

  // The callbacks may be new functions on every render, so effects only follow the values.
  const callbacks = useRef({ onPlanTargetChange, onValidTargets });
  useEffect(() => { callbacks.current = { onPlanTargetChange, onValidTargets }; });
  const markedKey = marked.join('|');
  useEffect(() => {
    callbacks.current.onValidTargets(markedKey ? markedKey.split('|') : []);
  }, [markedKey]);
  useEffect(() => () => callbacks.current.onValidTargets([]), []);

  const isMoving = useRef(moving);
  isMoving.current = moving;

  // A tap on the map while units are chosen names their destination; otherwise it names a target.
  useEffect(() => {
    if (!planTarget) return;
    if (isMoving.current) {
      setDestination(planTarget);
      callbacks.current.onPlanTargetChange(null);
    } else {
      setTab('plan');
      setDismissed(null);
    }
  }, [planTarget]);

  const lastSelected = useRef(selectedZone);
  useEffect(() => {
    if (lastSelected.current === selectedZone) return;
    lastSelected.current = selectedZone;
    setDismissed(null);
    if (isMoving.current) setDestination(selectedZone);
    // A tap outside the legal targets still answers: the planner says what is missing there.
    else if (planTarget && selectedZone && selectedZone !== planTarget) callbacks.current.onPlanTargetChange(null);
  }, [selectedZone, planTarget]);

  const send = (command: GameCommand): boolean => {
    const result = dispatch(command);
    const last = result.events.filter(e => e.scope === 'you' && e.kind !== 'achievement').pop();
    setNotice(result.ok
      ? last ? { ok: true, text: `${last.title}. ${last.text}` } : null
      : { ok: false, text: result.reason ?? 'That is not possible now.' });
    return result.ok;
  };

  const pick = (zoneId: string | null): void => {
    setDismissed(zoneId ? null : selectedZone);
    setNotice(current => (zoneId ? null : current));
    onPlanTargetChange(zoneId);
  };

  const units = unitsOf(game, me);
  const ready = units.filter(u => !u.acted && u.status !== 'damaged').length;
  const zoneId = planTarget ?? (selectedZone && selectedZone !== dismissed && game.zones[selectedZone] ? selectedZone : null);
  const blockades = (game.blockades ?? []).filter(b => b.by === me || b.target === me);
  const shared = { game, me, send };

  return (
    <section className="mil-panel" aria-label="Military">
      <header className="mil-head">
        <p><b>{ready}</b> of {units.length} units ready</p>
        {onClose && <button className="mil-close" onClick={onClose} aria-label="Close military panel">×</button>}
      </header>
      {blockades.length > 0 && (
        <ul className="mil-blockades">
          {blockades.map(b => (
            <li key={b.id} className={b.by === me ? 'mil-ours' : 'mil-theirs'}>
              <button onClick={() => { setTab('plan'); pick(b.zoneId); }}>
                {b.by === me
                  ? `Blockading ${game.zones[b.zoneId].name}, ${b.turnsLeft} left`
                  : `${game.zones[b.zoneId].name} is blockaded: -${b.drain} economy a turn`}
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="mil-tabs" role="tablist" aria-label="Military sections">
        {TABS.map(({ id, label }) => (
          <button
            key={id} role="tab" aria-selected={tab === id}
            onClick={() => { setTab(id); setNotice(null); if (id !== 'plan') onPlanTargetChange(null); }}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="mil-notice" role="status">
        {notice && <p className={notice.ok ? 'mil-good' : 'mil-bad'}>{notice.text}</p>}
      </div>
      {tab === 'plan' && <Planner {...shared} zoneId={zoneId} targets={targets} onPick={pick} />}
      {tab === 'forces' && (
        <Forces
          {...shared} selected={selected} onSelect={setSelected}
          destination={destination} onDestination={setDestination} onBuild={() => setTab('build')}
        />
      )}
      {tab === 'build' && <Build {...shared} selectedZone={selectedZone} />}
    </section>
  );
};

export default MilitaryPanel;
