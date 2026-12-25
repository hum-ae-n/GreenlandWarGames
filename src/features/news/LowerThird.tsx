import { useMemo } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { press } from './edition';
import type { Edition } from './edition';
import { useLate } from './late';
import { OUTLETS } from './outlets';
import './LowerThird.css';

/** The lead story as a broadcast: a live picture with the outlet and headline across it, and a second opinion. */
export const LowerThird: React.FC<{ edition: Edition; still?: boolean; children?: ReactNode }> = ({
  edition, still = false, children,
}) => {
  const words = useLate(press);
  // Whoever set the page may have been quicker than the headlines.
  const { lead, echoes } = useMemo(() => (words && edition.reprint ? edition.reprint() : edition), [edition, words]);
  if (!lead) return null;
  const outlet = OUTLETS[lead.outlet];
  const echo = echoes[0];
  return (
    <section className={`third${still ? ' third--still' : ''}`} aria-label="Lead story" style={{ '--outlet': outlet.color } as CSSProperties}>
      {words ? <words.NewsScene kind={lead.kind} color={lead.color} still={still} className="third__scene" />
        : <div className="third__scene third__wait" aria-hidden="true"><span>The picture is coming by boat</span></div>}
      <div className="third__copy">
        <div className="third__bar">
          <span className="third__outlet">{outlet.name}</span>
          {children}
        </div>
        <h3 className="third__headline">{lead.headline}</h3>
        {echo && (
          <p className="third__echo">
            <b style={{ color: OUTLETS[echo.outlet].color }}>{OUTLETS[echo.outlet].short}</b> {echo.headline}
          </p>
        )}
      </div>
    </section>
  );
};
