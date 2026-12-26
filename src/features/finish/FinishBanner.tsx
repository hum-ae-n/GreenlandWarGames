import { useEffect, useId, useState } from 'react';
import type { CSSProperties, FC } from 'react';
import { finishLinesOf } from '../../game/finishLine';
import type { FinishHelp, FinishLine } from '../../game/finishLine';
import type { Dispatch, GameSession } from '../../game/session';
import { factionColor } from '../../ui/factionVisuals';
import { Icon } from '../../ui/Icon';
import './banner.css';

export interface FinishBannerProps {
  session: GameSession;
  /** One line for phones. A tap opens the rest. */
  compact?: boolean;
  dispatch: Dispatch;
  onShowZone(zoneId: string): void;
  onOpen(panel: NonNullable<FinishHelp['panel']>): void;
}

const keyOf = (line: FinishLine): string => `${line.faction}:${line.type}`;

/** Characters of text that the column has room for, by the number of orders under it. */
const ROOM = [150, 110, 78];

/** As many whole sentences as there is room for, the first in any case. Half a joke is worse than none. */
const fitted = (text: string, room: number): string => {
  const [first, ...rest] = text.split(/(?<=[.!?]) /);
  let out = first;
  for (const sentence of rest) {
    if (out.length + sentence.length + 1 > room) break;
    out += ` ${sentence}`;
  }
  return out;
};

/** The column is narrow. The full words are in the tooltip and on the phone. */
const shortPrice = (price: string): string =>
  price.replace('influence', 'infl.').replace('economy', 'econ.').replace('legitimacy', 'legit.');

/**
 * Who is about to win early, in how many turns, and the order that stops it. Stands where the goal for the match would.
 * Null when nobody is near. More than one power can be: the nearest comes first, and the others are one tap away.
 */
export const FinishBanner: FC<FinishBannerProps> = ({ session, compact = false, dispatch, onShowZone, onOpen }) => {
  const lines = finishLinesOf(session);
  const id = useId();
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  /** The reason of an order that cannot be given, once it has been asked for. */
  const [why, setWhy] = useState<string | null>(null);
  // A new turn starts again with whoever is nearest.
  useEffect(() => { setPicked(null); setOpen(false); }, [session.game.turn]);
  useEffect(() => { setWhy(null); }, [session, picked]);
  const at = Math.max(0, lines.findIndex(line => keyOf(line) === picked));
  const line = lines[at];
  if (!line) return null;

  const use = ({ ok, reason, command, zoneId, panel }: FinishHelp): void => {
    // In the column the reason has no room on the button, so a press puts it where the text was.
    if (!ok) return setWhy(reason ?? null);
    if (command) dispatch(command);
    else if (zoneId) onShowZone(zoneId);
    else if (panel) onOpen(panel);
  };
  const { turnsLeft, title, text, help, running, mine } = line;
  const look = `${mine ? 'is-mine' : 'is-rival'}${running ? '' : ' is-paused'}${turnsLeft === 1 && running ? ' is-last' : ''}`;
  const count = (
    <span className="fin__count" aria-hidden="true">
      {/* The key replays the turn of the leaf each time the number changes. */}
      <b key={turnsLeft}>{turnsLeft}</b>
      <small>{turnsLeft === 1 ? 'turn' : 'turns'}</small>
    </span>
  );
  const more = lines.length > 1 && (
    <button
      type="button" className="fin__next" onClick={() => setPicked(keyOf(lines[(at + 1) % lines.length]))}
      aria-label={`${at + 1} of ${lines.length} countdowns. Show the next`}
    >
      {at + 1}/{lines.length}<Icon name="chevronRight" size={12} />
    </button>
  );
  const rest = (
    <>
      <p className={`fin__text${why && !compact ? ' is-why' : ''}`} title={text} aria-live="polite">
        {compact ? text : why ?? fitted(text, ROOM[help.length])}
      </p>
      {help.length > 0 && (
        <div className="fin__help">
          {help.map(h => (
            // It stays reachable when it cannot be given, so that the reason can be read.
            <button key={h.label} type="button" className="fin__order" aria-disabled={!h.ok} title={h.reason ?? h.label} onClick={() => use(h)}>
              <strong>{h.label}</strong>
              <small>{compact ? (h.ok ? h.price ?? 'Open' : h.reason ?? 'Not now') : h.ok ? shortPrice(h.price ?? 'Open') : why && why === h.reason ? 'Form is sorry' : 'Form says no'}</small>
            </button>
          ))}
        </div>
      )}
    </>
  );
  const style = { '--power': factionColor(line.faction) } as CSSProperties;

  if (!compact) return (
    <section className={`fin ${look}`} style={style} aria-label="Countdown to an early win">
      <div className="fin__head">
        {count}
        <h3 title={title}>{title}</h3>
        {more}
      </div>
      {rest}
    </section>
  );
  return (
    <section className={`fin fin--strip ${look}`} style={style} aria-label="Countdown to an early win">
      <button type="button" className="fin__strip" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
        {count}
        <strong>{title}</strong>
        <Icon name={open ? 'chevronUp' : 'chevronDown'} size={16} />
      </button>
      {open && <div id={id} className="fin__more">{rest}{more}</div>}
    </section>
  );
};
