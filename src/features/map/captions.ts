import type { FactionId, GameState } from '../../types/game';

export interface CaptionPart {
  text: string;
  faction?: FactionId;
}

/** "A, B and C", or "A, B and 3 more". */
export const list = (names: string[]): string => {
  const unique = [...new Set(names)];
  if (unique.length > 3) return `${unique.slice(0, 2).join(', ')} and ${unique.length - 2} more`;
  return unique.length < 2 ? (unique[0] ?? '') : `${unique.slice(0, -1).join(', ')} and ${unique[unique.length - 1]}`;
};

export const factionName = (state: GameState, id: FactionId): string => state.factions[id]?.shortName ?? id;

const nameTag = (state: GameState, id: FactionId): CaptionPart =>
  ({ text: factionName(state, id).toUpperCase(), faction: id });

export const caption = (state: GameState, actor: FactionId, rest: string, target?: FactionId | null, tail = ''): CaptionPart[] => [
  nameTag(state, actor),
  { text: rest },
  ...(target ? [nameTag(state, target)] : []),
  ...(tail ? [{ text: tail }] : []),
];

/** A headline with the acting faction's name in its colour. */
export const fromTitle = (state: GameState, actor: FactionId | 'world', title: string): CaptionPart[] => {
  if (actor === 'world') return [{ text: title }];
  const name = factionName(state, actor);
  return title.startsWith(`${name} `) ? [nameTag(state, actor), { text: title.slice(name.length + 1) }] : [{ text: title }];
};

/** Actions that go into one line: "RUSSIA moves forces to Kara Sea and Laptev Sea". */
export type GroupKind = 'claim' | 'build' | 'move' | 'work' | 'threat' | 'project' | 'contest' | 'support' | 'landmark';

export const GROUP_WORDS: Record<GroupKind, (names: string) => string> = {
  claim: n => `claims ${n}`,
  build: n => `reinforces ${n}`,
  move: n => `moves forces to ${n}`,
  work: n => `is at work in ${n}`,
  threat: n => `is massing next to ${n}`,
  project: n => `builds on a grand project in ${n}`,
  contest: n => `leads the contest for ${n}`,
  landmark: n => `opens something large and useless in ${n}`,
  support: n => `campaigns for support in ${n}`,
};

/** The same without places, for the line that sums up everything small. */
export const SHORT_WORDS: Record<GroupKind | 'intent', string> = {
  claim: 'claims a zone', build: 'builds up', move: 'moves forces', work: 'is at work', threat: 'is massing',
  project: 'builds a grand project', contest: 'leads a contest', support: 'campaigns for support',
  landmark: 'opens a landmark',
  intent: 'changes its plans',
};

export const captionText = (parts: CaptionPart[]): string => parts.map(p => p.text).join(' ');

/** The first sentence, for the news card. */
export const firstSentence = (text: string): string => /^.*?[.!?](?=\s|$)/.exec(text)?.[0] ?? text;
