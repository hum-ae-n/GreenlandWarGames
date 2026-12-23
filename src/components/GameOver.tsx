import { useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import type { FactionId } from '../types/game';
import { DIFFICULTIES, difficultyOf } from '../game/difficulty';
import type { EndType, MatchOutcome } from '../game/events';
import { trackOf } from '../game/history';
import { getLeaderReaction } from '../game/leaders';
import { RULES } from '../game/rules';
import type { GameSession } from '../game/session';
import { endName, standings } from '../game/victory';
import { getChiptuneEngine } from '../audio/ChiptuneEngine';
import { Burst } from '../features/juice';
import { Icon } from '../ui/Icon';
import type { IconName } from '../ui/Icon';
import { FACTION_VISUALS, factionColor } from '../ui/factionVisuals';
import { cosmeticRandom } from '../utils/random';
import { LEADER_NAMES, PixelPortrait } from './PixelArt';
import './GameOver.css';

interface GameOverProps {
  session: GameSession;
  onNewGame: () => void;
  onRematch: (seed: number) => void;
}

/** A win goes off twice: once with the headline, once when the table is up. */
const BURSTS_AT_MS = [500, 1500];

const END_ICONS: Record<EndType, IconName> = {
  hegemonic: 'world',
  economic: 'economy',
  diplomatic: 'influence',
  military: 'military',
  scientific: 'tech',
  nobel_peace: 'legitimacy',
  points: 'reputation',
  nuclear_apocalypse: 'nuclear',
  regime_collapse: 'warning',
  total_defeat: 'warning',
  climate_catastrophe: 'ice',
};

const HOW_WON: Record<Exclude<EndType, 'points' | 'nuclear_apocalypse' | 'climate_catastrophe' | 'regime_collapse' | 'total_defeat'>, string> = {
  hegemonic: `held ${RULES.end.hegemonicZones} zones for ${RULES.end.hegemonicTurns} turns`,
  economic: `out-earned every major power for ${RULES.end.economicTurns} turns`,
  diplomatic: `kept ${RULES.end.diplomaticTreaties} new treaties alive for ${RULES.end.diplomaticTurns} turns`,
  military: `left both main rivals with a fraction of its forces for ${RULES.end.militaryTurns} turns`,
  scientific: `finished ${RULES.end.scientificTechs} final-tier technologies with the world's trust`,
  nobel_peace: `kept every major power at cooperation for ${RULES.end.peaceTurns} turns`,
};

/** Headline and story of the ending, built only from the recorded outcome. */
const tell = (session: GameSession, o: MatchOutcome): { headline: string; story: string } => {
  const { game } = session;
  const name = (f: FactionId | null): string => (f ? game.factions[f].shortName : 'Nobody');
  const you = name(game.playerFaction);
  const mine = game.factions[game.playerFaction].victoryPoints;

  switch (o.type) {
    case 'nuclear_apocalypse':
      return { headline: 'Nobody wins', story: `${trackOf(game).nuclearWar?.cause ?? 'The missiles flew.'} The Arctic falls silent on turn ${o.turn}.` };
    case 'climate_catastrophe':
      return { headline: 'The ice is gone', story: `On turn ${o.turn} the last of the Arctic ice melted. There was nothing left to lead.` };
    case 'regime_collapse':
      return { headline: 'Your government falls', story: `Legitimacy reached 0 on turn ${o.turn}. ${name(o.winner)} is left leading the Arctic.` };
    case 'total_defeat':
      return { headline: 'Driven from the Arctic', story: `By turn ${o.turn} ${you} had no zones and no forces left. ${name(o.winner)} is left leading the Arctic.` };
    case 'points': {
      if (o.result === 'victory')
        return { headline: 'You lead the Arctic', story: `After ${o.turn} turns ${you} finished ${o.margin} points ahead of ${name(o.runnerUp)}.` };
      const gap = game.factions[o.winner!].victoryPoints - mine;
      return o.runnerUp === game.playerFaction
        ? { headline: o.margin <= 60 ? 'So close' : 'Second place', story: `${name(o.winner)} finished first, ${o.margin} points ahead of you. Only one rival did better.` }
        : { headline: `${name(o.winner)} leads the Arctic`, story: `After ${o.turn} turns ${name(o.winner)} finished first, ${gap} points ahead of you.` };
    }
    default:
      return o.result === 'victory'
        ? { headline: `You win: ${endName(o.type)}`, story: `${you} ${HOW_WON[o.type]} and sealed the match on turn ${o.turn}.` }
        : { headline: `${name(o.winner)} wins`, story: `${name(o.winner)} ${HOW_WON[o.type]} and sealed the match on turn ${o.turn}.` };
  }
};

const Snow: React.FC = () => {
  const flakes = useMemo(
    () => Array.from({ length: 36 }, (_, id) => ({
      id,
      style: {
        left: `${cosmeticRandom(0, 100)}%`,
        '--size': `${cosmeticRandom(2, 6)}px`,
        '--drift': `${cosmeticRandom(-60, 60)}px`,
        animationDuration: `${cosmeticRandom(9, 20)}s`,
        animationDelay: `${cosmeticRandom(-20, 0)}s`,
      } as CSSProperties,
    })),
    []
  );
  return (
    <div className="ending__snow" aria-hidden="true">
      {flakes.map(f => <i key={f.id} style={f.style} />)}
    </div>
  );
};

export const GameOver: React.FC<GameOverProps> = ({ session, onNewGame, onRematch }) => {
  const { game } = session;
  const { outcome } = game;
  const heading = useRef<HTMLHeadingElement>(null);
  const [copied, setCopied] = useState(false);
  const [burst, setBurst] = useState(0);
  const result = outcome?.result;
  const leader = outcome?.winner ? FACTION_VISUALS[outcome.winner].leader : null;
  const quote = useMemo(() => (leader ? getLeaderReaction(leader, 'victory') : null), [leader]);

  useEffect(() => {
    heading.current?.focus();
    if (!result) return;
    try {
      getChiptuneEngine().setMood(result);
    } catch {
      // Music is decoration; the ending works without it.
    }
  }, [result]);

  useEffect(() => {
    if (result !== 'victory') return;
    const timers = BURSTS_AT_MS.map(ms => window.setTimeout(() => setBurst(n => n + 1), ms));
    return () => timers.forEach(timer => window.clearTimeout(timer));
  }, [result]);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);

  if (!outcome) return null;

  const seed = game.rng?.seed ?? 0;
  const { headline, story } = tell(session, outcome);
  const difficulty = DIFFICULTIES.find(d => d.id === difficultyOf(game));
  const table = standings(game);
  const top = Math.max(1, table[0].points);
  const mood = outcome.type === 'nuclear_apocalypse' ? 'nuclear'
    : outcome.type === 'climate_catastrophe' ? 'climate' : outcome.result;

  const copySeed = (): void => {
    navigator.clipboard?.writeText(String(seed)).then(() => setCopied(true), () => undefined);
  };

  return (
    <main
      className={`ending ending--${mood}`}
      style={{ '--winner': factionColor(outcome.winner) } as CSSProperties}
    >
      {mood !== 'nuclear' && mood !== 'climate' && <Snow />}
      <div className="ending__stage">
        <header className="ending__head">
          <span className="ending__emblem juice-host">
            <Icon name={END_ICONS[outcome.type]} size={40} />
            <Burst run={burst} tone="gold" size="large" />
          </span>
          <p className="ending__result">
            {outcome.result === 'victory' ? 'Victory' : 'Defeat'} · {endName(outcome.type)}
            {difficulty && <span title={difficulty.summary}> · {difficulty.name}</span>}
          </p>
          <h1 className="ending__title" ref={heading} tabIndex={-1}>{headline}</h1>
          <p className="ending__story">{story}</p>
        </header>

        {leader && quote && (
          <figure className="ending__winner">
            <PixelPortrait leader={leader} size={88} />
            <blockquote>
              <p>“{quote}”</p>
              <cite>{LEADER_NAMES[leader]}, {game.factions[outcome.winner!].name}</cite>
            </blockquote>
          </figure>
        )}

        <table className="ending__table">
          <caption>Final points of the major powers</caption>
          <thead>
            <tr>
              <th scope="col">Rank</th>
              <th scope="col">Power</th>
              <th scope="col">Zones</th>
              <th scope="col">Points</th>
            </tr>
          </thead>
          <tbody>
            {table.map((row, i) => (
              <tr
                key={row.faction}
                className={row.faction === game.playerFaction ? 'is-you' : undefined}
                style={{ '--row': factionColor(row.faction), '--share': row.points / top, '--order': i } as CSSProperties}
              >
                <td>{i + 1}</td>
                <th scope="row">
                  <span className="ending__name">
                    {game.factions[row.faction].shortName}
                    {row.faction === game.playerFaction && <small>You</small>}
                    {row.faction === outcome.winner && <small className="is-winner">Winner</small>}
                  </span>
                  <span className="ending__bar" aria-hidden="true" />
                </th>
                <td>{row.zones}</td>
                <td>{row.points}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="ending__actions">
          <button type="button" className="ending__button ending__button--main" onClick={() => onRematch(seed)}>
            Rematch, same seed
          </button>
          <button type="button" className="ending__button" onClick={onNewGame}>New game</button>
        </div>
        <p className="ending__seed">
          Seed <code>{seed}</code>
          <button type="button" onClick={copySeed}>{copied ? 'Copied' : 'Copy'}</button>
        </p>
      </div>
    </main>
  );
};
