import { useId, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { Icon } from '../../ui/Icon';
import type { IconName } from '../../ui/Icon';
import './Fold.css';

export interface FoldProps {
  icon: IconName;
  /** Stands in for the icon, such as the emblem of a power. */
  mark?: ReactNode;
  title: string;
  /** The state of things in a few words, numbers first. */
  note: ReactNode;
  /** What is at the right: a clock, points, a price. */
  badge?: ReactNode;
  /** Colour of the edge and the icon. */
  accent?: string;
  /** It ends this turn, or a rival is about to win it. */
  urgent?: boolean;
  /** Open from the start, for what needs an answer now. */
  open?: boolean;
  /** The marker the guide looks for. */
  guide?: string;
  /** The id of the offer inside. Whoever leads to an offer finds it by this, never by its words. */
  offer?: string;
  children: ReactNode;
}

/** One line that says how something stands. The whole card is one press away. */
export const Fold: React.FC<FoldProps> = ({ icon, mark, title, note, badge, accent, urgent, open: first = false, guide, offer, children }) => {
  const [open, setOpen] = useState(first);
  const id = useId();
  return (
    <div className={`fold${open ? ' is-open' : ''}${urgent ? ' is-urgent' : ''}`} data-guide={guide} data-offer={offer} style={accent ? { '--fold': accent } as CSSProperties : undefined}>
      <button type="button" className="fold__head" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
        {mark ?? <Icon name={icon} size={20} />}
        <span className="fold__copy">
          <strong>{title}</strong>
          <small>{note}</small>
        </span>
        {badge && <span className="fold__badge">{badge}</span>}
        <Icon name="chevronRight" size={16} />
      </button>
      <div id={id} className="fold__body" hidden={!open}>{open && children}</div>
    </div>
  );
};
