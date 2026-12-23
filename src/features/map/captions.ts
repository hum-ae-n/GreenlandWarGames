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

export const UNIT_WORDS: Record<string, string> = {
  surface_fleet: 'a surface fleet', submarine: 'a submarine', aircraft: 'an air wing', ground_forces: 'ground forces',
  icebreaker_combat: 'an armed icebreaker', missile_battery: 'a missile battery',
};

/** Actions that go into one line: "RUSSIA moves forces to Kara Sea and Laptev Sea". */
export type GroupKind = 'claim' | 'build' | 'move' | 'work' | 'threat';

export const GROUP_WORDS: Record<GroupKind, (names: string) => string> = {
  claim: n => `claims ${n}`,
  build: n => `reinforces ${n}`,
  move: n => `moves forces to ${n}`,
  work: n => `is at work in ${n}`,
  threat: n => `is massing next to ${n}`,
};

export const captionText = (parts: CaptionPart[]): string => parts.map(p => p.text).join(' ');

/** The first sentence, for the news card. */
export const firstSentence = (text: string): string => /^.*?[.!?](?=\s|$)/.exec(text)?.[0] ?? text;
