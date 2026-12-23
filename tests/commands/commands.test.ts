import { describe, expect, it } from 'vitest';
import { previewCommand, runCommand } from '../../src/game/commands';
import type { GameCommand, GameSession } from '../../src/game/session';
import { apOf, RULES } from '../../src/game/rules';
import { applyEconomicEffects, TRADE_DEAL_TEMPLATES } from '../../src/game/economics';
import { performPolicy, TREATIES } from '../../src/game/actions';
import { performZoneAction } from '../../src/game/zoneActions';
import { tensionScore } from '../../src/game/commands/effects';
import { VENTURE } from '../../src/game/commands/projects';
import { TECH_TREE } from '../../src/game/technology';
import { updateTension } from '../../src/game/state';
import type { FactionId } from '../../src/types/game';
import { commandSource, must, relation, rich, session } from './helpers';

const res = (s: GameSession, f: FactionId = s.game.playerFaction) => s.game.factions[f].resources;

/** Tries seeds until a rolled proposal ends the way the test needs. */
const untilStatus = (command: GameCommand, wanted: boolean, make: (seed: number) => GameSession) => {
  for (let seed = 1; seed < 200; seed++) {
    const start = make(seed);
    const result = must(start, command);
    const evt = result.events.find(e => e.kind === 'deal' || e.kind === 'policy')!;
    const yes = evt.kind === 'deal' ? evt.data.status === 'signed' : evt.kind === 'policy' && evt.data.accepted;
    if (yes === wanted) return { start, result };
  }
  throw new Error('no seed gave the wanted answer');
};

describe('ISS-017 extract and toll', () => {
  it('work once per zone per turn and cost a point', () => {
    const s = session();
    const command = { type: 'zone_action', actionId: 'extract', zoneId: 'alaska' } as const;
    const first = must(s, command);
    expect(res(first.session).economicOutput).toBeGreaterThan(res(s).economicOutput);
    expect(apOf(first.session.game, 'usa')).toBe(RULES.actionPoints - 1);
    const again = runCommand(first.session, command);
    expect(again.ok).toBe(false);
    expect(again.reason).toMatch(/this turn/);
  });

  it('pay less when a zone gets no rest', () => {
    const s = rich();
    const command = { type: 'zone_action', actionId: 'toll', zoneId: 'bering_us' } as const;
    const gain = (from: GameSession) => res(must(from, command).session).economicOutput - res(from).economicOutput;
    const full = gain(s);
    const next = structuredClone(must(s, command).session);
    next.game.turn++;
    next.game.usedThisTurn = [];
    expect(gain(next)).toBeLessThan(full);
  });
});

describe('ISS-089 action points', () => {
  it('run out', () => {
    let s = rich();
    for (const zoneId of ['alaska', 'beaufort_us', 'bering_us'])
      s = must(s, { type: 'zone_action', actionId: 'fortify', zoneId }).session;
    const refused = runCommand(s, { type: 'zone_action', actionId: 'extract', zoneId: 'alaska' });
    expect(refused).toMatchObject({ ok: false, reason: 'No action points left this turn.' });
  });

  it('limit rivals with the same functions, without touching the player', () => {
    const s = rich('usa');
    s.game.factions.russia.resources.economicOutput = 100;
    performZoneAction(s.game, 'russia', 'fortify', 'kara');
    expect(apOf(s.game, 'russia')).toBe(RULES.actionPoints - 1);
    expect(apOf(s.game, 'usa')).toBe(RULES.actionPoints);
    expect(s.game.playerFaction).toBe('usa');
    expect(s.game.eventQueue!.some(e => e.kind === 'zone_action' && e.scope === 'rival')).toBe(true);
  });
});

