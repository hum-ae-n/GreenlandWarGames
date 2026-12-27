import { describe, expect, it, vi } from 'vitest';
import type { EventData, EventKind, GameEvt } from '../../src/game/events';
import { RULES } from '../../src/game/rules';
import type { GameSession } from '../../src/game/session';
import { createSession } from '../../src/game/session';
import { getResearchSummary } from '../../src/game/technology';
import { threatsTo } from '../../src/game/threats';
import { MAJOR_POWERS, dangerLevels, goalProgress, placeOf, standings } from '../../src/game/victory';
import { rivalView } from '../../src/game/rivalMind';
import { cardsFor, notesFor } from '../../src/features/briefing/cards';
import { forwardHook } from '../../src/features/briefing/hook';
import type { HookKind } from '../../src/features/briefing/hook';
import { movedLandmarks } from '../../src/features/briefing/moved';
import { rivalMoves } from '../../src/features/briefing/rivals';
import { changesFor, lastTurnEvents, placeLine, placesOf } from '../../src/features/briefing/summary';
import { play, POWERS } from '../news/play';

// Whole matches are played here, which is slow on a busy machine.
vi.setConfig({ testTimeout: 60_000 });

const copy = (s: GameSession): GameSession => JSON.parse(JSON.stringify(s));

const evt = <K extends EventKind>(kind: K, data: EventData[K], rest: Partial<GameEvt> = {}): GameEvt => ({
  id: 'e1', turn: 1, actor: 'russia', scope: 'rival', importance: 1, title: 'Russia does it', text: '', kind, data, ...rest,
}) as GameEvt;

// Every power lasts well past turn 5 here, so there is something to compare.
const SEED = 4;

describe.each(POWERS)('the account of a turn as %s', faction => {
  it('compares each turn with the one before, and the first with the start of the match', () => {
    const start = createSession(faction, SEED).game;
    let previous = {
      points: start.factions[faction].victoryPoints,
      zones: Object.values(start.zones).filter(z => z.controller === faction).length,
      influence: start.factions[faction].resources.influencePoints,
      economy: start.factions[faction].resources.economicOutput,
      legitimacy: start.factions[faction].resources.legitimacy,
      readiness: start.factions[faction].resources.militaryReadiness,
    };
    let order = standings(start).map(r => r.faction);
    let turns = 0;
    play(faction, SEED, {
      onTurn: (_, after, events) => {
        const { game } = after;
        const res = game.factions[faction].resources;
        const now = {
          points: game.factions[faction].victoryPoints,
          zones: Object.values(game.zones).filter(z => z.controller === faction).length,
          influence: Math.round(res.influencePoints),
          economy: Math.round(res.economicOutput),
          legitimacy: Math.round(res.legitimacy),
          readiness: Math.round(res.militaryReadiness),
        };
        for (const change of changesFor(after)) {
          expect(change.to, change.key).toBe(now[change.key]);
          expect(change.from, change.key).toBe(previous[change.key]);
        }
        const table = standings(game).map(r => r.faction);
        placesOf(after).forEach(row => {
          expect(row.rank).toBe(table.indexOf(row.faction) + 1);
          if (row.was !== null) expect(row.was).toBe(order.indexOf(row.faction) + 1);
        });
        expect(placeLine(after)).toContain(placeOf(game, faction));

        // Everything the End Turn produced is found again in the log, together with that turn's orders.
        const logged = lastTurnEvents(after);
        expect(logged.slice(-events.length)).toEqual(events);
        expect(new Set(logged.map(e => e.turn)).size).toBe(1);

        previous = now;
        order = table;
        turns++;
      },
    });
    expect(turns).toBeGreaterThan(3);
  });
});

