import { describe, expect, it, vi } from 'vitest';
import type { EventData, EventKind, GameEvt } from '../../src/game/events';
import { RULES } from '../../src/game/rules';
import type { GameSession } from '../../src/game/session';
import { createSession } from '../../src/game/session';
import { getResearchSummary } from '../../src/game/technology';
import { threatsTo } from '../../src/game/threats';
import { MAJOR_POWERS, dangerLevels, goalProgress, placeOf, standings } from '../../src/game/victory';
import { cardsFor } from '../../src/features/briefing/cards';
import { forwardHook } from '../../src/features/briefing/hook';
import type { HookKind } from '../../src/features/briefing/hook';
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
const SEED = 3;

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
    expect(turns).toBeGreaterThan(5);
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
    expect(russia(hidden)).toEqual({ faction: 'russia', main: null, text: 'Quiet turn', more: 0 });
  });

  it('picks by consequence', () => {
    const build = evt('build', { unitId: 'u', unitType: 'aircraft' }, { zoneId: 'alaska' });
    const treaty = evt('policy', { actionId: 'propose_treaty', accepted: true }, { target: 'china' });
    const sanction = evt('sanction', { sanctionName: 'Embargo', status: 'imposed' }, { target: 'eu' });
    const threat = evt('threat', { by: 'russia', zoneId: 'alaska' }, { zoneId: 'alaska', target: 'usa' });
    const claim = evt('claim', { previousOwner: null }, far);
    const battle = evt('battle', {} as EventData['battle'], far);
    const capture = evt('capture', { previousOwner: 'eu' }, far);
    const rising = [build, treaty, sanction, threat, claim, battle, capture];
    rising.forEach((main, i) => {
      expect(russia(rising.slice(0, i + 1))).toEqual({ faction: 'russia', main, text: 'Does it', more: i });
    });
  });

  it.each(POWERS)('only reports what is public or aimed at the player in a real match as %s', faction => {
    play(faction, 9, {
      active: false,
      onTurn: (_, after, events) => rivalMoves(after, events).forEach(({ main }) => {
        if (!main) return;
        const open = ['claim', 'capture', 'battle', 'sanction', 'deal', 'nuclear'].includes(main.kind)
          || (main.kind === 'policy' && main.data.actionId === 'propose_treaty');
        const mine = main.target === faction || (!!main.zoneId && after.game.zones[main.zoneId].controller === faction);
        expect(open || mine).toBe(true);
      }),
    });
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
    MAJOR_POWERS.forEach((id, i) => { s.game.factions[id].victoryPoints = 900 - i * 100; });
    return s;
  };

  it('goes down the list in order as the urgent things are dealt with', () => {
    const s = calm();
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
      ['attack', () => { s.game.attackPlans = []; }],
      ['danger', () => { s.game.factions.usa.resources.legitimacy = 80; }],
      ['goal', () => {
        s.game.track!.streaks = {};
        zones.forEach((z, i) => { z.controller = owners[i]; });
      }],
      ['opportunity', () => { s.game.opportunities = []; }],
      ['research', () => { s.tech.currentResearch = null; }],
      ['deal', () => { s.economy.tradeDeals = []; }],
      ['gap', () => { s.game.factions.russia.victoryPoints = 100; }],
      ['aim', () => { s.game.turn = RULES.maxTurns; }],
      ['final', () => {}],
    ];
    for (const [kind, resolve] of steps) {
      const hook = forwardHook(s);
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
            expect(game.opportunities!.some(o => o.expiresTurn === game.turn && hook.title.includes(o.title))).toBe(true);
            break;
          case 'research':
            expect(getResearchSummary(tech).turnsRemaining).toBe(1);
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
          case 'aim': expect(goalProgress(after).some(g => hook.title.includes(g.name))).toBe(true); break;
        }
      },
    });
    expect(kinds.size).toBeGreaterThan(2);
  });
});
