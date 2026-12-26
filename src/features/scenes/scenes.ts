// Every scene, by its kind.
import { act } from './kinds/act';
import { ambition } from './kinds/ambition';
import { battle } from './kinds/battle';
import { landmark } from './kinds/landmark';
import { route } from './kinds/route';
import { broken, signed } from './kinds/table';
import { tension } from './kinds/tension';
import { zone } from './kinds/zone';
import type { SceneDef, SceneKind, SceneSpec } from './types';

export const SCENES: { [K in SceneKind]: SceneDef<K> } = { battle, tension, act, ambition, route, broken, signed, zone, landmark };

/** The scene for a moment. The kind of the spec picks it, so the two always belong together. */
export const sceneFor = (spec: SceneSpec): SceneDef<SceneKind> => SCENES[spec.kind] as unknown as SceneDef<SceneKind>;
