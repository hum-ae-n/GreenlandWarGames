import { useEffect, useMemo, useRef, useState } from 'react';
import { READINESS_GAIN, SHOW_OF_FORCE_LOSS, policyById } from '../game/actions';
import { readinessNote, readinessPercent } from '../game/military';
import { legalTargetZones, moveTargets, unitsOf } from '../game/operations';
import type { GameCommand, PanelProps } from '../game/session';
import { Build } from './MilitaryPanelBuild';
import { Forces } from './MilitaryPanelForces';
import { Planner } from './MilitaryPanelPlanner';
import './MilitaryPanel.css';

export { UnitGlyph } from './MilitaryPanelParts';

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

/** "Naval patrol +6, Military exercise +10, Expand base +15" */
const RAISES = Object.entries(READINESS_GAIN).map(([id, gain]) => `${policyById(id)?.name} +${gain}`).join(', ');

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

  /** A target is chosen: on a small screen the head of the panel makes room for the decision. */
  const aimed = tab === 'plan' && zoneId !== null;

  return (
    <section className={`mil-panel${aimed ? ' mil-panel--aimed' : ''}`} aria-label="Military">
      {onClose && (
        <header className="mil-head">
          <button className="mil-close" onClick={onClose} aria-label="Close military panel">×</button>
        </header>
      )}
      <details className="mil-more mil-readiness">
        <summary title={readinessNote(game, me)}>
          <b>{ready}</b> of {units.length} units ready, fighting at {readinessPercent(game.factions[me].resources.militaryReadiness)}%
        </summary>
        <ul>
          <li>At 50% units fight at full strength. At 100% they fight at {readinessPercent(100)}%, at 0% at {readinessPercent(0)}%.</li>
          <li>Up: {RAISES}. Some technologies and stories help too.</li>
          <li>Down: a rival's show of force -{SHOW_OF_FORCE_LOSS}, and some crises and world events.</li>
        </ul>
      </details>
      {blockades.length > 0 && (
        <ul className="mil-blockades">
          {blockades.map(b => (
            <li key={b.id} className={b.by === me ? 'mil-ours' : 'mil-theirs'}>
              <button onClick={() => { setTab('plan'); pick(b.zoneId); }}>
                {b.by === me
                  ? `Blockading ${game.zones[b.zoneId].name}, ${b.turnsLeft} left`
                  : `${game.zones[b.zoneId].name} blockaded: -${b.drain} economy`}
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
