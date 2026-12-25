import { describe, expect, it } from 'vitest';
import { drainEvents } from '../../src/game/events';
import {
  GRAND_PROJECTS, checkFunding, fundProject, grandProjectCost, grandProjectViews, projectInfo, projectIncome, projectPoints, stepGrandProjects,
} from '../../src/game/grandProjects';
import type { GrandProjectId, GrandProjectState } from '../../src/game/grandProjects';
import { previewCommand, runCommand } from '../../src/game/commands';
import { RULES, apAllowance, apOf } from '../../src/game/rules';
import type { GameSession } from '../../src/game/session';
import { calculateVictoryPoints } from '../../src/game/state';
import type { FactionId } from '../../src/types/game';
import { must, relation, rich } from '../commands/helpers';

const site = (id: GrandProjectId, rest: Partial<GrandProjectState> = {}): GrandProjectState => ({ id, paid: {}, lastPaid: {}, ...rest });

const with_ = (projects: GrandProjectState[], turn = 5, faction: FactionId = 'usa'): GameSession => {
  const s = rich(faction);
  s.game.turn = turn;
  s.game.grandProjects = projects;
  return s;
};

const fund = (projectId: string) => ({ type: 'fund_project', projectId }) as const;
const infoOf = (id: string) => GRAND_PROJECTS.find(p => p.id === id)!;
/** The game text never uses a comma for thousands, so every number can be compared as it stands. */
const numbers = (text: string): number[] => (text.match(/\d+/g) ?? []).map(Number);

describe('paying stages', () => {
  it('takes exactly the price on the card and moves the row one block', () => {
    const s = with_([site('polar_cable')]);
    const price = grandProjectCost(s.game, 'usa', 'polar_cable');
    const before = s.game.factions.usa.resources;
    const { session, events } = must(s, fund('polar_cable'));
    const after = session.game.factions.usa.resources;
    expect(before.economicOutput - after.economicOutput).toBe(price.eo);
    expect(before.influencePoints - after.influencePoints).toBe(price.ip);
    expect(apOf(s.game, 'usa') - apOf(session.game, 'usa')).toBe(price.ap);
    expect(previewCommand(s, fund('polar_cable')).cost).toEqual(price);
    expect(grandProjectViews(session.game)[0]).toMatchObject({ yours: 1, rival: null });
    expect(events.filter(e => e.kind === 'project')).toMatchObject([{ scope: 'you', data: { status: 'started', paid: 1, stages: 4 } }]);
  });

  it('costs more for each zone held, up to a limit', () => {
    const s = with_([site('polar_cable')]);
    const zones = Object.values(s.game.zones);
    const price = (held: number): number => {
      zones.forEach((z, i) => { z.controller = i < held ? 'usa' : null; });
      return grandProjectCost(s.game, 'usa', 'polar_cable').eo!;
    };
    const { perZone, zonesCounted } = RULES.grandProjects;
    const plain = projectInfo('polar_cable')!.stageCost.eo!;
    expect(price(0)).toBe(plain);
    expect(price(3)).toBe(plain + 3 * perZone);
    expect(price(zonesCounted + 4)).toBe(price(zonesCounted));
  });

  it('never costs more than a full treasury holds', () => {
    GRAND_PROJECTS.forEach(p => {
      expect(p.stageCost.eo! + RULES.grandProjects.zonesCounted * RULES.grandProjects.perZone, p.name).toBeLessThan(RULES.economyCap);
      expect(p.steps).toHaveLength(p.stages);
    });
  });

  it('uses up a builders\' grant for half the price', () => {
    const s = with_([site('polar_cable'), site('research_city')]);
    const full = grandProjectCost(s.game, 'usa', 'polar_cable');
    s.game.projectGrants = { usa: 1 };
    expect(grandProjectCost(s.game, 'usa', 'polar_cable').eo).toBe(Math.ceil(full.eo! / 2));
    const { session } = must(s, fund('polar_cable'));
    expect(session.game.projectGrants?.usa).toBe(0);
    expect(session.game.factions.usa.resources.economicOutput).toBe(300 - Math.ceil(full.eo! / 2));
  });
});

