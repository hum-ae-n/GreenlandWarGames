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
    ['first_match', 'Ice Legs', 'Finish a match. The ice will not remember you, but the seals took notes.', 'anchor', 1, 'matches finished', p => p.played],
    ['veteran', 'Old Hand', 'Finish 10 matches. You now say "in my day" about last week.', 'clock', 10, 'matches finished', p => p.played],
    ['first_win', 'Top of the World', 'Win a match. The view is excellent. There is nobody up there to tell.', 'flag', 1, 'matches won', p => p.won],
    ['four_powers', 'Every Seat at the Table', 'Win with each of the four powers. You have now been betrayed by yourself from every side.', 'world', 4, 'powers won with',
      p => Object.keys(p.wins).length],
    ['win_hegemonic', 'Hegemon', 'Win by Arctic Hegemony. All that ice, and nowhere warm to sit.', 'crown', 1, 'such wins', winsOfType('hegemonic')],
    ['win_economic', 'The Richest Ice', 'Win by Economic Leadership. Money does not melt. It has asked not to be tested.', 'coins', 1, 'such wins', winsOfType('economic')],
    ['win_diplomatic', 'Signed and Sealed', 'Win by Grand Alliance. A room full of friends, one pen, no idea who has it.', 'handshake', 1, 'such wins', winsOfType('diplomatic')],
    ['win_military', 'Unanswerable', 'Win by Military Supremacy. Nobody argues any more. It has become rather quiet at dinner.', 'swords', 1, 'such wins', winsOfType('military')],
    ['win_scientific', 'Peer Reviewed', 'Win by Climate Science Leadership. Reviewer two still has concerns.', 'eye', 1, 'such wins', winsOfType('scientific')],
    ['win_peace', 'Quiet Waters', 'Win by Arctic Peace. No statue. The general has taken it personally.', 'dove', 1, 'such wins', winsOfType('nobel_peace')],
    ['win_points', 'On Points', 'Win by having the most points after the last turn. History is written by whoever can add.', 'trophy', 1, 'such wins', winsOfType('points')],
    ['all_roads', 'Many Roads North', 'Win in 4 different ways. Three of them were an accident, and you call it range.', 'locate', 4, 'ways of winning used',
      p => WAYS_TO_WIN.filter(type => winsOfType(type)(p) > 0).length],
    ['from_behind', 'From the Back of the Pack', 'Win after being alone in last place on points at turn 8 or later. The speech for the other case was better.',
      'skip', 1, 'such wins', count('fromBehind')],
    ['quiet_win', 'Not a Shot Fired', 'Win without ever attacking. The army has asked whether you know that it exists.', 'shield', 1, 'such wins', count('quiet')],
    ['first_vote', 'By Popular Demand', 'Win a zone by a vote. They liked the soup.', 'check', 1, 'zones won by vote', count('votes')],
    ['landslide', 'Landslide', 'Win 5 zones by vote, over any number of matches. The losers have congratulated themselves.', 'news', 5, 'zones won by vote', count('votes')],
    ['builder', 'Ribbon Cutter', 'Finish a grand project. The scissors were on time. This is a first.', 'project', 1, 'projects finished', count('projects')],
    ['master_builder', 'City on the Ice', 'Finish 6 grand projects, over any number of matches. One of them still has an open door that nobody can explain.', 'city', 6,
      'projects finished', count('projects')],
    ['contender', 'First to the Scene', 'Win a contest for a zone. The prize was mostly wind.', 'contest', 1, 'contests won', count('contests')],
    ['contest_king', 'Always There', 'Win 8 contests, over any number of matches. The others now hold theirs while you are asleep.', 'opportunity', 8, 'contests won',
      count('contests')],
    ['decorated', 'Decorated', 'Earn 6 different medals during matches. You jingle now. Submarines can hear you.', 'trophy', 6, 'different medals earned',
      p => prefixed(p, 'medal:')],
    ['level_diplomat', 'Among Equals', 'Win on Diplomat or Commander. Your rivals had read the manual, and so had somebody on your side.', 'handshake', 1, 'such wins',
      p => (p.counts['win:diplomat'] ?? 0) + (p.counts['win:commander'] ?? 0)],
    ['level_commander', 'Commander of the North', 'Win on Commander. Three governments are asking who let this happen.', 'military', 1, 'such wins', count('win:commander')],
    ['ladder_first', 'First Rung', 'Win rank 1 of the ladder. It is icy, and it only gets narrower.', 'chevronUp', 1, 'ranks won', count('rank')],
    ['ladder_half', 'Halfway Up', `Win rank ${Math.ceil(ranks / 2)} of the ladder. Do not look down. Do not look up either.`, 'chevronUp', Math.ceil(ranks / 2),
      'ranks won', count('rank')],
    ['ladder_top', 'Summit', `Win rank ${ranks} of the ladder. There is no rank after it. We checked, because you will ask.`, 'crown', ranks, 'ranks won', count('rank')],
    ['twist', 'With a Twist', 'Win with a modifier. You asked for it to be stranger, and then you coped.', 'dice', 1, 'such wins', count('winMod')],
    ['triple_twist', 'Triple Twist', 'Win with three modifiers at once. A normal match now makes you nervous.', 'dice', 1, 'such wins', count('winThreeMods')],
    ['sampler', 'Tried Everything Once', `Finish matches with ${variety} different modifiers. The storm says hello.`, 'seed', variety,
      'modifiers played', p => prefixed(p, 'mod:')],
    ['daily_first', 'Orders of the Day', 'Finish a daily operation. Everybody else had the same day, and also blamed the weather.', 'season', 1, 'daily operations played', count('dailies')],
    ['daily_ten', 'Regular Posting', 'Finish 10 daily operations, on any days. They have given you a mug, and a shelf for the mug.', 'log', 10, 'daily operations played',
      count('dailies')],
    ['daily_win', 'Carried the Day', 'Win a daily operation. Put it in your diary. It was already in the diary.', 'check', 1, 'daily operations won', count('dailyWins')],
    ['now_ours', 'Now Ours', 'Lose a zone by a vote and win the match anyway. You had said all along that you won that vote.', 'flag', 1, 'such wins',
      count('nowOurs')],
    ['no_timeline', 'No Timeline', 'Reach the end of a match with an announced base that never got a date. It will be ready soon.', 'clock', 1, 'bases without a date',
      count('noTimeline')],
    ['step_eleven', 'Step Eleven', 'Give 11 orders to extract resources, over any number of matches. Greenland counts eleven steps to a barrel, and you have now paid for the cake eleven times.',
      'project', 11, 'extraction orders', count('extractions')],
    ['scenario_three', 'To the Letter', 'Earn all three stars in a scenario. Somebody above has read your report, and is now looking for the mistake.', 'objectives', 3, 'stars in one scenario',
      p => Math.max(0, ...Object.values(p.scenarios))],
    ['scenario_all', 'Four Different Ministries', 'Earn a star in each of the 4 scenarios. You have now followed orders for everybody, which is one way of being neutral.', 'files', 4,
      'scenarios with a star', p => Object.values(p.scenarios).filter(stars => stars > 0).length],
    ['many_endings', 'Seen How It Ends', 'See 6 different endings. Two of them were your fault, and one was beautiful.', 'eye', 6, 'endings seen', p => p.endings.length],
  ];
  return rows.map(([id, name, text, icon, goal, unit, value]) => ({ id, name, text, icon, goal, unit, value }));
};

/** "2 of 4 powers won with". */
export const progressHint = (achievement: CareerAchievement, profile: Profile): string =>
  `${Math.min(achievement.goal, achievement.value(profile))} of ${achievement.goal} ${achievement.unit}`;
