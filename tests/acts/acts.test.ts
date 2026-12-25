import { describe, expect, it } from 'vitest';
import { ACTS, ACT_STARTS, PACT, actOf, contestFactor, describePact, pactBonus, stageIsFree, stepActs } from '../../src/game/acts';
import { stepFlashpoints } from '../../src/game/flashpoints';
import { fundProject, grandProjectCost } from '../../src/game/grandProjects';
import { RULES, apOf } from '../../src/game/rules';
import { stepStories } from '../../src/game/stories';
import type { GameState } from '../../src/types/game';
import { at, offersOf, points, take } from './helpers';

const step = (game: GameState): void => {
  game.eventQueue = [];
  stepActs(game);
  stepStories(game);
};
const worldIds = (game: GameState): string[] => (game.eventQueue ?? []).flatMap(e => (e.kind === 'world' ? [e.data.eventId] : []));

describe('acts', () => {
  it('change at turns 7 and 15', () => {
    expect([1, 6, 7, 14, 15, 20].map(actOf)).toEqual([1, 1, 2, 2, 3, 3]);
  });

  it('state the rules as they are', () => {
    expect(ACTS[1].rule).toContain(`Offers begin on turn ${RULES.opportunities.fromTurn} and contests on turn ${RULES.flashpoints.fromTurn}`);
    expect(ACTS[3].mood).toContain('Six turns');
    expect(RULES.maxTurns - ACT_STARTS[3] + 1).toBe(6);
    expect(PACT.untilTurn).toBeLessThan(RULES.maxTurns);
    expect(JSON.stringify(ACTS)).not.toMatch(/\u2014|\u2013/);
  });

  it('are announced once, while the old turn is still being resolved', () => {
    const { game } = at(1);
    const seen: Record<string, number> = {};
    for (game.turn = 1; game.turn < 20; game.turn++) {
      step(game);
      game.eventQueue!.filter(e => e.kind === 'world' && e.data.eventId.startsWith('act_')).forEach(e => {
        seen[(e.data as { eventId: string }).eventId] = game.turn;
        expect(e.importance).toBe(3);
      });
    }
    expect(seen).toEqual({ act_2: 6, act_3: 14 });
  });

  it('II: one free stage a turn, for the player and for rivals', () => {
    const s = at(7);
    const { game } = s;
    game.grandProjects = [
      { id: 'polar_cable', paid: {}, lastPaid: {} }, { id: 'research_city', paid: {}, lastPaid: {} },
    ] as GameState['grandProjects'];
    Object.assign(game.factions.china.resources, { influencePoints: 200, economicOutput: 300 });
    game.factions.usa.resources.economicOutput = 300;
    for (const faction of ['usa', 'china'] as const) {
      const ap = apOf(game, faction);
      expect(grandProjectCost(game, faction, 'polar_cable').ap).toBe(0);
      expect(fundProject(game, faction, 'polar_cable')).toBe(true);
      expect(apOf(game, faction)).toBe(ap);
      expect(stageIsFree(game, faction)).toBe(false);
      expect(grandProjectCost(game, faction, 'research_city').ap).toBe(1);
      game.factions[faction].resources.economicOutput = 300;
      expect(fundProject(game, faction, 'research_city')).toBe(true);
      expect(apOf(game, faction)).toBe(ap - 1);
    }
    game.turn = 8;
    expect(stageIsFree(game, 'usa')).toBe(true);
    for (const turn of [6, 15]) {
      game.turn = turn;
      expect(stageIsFree(game, 'usa')).toBe(false);
    }
  });

  it('III: contests that open are worth twice as much, from the one that opens with the act', () => {
    const opened = (turn: number): number[] => {
      for (let seed = 1; seed < 40; seed++) {
        const { game } = at(turn, 'usa', seed);
        game.phase = 'assessment';
        game.flashpoints = [];
        stepFlashpoints(game);
        if (game.flashpoints.length > 0) return game.flashpoints.map(f => f.points);
      }
      return [];
    };
    expect(opened(13)).toEqual([RULES.flashpoints.points]);
    expect(opened(14)).toEqual([RULES.flashpoints.points * 2]);
    const { game } = at(14);
    expect(contestFactor(game)).toBe(1);
    game.turn = 15;
    expect(contestFactor(game)).toBe(2);
  });
});