describe('refusals', () => {
  const refusals: [string, () => GameSession, string, RegExp][] = [
    ['unknown', () => with_([]), 'nonsense', /no such project/],
    ['not open', () => with_([]), 'polar_cable', /not open/],
    ['own', () => with_([site('polar_cable', { owner: 'usa' })]), 'polar_cable', /it is yours/],
    ['lost', () => with_([site('polar_cable', { owner: 'china' })]), 'polar_cable', /China has finished it/],
    ['twice', () => with_([site('polar_cable', { paid: { usa: 1 }, lastPaid: { usa: 5 } })]), 'polar_cable', /One stage a turn/],
    ['too late', () => with_([site('polar_cable')], RULES.maxTurns - 2), 'polar_cable', /Too late: 4 stages are missing and only 3 turns are left/],
    ['poor', () => {
      const s = with_([site('polar_cable')]);
      s.game.factions.usa.resources.economicOutput = 20;
      return s;
    }, 'polar_cable', /Needs \d+ economy, you have 20/],
  ];

  it.each(refusals)('%s: gives the reason and changes nothing', (_name, make, id, reason) => {
    const s = make();
    const before = JSON.stringify(s);
    const result = runCommand(s, fund(id));
    expect(result.ok).toBe(false);
    expect(result.reason).toMatch(reason);
    expect(result.events).toEqual([]);
    expect(JSON.stringify(result.session)).toBe(before);
    expect(JSON.stringify(s)).toBe(before);
    expect(previewCommand(s, fund(id)).reason).toBe(result.reason);
  });

  it('only the major powers build', () => {
    expect(checkFunding(with_([site('polar_cable')]).game, 'norway', 'polar_cable').reason).toMatch(/major powers/);
  });
});

describe('the race', () => {
  it('gives the project to the first and half the money back to the others', () => {
    const s = with_([site('polar_cable', { paid: { usa: 3, russia: 2 }, lastPaid: { usa: 4, russia: 4 }, spent: { russia: { eo: 181, ip: 50 } } })]);
    Object.assign(s.game.factions.russia.resources, { economicOutput: 100, influencePoints: 10 });
    const points = calculateVictoryPoints(s.game, 'usa');
    const { session, events } = must(s, fund('polar_cable'));
    const { game } = session;
    expect(game.grandProjects![0].owner).toBe('usa');
    expect(game.factions.russia.resources).toMatchObject({ economicOutput: 190, influencePoints: 35 });
    expect(projectPoints(game, 'usa')).toBe(infoOf('polar_cable').points);
    // The price itself may cost a point or two, never more than the project brings.
    expect(calculateVictoryPoints(game, 'usa')).toBeGreaterThan(points);
    expect(events.filter(e => e.kind === 'project').map(e => e.kind === 'project' && e.data.status)).toEqual(['finished', 'lost']);
    expect(events.find(e => e.kind === 'project' && e.data.status === 'lost')!.text).toMatch(/\+25 influence and \+90 economy/);
    expect(runCommand(session, fund('polar_cable')).ok).toBe(false);
  });

  it('tells the player who loses it what came back', () => {
    const s = with_([site('seed_archive', { paid: { usa: 1, china: 2 }, lastPaid: {}, spent: { usa: { eo: 80, ip: 30 } } })]);
    Object.assign(s.game.factions.china.resources, { economicOutput: 300, influencePoints: 200 });
    Object.assign(s.game.factions.usa.resources, { economicOutput: 10, influencePoints: 10 });
    expect(fundProject(s.game, 'china', 'seed_archive')).toBe(true);
    expect(s.game.factions.usa.resources).toMatchObject({ economicOutput: 50, influencePoints: 25 });
    const lost = drainEvents(s.game).find(e => e.kind === 'project' && e.data.status === 'lost')!;
    expect(lost).toMatchObject({ scope: 'you', importance: 3, target: 'china' });
  });

  it('goes with the ground it stands on', () => {
    const s = with_([site('seed_archive', { owner: 'usa', zoneId: 'alaska', holder: 'usa', paid: { usa: 3 } })]);
    s.game.zones.alaska.controller = 'russia';
    stepGrandProjects(s.game);
    expect(s.game.grandProjects![0].owner).toBe('russia');
    expect([projectPoints(s.game, 'usa'), projectPoints(s.game, 'russia')]).toEqual([0, 45]);
  });
});