describe('opening claims', () => {
  it.each(['usa', 'russia', 'china', 'eu'] as FactionId[])('%s has a legal first claim', faction => {
    const s = session(faction);
    const legal = Object.keys(s.game.zones).filter(zoneId =>
      previewCommand(s, { type: 'zone_action', actionId: 'claim', zoneId }).ok);
    expect(legal.length).toBeGreaterThan(0);
    const after = must(s, { type: 'zone_action', actionId: 'claim', zoneId: legal[0] });
    expect(after.session.game.zones[legal[0]].controller).toBe(faction);
    expect(after.session.game.factions[faction].controlledZones).toContain(legal[0]);
    expect(after.events.some(e => e.kind === 'claim')).toBe(true);
  });

  it('needs reach', () => {
    // Next to allied Denmark and Norway, but it never freezes, so their ice pilots are no help.
    expect(runCommand(session('usa'), { type: 'zone_action', actionId: 'claim', zoneId: 'giuk_gap' }).ok).toBe(false);
    expect(runCommand(session('russia'), { type: 'zone_action', actionId: 'claim', zoneId: 'fram_strait' }).ok).toBe(false);
  });

  it('is closed by weather', () => {
    const s = session('china');
    s.game.blockedZones = { lomonosov_ridge: 1 };
    expect(runCommand(s, { type: 'zone_action', actionId: 'claim', zoneId: 'lomonosov_ridge' }).reason).toMatch(/weather/);
  });
});

describe('ISS-016 intelligence', () => {
  it('reveals units, resources and an intention', () => {
    const { events } = must(session(), { type: 'zone_action', actionId: 'intel', zoneId: 'murmansk' });
    const report = events.find(e => e.kind === 'intel');
    const text = report?.kind === 'intel' ? report.data.lines.join(' ') : '';
    expect(text).toMatch(/Surface Fleet/);
    expect(text).toMatch(/influence/);
    expect(text).toMatch(/Next move: Russia /);
  });
});

describe('ISS-018 joint venture', () => {
  const command = { type: 'zone_action', actionId: 'invest', zoneId: 'svalbard' } as const;
  const payout = (s: GameSession, sour: boolean): number => {
    const run = (withVenture: boolean): number => {
      const copy = structuredClone(withVenture ? must(s, command).session : s);
      copy.game.factions.usa.resources.economicOutput = 0;
      copy.economy.tradeDeals = [];
      for (let turn = 0; turn < VENTURE.turns; turn++) {
        // Each jump moves relations one level: cooperation to competition, confrontation, crisis.
        if (sour && turn === 2) for (let i = 0; i < 3; i++) updateTension(copy.game, 'usa', 'norway', 500);
        applyEconomicEffects(copy.game, copy.economy);
      }
      return res(copy, 'usa').economicOutput;
    };
    return run(true) - run(false);
  };

  it('pays back when held and loses money when relations collapse', () => {
    expect(payout(rich(), false)).toBeGreaterThan(RULES.zoneActionCosts.invest.eo);
    expect(payout(rich(), true)).toBeLessThan(RULES.zoneActionCosts.invest.eo);
  });

  it('cannot be stacked in one zone', () => {
    const s = structuredClone(must(rich(), command).session);
    s.game.usedThisTurn = [];
    expect(runCommand(s, command).ok).toBe(false);
  });
});

describe('ISS-050 and ISS-051 deals', () => {
  const command = { type: 'propose_deal', dealType: 'shipping_rights', partner: 'eu' } as const;
  const price = TRADE_DEAL_TEMPLATES.shipping_rights.baseCost;

  it('charge the listed price and do not stack', () => {
    const { start, result } = untilStatus(command, true, seed => rich('usa', seed));
    expect(res(start).influencePoints - res(result.session).influencePoints).toBe(price);
    expect(apOf(result.session.game, 'usa')).toBe(RULES.actionPoints - RULES.dealAp);
    const later = structuredClone(result.session);
    later.game.usedThisTurn = [];
    expect(runCommand(later, command).reason).toMatch(/already have this deal/);
  });

  it('cannot be asked again the same turn after a refusal', () => {
    const { start, result } = untilStatus(command, false, seed => rich('usa', seed));
    expect(res(result.session).influencePoints).toBe(res(start).influencePoints);
    expect(apOf(result.session.game, 'usa')).toBe(RULES.actionPoints - 1);
    expect(runCommand(result.session, command).reason).toMatch(/this turn/);
  });

  it('must be affordable', () => {
    const s = rich();
    s.game.factions.usa.resources.influencePoints = price - 1;
    expect(runCommand(s, command).reason).toMatch(/influence/);
  });
});