describe('places', () => {
  it('says who moved, and stays silent when a tie hides the old order', () => {
    const s = copy(play('usa', 4, { untilTurn: 3 }));
    const [before, last] = s.game.turnHistory!.slice(-2);
    MAJOR_POWERS.forEach((id, i) => { before.points[id] = 400 - i * 50; });
    before.points.usa = 100;
    s.game.factions.usa.victoryPoints = 9999;
    last.points.usa = 9999;
    expect(placeLine(s)).toBe('1st, up from 4th');
    before.points.usa = before.points.eu;
    before.owners = {};
    expect(placeLine(s)).toBe('1st');
  });

  it('shows no change when the turn before is not on record', () => {
    const s = copy(play('usa', 4, { untilTurn: 4 }));
    s.game.turnHistory = s.game.turnHistory!.slice(-1);
    expect(changesFor(s).every(c => c.from === null)).toBe(true);
  });
});

describe('rivals', () => {
  const s = createSession('usa', 4);
  const russia = (events: GameEvt[]) => rivalMoves(s, events).find(m => m.faction === 'russia')!;
  // Far from anything the USA holds or watches.
  const far = { zoneId: 'kara' };

  it('never names a move the player could not know about', () => {
    const hidden = [
      evt('build', { unitId: 'u', unitType: 'submarine' }, far),
      evt('move', { unitIds: ['u'], unitType: 'submarine', path: ['kara', 'laptev'] }, far),
      evt('zone_action', { actionId: 'fortify' }, far),
      evt('policy', { actionId: 'base_expansion', accepted: true }, far),
      evt('policy', { actionId: 'influence_campaign', accepted: true }, { target: 'usa' }),
      evt('intel', { lines: [] }, { zoneId: 'alaska', target: 'usa' }),
      evt('threat', { by: 'russia', zoneId: 'svalbard' }, { zoneId: 'svalbard', target: 'norway' }),
    ];
    expect(russia(hidden)).toMatchObject({ faction: 'russia', main: null, more: 0 });
  });

  it('says what a quiet power is after, as far as the player may know', () => {
    const { intent, publicAgenda } = rivalView(s.game, 'russia');
    const { text } = russia([]);
    expect(text).toMatch(/^Russia /);
    expect(text).toBe(intent ? intent.text.replace(/\.$/, '') : `Russia ${publicAgenda!.text.charAt(0).toLowerCase()}${publicAgenda!.text.slice(1).replace(/\.$/, '')}`);
  });

  it('picks by consequence', () => {
    const build = evt('build', { unitId: 'u', unitType: 'aircraft' }, { zoneId: 'alaska' });
    const treaty = evt('policy', { actionId: 'propose_treaty', accepted: true }, { target: 'china' });
    const sanction = evt('sanction', { sanctionName: 'Embargo', status: 'imposed' }, { target: 'eu' });
    const threat = evt('threat', { by: 'russia', zoneId: 'alaska' }, { zoneId: 'alaska', target: 'usa' });
    const claim = evt('claim', { previousOwner: null }, far);
    const battle = evt('battle', { operation: 'invasion', success: false } as EventData['battle'], far);
    const capture = evt('capture', { previousOwner: 'eu' }, far);
    const landmark = evt('zone_action', { actionId: 'landmark' }, far);
    const rising = [build, treaty, sanction, landmark, threat, claim, battle, capture];
    rising.forEach((main, i) => {
      expect(russia(rising.slice(0, i + 1))).toMatchObject({ faction: 'russia', main, more: i });
    });
  });

  it('tells each move as a sentence about the power that made it', () => {
    const lines: [GameEvt, string][] = [
      [evt('battle', { operation: 'invasion', success: false } as EventData['battle'], far), 'Russia attacked Kara Sea and was thrown back'],
      [evt('battle', { operation: 'strike', success: true } as EventData['battle'], { zoneId: 'alaska', target: 'usa' }), 'Russia struck your forces in Alaska Coast'],
      [evt('capture', { previousOwner: 'usa' }, { zoneId: 'alaska', target: 'usa' }), 'Russia took Alaska Coast from you'],
      [evt('capture', { previousOwner: 'eu' }, far), 'Russia took Kara Sea from EU'],
      [evt('project', { projectId: 'polar_cable', status: 'stage', paid: 2, stages: 4 }), 'Russia paid stage 2 of 4 of the trans-polar data cable'],
      [evt('project', { projectId: 'polar_cable', status: 'finished', paid: 4, stages: 4 }), 'Russia now owns the trans-polar data cable'],
      [evt('flashpoint', { flashpointId: 'f', status: 'settled', winner: 'russia' }, far), 'Russia won the contest for Kara Sea'],
      [evt('tension', { with: 'russia', from: 'crisis', to: 'conflict' }, { actor: 'world' }), russia([]).text],
    ];
    lines.forEach(([event, text]) => expect(russia([event]).text).toBe(text));
  });

  it.each(POWERS)('only reports what is public or aimed at the player in a real match as %s', faction => {
    play(faction, 9, {
      active: false,
      onTurn: (_, after, events) => rivalMoves(after, events).forEach(({ main }) => {
        if (!main) return;
        const open = ['claim', 'capture', 'battle', 'sanction', 'deal', 'nuclear', 'project', 'flashpoint', 'support', 'space'].includes(main.kind)
          || (main.kind === 'zone_action' && main.data.actionId === 'landmark')
          || (main.kind === 'policy' && main.data.actionId === 'propose_treaty');
        const mine = main.target === faction || (!!main.zoneId && after.game.zones[main.zoneId].controller === faction);
        expect(open || mine).toBe(true);
      }),
    });
  });
});

