import { useState } from 'react';
import type { GameSession } from '../../game/session';
import { factionColor, FACTION_VISUALS } from '../../ui/factionVisuals';
import {
  autosaveInfo, deleteSlot, isSavingAvailable, listSlots, loadAutosave, loadSlot, saveSlot,
} from './saveStore';
import type { LoadResult, SlotId, SlotInfo } from './saveStore';
import './SavePanel.css';

export interface SavePanelProps {
  /** The match in progress, or null on the title screen. */
  session: GameSession | null;
  onLoad(session: GameSession): void;
  onClose(): void;
}

type Pending = { kind: 'overwrite' | 'delete'; slot: SlotId } | null;

const when = (savedAt: number): string =>
  new Date(savedAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

function Summary({ info }: { info: SlotInfo }) {
  if (info.status === 'empty') return <p className="save-empty">Empty</p>;
  const { summary, savedAt } = info;
  if (!summary) return <p className="save-bad">{info.message}</p>;
  return (
    <p className="save-summary">
      <span className="save-faction" style={{ borderColor: factionColor(summary.faction) }}>
        {FACTION_VISUALS[summary.faction]?.code ?? summary.faction}
      </span>
      <span className="save-turn">Turn {summary.turn}, {summary.season} {summary.year}</span>
      <span>{Math.round(summary.points)} points</span>
      {savedAt !== undefined && <span className="save-when">{when(savedAt)}</span>}
    </p>
  );
}

/** The autosave and three slots. Content only: the dialog frame belongs to the caller. */
export function SavePanel({ session, onLoad, onClose }: SavePanelProps) {
  const [auto, setAuto] = useState(autosaveInfo);
  const [slots, setSlots] = useState(listSlots);
  const [pending, setPending] = useState<Pending>(null);
  const [message, setMessage] = useState('');

  const refresh = () => {
    setAuto(autosaveInfo());
    setSlots(listSlots());
  };

  const load = (result: LoadResult) => {
    if (result.status === 'ok') {
      onLoad(result.session);
      onClose();
      return;
    }
    setMessage(result.status === 'none' ? 'There is nothing saved there.' : result.message);
    refresh();
  };

  const save = (slot: SlotId) => {
    if (!session) return;
    const result = saveSlot(slot, session);
    setMessage(result.ok ? `Saved to slot ${slot}.` : result.message ?? 'Could not save: storage is full or blocked.');
    setPending(null);
    refresh();
  };

  const remove = (slot: SlotId) => {
    setMessage(deleteSlot(slot) ? `Slot ${slot} deleted.` : 'Could not delete that save.');
    setPending(null);
    refresh();
  };

  const off = !isSavingAvailable();

  return (
    <div className="save-panel">
      <h2 className="save-heading">Saved games</h2>
      {off && (
        <p className="save-off">
          Saving is off: this browser is blocking storage or it is full. You can keep playing.
        </p>
      )}

      <ul className="save-list">
        <li className="save-card">
          <div className="save-info">
            <h3>Autosave</h3>
            <Summary info={auto} />
          </div>
          <div className="save-actions">
            <button type="button" disabled={auto.status !== 'ok'} onClick={() => load(loadAutosave())}>Load</button>
          </div>
        </li>

        {slots.map(info => {
          const slot = info.slot as SlotId;
          const used = info.status !== 'empty' && info.status !== 'unavailable';
          const asking = pending?.slot === slot ? pending : null;
          return (
            <li className="save-card" key={slot}>
              <div className="save-info">
                <h3>Slot {slot}</h3>
                <Summary info={info} />
              </div>
              {asking ? (
                <div className="save-actions save-confirm" role="group" aria-label={`Confirm for slot ${slot}`}>
                  <span>{asking.kind === 'delete' ? 'Delete this save?' : 'Overwrite this save?'}</span>
                  <button type="button" className="save-danger" autoFocus
                    onClick={() => (asking.kind === 'delete' ? remove(slot) : save(slot))}>
                    {asking.kind === 'delete' ? 'Delete' : 'Overwrite'}
                  </button>
                  <button type="button" onClick={() => setPending(null)}>Keep</button>
                </div>
              ) : (
                <div className="save-actions">
                  {session && (
                    <button type="button" aria-label={`Save to slot ${slot}`}
                      onClick={() => (used ? setPending({ kind: 'overwrite', slot }) : save(slot))}>
                      Save
                    </button>
                  )}
                  <button type="button" aria-label={`Load slot ${slot}`} disabled={info.status !== 'ok'}
                    onClick={() => load(loadSlot(slot))}>
                    Load
                  </button>
                  <button type="button" aria-label={`Delete slot ${slot}`} disabled={!used}
                    onClick={() => setPending({ kind: 'delete', slot })}>
                    Delete
                  </button>
                </div>
              )}
            </li>
          );
        })}
      </ul>

      <p className="save-message" role="status">{message}</p>
      <button type="button" className="save-done" onClick={onClose}>Close</button>
    </div>
  );
}

export default SavePanel;