describe('ISS-012 tension after cancelling', () => {
  it('changes by the amount shown', () => {
    const s = session();
    const before = relation(s, 'usa', 'canada').tensionValue;
    const { session: after } = must(s, { type: 'cancel_deal', dealId: 'us_canada_norad' });
    expect(relation(after, 'usa', 'canada').tensionValue).toBe(before + 25);
    expect(relation(s, 'usa', 'canada').tensionValue).toBe(before);
  });

  it('survives end_turn', () => {
    const s = session();
    const kept = must(s, { type: 'end_turn' }).session;
    const cancelled = must(must(s, { type: 'cancel_deal', dealId: 'us_canada_norad' }).session, { type: 'end_turn' }).session;
    expect(cancelled.economy.tradeDeals.find(d => d.id === 'us_canada_norad')!.isActive).toBe(false);
    expect(tensionScore(cancelled.game, 'usa', 'canada')).toBeGreaterThan(tensionScore(kept.game, 'usa', 'canada'));
  });

  it('works for sanctions, which cannot be flipped within a turn', () => {
    const impose = { type: 'impose_sanction', sanctionType: 'sector_sanctions', target: 'russia' } as const;
    const imposed = must(rich(), impose).session;
    const before = tensionScore(imposed.game, 'usa', 'russia');
    const lifted = must(imposed, { type: 'lift_sanction', sanctionId: imposed.economy.activeSanctions[0].id }).session;
    expect(tensionScore(lifted.game, 'usa', 'russia')).toBe(before - 15);
    expect(lifted.economy.activeSanctions).toHaveLength(0);
    expect(runCommand(lifted, impose).ok).toBe(false);
  });
});

describe('treaties', () => {
  const command = { type: 'policy', actionId: 'propose_treaty', target: 'norway' } as const;

  it('are recorded when accepted, and only then', () => {
    const yes = untilStatus(command, true, seed => rich('usa', seed));
    expect(relation(yes.result.session, 'usa', 'norway').treaties).toContain(TREATIES[0]);
    const no = untilStatus(command, false, seed => rich('usa', seed));
    expect(relation(no.result.session, 'usa', 'norway').treaties).not.toContain(TREATIES[0]);
    expect(no.result.events.find(e => e.kind === 'policy')!.text).toMatch(/odds were/);
    expect(runCommand(no.result.session, command).ok).toBe(false);
  });

  it('change reputation for the player only', () => {
    const s = rich();
    const before = structuredClone(s.game.playerReputation);
    s.game.factions.russia.resources.influencePoints = 200;
    performPolicy(s.game, 'russia', 'naval_patrol', 'norway');
    expect(s.game.playerReputation).toEqual(before);
    const { result } = untilStatus(command, true, seed => rich('usa', seed));
    expect(result.session.game.playerReputation!.peaceTreatiesSigned).toBe(1);
  });
});

describe('ISS-088 refusals', () => {
  it('return the same session, no events and a reason', () => {
    const s = session();
    const copy = structuredClone(s);
    const bad: GameCommand[] = [
      { type: 'zone_action', actionId: 'extract', zoneId: 'kara' },
      { type: 'zone_action', actionId: 'extract', zoneId: 'nowhere' },
      { type: 'policy', actionId: 'propose_treaty' },
      { type: 'policy', actionId: 'no_such_policy' },
      { type: 'propose_deal', dealType: 'military_access', partner: 'russia' },
      { type: 'cancel_deal', dealId: 'china_russia_energy' },
      { type: 'impose_sanction', sanctionType: 'trade_embargo', target: 'canada' },
      { type: 'start_research', techId: 'constructor' },
      { type: 'cancel_research' },
      { type: 'resolve_crisis', choiceId: 'x' },
      { type: 'resolve_nuclear', choice: 'escalate' },
      { type: 'build_unit', unitType: 'aircraft', zoneId: 'kara' },
      { type: 'move_units', unitIds: [], toZoneId: 'alaska' },
      { type: 'operation', operation: 'invasion', unitIds: [], zoneId: 'kara' },
    ];
    for (const command of bad) {
      const result = runCommand(s, command);
      expect(result.session, command.type).toBe(s);
      expect(result.ok, command.type).toBe(false);
      expect(result.reason, command.type).toMatch(/\w+.*\.$/);
      expect(result.events).toEqual([]);
    }
    expect(s).toEqual(copy);
  });

  it('refuse everything once the match has ended', () => {
    const s = session();
    s.game.outcome = { result: 'defeat', type: 'points', winner: 'russia', runnerUp: 'usa', margin: 1, turn: 20 };
    expect(runCommand(s, { type: 'end_turn' })).toMatchObject({ ok: false, reason: 'The match is over.' });
    expect(runCommand(s, { type: 'zone_action', actionId: 'extract', zoneId: 'alaska' }).ok).toBe(false);
  });
});

