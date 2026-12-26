import { dayName } from '../features/career/names';
import { ladderRulesOf, modifiersOf } from '../game/modifiers';
import { hasTreaty } from '../game/operations';
import type { GameState } from '../types/game';
import { Icon } from '../ui/Icon';
import type { IconName } from '../ui/Icon';
import { openPanel } from './store';
import './MatchRules.css';

interface Special {
  key: string;
  icon: IconName;
  name: string;
  text: string;
}

/** Is there still a paper that says so? */
const isAllied = (game: GameState): boolean => !!game.ally && hasTreaty(game, game.playerFaction, game.ally);

/** What makes this match different from an ordinary one, in full sentences. */
const specialsOf = (game: GameState): Special[] => [
  ...(game.daily ? [{
    key: 'daily',
    icon: 'season' as const,
    name: `Daily operation, ${dayName(game.daily)}`,
    text: 'Everyone who plays this date gets the same match. The first attempt you finish is your result of the day.',
  }] : []),
  ...(game.ally ? [{
    key: 'ally',
    icon: 'handshake' as const,
    name: `${isAllied(game) ? 'Ally' : 'Former ally'}: ${game.factions[game.ally].shortName}`,
    text: 'You signed a treaty before the first turn. It is filed under Economy, Contracts.',
  }] : []),
  ...modifiersOf(game).map(({ id, name, text }) => ({ key: id, icon: 'dice' as const, name, text })),
  ...ladderRulesOf(game).map(({ rank, name, text }) => ({
    key: `rank-${rank}`, icon: 'chevronUp' as const, name: `Ladder rank ${rank}: ${name}`, text,
  })),
];

/** The same in as few words as fit in the top bar. Empty for an ordinary match. */
const inShort = (game: GameState): string => {
  const count = modifiersOf(game).length;
  const kind = game.daily ? 'Daily' : game.ladderRank ? `Rank ${game.ladderRank}` : '';
  if (kind) return count ? `${kind} +${count}` : kind;
  return count === 0 ? isAllied(game) ? game.factions[game.ally!].shortName : '' : count === 1 ? '1 modifier' : `${count} modifiers`;
};

/** Special rules, each with what it does. Shows nothing in an ordinary match. */
export const MatchRulesList: React.FC<{ game: GameState }> = ({ game }) => {
  const specials = specialsOf(game);
  if (specials.length === 0) return null;
  return (
    <ul className="match-rules" aria-label="Rules of this match">
      {specials.map(({ key, icon, name, text }) => (
        <li key={key}>
          <Icon name={icon} size={18} />
          <span><strong>{name}</strong>{text}</span>
        </li>
      ))}
    </ul>
  );
};

export const MatchRulesPanel: React.FC<{ game: GameState }> = ({ game }) => (
  <>
    <h2 className="match-rules-title">Rules of this match</h2>
    <MatchRulesList game={game} />
  </>
);

/** The reminder in the top bar. It opens the list. */
export const MatchRulesChip: React.FC<{ game: GameState }> = ({ game }) => {
  const label = inShort(game);
  if (!label) return null;
  const special = !!game.daily || !!game.ladderRank || modifiersOf(game).length > 0;
  return (
    <button
      // Next to a pair of shaking hands the name alone will do.
      aria-label={special ? undefined : `Ally: ${label}`}
      className="match-rules-chip"
      onClick={() => openPanel('rules')}
      title={specialsOf(game).map(({ name, text }) => `${name}: ${text}`).join('\n')}
    >
      <Icon name={game.daily ? 'season' : special ? 'dice' : 'handshake'} size={16} />
      {label}
    </button>
  );
};