describe('the pact', () => {
  const led = (turn: number, lead: number, leader: 'usa' | 'russia' = 'usa') => {
    const s = at(turn);
    points(s, { usa: 200, russia: 200, china: 190, eu: 180, [leader]: 200 + lead });
    return s;
  };

  it('forms against a runaway leader and only then', () => {
    const forms = (turn: number, lead: number): boolean => {
      const { game } = led(turn, lead);
      step(game);
      expect(worldIds(game).includes('pact_formed')).toBe(!!game.pact);
      return !!game.pact;
    };
    expect(forms(10, 500)).toBe(false);
    expect(forms(11, PACT.wideLead - 1)).toBe(false);
    expect(forms(11, PACT.wideLead)).toBe(true);
    expect(forms(14, 500)).toBe(false);
    expect(forms(15, PACT.lateLead - 1)).toBe(false);
    expect(forms(15, PACT.lateLead)).toBe(true);
    expect(forms(18, 500)).toBe(false);
  });

  it('leaves friends of the player out, and never signs the player up unasked', () => {
    const mine = led(15, 140).game;
    step(mine);
    // The EU starts the match as a friend of the USA.
    expect(mine.pact).toMatchObject({ against: 'usa', members: ['russia', 'china'], startedTurn: 16, lead: 140 });
    const friendly = led(15, 140).game;
    friendly.relations.filter(r => r.factions.includes('usa')).forEach(r => { r.tensionLevel = 'cooperation'; });
    step(friendly);
    expect(friendly.pact).toBeUndefined();
    const theirs = led(15, 140, 'russia').game;
    step(theirs);
    expect(theirs.pact).toMatchObject({ against: 'russia', members: ['china', 'eu'] });
  });

  it('helps only its members, and only against the leader', () => {
    const { game } = led(15, 140);
    expect(describePact(game)).toBeNull();
    expect(pactBonus(game, 'russia', 'usa')).toBe(0);
    step(game);
    expect(pactBonus(game, 'russia', 'usa')).toBe(PACT.bonus);
    expect(pactBonus(game, 'eu', 'usa')).toBe(0);
    expect(pactBonus(game, 'russia', 'china')).toBe(0);
    expect(describePact(game)).toBe('Russia and China stand together against the USA. The USA was 140 points ahead when they signed. '
      + 'Each campaign order of a member against the USA wins 10 more support.');
  });

  it.each(['split', 'yield'])('breaks by the diplomatic way: %s', way => {
    const s = led(15, 140);
    step(s.game);
    s.game.turn = 16;
    s.game.eventQueue = [];
    const [talks] = offersOf(s, 'pact');
    const treaties = s.game.relations.find(r => r.factions.includes('usa') && r.factions.includes(talks.partner!))!.treaties.length;
    const { session, events, ok } = take(s, talks, way);
    expect(ok).toBe(true);
    expect(session.game.pact).toBeUndefined();
    expect(events.filter(e => e.kind === 'world').map(e => e.data)).toEqual([{ eventId: 'pact_broken' }]);
    const now = session.game.relations.find(r => r.factions.includes('usa') && r.factions.includes(talks.partner!))!.treaties.length;
    expect(now - treaties).toBe(way === 'split' ? 1 : 0);
    // Said once, and no new one for a while.
    points(session, { usa: 900 });
    step(session.game);
    expect(worldIds(session.game)).toEqual([]);
    expect(session.game.pact).toBeUndefined();
  });

  it('with three members goes on when one leaves, and then offers the next way out', () => {
    const s = led(15, 140);
    s.game.relations.find(r => r.factions.includes('usa') && r.factions.includes('eu'))!.tensionLevel = 'competition';
    step(s.game);
    expect(s.game.pact!.members).toHaveLength(3);
    s.game.turn = 16;
    const { session } = take(s, offersOf(s, 'pact')[0], 'split');
    expect(session.game.pact!.members).toHaveLength(2);
    step(session.game);
    expect(session.game.pact!.members).toContain(offersOf(session, 'pact')[0].partner);
  });

  it('ends by itself when the leader falls behind, and says so', () => {
    const { game } = led(15, 140);
    step(game);
    game.turn = 16;
    points({ game } as never, { usa: 100 });
    step(game);
    expect(game.pact).toBeUndefined();
    expect(worldIds(game)).toEqual(['pact_broken']);
    // The way out is worth nothing now.
    game.turn = 17;
    expect(offersOf({ game } as never, 'pact')).toEqual([]);
  });

  it('asks the player to join against a rival, for a price', () => {
    const s = led(15, 140, 'russia');
    step(s.game);
    s.game.turn = 16;
    const [chair] = offersOf(s, 'pact');
    const { session } = take(s, chair, 'join');
    expect(session.game.pact!.members).toEqual(['china', 'eu', 'usa']);
    expect(pactBonus(session.game, 'usa', 'russia')).toBe(PACT.bonus);
    expect(session.game.factions.usa.resources.influencePoints).toBe(180);
    expect(chair.options.find(o => o.id === 'stay')!.cost.ap).toBe(0);
  });
});
