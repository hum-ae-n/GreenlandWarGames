import { describe, expect, it } from 'vitest';
import { PLAYABLE_FACTIONS } from '../../src/data/factions';
import { SCENARIOS } from '../../src/data/scenarios';
import { ZONES } from '../../src/data/zones';
import { LEADER_NAMES } from '../../src/components/PixelArt';
import { linesInView, IN_VIEW, wordCount } from '../../src/features/acts/cardWords';
import { endingCue } from '../../src/features/ending/cue';
import { FALLS, GOALS, READINGS } from '../../src/features/ending/reading';
import { PLANS, beatAfterCuts, lengthOf as endingLength, shotsOf } from '../../src/features/ending/timeline';
import { introCue } from '../../src/features/intro/cue';
import { lengthOf, shotsFor } from '../../src/features/intro/timeline';
import { RIVAL_LINES, greetingOf, wordsFor } from '../../src/features/intro/words';
import { SAMPLES } from '../../src/features/scenes/samples';
import { SCENES, sceneFor } from '../../src/features/scenes/scenes';
import { SCENE_KINDS } from '../../src/features/scenes/types';
import type { SceneSpec } from '../../src/features/scenes/types';
import { TREATIES } from '../../src/game/actions';
import { AMBITION_IDS } from '../../src/game/ambitions';
import { STARTING_TREATIES } from '../../src/game/state';
import { LANDMARKS } from '../../src/game/landmarks';
import { endName } from '../../src/game/victory';
import type { EndType } from '../../src/game/events';

/** Those of the rules, and those that stories and offers bring. */
const TREATY_NAMES = [...TREATIES, ...Object.values(STARTING_TREATIES).flat(), 'Nuuk Compact', 'Separate Peace', 'Runway Lease', 'Friendship Accord'];

const wordsIn = (spec: SceneSpec): number => {
  const { tag, head, line } = sceneFor(spec).words(spec);
  return wordCount(tag, head, line);
};

describe('every kind of scene', () => {
  it('is there, and has a sample', () => {
    expect(Object.keys(SCENES).sort()).toEqual([...SCENE_KINDS].sort());
    expect(new Set(SAMPLES.map(s => s.kind))).toEqual(new Set(SCENE_KINDS));
  });

  it.each(SCENE_KINDS)('%s: runs 3 to 8 seconds, and its sound fits', kind => {
    const def = SCENES[kind];
    expect(def.length).toBeGreaterThanOrEqual(3);
    expect(def.length).toBeLessThanOrEqual(kind === 'act' ? 5 : 8);
    expect(def.still).toBeGreaterThan(0);
    expect(def.still).toBeLessThan(def.length);
    for (const spec of SAMPLES.filter(s => s.kind === kind)) {
      const { music, noises } = sceneFor(spec).sound(spec);
      expect(music.length * noises.length).toBeGreaterThan(0);
      for (const v of [...music, ...noises]) {
        expect(v.at >= 0 && v.at < def.length && v.dur > 0 && v.vol > 0 && v.vol < 0.5 && v.freq > 20, JSON.stringify(v)).toBe(true);
      }
    }
  });

  it('has at most twelve words, whatever the names are', () => {
    const specs: SceneSpec[] = [
      ...SAMPLES,
      ...Object.values(ZONES).flatMap(({ name }): SceneSpec[] => [
        ...(['sea', 'ice', 'coast'] as const).flatMap(ground => [true, false].map((voted): SceneSpec => ({ kind: 'zone', me: 'usa', zone: name, ground, voted }))),
        ...[true, false].map((attacking): SceneSpec => ({ kind: 'battle', me: 'usa', foe: 'russia', zone: name, attacking })),
      ]),
      ...TREATY_NAMES.flatMap((treaty): SceneSpec[] => [
        { kind: 'signed', me: 'usa', other: 'eu', treaty }, { kind: 'broken', me: 'usa', other: 'eu', treaty, mine: true }, { kind: 'broken', me: 'usa', other: 'eu', treaty, mine: false },
      ]),
      ...AMBITION_IDS.map((id): SceneSpec => ({ kind: 'ambition', rival: 'eu', who: 'The EU', goal: endName(id) })),
      ...LANDMARKS.map(({ id, name }): SceneSpec => ({ kind: 'landmark', me: 'usa', id, name, ground: 'coast' })),
      ...['Northern Sea Route', 'Northwest Passage', 'Transpolar Route'].map((route): SceneSpec => ({ kind: 'route', route })),
    ];
    for (const spec of specs) expect(wordsIn(spec), JSON.stringify(spec)).toBeLessThanOrEqual(12);
  });
});

