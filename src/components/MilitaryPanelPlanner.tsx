import { useEffect, useMemo, useRef, useState } from 'react';
import { OPERATION_SPECS, STANCES, STANCE_IDS, unitSpec } from '../game/military';
import type { OperationStance, OperationType, UnitType } from '../game/military';
import {
  blockadeAt, eligibleUnits, hasTreaty, knownTargets, optionsFor, previewOperation, unitProblem, unitsAt, unitsOf,
} from '../game/operations';
import type { OperationOption, OperationOrder, OperationOutlook } from '../game/operations';
import { tensionReasons } from '../game/reputation';
import { apOf, isBlocked } from '../game/rules';
import { invadesSlowly } from '../game/signatures';
import { getTensionBetween } from '../game/state';
import { knownForces } from '../game/visibility';
import { checkZoneAction } from '../game/zoneActions';
import { CostTags } from '../features/zone/OrderBits';
import { LossBar, OddsMeter, ReasonList, RelationChips, oddsWord } from '../features/zone/OutlookBits';
import { shiftsFrom } from '../features/zone/outlook';
import { Icon } from '../ui/Icon';
import { useCompact } from '../ui/useMediaQuery';
import type { FactionId, GameState, MilitaryUnitState, TensionLevel } from '../types/game';
import { Empty, UnitGlyph, UnitRow, breachOf, costText, paint } from './MilitaryPanelParts';
import type { Breach, SectionProps } from './MilitaryPanelParts';

const ATTACK_WORDS: Partial<Record<OperationType, string>> = {
  invasion: 'invade', strike: 'strike', blockade: 'blockade', intercept: 'attack', nuclear_alert: 'go on alert',
};

const LEVELS: TensionLevel[] = ['conflict', 'crisis', 'confrontation', 'competition', 'cooperation'];

const relationWord = (game: GameState, me: FactionId, other: FactionId): string =>
  hasTreaty(game, me, other) ? 'treaty partner' : getTensionBetween(game, me, other)?.tensionLevel ?? 'no relations';

/** Open enemies first, treaty partners last. */
const byHostility = (game: GameState, me: FactionId, zoneIds: string[]): string[] => {
  const rank = (zoneId: string): number => {
    const foe = knownTargets(game, me, zoneId)[0];
    const level = getTensionBetween(game, me, foe)?.tensionLevel ?? 'competition';
    return LEVELS.indexOf(level) + (hasTreaty(game, me, foe) ? 10 : 0) + (game.zones[zoneId].controller ? 0 : 0.5);
  };
  return [...zoneIds].sort((a, b) => rank(a) - rank(b));
};

const rangeText = ([low, high]: [number, number]): string => (low === high ? `${low}` : `${low} to ${high}`);

