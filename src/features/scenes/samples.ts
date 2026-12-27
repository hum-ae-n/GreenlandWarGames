// One of each scene and its variants, for the workbench and the tests. Not part of the game.
import type { SceneSpec } from './types';

export const SAMPLES: readonly SceneSpec[] = [
  { kind: 'battle', me: 'usa', foe: 'russia', zone: 'Barents Sea (NO)', attacking: true },
  { kind: 'battle', me: 'eu', foe: 'china', zone: 'Canadian Arctic Archipelago', attacking: false },
  { kind: 'tension', me: 'usa', level: 3 },
  { kind: 'tension', me: 'russia', level: 2 },
  { kind: 'act', act: 2 },
  { kind: 'act', act: 3 },
  { kind: 'ambition', rival: 'russia', who: 'Russia', goal: 'Arctic Hegemony' },
  { kind: 'ambition', rival: 'usa', who: 'The USA', goal: 'Military Supremacy' },
  { kind: 'ambition', rival: 'china', who: 'China', goal: 'Economic Dominance' },
  { kind: 'ambition', rival: 'eu', who: 'The EU', goal: 'Grand Alliance' },
  { kind: 'route', route: 'Northern Sea Route' },
  { kind: 'broken', me: 'usa', other: 'denmark', treaty: 'Arctic Cooperation Treaty', mine: false },
  { kind: 'broken', me: 'china', other: 'eu', treaty: 'Scientific Exchange', mine: true },
  { kind: 'signed', me: 'usa', other: 'norway', treaty: 'Arctic Cooperation Treaty' },
  { kind: 'zone', me: 'usa', zone: 'Fram Strait', ground: 'sea', voted: false },
  { kind: 'zone', me: 'russia', zone: 'Lomonosov Ridge', ground: 'ice', voted: false },
  { kind: 'zone', me: 'china', zone: 'Canadian Arctic Archipelago', ground: 'coast', voted: true },
  { kind: 'launch', me: 'usa' },
  { kind: 'launch', me: 'russia' },
  { kind: 'launch', me: 'china' },
  { kind: 'launch', me: 'eu' },
  { kind: 'landmark', me: 'usa', id: 'opera', name: 'Northernmost Opera House', ground: 'coast' },
  { kind: 'landmark', me: 'eu', id: 'clock', name: 'Grand Clock of Destiny', ground: 'ice' },
];