describe('the opening', () => {
  it.each(PLAYABLE_FACTIONS)('takes 5 to 8 seconds as %s, 3 to 4 later, and ends on a face with at most ten words', faction => {
    const full = shotsFor(faction, 'full');
    expect(lengthOf(full)).toBeGreaterThanOrEqual(5);
    expect(lengthOf(full)).toBeLessThanOrEqual(8);
    const short = shotsFor(faction, 'short');
    expect(lengthOf(short)).toBeGreaterThanOrEqual(3);
    expect(lengthOf(short)).toBeLessThanOrEqual(4);
    [full, short].forEach(shots => expect(shots[shots.length - 1].kind).toBe('rival'));
    (['full', 'short'] as const).forEach(length => {
      const shots = shotsFor(faction, length);
      introCue(faction, length).forEach(v => expect(v.at).toBeLessThan(lengthOf(shots)));
    });
    const { place, flight, stakes } = wordsFor(faction);
    expect(wordCount(place, flight)).toBeLessThanOrEqual(12);
    expect(1 + wordCount(...stakes)).toBeLessThanOrEqual(12);
    RIVAL_LINES[faction]!.forEach((line, i) => {
      const said = greetingOf(faction, undefined, i);
      expect(said.line).toBe(line);
      expect(said.host).not.toBe(faction);
      expect(wordCount(line)).toBeLessThanOrEqual(10);
      expect(wordCount(line, LEADER_NAMES[said.leader])).toBeLessThanOrEqual(12);
    });
  });

  it('has a host and a line for every scenario', () => {
    for (const info of SCENARIOS) {
      const { leader, line } = greetingOf(info.faction, info.id);
      expect(leader).toBe(info.greeting.leader);
      expect(wordCount(line, LEADER_NAMES[leader])).toBeLessThanOrEqual(12);
      expect(wordCount(wordsFor(info.faction, info.id).stakes[0])).toBeLessThanOrEqual(11);
    }
  });
});

describe('the endings', () => {
  const types = [...GOALS, ...FALLS] as EndType[];
  it('all have a scene of 3 to 8 seconds', () => {
    expect(Object.keys(PLANS).sort()).toEqual([...types].sort());
    for (const type of types) {
      expect(endingLength(type), type).toBeGreaterThanOrEqual(3);
      expect(endingLength(type), type).toBeLessThanOrEqual(8.0001);
    }
  });

  it('still end on the last chord: the cuts take whole beats out of the piece and out of the picture alike', () => {
    for (const reading of READINGS) {
      const length = endingLength(reading.type);
      const cue = endingCue(reading);
      expect(cue.length).toBeGreaterThan(3);
      cue.forEach(v => expect(v.at >= 0 && v.at < length && v.dur > 0, `${reading.type} ${v.at}`).toBe(true));
      if (PLANS[reading.type].cut) expect(Math.max(...cue.map(v => v.at + v.dur)), reading.type).toBeGreaterThan(length - 1);
      // Something is heard on every cut.
      if (reading.side !== 'fall') shotsOf(reading.type).slice(1).forEach(s => expect(cue.some(v => Math.abs(v.at - s.from) < 0.03)).toBe(true));
    }
  });

  it('maps beats in order', () => {
    const beats = Array.from({ length: 27 }, (_, i) => beatAfterCuts('points', i));
    beats.slice(1).forEach((b, i) => expect(b).toBeGreaterThanOrEqual(beats[i]));
    expect(beats[26]).toBe(17);
  });
});

describe('cards that wait to be read', () => {
  it('show as many lines as fit into 25 words', () => {
    const lines = ['one two three four five six', 'seven eight nine ten eleven twelve', 'and this one is too long to stand beside the others in view'];
    const shown = linesInView(lines, 'Russia wins in 2 turns: Economic Dominance', '2');
    expect(shown).toEqual(lines.slice(0, 2));
    expect(wordCount(...shown, 'Russia wins in 2 turns: Economic Dominance 2 Continue More')).toBeLessThanOrEqual(IN_VIEW);
  });
});