describe('a landmark that changes hands', () => {
  const capture = (actor: string, previousOwner: string, id = 'c') => evt('capture', { previousOwner, peaceful: true } as EventData['capture'], { id, actor: actor as never, zoneId: 'alaska' });
  const s = createSession('usa', 4);
  s.game.landmarks = [{ id: 'opera', zoneId: 'alaska', by: 'usa', turn: 5 }];

  it('is named with the points that went along, up or down', () => {
    expect(movedLandmarks(s.game, [capture('russia', 'usa')])).toEqual([{ zoneId: 'alaska', name: 'Northernmost Opera House', points: -14 }]);
    expect(movedLandmarks(s.game, [capture('usa', 'russia')])[0].points).toBe(14);
    expect(cardsFor(s, [capture('russia', 'usa')])[0].text).toMatch(/The Northernmost Opera House went with it: \u221214 points\.$/);
  });

  it('is no news when it came back at once, or went between two others', () => {
    expect(movedLandmarks(s.game, [capture('russia', 'usa'), capture('usa', 'russia', 'd')])).toEqual([]);
    expect(movedLandmarks(s.game, [capture('russia', 'china')])).toEqual([]);
  });
});

describe('cards', () => {
  it('has one for every battle of the player, seen from the player\'s side', () => {
    let battles = 0;
    for (const seed of [1, 2, 3]) play('russia', seed, {
      onTurn: (_, after) => {
        const events = lastTurnEvents(after);
        const mine = events.filter((e): e is GameEvt<'battle'> =>
          e.kind === 'battle' && (e.data.attacker === 'russia' || e.data.defender === 'russia'));
        const cards = cardsFor(after, events).filter(c => c.battle);
        expect(cards.map(c => c.id).sort()).toEqual(mine.map(e => e.id).sort());
        mine.forEach(e => {
          const won = (e.data.attacker === 'russia') === e.data.success;
          expect(cards.find(c => c.id === e.id)!.tone).toBe(won ? 'good' : 'bad');
        });
        battles += mine.length;
      },
    });
    expect(battles).toBeGreaterThan(0);
  });

  it('tells damage as well as destruction', () => {
    const loss = (owner: 'usa' | 'russia', damage: number, destroyed = false) => ({ unitId: 'u', unitType: 'submarine' as const, owner, damage, destroyed });
    const battle = {
      attacker: 'russia', defender: 'usa', operation: 'invasion', zoneId: 'alaska', success: false, captured: false,
      losses: [loss('usa', 20), loss('russia', 40, true), loss('russia', 10)], garrisonLoss: 4,
    } as unknown as EventData['battle'];
    const card = (data: EventData['battle']) => cardsFor(createSession('usa', 4), [evt('battle', data, { zoneId: 'alaska', target: 'usa' })])[0].text;
    expect(card(battle)).toBe('You: 1 damaged, garrison down 4. Russia: 1 unit destroyed, 1 damaged.');
    expect(card({ ...battle, losses: [], garrisonLoss: 0 })).toBe('Neither side lost anything.');
  });

  it('gives projects, contests and goals a card, and reactions and plans a note', () => {
    const s = createSession('usa', 4);
    const mine = { actor: 'usa', scope: 'you' } as const;
    const events = [
      evt('project', { projectId: 'sensor_net', status: 'finished', paid: 3, stages: 3 }, { ...mine, id: 'a' }),
      evt('flashpoint', { flashpointId: 'f', status: 'opened' }, { actor: 'world', scope: 'world', id: 'b' }),
      evt('milestone', { goalId: 'g', span: 'turn', delta: { influencePoints: 5 } }, { ...mine, id: 'c', title: 'Goal reached: claim Fram Strait' }),
      evt('reaction', { by: 'russia', mood: 'angry', cause: 'x' }, { id: 'd', importance: 2, text: 'It remembers.' }),
      evt('intent', { by: 'russia', status: 'changed' }, { id: 'e', text: 'It changed its mind.' }),
    ];
    expect(cardsFor(s, events).map(c => [c.id, c.title])).toEqual([
      ['a', 'The under-ice sensor net is yours'], ['b', 'Russia does it'], ['c', 'Claim Fram Strait'],
    ]);
    expect(notesFor(s, events).map(n => [n.id, n.text])).toEqual([['d', 'It remembers.'], ['e', 'It changed its mind.']]);
  });
});

