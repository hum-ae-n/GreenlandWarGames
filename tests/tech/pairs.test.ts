import { describe, expect, it } from 'vitest';
import { previewCommand, runCommand } from '../../src/game/commands';
import { techGains } from '../../src/game/forecast';
import type { GameSession } from '../../src/game/session';
import { getTensionBetween } from '../../src/game/state';
import {
  TECH_PAIRS, TECH_TREE, closedBy, getAvailableTechs, getResearchSummary, knows, processResearch, rivalTechOf, shipSeller, syncTechs,
  waitsForFriend,
} from '../../src/game/technology';
import { ASIDES } from '../../src/components/TechPanel';
import type { FactionId } from '../../src/types/game';
import { must, rich } from '../commands/helpers';

const POWERS: FactionId[] = ['usa', 'russia', 'china', 'eu'];
const PAIRS = TECH_PAIRS.map(({ ids }) => ids);
const HALVES = PAIRS.flatMap(([a, b]) => [[a, b], [b, a]] as const);

/** A player who knows everything a technology builds on. */
const ready = (id: string, faction: FactionId = 'usa'): GameSession => {
  const s = rich(faction);
  s.tech.researched = [...TECH_TREE[id].prerequisites];
  syncTechs(s.game, s.tech);
  return s;
};
const check = (s: GameSession, techId: string) => previewCommand(s, { type: 'start_research', techId });

/** Every technology that has to be finished before this one, at the shortest: either half of a pair will do. */
const wayTo = (ids: readonly string[], paired = true): number => {
  const need = (id: string, have: ReadonlySet<string>): ReadonlySet<string>[] => {
    if (have.has(id)) return [have];
    const other = paired ? rivalTechOf(id) : undefined;
    if (other && have.has(other)) return [have];
    return [id, ...(other ? [other] : [])].flatMap(pick =>
      TECH_TREE[pick].prerequisites.reduce<ReadonlySet<string>[]>((sets, p) => sets.flatMap(set => need(p, set)), [new Set([...have, pick])]));
  };
  return Math.min(...ids.reduce<ReadonlySet<string>[]>((sets, id) => sets.flatMap(set => need(id, set)), [new Set<string>()])
    .map(set => [...set].reduce((sum, id) => sum + TECH_TREE[id].cost.turnsToResearch, 0)));
};

