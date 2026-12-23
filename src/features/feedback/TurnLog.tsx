import { useMemo, useState } from 'react';
import type { CSSProperties } from 'react';
import type { GameEvt } from '../../game/events';
import { Icon } from '../../ui/Icon';
import { actorCode, edgeColor, filterOf, KIND_LABEL } from './kinds';
import './TurnLog.css';

export interface TurnLogProps {
  log: GameEvt[];
  currentTurn: number;
  onZoneFocus?(zoneId: string): void;
  /** When given, every finished turn has a button to its front page. */
  onOpenFrontPage?(turn: number): void;
}

type Filter = 'all' | GameEvt['scope'];

const FILTERS: { value: Filter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'you', label: 'You' },
  { value: 'rival', label: 'Rivals' },
  { value: 'world', label: 'World' },
];

const EMPTY: Record<Filter, string> = {
  all: 'Nothing has happened yet. Make your first move and it will be written here.',
  you: 'You have not acted yet. Pick a zone on the map to begin.',
  rival: 'Your rivals are quiet. For now.',
  world: 'No world news yet. The ice holds.',
};

/** Newest turn first, and newest entry first within a turn. */
const byTurn = (entries: GameEvt[]): [number, GameEvt[]][] => {
  const turns = new Map<number, GameEvt[]>();
  for (let i = entries.length - 1; i >= 0; i--) {
    const evt = entries[i];
    const group = turns.get(evt.turn);
    if (group) group.push(evt);
    else turns.set(evt.turn, [evt]);
  }
  return [...turns].sort((a, b) => b[0] - a[0]);
};

function Entry({ evt, onZoneFocus }: { evt: GameEvt; onZoneFocus?(zoneId: string): void }) {
  const zoneId = evt.zoneId;
  const body = (
    <>
      <span className="fb-log-meta">
        <span className="fb-log-actor">{actorCode(evt)}</span>
        <span>{evt.kind === 'capture' && evt.data.peaceful ? 'Vote' : KIND_LABEL[evt.kind]}</span>
        {zoneId && onZoneFocus && <span className="fb-log-show">Show on map</span>}
      </span>
      <span className="fb-log-title">{evt.title}</span>
      <span className="fb-log-text">{evt.text}</span>
    </>
  );
  return (
    <li className={`fb-log-entry fb-log-level-${evt.importance}`} style={{ '--fb-edge': edgeColor(evt) } as CSSProperties}>
      {zoneId && onZoneFocus ? (
        <button type="button" className="fb-log-body" onClick={() => onZoneFocus(zoneId)}>{body}</button>
      ) : (
        <div className="fb-log-body">{body}</div>
      )}
    </li>
  );
}

export function TurnLog({ log, currentTurn, onZoneFocus, onOpenFrontPage }: TurnLogProps) {
  const [filter, setFilter] = useState<Filter>('all');
  const groups = useMemo(
    () => byTurn(filter === 'all' ? log : log.filter(evt => filterOf(evt) === filter)),
    [log, filter],
  );

  // The turn stops counting when the match ends, so the last one is finished although it is still current.
  const over = useMemo(() => log.some(evt => evt.kind === 'end'), [log]);

  return (
    <section className="fb-log" aria-label="Match log">
      <div className="fb-log-filters" role="group" aria-label="Filter the log">
        {FILTERS.map(f => (
          <button type="button" key={f.value} aria-pressed={filter === f.value} onClick={() => setFilter(f.value)}>
            {f.label}
          </button>
        ))}
      </div>
      <div className="fb-log-scroll" tabIndex={0}>
        {groups.length === 0 && <p className="fb-log-empty">{EMPTY[filter]}</p>}
        {groups.map(([turn, entries]) => (
          <div className="fb-log-turn" key={turn}>
            <h3>
              Turn {turn}
              {turn === currentTurn && <span className="fb-log-now">This turn</span>}
              {onOpenFrontPage && (turn < currentTurn || over) && (
                <button
                  type="button"
                  className="fb-log-page"
                  aria-label={`Front page of turn ${turn}`}
                  onClick={() => onOpenFrontPage(turn)}
                >
                  <Icon name="news" size={16} />Front page
                </button>
              )}
            </h3>
            <ul>
              {entries.map(evt => <Entry key={evt.id} evt={evt} onZoneFocus={onZoneFocus} />)}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}

export default TurnLog;