describe('every command type', () => {
  it('works through runCommand', () => {
    const s = rich();
    const crisis = structuredClone(s);
    crisis.game.activeCrisis = {
      id: 'c1', type: 'test', title: 'Test crisis', description: '', urgency: 'urgent', turnsToRespond: 1,
      choices: [{ id: 'calm', label: 'Stay calm', description: '', consequences: { legitimacyChange: -3 } }],
    };
    const nuclear = structuredClone(s);
    nuclear.game.nuclearPrompt = { level: 'defcon2', cause: 'A test' };
    const strike = must(nuclear, { type: 'resolve_nuclear', choice: 'escalate' });
    expect(strike.session.game.outcome?.result).toBe('defeat');

    const answered = must(crisis, { type: 'resolve_crisis', choiceId: 'calm' });
    expect(answered.events.filter(e => e.kind === 'crisis_resolved')).toHaveLength(1);
    expect(answered.session.game.activeCrisis).toBeNull();
    expect(runCommand(crisis, { type: 'end_turn' }).reason).toMatch(/crisis/);
    expect(must(nuclear, { type: 'resolve_nuclear', choice: 'maintain' }).session.game.nuclearPrompt).toBeNull();

    const sub = s.game.militaryUnits.find(u => u.owner === 'usa' && u.type === 'submarine')!;
    must(s, { type: 'build_unit', unitType: 'aircraft', zoneId: 'alaska' });
    must(s, { type: 'move_units', unitIds: [sub.id], toZoneId: 'high_arctic_west' });
    must(s, { type: 'operation', operation: 'patrol', unitIds: [sub.id], zoneId: 'nsr_east', target: 'russia' });
    const techId = Object.values(TECH_TREE).find(t => t.prerequisites.length === 0)!.id;
    const research = must(s, { type: 'start_research', techId }).session;
    expect(runCommand(research, { type: 'start_research', techId }).ok).toBe(false);
    const cancelled = must(research, { type: 'cancel_research' });
    expect(cancelled.events.filter(e => e.kind === 'research')).toHaveLength(1);
    expect(must(s, { type: 'end_turn' }).session.game.turn).toBe(2);
  });
});

describe('random play', () => {
  it.each(['usa', 'russia', 'china', 'eu'] as FactionId[])('%s: pure, honest previews, nothing negative', faction => {
    const succeeded = new Set<string>();
    let ran = 0;
    // Some orders are rarely possible at random: Russia signs a deal in fewer than one match in two.
    const wanted = ['zone_action', 'policy', 'propose_deal', 'start_research', 'end_turn', 'take_opportunity', 'fund_project', 'defer_crisis'];
    for (let seed = 1; (ran < 250 || !wanted.every(type => succeeded.has(type))) && seed < 60; seed++) {
      let s = session(faction, seed);
      const next = commandSource(seed * 97);
      for (let step = 0; step < 400 && !s.game.outcome; step++) {
        const command = next(s);
        const before = JSON.stringify(s);
        const preview = previewCommand(s, command);
        const result = runCommand(s, command);
        expect(JSON.stringify(s) === before, `${JSON.stringify(command)} changed its input`).toBe(true);
        expect(result.ok).toBe(preview.ok);
        if (!result.ok) {
          expect(result.reason).toBe(preview.reason);
          continue;
        }
        ran++;
        succeeded.add(command.type);
        expect(result.events.length, JSON.stringify(command)).toBeGreaterThan(0);
        for (const f of Object.values(result.session.game.factions))
          for (const [key, value] of Object.entries(f.resources))
            if (!(value >= 0)) throw new Error(`${f.id} ${key} is ${value} after ${JSON.stringify(command)}`);
        s = result.session;
      }
    }
    expect(ran).toBeGreaterThanOrEqual(250);
    wanted.forEach(type => expect(succeeded).toContain(type));
  }, 60_000);
});