describe('one of two technologies (ISS-234)', () => {
  it('are two pairs on two tiers, each in one field, and neither half is better in everything', () => {
    expect(PAIRS).toHaveLength(2);
    expect(new Set(PAIRS.map(([id]) => TECH_TREE[id].tier)).size).toBe(2);
    for (const [a, b] of PAIRS) {
      expect(TECH_TREE[a]).toMatchObject({ tier: TECH_TREE[b].tier, category: TECH_TREE[b].category });
      const [x, y] = [a, b].map(id => TECH_TREE[id].effects as Record<string, number>);
      expect(Object.keys(x).some(key => x[key] > (y[key] ?? 0))).toBe(true);
      expect(Object.keys(y).some(key => y[key] > (x[key] ?? 0))).toBe(true);
    }
    expect(rivalTechOf('offshore_drilling')).toBeUndefined();
  });

  it.each(HALVES)('%s closes %s, from the first turn of work and for good', (id, other) => {
    const s = ready(id);
    s.tech.researched.push(...TECH_TREE[other].prerequisites);
    expect(check(s, other).ok).toBe(true);
    const { session } = must(s, { type: 'start_research', techId: id });
    expect(closedBy(session.tech, other)).toMatch(/instead\./);
    expect(closedBy(session.tech, id)).toBeNull();
    session.tech.currentResearch = null;
    session.tech.researched.push(id);
    expect(check(session, other)).toMatchObject({ ok: false, reason: closedBy(session.tech, other) });
    expect(runCommand(session, { type: 'start_research', techId: other }).ok).toBe(false);
    expect(getAvailableTechs(session.tech).map(t => t.id)).not.toContain(other);
    expect(knows(session.tech, other)).toBe(true);
  });

  it.each(HALVES)('%s opens again when the work on %s is cancelled', (id, other) => {
    const s = ready(other);
    s.tech.researched.push(...TECH_TREE[id].prerequisites);
    const { session } = must(must(s, { type: 'start_research', techId: other }).session, { type: 'cancel_research' });
    expect(closedBy(session.tech, id)).toBeNull();
    expect(check(session, id).ok).toBe(true);
  });

  it('an older match that knows both keeps both, and what they do', () => {
    const s = rich();
    s.tech.researched = PAIRS.flat();
    delete s.game.techs;
    syncTechs(s.game, s.tech);
    expect(s.game.techs).toEqual(PAIRS.flat());
    PAIRS.flat().forEach(id => expect(closedBy(s.tech, id)).toBeNull());
    const { totalTechs } = getResearchSummary(s.tech);
    expect(totalTechs).toBe(Object.keys(TECH_TREE).length);
    expect(getResearchSummary(rich().tech).totalTechs).toBe(totalTechs - PAIRS.length);
  });

  it.each(PAIRS.flat())('%s is base enough for everything that is built on either half', id => {
    const later = Object.values(TECH_TREE).filter(t => t.prerequisites.some(p => p === id || p === rivalTechOf(id)));
    expect(later.length).toBeGreaterThan(0);
    for (const tech of later) {
      const s = rich();
      s.tech.researched = tech.prerequisites.map(p => (p === rivalTechOf(id) ? id : p));
      expect(getAvailableTechs(s.tech).map(t => t.id), tech.id).toContain(tech.id);
      expect(check(s, tech.id).ok, tech.id).toBe(true);
    }
  });

  it('leave the way to two final technologies open and as long as it was', () => {
    const finals = Object.values(TECH_TREE).filter(t => t.tier === 3).map(t => t.id);
    const shortest = (paired: boolean): number => Math.min(...finals.flatMap((a, i) => finals.slice(i + 1).map(b => wayTo([a, b], paired))));
    // Without pairs these are the turns of round 6: 18 for the bots' path, 16 for the quickest of all.
    expect(wayTo(['soft_power_projection', 'rare_earth_processing'])).toBe(18);
    expect([shortest(true), shortest(false)]).toEqual([16, 16]);
    // And whichever halves were chosen, every final technology can still be reached.
    for (const [a, b] of [[0, 0], [0, 1], [1, 0], [1, 1]]) {
      const state = { researched: [PAIRS[0][a], PAIRS[1][b]], currentResearch: null, researchProgress: 0, techPoints: 0 };
      for (let i = 0; i < 40; i++) state.researched.push(...getAvailableTechs(state).map(t => t.id).filter(id => closedBy(state, id) === null).slice(0, 1));
      finals.forEach(id => expect(state.researched).toContain(id));
      expect(new Set(state.researched).size).toBe(Object.keys(TECH_TREE).length - PAIRS.length);
    }
  });

  it('says what each half gives today, for every power', () => {
    for (const faction of POWERS) for (const id of PAIRS.flat()) {
      const gains = techGains(ready(id, faction), id);
      expect(gains).toHaveLength(Object.keys(TECH_TREE[id].effects).length);
      gains.forEach(g => expect(`${g.text} ${g.now ?? ''}`).not.toMatch(/undefined|NaN/));
    }
  });
});

describe('icebreakers from a friend', () => {
  const quarrel = (s: GameSession): void => s.game.relations.filter(r => r.factions.includes('usa')).forEach(r => { r.tensionLevel = 'competition'; });

  it('are sooner and cheaper than those built at home, and fewer', () => {
    const [home, friend] = [TECH_TREE.nuclear_icebreakers, TECH_TREE.friendly_icebreakers];
    expect(friend.cost.turnsToResearch).toBeLessThan(home.cost.turnsToResearch);
    expect(friend.cost.economicOutput).toBeLessThan(home.cost.economicOutput);
    expect(friend.effects.icebreakers).toBeLessThan(home.effects.icebreakers!);
    expect(home.effects.legitimacy).toBeGreaterThan(0);
  });

  it('come only on turns with somebody to send them, and lose nothing by waiting', () => {
    const s = ready('friendly_icebreakers');
    s.tech.currentResearch = 'friendly_icebreakers';
    expect(shipSeller(s.game)).not.toBeNull();
    quarrel(s);
    expect(shipSeller(s.game)).toBeNull();
    expect(waitsForFriend(s.game, s.tech)).toBe(true);
    for (let i = 0; i < 5; i++) expect(processResearch(s.game, s.tech).completed).toBe(false);
    expect(s.tech.researchProgress).toBe(0);
    getTensionBetween(s.game, 'usa', 'canada')!.tensionLevel = 'cooperation';
    expect(shipSeller(s.game)).toBe('canada');
    expect(processResearch(s.game, s.tech).completed).toBe(false);
    expect(processResearch(s.game, s.tech)).toMatchObject({ completed: true, tech: { id: 'friendly_icebreakers' } });
  });

  it('nobody else waits for a friend', () => {
    const s = ready('nuclear_icebreakers');
    quarrel(s);
    s.tech.currentResearch = 'nuclear_icebreakers';
    processResearch(s.game, s.tech);
    expect(s.tech.researchProgress).toBe(1);
  });
});

it('every technology has an aside of its own in the panel', () => {
  expect(Object.keys(ASIDES).sort()).toEqual(Object.keys(TECH_TREE).sort());
  expect(new Set(Object.values(ASIDES)).size).toBe(Object.keys(TECH_TREE).length);
});
