import type { CSSProperties } from 'react';
import type { GameSession } from '../../game/session';
import { MAJOR_POWERS } from '../../game/victory';
import { FACTION_VISUALS } from '../../ui/factionVisuals';
import { Icon } from '../../ui/Icon';
import { dateOf, dateText, lastFinishedTurn, openingState } from './calendar';
import { editionFor, press } from './edition';
import type { Story } from './edition';
import { HexEmblem } from './HexEmblem';
import { useLate } from './late';
import { newsName } from './newsworthy';
import type { Owners } from './newsworthy';
import { OUTLETS } from './outlets';
import './FrontPage.css';

const SMALL_STORIES = 3;

/** How the ice moved during a turn, or null when the record does not say. */
export const iceReport = ({ game }: GameSession, turn: number): { ice: number; change: number | null } => {
  const records = game.turnHistory ?? [];
  const record = records.find(r => r.turn === turn);
  const before = turn === 1 ? Math.round(openingState(game).globalIceExtent) : records.find(r => r.turn === turn - 1)?.ice;
  const ice = record?.ice ?? Math.round(game.globalIceExtent);
  return { ice, change: record && before !== undefined ? ice - before : null };
};

const iceText = ({ ice, change }: { ice: number; change: number | null }): string =>
  change === null || change === 0
    ? `Sea ice covers ${ice}%${change === 0 ? ', unchanged' : ''}.`
    : `Sea ice covers ${ice}%, ${change < 0 ? 'down' : 'up'} ${Math.abs(change)} ${Math.abs(change) === 1 ? 'point' : 'points'}.`;

const Small = ({ story }: { story: Story }) => (
  <article className="paper__small" style={{ '--story': story.color } as CSSProperties}>
    <h3>{story.headline}</h3>
    {story.text && <p>{story.text}</p>}
    <span>{OUTLETS[story.outlet].name}</span>
  </article>
);

/** The front page of any finished turn. The masthead belongs to whoever broke the lead story. */
export const FrontPage: React.FC<{ session: GameSession; turn: number; onTurn(turn: number): void }> = ({
  session, turn, onTurn,
}) => {
  const { game } = session;
  // Drawn again when the headlines arrive.
  useLate(press);
  const newest = lastFinishedTurn(game);
  if (newest < 1) {
    return (
      <div className="paper paper--blank">
        <h2>No paper yet</h2>
        <p>The first edition is printed when you end your first turn.</p>
      </div>
    );
  }

  const shown = Math.max(1, Math.min(newest, turn));
  const { lead, echoes, rest } = editionFor(session, shown);
  const outlet = OUTLETS[lead?.outlet ?? 'saltwind'];
  const record = game.turnHistory?.find(r => r.turn === shown);
  const owners: Owners = record?.owners ?? Object.fromEntries(Object.values(game.zones).map(z => [z.id, z.controller]));
  const table = record && [...MAJOR_POWERS].sort((a, b) => record.points[b] - record.points[a]);

  return (
    <div className="paper">
      <header className="paper__head">
        <p className="paper__motto">{outlet.motto}</p>
        <h2 className="paper__name">{outlet.name}</h2>
        <p className="paper__date">
          <span>{dateText(dateOf(game, shown))}</span>
          <span>Turn {shown}</span>
          <span>Front page</span>
        </p>
      </header>

      <div className="paper__body" key={shown}>
        <article className="paper__lead">
          <h3>{lead?.headline ?? 'A quiet season in the north'}</h3>
          <p>{lead ? lead.text : 'No flags were moved, no shots were fired and no ink was spilled.'}</p>
          {echoes.map(echo => (
            <blockquote key={echo.outlet}>
              <b>{OUTLETS[echo.outlet].name}</b> {echo.headline}
            </blockquote>
          ))}
        </article>

        <figure className="paper__picture">
          <HexEmblem
            owners={owners}
            zoneId={lead?.zoneId}
            label={`Map of who held each zone after turn ${shown}`}
          />
          <figcaption>
            {lead?.zoneId && game.zones[lead.zoneId] ? `Marked: ${game.zones[lead.zoneId].name}. ` : ''}
            Colours show who held each zone.
          </figcaption>
        </figure>

        {rest.length > 0 && (
          <div className="paper__more">
            {rest.slice(0, SMALL_STORIES).map(story => <Small key={story.id} story={story} />)}
          </div>
        )}

        <footer className="paper__foot">
          <p><Icon name="ice" size={16} /> {iceText(iceReport(session, shown))}</p>
          {table && (
            <p className="paper__table">
              {table.map(id => (
                <span key={id}><b>{newsName(id)}</b> {record.points[id]}<i style={{ background: FACTION_VISUALS[id].color }} /></span>
              ))}
            </p>
          )}
        </footer>
      </div>

      <nav className="paper__nav" aria-label="Other editions">
        <button className="ui-btn" disabled={shown <= 1} onClick={() => onTurn(shown - 1)}>
          <Icon name="chevronLeft" size={16} />Previous turn
        </button>
        <button className="ui-btn" disabled={shown >= newest} onClick={() => onTurn(shown + 1)}>
          Next turn<Icon name="chevronRight" size={16} />
        </button>
      </nav>
    </div>
  );
};