describe('benefits, each one checked against the text on its card', () => {
  const owned = (id: GrandProjectId, rest: Partial<GrandProjectState> = {}): GameSession =>
    with_([site(id, { owner: 'usa', zoneId: 'alaska', holder: 'usa', paid: { usa: 5 }, ...rest })]);

  it('cable: income per power on good terms', () => {
    const s = owned('polar_cable');
    const [economy, influence] = numbers(infoOf('polar_cable').reward);
    const income = projectIncome(s.game, 'usa');
    expect(income.economicOutput! % economy).toBe(0);
    expect(income.influencePoints! / influence).toBe(income.economicOutput! / economy);
    expect(projectIncome(s.game, 'china')).toEqual({});
  });

  it('research city: one more action every turn', () => {
    expect(apAllowance(owned('research_city').game, 'usa')).toBe(RULES.actionPoints + 1);
    expect(apAllowance(owned('research_city').game, 'china')).toBe(RULES.actionPoints);
  });

  it('sensor net: garrisons grow and stop at the limit', () => {
    const s = owned('sensor_net');
    const [step, limit] = numbers(infoOf('sensor_net').reward);
    s.game.zones.alaska.militaryPresence = { usa: 10 };
    stepGrandProjects(s.game);
    expect(s.game.zones.alaska.militaryPresence.usa).toBe(10 + step);
    for (let i = 0; i < 12; i++) stepGrandProjects(s.game);
    expect(s.game.zones.alaska.militaryPresence.usa).toBe(limit);
  });

  it('seed archive: a floor under legitimacy', () => {
    const s = owned('seed_archive');
    const [floor] = numbers(infoOf('seed_archive').reward);
    s.game.factions.usa.resources.legitimacy = 12;
    stepGrandProjects(s.game);
    expect(s.game.factions.usa.resources.legitimacy).toBe(floor);
    s.game.factions.usa.resources.legitimacy = 70;
    stepGrandProjects(s.game);
    expect(s.game.factions.usa.resources.legitimacy).toBe(70);
  });

  it('rescue command: tension falls', () => {
    const s = owned('rescue_command');
    const r = relation(s, 'usa', 'russia');
    r.tensionValue = 60;
    stepGrandProjects(s.game);
    expect(r.tensionValue).toBe(51);
  });

  it('flagship: icebreakers on the day it is commissioned', () => {
    const s = with_([site('icebreaker_flagship', { paid: { usa: 4 }, lastPaid: { usa: 4 } })]);
    const before = s.game.factions.usa.resources.icebreakerCapacity;
    const { session } = must(s, fund('icebreaker_flagship'));
    expect(session.game.factions.usa.resources.icebreakerCapacity - before).toBe(numbers(infoOf('icebreaker_flagship').reward)[0]);
  });
});

describe('waves', () => {
  it('open two at a time, the same for the same seed', () => {
    const run = (): string => {
      const s = rich('usa', 11);
      const seen: string[] = [];
      for (let turn = 1; turn <= 9; turn++) {
        s.game.turn = turn;
        stepGrandProjects(s.game);
        seen.push(`${turn}:${s.game.grandProjects?.map(p => p.id).join(',') ?? ''}`);
      }
      return seen.join(' ');
    };
    expect(run()).toBe(run());
    const s = rich('usa', 11);
    RULES.grandProjects.waves.forEach((turn, i) => {
      s.game.turn = turn;
      stepGrandProjects(s.game);
      expect(s.game.grandProjects!.length).toBeLessThanOrEqual(RULES.grandProjects.perWave * (i + 1));
    });
    expect(new Set(s.game.grandProjects!.map(p => p.id)).size).toBe(RULES.grandProjects.waves.length * RULES.grandProjects.perWave);
  });
});
