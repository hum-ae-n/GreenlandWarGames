import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FACTIONS, PLAYABLE_FACTIONS } from '../../src/data/factions';
import { introCue } from '../../src/features/intro/cue';
import { BEAT, lengthOf, shotsFor } from '../../src/features/intro/timeline';
import { RIVAL_LINES, wordsFor } from '../../src/features/intro/words';
import { startingResources } from '../../src/features/title/starting';
import { CHALLENGE, DIFFICULTIES } from '../../src/game/difficulty';
import { RULES } from '../../src/game/rules';
import { signatureOf } from '../../src/game/signatures';
import { createSession } from '../../src/game/session';
import { FakeStorage } from '../feedback/fakes';

describe('intro', () => {
  it.each(PLAYABLE_FACTIONS)('runs 3-8 s in full and at most 5 s in short for %s', faction => {
    const full = shotsFor(faction, 'full');
    expect(lengthOf(full)).toBeGreaterThanOrEqual(3);
    expect(lengthOf(full)).toBeLessThanOrEqual(8);
    expect(lengthOf(shotsFor(faction, 'short'))).toBeLessThanOrEqual(5);
    // One rival speaks, and it is never the player.
    const rivals = full.filter(s => s.kind === 'rival').map(s => s.rival);
    expect(rivals.length).toBeGreaterThan(0);
    rivals.forEach(rival => expect(PLAYABLE_FACTIONS.filter(f => f !== faction)).toContain(rival));
    // No gaps, and every cut on a beat.
    full.forEach((shot, i) => {
      expect(shot.from).toBe(i === 0 ? 0 : full[i - 1].to);
      expect((shot.to / BEAT) % 1).toBeCloseTo(0);
    });
  });

  it('has a sound on every cut, and its own words and music for each power', () => {
    const cues = new Set<string>();
    const words = new Set<string>();
    for (const faction of PLAYABLE_FACTIONS) {
      for (const length of ['full', 'short'] as const) {
        const cue = introCue(faction, length);
        shotsFor(faction, length).forEach(shot => expect(cue.some(v => Math.abs(v.at - shot.from) < 0.01)).toBe(true));
        cue.forEach(v => expect(v.at >= 0 && v.dur > 0 && v.vol > 0 && v.vol < 0.5 && v.freq > 20).toBe(true));
        cues.add(JSON.stringify(cue));
      }
      const { place, flight, stakes } = wordsFor(faction);
      [place, flight, ...stakes].forEach(line => words.add(line));
      expect(RIVAL_LINES[faction]).toBeTruthy();
    }
    expect(cues.size).toBe(8);
    expect(words.size).toBe(16);
    PLAYABLE_FACTIONS.forEach(faction => expect(wordsFor(faction).place).toMatch(/, summer 2027$/));
  });

  it('says what is true at the start of a match', () => {
    expect(FACTIONS.usa.controlledZones).toHaveLength(3);
    expect(FACTIONS.china.controlledZones).toHaveLength(0);
    expect(FACTIONS.eu.controlledZones).toHaveLength(0);
    const most = Object.values(FACTIONS).sort((a, b) => b.controlledZones.length - a.controlledZones.length)[0];
    expect(most.id).toBe('russia');
    const bestName = [...PLAYABLE_FACTIONS].sort((a, b) => FACTIONS[b].resources.legitimacy - FACTIONS[a].resources.legitimacy)[0];
    expect(bestName).toBe('eu');
  });
});

describe('introLength', () => {
  const load = async (settings: object, storage = new FakeStorage()) => {
    storage.data.set('arctic_dominion_settings', JSON.stringify(settings));
    vi.stubGlobal('localStorage', storage);
    vi.stubGlobal('window', {});
    vi.resetModules();
    return import('../../src/features/intro/introLength');
  };
  beforeEach(() => vi.resetModules());
  afterEach(() => vi.unstubAllGlobals());

  it('is full once, then short', async () => {
    const storage = new FakeStorage();
    const first = await load({}, storage);
    expect(first.introLength()).toBe('full');
    first.markIntroSeen();
    expect(first.introLength()).toBe('short');
    expect((await load({}, storage)).introLength()).toBe('short');
    expect((await load({ intro: 'full' }, storage)).introLength()).toBe('full');
  });

  it('is off at instant speed or when switched off', async () => {
    expect((await load({ speed: 'instant', intro: 'full' })).introLength()).toBeNull();
    expect((await load({ intro: 'off' })).introLength()).toBeNull();
  });

  it('still shortens within a visit when storage is blocked', async () => {
    const storage = new FakeStorage();
    storage.mode = 'blocked';
    const { introLength, markIntroSeen } = await load({}, storage);
    expect(introLength()).toBe('full');
    markIntroSeen();
    expect(introLength()).toBe('short');
  });
});

describe('new game', () => {
  it('has one short line for each power and each level', () => {
    const lines = [...PLAYABLE_FACTIONS.map(f => signatureOf(f)!.line), ...DIFFICULTIES.map(d => d.line)];
    lines.forEach(line => expect(line.split(' ').length, line).toBeLessThanOrEqual(6));
    expect(new Set(lines).size).toBe(lines.length);
  });

  it('rates every power, and names its order and its weakness', () => {
    for (const faction of PLAYABLE_FACTIONS) {
      expect(CHALLENGE[faction]).toBeTruthy();
      expect(signatureOf(faction)).toBeTruthy();
    }
  });

  it('shows the resources a match really starts with', () => {
    for (const faction of PLAYABLE_FACTIONS) {
      for (const { id } of DIFFICULTIES) {
        const { game } = createSession(faction, 7, { difficulty: id });
        expect(startingResources(faction, id), `${faction} ${id}`).toEqual(game.factions[faction].resources);
      }
    }
  });

  it('counts the turns right in its opening line', () => {
    expect(RULES.maxTurns).toBe(20);
  });
});
