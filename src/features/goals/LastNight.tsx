// "-35 or +20 tonight. Russia 12 ahead, EU 8 behind." One line over the goals of the last two evenings, and what it is made of behind "More".
import type { FC } from 'react';
import type { GameSession } from '../../game/session';
import { Icon } from '../../ui/Icon';
import type { IconName } from '../../ui/Icon';
import { More } from '../feedback/More';
import { lastNightOf, signed } from './tonight';
import type { Stake } from './tonight';

const ICONS: Record<Stake['kind'], IconName> = { vote: 'flag', contest: 'contest', project: 'objectives', attack: 'threat', treaty: 'handshake' };

const Points: FC<{ n: number }> = ({ n }) => <b className={n < 0 ? 'is-down' : 'is-up'}>{signed(n)}</b>;

/** `bare` is the line alone, for a closed strip: a tap on the strip opens the rest. */
export const LastNight: FC<{ session: GameSession; bare?: boolean; onShowZone?(zoneId: string): void }> = ({ session, bare = false, onShowZone }) => {
  const night = lastNightOf(session);
  if (!night) return null;
  const { line, stakes, left } = night;
  const [risk, gaps] = line.split('. ');
  return (
    <div className="gt-night" data-night>
      <p><Icon name="clock" size={16} /><span><strong>{risk}.</strong> {gaps}</span></p>
      {!bare && (
        <More about="tonight" small>
          {left && <p className="gt-night__none">{left}</p>}
          {stakes.length === 0 ? !left && <p className="gt-night__none">History has the evening off. Points decide.</p> : (
            <ul>
              {stakes.map(({ kind, points, text, zoneId }) => {
                const row = <><Icon name={ICONS[kind]} size={15} /><Points n={points} /><span>{text}</span></>;
                return (
                  <li key={kind + text}>
                    {zoneId && onShowZone ? <button type="button" onClick={() => onShowZone(zoneId)}>{row}</button> : <span className="gt-night__row">{row}</span>}
                  </li>
                );
              })}
            </ul>
          )}
        </More>
      )}
    </div>
  );
};
