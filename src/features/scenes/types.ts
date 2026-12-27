import type { SceneSound } from '../../app/music';
import type { LandmarkId } from '../../game/landmarks';
import type { FactionId } from '../../types/game';
import type { IconName } from '../../ui/Icon';
import type { Painter } from '../title/stage';

/** The moments of a match that have a scene of their own, the rarest first. When several fall together the first of them is shown. */
export const SCENE_KINDS = ['battle', 'tension', 'act', 'ambition', 'route', 'broken', 'signed', 'zone', 'launch', 'landmark'] as const;
export type SceneKind = (typeof SCENE_KINDS)[number];

/** What a zone looks like from its flag: open water, ice, or land. */
export type Ground = 'sea' | 'ice' | 'coast';

/** What a scene shows. Plain values taken from the match, so that it can be painted without one. */
export type SceneSpec =
  | { kind: 'battle'; me: FactionId; foe: FactionId; zone: string; attacking: boolean }
  | { kind: 'tension'; me: FactionId; level: 3 | 2 | 1 }
  | { kind: 'act'; act: 2 | 3 }
  | { kind: 'ambition'; rival: FactionId; who: string; goal: string }
  | { kind: 'route'; route: string }
  | { kind: 'broken'; me: FactionId; other: FactionId; treaty: string; mine: boolean }
  | { kind: 'signed'; me: FactionId; other: FactionId; treaty: string }
  | { kind: 'zone'; me: FactionId; zone: string; ground: Ground; voted: boolean }
  | { kind: 'launch'; me: FactionId }
  | { kind: 'landmark'; me: FactionId; id: LandmarkId; name: string; ground: Ground };

export type SpecOf<K extends SceneKind> = Extract<SceneSpec, { kind: K }>;

/** Everything that is written on the screen, at most twelve words together. */
export interface SceneWords {
  /** A small label over the heading. */
  tag?: string;
  head: string;
  line: string;
  icon?: IconName;
  /** Whose colour the words have. */
  power?: FactionId;
}

export interface Looks {
  /** False when the player has turned flashes off. */
  flashes: boolean;
  /** One picture that stands still. */
  still: boolean;
}

/** One scene. To add a kind: name it in types.ts, notice it in choose.ts, and write one file like those in kinds/. */
export interface SceneDef<K extends SceneKind> {
  /** Seconds, from 3 to 8. */
  length: number;
  /** The second that tells the most, for a picture that must not move. */
  still: number;
  words(spec: SpecOf<K>): SceneWords;
  picture(spec: SpecOf<K>, looks: Looks): (w: number, h: number) => Painter;
  sound(spec: SpecOf<K>): SceneSound;
}
