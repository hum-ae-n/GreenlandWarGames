// The contested objective: what is at stake, who is ahead, how long is left and what adds to the score.
import type { CSSProperties } from 'react';
import {
  FLASHPOINT_RULES, flashpointLeader, flashpointParts, flashpointStandings, flashpointTurnsLeft, openFlashpoints,
} from '../../game/flashpoints';
import type { Flashpoint } from '../../game/flashpoints';
import type { GameSession } from '../../game/session';
import type { GameState } from '../../types/game';
import { factionColor } from '../../ui/factionVisuals';
import { Icon } from '../../ui/Icon';
import { Emblem } from '../acts/Emblem';
import { More } from '../feedback/More';
import { CountUp } from '../juice';
import { Fold } from '../opportunities/Fold';
import './projects.css';

const standingLine = (game: GameState, flashpoint: Flashpoint): string => {
  const leader = flashpointLeader(flashpoint);
  if (leader === game.playerFaction) return 'You are ahead.';
  if (leader) return `${game.factions[leader].shortName} is ahead.`;
  return Object.keys(flashpoint.score).length > 0 ? 'Level. A tie goes to nobody.' : 'Nobody has scored yet.';
};

/** Filled segments for the turns left, so the time can be read without the number. */
const Countdown: React.FC<{ left: number; total: number }> = ({ left, total }) => (
  <span className={`fp-clock${left <= 1 ? ' fp-clock-last' : ''}`} role="img" aria-label={`${left} ${left === 1 ? 'turn' : 'turns'} left`}>
    <b aria-hidden="true">{left}</b>
    <span aria-hidden="true">{left === 1 ? 'last turn' : 'turns left'}</span>
    <span className="fp-ticks" aria-hidden="true">
      {Array.from({ length: Math.max(left, total) }, (_, i) => <i key={i} className={i < left ? 'on' : ''} />)}
    </span>
  </span>
);

interface CardProps {
  game: GameState;
  flashpoint: Flashpoint;
  onShowZone?: (zoneId: string) => void;
}

const OpenCard: React.FC<CardProps> = ({ game, flashpoint, onShowZone }) => {
  const me = game.playerFaction;
  const left = flashpointTurnsLeft(game, flashpoint);
  const rows = flashpointStandings(game, flashpoint);
  const top = Math.max(1, ...rows.map(r => r.points + r.adding));
  const zone = game.zones[flashpoint.zoneId];
  const mine = flashpointParts(game, me, flashpoint.zoneId);
  return (
    <article className={`fp-card${left <= 1 ? ' fp-card-last' : ''}`} aria-labelledby={`fp-${flashpoint.id}`}>
      <header className="fp-head">
        <div>
          <span className="fp-kicker"><Icon name="contest" size={16} />Contested zone</span>
          <h3 id={`fp-${flashpoint.id}`}>{flashpoint.title}</h3>
        </div>
        <Countdown left={left} total={flashpoint.endsTurn - flashpoint.startedTurn + 1} />
      </header>
      <p className="fp-prize"><Icon name="trophy" size={18} /><strong>{flashpoint.prize}</strong></p>

      <ol className="fp-table" aria-label="Score">
        {rows.map(row => (
          <li key={row.faction} style={{ '--gp-lane': factionColor(row.faction) } as CSSProperties}>
            <span className="fp-name">{row.faction === me ? 'You' : game.factions[row.faction].shortName}</span>
            <span className="fp-bar" aria-hidden="true">
              <i style={{ width: `${(row.points / top) * 100}%` }} />
              <i className="fp-bar-next" style={{ width: `${(row.adding / top) * 100}%` }} />
            </span>
            <span className="fp-score"><CountUp value={row.points} silent />{row.adding > 0 && <small> +{row.adding}</small>}</span>
          </li>
        ))}
      </ol>
      <p className="fp-standing"><strong>{standingLine(game, flashpoint)}</strong></p>
      <More about={flashpoint.title}>
        <p>{flashpoint.text}</p>
        <p>
          {mine.length > 0
            ? `This turn adds ${mine.reduce((sum, p) => sum + p.points, 0)} for you: ${mine.map(p => `${p.points} ${p.label}`).join(', ')}.`
            : `You score nothing in ${zone.name} yet.`}
        </p>
        <p>{FLASHPOINT_RULES}</p>
      </More>
      {onShowZone && (
        <button type="button" className="gp-show" onClick={() => onShowZone(flashpoint.zoneId)}>
          <Icon name="locate" size={18} />Show {zone.name} on the map
        </button>
      )}
    </article>
  );
};

/** Shown for one turn after it is settled, so nobody misses how it ended. */
const Settled: React.FC<{ game: GameState; flashpoint: Flashpoint }> = ({ game, flashpoint }) => {
  const { winner } = flashpoint;
  const won = winner === game.playerFaction;
  const zone = game.zones[flashpoint.zoneId].name;
  return (
    <p className={`fp-settled${won ? ' fp-settled-won' : ''}`}>
      <Icon name={won ? 'trophy' : 'contest'} size={18} />
      <span>
        {won ? <>You won {zone}: {flashpoint.prize}.</>
          : winner ? <>{game.factions[winner].shortName} won {zone}.</>
            : <>Nobody won {zone}. The prize is withdrawn.</>}
      </span>
    </p>
  );
};

export interface FlashpointCardProps {
  session: GameSession;
  onShowZone?: (zoneId: string) => void;
}

export const FlashpointCard: React.FC<FlashpointCardProps> = ({ session, onShowZone }) => {
  const { game } = session;
  if (game.outcome) return null;
  const open = openFlashpoints(game);
  const settled = (game.flashpoints ?? []).filter(f => f.winner !== undefined && f.endsTurn === game.turn - 1);
  if (open.length === 0 && settled.length === 0) return null;
  return (
    <section className="fp" aria-label="Contested zone">
      {settled.map(f => <Settled key={f.id} game={game} flashpoint={f} />)}
      {open.map(f => {
        const left = flashpointTurnsLeft(game, f);
        const rows = flashpointStandings(game, f);
        const mine = rows.find(r => r.faction === game.playerFaction);
        const rival = rows.filter(r => r.faction !== game.playerFaction).sort((a, b) => b.points - a.points)[0];
        return (
          <Fold
            key={f.id} icon="contest" title={f.title} accent="var(--alert)" urgent={left <= 1} guide="contest"
            badge={<><Icon name="clock" size={14} />{left}<span className="sign__sr"> {left === 1 ? 'turn' : 'turns'} left</span></>}
            note={(
              <span className="gp-note">
                <span className="sign__sr">You </span><b>{mine?.points ?? 0}{mine?.adding ? ` +${mine.adding}` : ''}</b>
                {rival && <><Emblem faction={rival.faction} size={16} /><span className="sign__sr">{game.factions[rival.faction].shortName} </span>{rival.points}{rival.adding ? ` +${rival.adding}` : ''}</>}
              </span>
            )}
          >
            <OpenCard game={game} flashpoint={f} onShowZone={onShowZone} />
          </Fold>
        );
      })}
    </section>
  );
};