describe('the hook', () => {
  /** Nothing urgent anywhere: relations calm, points far apart, no research and no deals about to end. */
  const calm = (): GameSession => {
    const s = copy(play('usa', 4, { untilTurn: 4, active: false }));
    s.game.relations.forEach(r => { r.tensionLevel = 'cooperation'; r.tensionValue = 20; });
    s.game.nuclearReadiness = 'peacetime';
    s.game.globalIceExtent = 70;
    s.game.factions.usa.resources.legitimacy = 80;
    s.game.attackPlans = [];
    s.game.opportunities = [];
    s.tech.currentResearch = null;
    s.economy.tradeDeals = [];
    s.game.track!.streaks = {};
    s.game.flashpoints = [];
    s.game.grandProjects = [];
    Object.values(s.game.rivalMinds!).forEach(mind => { delete mind!.intent; });
    // An even turn, on which the points are told and the best path waits.
    s.game.turn = 4;
    // Nothing to claim, so the influence has to run out.
    Object.values(s.game.zones).filter(z => !z.controller).forEach(z => { z.controller = 'norway'; });
    MAJOR_POWERS.forEach((id, i) => { s.game.factions[id].victoryPoints = 900 - i * 100; });
    return s;
  };

  it('goes down the list in order as the urgent things are dealt with', () => {
    const s = calm();
    s.game.turn = RULES.end.fromTurn;
    const partner = 'canada';
    s.game.attackPlans = [{ by: 'russia', zoneId: 'alaska', turn: s.game.turn, calmBelow: 0 }];
    s.game.factions.usa.resources.legitimacy = 5;
    s.game.track!.streaks = { russia: { hegemonic: RULES.end.hegemonicTurns - 1 } };
    const zones = Object.values(s.game.zones);
    const owners = zones.map(z => z.controller);
    zones.filter(z => z.controller !== 'usa').slice(0, RULES.end.hegemonicZones).forEach(z => { z.controller = 'russia'; });
    s.game.opportunities = [{
      id: 'o', templateId: 't', title: 'Stranded convoy', text: '', zoneId: 'alaska', expiresTurn: s.game.turn, options: [],
    }];
    s.tech.currentResearch = 'arctic_council_influence';
    s.tech.researchProgress = getResearchSummary(s.tech).turnsRemaining - 1;
    s.economy.tradeDeals = [{
      id: 'd', type: 'shipping_rights', factions: ['usa', partner], name: 'Shipping Rights', description: '',
      turnsRemaining: 1, effects: { faction1Gains: {}, faction2Gains: {} }, isActive: true, signedOnTurn: 1,
    }];
    s.game.factions.russia.victoryPoints = s.game.factions.usa.victoryPoints + 14;

    const steps: [HookKind, () => void][] = [
      // A clock that runs comes before everything, an attack included.
      ['finish', () => {
        s.game.track!.streaks = {};
        zones.forEach((z, i) => { z.controller = owners[i]; });
      }],
      ['attack', () => { s.game.attackPlans = []; }],
      ['danger', () => { s.game.factions.usa.resources.legitimacy = 80; }],
      ['opportunity', () => { s.game.opportunities = []; }],
      ['research', () => { s.tech.currentResearch = null; }],
      ['deal', () => { s.economy.tradeDeals = []; }],
      ['gap', () => { s.game.turn++; }],
      ['aim', () => { s.game.turn = RULES.maxTurns; }],
      ['final', () => {}],
    ];
    for (const [kind, resolve] of steps) {
      // A published session is never changed, and the finish lines are kept per session: each step is a new one.
      const hook = forwardHook({ ...s });
      expect(hook.kind).toBe(kind);
      if (kind === 'gap') expect(hook.title).toBe('14 points behind Russia');
      if (kind === 'attack') expect(hook.zoneId).toBe('alaska');
      resolve();
    }
  });

  it.each(POWERS)('is always true in a real match as %s', faction => {
    const kinds = new Set<HookKind>();
    for (const [seed, active] of [[2, true], [5, false], [17, true]] as const) play(faction, seed, {
      active,
      onTurn: (_, after) => {
        const { game, tech, economy } = after;
        const hook = forwardHook(after);
        kinds.add(hook.kind);
        expect(`${hook.title} ${hook.text}`).not.toMatch(/undefined|NaN|\.\./);
        const table = standings(game);
        const mine = table.find(r => r.faction === faction)!;
        switch (hook.kind) {
          case 'attack':
            expect(threatsTo(game, faction).some(t => t.level === 'danger' && t.zoneId === hook.zoneId)).toBe(true);
            expect(game.zones[hook.zoneId!].controller).toBe(faction);
            break;
          case 'danger':
            expect(Math.max(...dangerLevels(game).map(d => d.danger))).toBeGreaterThanOrEqual(75);
            break;
          case 'goal':
            expect(MAJOR_POWERS.some(f => goalProgress(after, f).some(g => hook.text.startsWith(g.detail)))).toBe(true);
            break;
          case 'opportunity':
            expect(game.opportunities!.some(o => o.expiresTurn >= game.turn && hook.title.includes(o.title))).toBe(true);
            break;
          case 'research':
            expect(hook.title).toContain(getResearchSummary(tech).currentTech!.name);
            if (hook.title.endsWith('next turn')) expect(getResearchSummary(tech).turnsRemaining).toBe(1);
            break;
          case 'deal':
            expect(economy.tradeDeals.some(d => d.isActive && d.turnsRemaining === 1 && hook.title.includes(d.name))).toBe(true);
            break;
          case 'gap': {
            const other = table.find(r => hook.title.endsWith(game.factions[r.faction].shortName))!;
            const gap = Math.abs(other.points - mine.points);
            expect(hook.title.startsWith(gap === 0 ? 'Level' : `${gap} point`)).toBe(true);
            break;
          }
          case 'final': expect(game.turn).toBe(RULES.maxTurns); break;
          case 'over': expect(game.outcome).toBeTruthy(); break;
          case 'aim': expect(goalProgress(after).some(g => g.reachable && `${hook.title} ${hook.text}`.includes(g.name))).toBe(true); break;
        }
      },
    });
    expect(kinds.size).toBeGreaterThan(2);
  });
});
