// Achievements across matches. Each one is a number read from the profile and the number it has to reach.
import { LADDER, MODIFIERS } from '../../game/modifiers';
import type { IconName } from '../../ui/Icon';
import { WAYS_TO_WIN } from './names';
import type { Profile } from './profile';

export interface CareerAchievement {
  id: string;
  name: string;
  /** What to do. */
  text: string;
  icon: IconName;
  goal: number;
  /** What is counted, for the hint: "2 of 4 powers won with". */
  unit: string;
  value(profile: Profile): number;
}

const count = (key: string) => (p: Profile): number => p.counts[key] ?? 0;
const winsOfType = (type: (typeof WAYS_TO_WIN)[number]) => (p: Profile): number =>
  Object.values(p.wins).reduce((sum, byType) => sum + (byType?.[type] ?? 0), 0);
const prefixed = (p: Profile, prefix: string): number => Object.keys(p.counts).filter(k => k.startsWith(prefix)).length;

type Row = [id: string, name: string, text: string, icon: IconName, goal: number, unit: string, value: (p: Profile) => number];

export const careerAchievements = (): CareerAchievement[] => {
  const ranks = LADDER.length || 8;
  // With a short catalogue the goals shrink with it, so they stay reachable.
  const variety = Math.min(8, MODIFIERS.length || 8);
  const rows: Row[] = [
    ['first_match', 'Ice Legs', 'Finish a match.', 'anchor', 1, 'matches finished', p => p.played],
    ['veteran', 'Old Hand', 'Finish 10 matches.', 'clock', 10, 'matches finished', p => p.played],
    ['first_win', 'Top of the World', 'Win a match.', 'flag', 1, 'matches won', p => p.won],
    ['four_powers', 'Every Seat at the Table', 'Win with each of the four powers.', 'world', 4, 'powers won with',
      p => Object.keys(p.wins).length],
    ['win_hegemonic', 'Hegemon', 'Win by Arctic Hegemony.', 'crown', 1, 'such wins', winsOfType('hegemonic')],
    ['win_economic', 'The Richest Ice', 'Win by Economic Leadership.', 'coins', 1, 'such wins', winsOfType('economic')],
    ['win_diplomatic', 'Signed and Sealed', 'Win by Grand Alliance.', 'handshake', 1, 'such wins', winsOfType('diplomatic')],
    ['win_military', 'Unanswerable', 'Win by Military Supremacy.', 'swords', 1, 'such wins', winsOfType('military')],
    ['win_scientific', 'Peer Reviewed', 'Win by Climate Science Leadership.', 'eye', 1, 'such wins', winsOfType('scientific')],
    ['win_peace', 'Quiet Waters', 'Win by Arctic Peace.', 'dove', 1, 'such wins', winsOfType('nobel_peace')],
    ['win_points', 'On Points', 'Win by having the most points after the last turn.', 'trophy', 1, 'such wins', winsOfType('points')],
    ['all_roads', 'Many Roads North', 'Win in 4 different ways.', 'locate', 4, 'ways of winning used',
      p => WAYS_TO_WIN.filter(type => winsOfType(type)(p) > 0).length],
    ['from_behind', 'From the Back of the Pack', 'Win after being alone in last place on points at turn 8 or later.',
      'skip', 1, 'such wins', count('fromBehind')],
    ['quiet_win', 'Not a Shot Fired', 'Win without ever attacking.', 'shield', 1, 'such wins', count('quiet')],
    ['first_vote', 'By Popular Demand', 'Win a zone by a vote.', 'check', 1, 'zones won by vote', count('votes')],
    ['landslide', 'Landslide', 'Win 5 zones by vote, over any number of matches.', 'news', 5, 'zones won by vote', count('votes')],
    ['builder', 'Ribbon Cutter', 'Finish a grand project.', 'project', 1, 'projects finished', count('projects')],
    ['master_builder', 'City on the Ice', 'Finish 6 grand projects, over any number of matches.', 'city', 6,
      'projects finished', count('projects')],
    ['contender', 'First to the Scene', 'Win a contest for a zone.', 'contest', 1, 'contests won', count('contests')],
    ['contest_king', 'Always There', 'Win 8 contests, over any number of matches.', 'opportunity', 8, 'contests won',
      count('contests')],
    ['decorated', 'Decorated', 'Earn 6 different medals during matches.', 'trophy', 6, 'different medals earned',
      p => prefixed(p, 'medal:')],
    ['level_diplomat', 'Among Equals', 'Win on Diplomat or Commander.', 'handshake', 1, 'such wins',
      p => (p.counts['win:diplomat'] ?? 0) + (p.counts['win:commander'] ?? 0)],
    ['level_commander', 'Commander of the North', 'Win on Commander.', 'military', 1, 'such wins', count('win:commander')],
    ['ladder_first', 'First Rung', 'Win rank 1 of the ladder.', 'chevronUp', 1, 'ranks won', count('rank')],
    ['ladder_half', 'Halfway Up', `Win rank ${Math.ceil(ranks / 2)} of the ladder.`, 'chevronUp', Math.ceil(ranks / 2),
      'ranks won', count('rank')],
    ['ladder_top', 'Summit', `Win rank ${ranks} of the ladder.`, 'crown', ranks, 'ranks won', count('rank')],
    ['twist', 'With a Twist', 'Win with a modifier.', 'dice', 1, 'such wins', count('winMod')],
    ['triple_twist', 'Triple Twist', 'Win with three modifiers at once.', 'dice', 1, 'such wins', count('winThreeMods')],
    ['sampler', 'Tried Everything Once', `Finish matches with ${variety} different modifiers.`, 'seed', variety,
      'modifiers played', p => prefixed(p, 'mod:')],
    ['daily_first', 'Orders of the Day', 'Finish a daily operation.', 'season', 1, 'daily operations played', count('dailies')],
    ['daily_ten', 'Regular Posting', 'Finish 10 daily operations, on any days.', 'log', 10, 'daily operations played',
      count('dailies')],
    ['daily_win', 'Carried the Day', 'Win a daily operation.', 'check', 1, 'daily operations won', count('dailyWins')],
    ['many_endings', 'Seen How It Ends', 'See 6 different endings.', 'eye', 6, 'endings seen', p => p.endings.length],
  ];
  return rows.map(([id, name, text, icon, goal, unit, value]) => ({ id, name, text, icon, goal, unit, value }));
};

/** "2 of 4 powers won with". */
export const progressHint = (achievement: CareerAchievement, profile: Profile): string =>
  `${Math.min(achievement.goal, achievement.value(profile))} of ${achievement.goal} ${achievement.unit}`;
