import { LAST_OF_THE_ICE, lastWordsOf } from '../features/leaders/lastWords';
import type { LastWord } from '../features/leaders/lastWords';
import { getLeaderForFaction } from '../game/leaders';
import type { GameSession } from '../game/session';
import { endName } from '../game/victory';
import { choose, fill, keep, memoryOf } from './leaderLines';
import type { LeaderLine } from './moments';

/** The last word of the match: the winner's, or the runner-up's when the player has won. Null when nobody is left to talk. */
export const endingLine = ({ game }: GameSession): LeaderLine | null => {
  const { outcome } = game;
  if (!outcome || outcome.type === 'nuclear_apocalypse') return null;
  const memory = memoryOf(game);
  const { type, turn, winner, runnerUp, result } = outcome;
  const won = result === 'victory';
  const speaker = won ? runnerUp : winner;
  const leaderId = type === 'climate_catastrophe' ? 'indigenous_elder' : speaker && getLeaderForFaction(speaker);
  if (!leaderId || (type !== 'climate_catastrophe' && speaker === game.playerFaction)) return null;
  const cause: LastWord = type === 'regime_collapse' ? 'collapse' : type === 'total_defeat' ? 'driven'
    : won ? (type === 'points' ? 'outcounted' : 'beaten') : type === 'points' ? 'points' : 'goal';
  const x = type === 'climate_catastrophe' ? 'the ice' : cause === 'collapse' || cause === 'driven' ? endName(type).toLowerCase() : endName(type);
  const pointsOf = (id: typeof winner): number => (id ? Math.round(game.factions[id].victoryPoints) : 0);
  const me = game.playerFaction;
  // Between the player and whoever speaks: that is what they have on their mind.
  const gap = Math.abs(pointsOf(won ? me : winner) - pointsOf(won ? speaker : me));
  const zones = Object.values(game.zones).filter(zone => zone.controller === winner).length;
  const message = keep(memory, `end:${type}:${turn}`, () => {
    const lines = type === 'climate_catastrophe' ? LAST_OF_THE_ICE : lastWordsOf(leaderId, cause, type);
    // Nobody boasts of a margin of one.
    const pool = gap > 1 ? lines : lines?.filter(line => !/\{g\}/i.test(line));
    return fill(choose(memory, `${leaderId}/end.${cause === 'goal' ? type : cause}`, pool, LAST_ANYONE[won ? 'lost' : 'won']), x)
      .replace(/\{t\}/g, String(turn)).replace(/\{g\}/gi, String(gap)).replace(/\{z\}/gi, String(zones));
  });
  return { leaderId, tone: won ? 'defeat' : type === 'climate_catastrophe' ? 'negotiation' : 'victory', message };
};

const LAST_ANYONE = {
  won: ['It is turn {t}, and {x} is how it ends. We are as surprised as you are.'],
  lost: ['{X}, on turn {t}. We had other plans for you. Well done.'],
} as const;