/** What is known to stand in a zone, in the words a planner needs. */
const ZoneBrief = ({ game, me, zoneId, onLeave }: {
  game: GameState; me: FactionId; zoneId: string; onLeave: () => void;
}) => {
  const zone = game.zones[zoneId];
  const owner = zone.controller;
  const forces = knownForces(game, me, zoneId);
  const units = [...unitsAt(game, zoneId, me), ...forces.seen];
  const blockade = blockadeAt(game, zoneId);
  const name = (f: FactionId): string => (f === me ? 'You' : game.factions[f].shortName);
  const groups = [...new Set(units.map(u => u.owner))].map(f => ({ f, units: units.filter(u => u.owner === f) }));
  return (
    <header className="mil-brief" style={paint(owner)}>
      <div className="mil-brief-title">
        <h3>{zone.name}</h3>
        <button className="mil-back" onClick={onLeave} aria-label="Choose another target">Change</button>
      </div>
      <p>
        {owner ? (owner === me ? 'Yours' : `${name(owner)}${hasTreaty(game, me, owner) ? ', treaty partner' : ''}`) : 'Unclaimed'}
        {owner ? `. Garrison ${forces.exact ? '' : 'about '}${rangeText(forces.garrison)}` : ''}
        {forces.exact ? '' : `, ${rangeText(forces.units)} units`}
      </p>
      {groups.length > 0 && (
        <ul className="mil-present">
          {groups.map(({ f, units: present }) => (
            <li key={f} style={paint(f)}>
              <span>{name(f)}</span>
              {present.map(u => (
                <span key={u.id} title={`${unitSpec(u).name}, ${u.strength}% strength`}>
                  <UnitGlyph type={u.type as UnitType} owner={f} size={36} />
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
const adviceFor = (game: GameState, me: FactionId, zoneId: string): string => {
  const zone = game.zones[zoneId];
  if (isBlocked(game, zoneId)) return `Weather has closed ${zone.name}. Plan again when it clears.`;
  if (apOf(game, me) < 1) return 'You have no action points left. End the turn to act again.';
  if (!zone.controller && knownTargets(game, me, zoneId).length === 0) {
    return `Nobody holds ${zone.name}. Claim it from the zone's own actions, or send units there first.`;
  }
  const units = unitsOf(game, me);
  if (units.every(u => u.acted)) return 'All your units have acted. They are ready again next turn.';
  const reach = (Object.keys(OPERATION_SPECS) as OperationType[])
    .some(operation => operation !== 'evacuation' && eligibleUnits(game, me, operation, zoneId).length > 0);
  if (!reach) return `None of your ready units reaches ${zone.name}. Move some closer, or build new ones in a zone nearby.`;
  return `Nothing is possible in ${zone.name} yet. Each operation shows what it is missing.`;
};

const TargetList = ({ game, me, targets, onPick }: Pick<SectionProps, 'game' | 'me'> & {
  targets: string[]; onPick: (zoneId: string) => void;
}) => (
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
            const foe = knownTargets(game, me, id)[0];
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

const compact = ([low, high]: [number, number]): string => (low === high ? `${low}%` : `${low}-${high}%`);

/** Three ways to fight the same battle, each with its odds and price in view. */
const StancePicker = ({ game, me, order, value, onChange }: {
  game: GameState; me: FactionId; order: OperationOrder; value: OperationStance; onChange: (stance: OperationStance) => void;
}) => (
  <div className="mil-stances" role="radiogroup" aria-label="How hard to push">
    {STANCE_IDS.map(id => {
      const { odds, oddsRange, losses } = previewOperation(game, me, { ...order, stance: id });
      return (
        <button key={id} role="radio" aria-checked={value === id} className="mil-stance" onClick={() => onChange(id)}>
          <strong>{STANCES[id].name}</strong>
          <span className={`mil-stance-odds look-${oddsWord(odds).tone}`}>
            {compact(oddsRange ?? [odds, odds])}
          </span>
          {losses && <span className="mil-stance-loss">lose {compact(losses.own)}</span>}
        </button>
      );
    })}
  </div>
);

/** The whole decision in one card: chance, price, gain and who minds. */
const OrderPreview = ({ game, me, zoneId, order, preview, stance, onStance, onScout, brief }: {
  game: GameState; me: FactionId; zoneId: string; order: OperationOrder; preview: OperationOutlook;
  stance: OperationStance; onStance: (stance: OperationStance) => void; onScout: () => void;
  /** The chance and the stances stand beside Launch instead. */
  brief: boolean;
}) => {
  const staffed = preview.battle && order.unitIds.length > 0;
  const scout = checkZoneAction(game, me, 'intel', zoneId);
  const guarded = knownForces(game, me, zoneId).seen.some(u => u.owner === preview.target);
  /** Why the tension is not the usual one. */
  const why = preview.tension.length > 0 ? tensionReasons(game, me, true) : [];
  return (
    <div className="mil-preview">
      {staffed && (
        <>
          {!brief && (
            <>
              <OddsMeter odds={preview.odds} range={preview.oddsRange} />
              <StancePicker game={game} me={me} order={order} value={stance} onChange={onStance} />
            </>
          )}
          {STANCES[stance].moraleCost > 0 && <p className="mil-what">{STANCES[stance].trade}.</p>}
          {preview.losses && preview.target && (
            <div className="mil-losses">
              <h4>Expected losses</h4>
              <LossBar faction={me} label="You" loss={preview.losses.own} />
              <LossBar
                faction={preview.target} label={game.factions[preview.target].shortName} loss={preview.losses.enemy}
                note={preview.known && !guarded ? 'garrison only' : undefined}
              />
            </div>
          )}
          <ReasonList reasons={preview.reasons} />
        </>
      )}
      {!staffed && !preview.battle && preview.factors.length > 0 && (
        <ul className="mil-facts">{preview.factors.map(f => <li key={f}>{f}</li>)}</ul>
      )}
      <p className="mil-outcome"><b>If it works:</b> {preview.gain}</p>
      {staffed && preview.setback && <p className="mil-outcome mil-setback"><b>If not:</b> {preview.setback}</p>}
      <div className="look-row">
        <CostTags cost={preview.cost} />
        <RelationChips game={game} relations={shiftsFrom(game, preview.tension)} />
      </div>
      {why.length > 0 && (
        <p className="mil-what">Tension: {why.map(r => `${r.label} ${r.percent > 0 ? '+' : ''}${r.percent}%`).join('. ')}.</p>
      )}
      {order.operation === 'invasion' && invadesSlowly(me) && (
        <p className="mil-what">{game.factions[me].shortName} is slow to agree: an invasion takes all action points of a full turn.</p>
      )}
      {!preview.known && (
        <button className="mil-scout" disabled={!scout.ok} onClick={onScout}>
          <span>Send intelligence to know more</span>
          {scout.ok ? <CostTags cost={scout.cost} /> : <small>{scout.reason}</small>}
        </button>
      )}
    </div>
  );
};

/** Asked in the same place as Launch, so nobody can miss it or press through it. */
const BreachQuestion = ({ breach, order, chance, onKeep, onBreak }: {
  breach: Breach; order: string;
  /** Null when nobody would resist. */
  chance: string | null; onKeep: () => void; onBreak: () => void;
}) => {
  const box = useRef<HTMLDivElement>(null);
  const keep = useRef<HTMLButtonElement>(null);
  const cancel = useRef(onKeep);
  useEffect(() => { cancel.current = onKeep; });
  useEffect(() => {
    keep.current?.focus({ preventScroll: true });
    box.current?.scrollIntoView({ block: 'end' });
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      cancel.current();
    };
    document.addEventListener('keydown', onKeyDown, true);
    return () => document.removeEventListener('keydown', onKeyDown, true);
  }, []);
  return (
    <div ref={box} className="mil-breach" role="alertdialog" aria-labelledby="mil-breach-title" aria-describedby="mil-breach-lost">
      <h4 id="mil-breach-title">Break your word to {breach.partner}?</h4>
      <div id="mil-breach-lost">
        <p>This attack costs you:</p>
        <ul>{breach.losses.map(line => <li key={line}>{line}</li>)}</ul>
      </div>
      <div className="mil-breach-answers">
        <button ref={keep} className="mil-keep" onClick={onKeep}>Keep the treaty</button>
        <button className="mil-break" onClick={onBreak}>Break it and {order}{chance && <small>{chance} to win</small>}</button>
      </div>
    </div>
  );
};

/** Choosing a target, an operation, a force and a stance. Shows nothing the player could not know. */
export const Planner = ({ game, me, send, zoneId, targets, onPick }: SectionProps & {
  zoneId: string | null; targets: string[]; onPick: (zoneId: string | null) => void;
}) => {
  const [choice, setChoice] = useState<{ zoneId: string; operation?: OperationType; target?: FactionId } | null>(null);
  const [force, setForce] = useState<{ key: string; unitIds: string[] } | null>(null);
  const [stance, setStance] = useState<OperationStance>('standard');
  // On a phone the panel is a low sheet, and what decides an attack stays in reach at its lower edge.
  const sheet = useCompact();
  /** The exact order the player was asked about. Any change to it takes the question back. */
  const [asked, setAsked] = useState<string | null>(null);
  const goButton = useRef<HTMLButtonElement>(null);
  const top = useRef<HTMLDivElement>(null);
  // A new target starts at the top of the sheet, wherever the list had been scrolled to.
  useEffect(() => {
    if (sheet && zoneId) top.current?.closest('.shell__section')?.scrollTo?.(0, 0);
  }, [sheet, zoneId]);

  const mine = choice && choice.zoneId === zoneId ? choice : null;
  const options = useMemo<OperationOption[]>(
    () => (zoneId ? optionsFor(game, me, zoneId, mine?.target) : []),
    [game, me, zoneId, mine?.target],
  );

  if (!zoneId) return <TargetList game={game} me={me} targets={targets} onPick={onPick} />;

  const anyLegal = options.some(o => o.preview.ok);
  const active = options.find(o => o.order.operation === mine?.operation) ?? options[0];
  const { operation } = active.order;
  const { name } = OPERATION_SPECS[operation];
  const key = `${zoneId}|${operation}|${mine?.target ?? ''}`;
  const unitIds = (force?.key === key ? force.unitIds : active.order.unitIds)
    .filter(id => game.militaryUnits.some(u => u.id === id && u.status !== 'destroyed'));
  const order: OperationOrder = { ...active.order, unitIds, stance };
  const preview = previewOperation(game, me, order);
  const eligible = eligibleUnits(game, me, operation, zoneId);
  const unavailable = unitsOf(game, me)
    .map(u => ({ unit: u, problem: unitProblem(game, operation, u, zoneId) }))
    .filter((entry): entry is { unit: MilitaryUnitState; problem: string } => entry.problem !== null);
  const foes = knownTargets(game, me, zoneId);

  const choose = (next: OperationType, target = mine?.target): void => setChoice({ zoneId, operation: next, target });
  const toggle = (id: string): void =>
    setForce({ key, unitIds: unitIds.includes(id) ? unitIds.filter(x => x !== id) : [...unitIds, id] });

  const breach = breachOf(game, me, operation, preview);
  const orderKey = [key, preview.target, stance, game.turn, ...unitIds].join('|');
  const asking = preview.ok && breach !== null && asked === orderKey;

  const keepTreaty = (): void => {
    setAsked(null);
    // Launch is back in place by the next frame.
    requestAnimationFrame(() => goButton.current?.focus({ preventScroll: true }));
  };

  const launch = (): void => {
    if (breach && !asking) {
      setAsked(orderKey);
      return;
    }
    setAsked(null);
    if (send({ type: 'operation', ...order, target: preview.target ?? undefined })) {
      setForce(null);
      setChoice(null);
      setStance('standard');
      onPick(null);
    }
  };

  return (
    <div ref={top} className="mil-section">
      <ZoneBrief game={game} me={me} zoneId={zoneId} onLeave={() => onPick(null)} />
      {!anyLegal && <p className="mil-advice">{adviceFor(game, me, zoneId)}</p>}

      {foes.length > 1 && (
        <fieldset className="mil-foes">
          <legend>Against</legend>
          {foes.map(f => (
            <button
              key={f}
              style={paint(f)}
              aria-pressed={(preview.target ?? foes[0]) === f}
              onClick={() => choose(operation, f)}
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
            onClick={() => choose(o.operation)}
          >
            <span>{OPERATION_SPECS[o.operation].name}</span>
            {p.ok && p.battle && <em className={`mil-${oddsWord(p.odds).tone}`}>{compact(p.oddsRange ?? [p.odds, p.odds])}</em>}
          </button>
        ))}
      </div>
      <OrderPreview
        game={game} me={me} zoneId={zoneId} order={order} preview={preview} stance={stance} onStance={setStance} brief={sheet}
        onScout={() => send({ type: 'zone_action', actionId: 'intel', zoneId })}
      />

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
                <button className="mil-link" onClick={() => choose(o.operation)}>{OPERATION_SPECS[o.operation].name}</button>{' '}
                {p.reason}
              </li>
            ))}
          </ul>
        </details>
      )}

      <div className={`mil-confirm${sheet ? ' mil-confirm-sheet' : ''}${asking ? ' mil-confirm-asking' : ''}`}>
        {asking ? (
          <BreachQuestion
            breach={breach} order={ATTACK_WORDS[operation] ?? 'go ahead'}
            chance={preview.battle ? compact(preview.oddsRange ?? [preview.odds, preview.odds]) : null}
            onKeep={keepTreaty} onBreak={launch}
          />
        ) : (
          <>
            {preview.warnings.length > 0 && (
              <div className="mil-warnings" role="note">
                <Icon name="warning" size={20} />
                <div>{preview.warnings.map(w => <p key={w}>{w}</p>)}</div>
              </div>
            )}
            {/* The bar is the one thing always in view, so it names what it is about to hit. */}
            {sheet && (preview.battle && unitIds.length > 0 ? (
              <>
                <p className="mil-chance">
                  <span><strong>{game.zones[zoneId].name}</strong> your chance</span>
                  <b className={`mil-${oddsWord(preview.odds).tone}`}>{compact(preview.oddsRange ?? [preview.odds, preview.odds])}</b>
                </p>
                <StancePicker game={game} me={me} order={order} value={stance} onChange={setStance} />
              </>
            ) : <p className="mil-aim"><strong>{game.zones[zoneId].name}</strong></p>)}
            {!preview.ok && <p id="mil-why">{preview.reason}</p>}
            <button
              ref={goButton} className={`mil-go${breach ? ' mil-go-breach' : ''}`} disabled={!preview.ok}
              aria-describedby={preview.ok ? undefined : 'mil-why'} onClick={launch}
            >
              {preview.battle ? 'Launch' : 'Order'} {name.toLowerCase()}
              {preview.battle && stance !== 'standard' ? `, ${STANCES[stance].name.toLowerCase()}` : ''}
              <small>{costText(preview.cost)}</small>
            </button>
          </>
        )}
      </div>
    </div>
  );
};
