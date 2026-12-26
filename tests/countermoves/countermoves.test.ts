import { describe, expect, it, vi } from 'vitest';
import { runCommand, previewCommand } from '../../src/game/commands';
import { COUNTERS, COUNTER_PACE, counterOf } from '../../src/game/countermoves';
import type { CounterId } from '../../src/game/countermoves';
import type { DifficultyId } from '../../src/game/difficulty';
import { finishLines } from '../../src/game/finishLine';
import { incomeForecast } from '../../src/game/forecast';
import { nextStepOf } from '../../src/game/nextStep';
import { openOffers } from '../../src/game/opportunities';
import type { Opportunity } from '../../src/game/opportunities';
import { AMBITIONS, RULES, needOf } from '../../src/game/rules';
import type { AmbitionId } from '../../src/game/rules';
import type { GameSession } from '../../src/game/session';
import { DOOR_SHUT, campaignProblem, doorProblem } from '../../src/game/support';
import { claimableZones } from '../../src/game/threats';
import { signTreaty } from '../../src/game/treaties';
import { newTreaties } from '../../src/game/state';
import { turnsLeft } from '../../src/game/technology';
import { MAJOR_POWERS, forceStrength } from '../../src/game/victory';
import type { FactionId } from '../../src/types/game';
import { playMatch } from '../engine/bots';
import { openingOf, playOut, settle, theLine } from '../spine/followers';

vi.setConfig({ testTimeout: 600_000 });

const breathe = () => new Promise(resolve => setTimeout(resolve));
const IDS = Object.keys(COUNTERS) as CounterId[];
const GOALS = [...new Set(IDS.map(id => COUNTERS[id].goal))];

const endTurn = (session: GameSession): GameSession => settle(runCommand(settle(session), { type: 'end_turn' }).session);
const offerOf = ({ game }: GameSession): Opportunity | undefined => openOffers(game).find(o => o.kind === 'counter');
const take = (session: GameSession, optionId: string) => runCommand(session, { type: 'take_opportunity', opportunityId: offerOf(session)!.id, optionId });
const settledOf = ({ game }: GameSession) => game.log!.filter(e => e.kind === 'world' && e.data.eventId === 'counter_settled');
const relationsOf = ({ game }: GameSession, me: FactionId) => game.relations.filter(r => r.factions.includes(me));

/** The purse of a power that can afford a dilemma. */
const enrich = (session: GameSession): void => {
  const { game } = session;
  Object.assign(game.factions[game.playerFaction].resources, { influencePoints: 150, economicOutput: 200, legitimacy: 90 });
};

/** The match on turn 8 with this goal declared, and with something of each kind to lose. */
const stage = (me: FactionId, goal: AmbitionId, seed: number): GameSession => {
  const session = structuredClone(settle(playMatch(me, seed, 'competent', { untilTurn: AMBITIONS.fromTurn }).session));
  const { game, tech } = session;
  game.ambitions = { ...game.ambitions, [me]: { id: goal, declaredTurn: game.turn, stepsDone: 0 } };
  game.attackPlans = [];
  delete game.counters;
  enrich(session);
  if (goal === 'diplomatic') (['norway', 'canada', 'nato'] as const).forEach(f => signTreaty(game, me, f, 'Arctic Security Pact'));
  if (goal === 'hegemonic' || goal === 'economic') Object.values(game.zones).filter(z => !z.controller).slice(0, 4).forEach(z => { z.controller = me; });
  if (goal === 'economic') game.projects = [{ id: 'port_test', kind: 'port', name: 'Port facilities', owner: me, turnsLeft: 8, startedOnTurn: 5 }];
  if (goal === 'scientific') Object.assign(tech, { currentResearch: 'arctic_treaty_system', researchProgress: 0 });
  if (goal === 'nobel_peace') relationsOf(session, me).filter(r => r.factions.every(f => MAJOR_POWERS.includes(f))).slice(0, 2)
    .forEach(r => Object.assign(r, { tensionLevel: 'cooperation', tensionValue: 20 }));
  return session;
};

const measure = (session: GameSession, goal: AmbitionId): number => {
  const { game, tech } = session;
  const me = game.playerFaction;
  switch (goal) {
    case 'hegemonic': return Object.values(game.zones).filter(z => z.controller === me).length;
    case 'diplomatic': return newTreaties(game, me);
    case 'military': return Math.round((100 * Math.max(...MAJOR_POWERS.filter(f => f !== me).map(f => forceStrength(game, f)))) / forceStrength(game, me));
    case 'scientific': return game.factions[me].resources.legitimacy - turnsLeft(tech) * 100;
    case 'nobel_peace': return relationsOf(session, me).filter(r => r.tensionLevel === 'cooperation' && r.factions.every(f => MAJOR_POWERS.includes(f))).length;
    case 'economic': return Math.round(game.track?.income[me] ?? 0);
  }
};

const sound = (session: GameSession, where: string): void => {
  expect(JSON.parse(JSON.stringify(session)), where).toEqual(JSON.parse(JSON.stringify(structuredClone(session))));
  const text = JSON.stringify(session.game.log?.slice(-60)) + JSON.stringify(session.game.opportunities ?? []);
  expect(text, where).not.toMatch(/undefined|Infinity|\{who\}|\{it\}|the the | {2}/i);
  expect(text, where).not.toMatch(/NaN/);
};

/** One countermove of this kind, raised by the end of a turn like in any match. */
const raised = (me: FactionId, id: CounterId): GameSession | null => {
  const only = IDS.filter(other => other !== id && COUNTERS[other].on);
  const pace = { ...COUNTER_PACE.diplomat };
  only.forEach(other => { COUNTERS[other].on = false; });
  Object.assign(COUNTER_PACE.diplomat, { chance: 100, first: 1 });
  try {
    for (let seed = 40; seed < 52; seed++) {
      const session = stage(me, COUNTERS[id].goal, seed);
      if (session.game.outcome) continue;
      const next = endTurn(session);
      if (offerOf(next)) return next;
    }
    return null;
  } finally {
    only.forEach(other => { COUNTERS[other].on = true; });
    Object.assign(COUNTER_PACE.diplomat, pace);
  }
};

describe('a countermove', () => {
  it('has three kinds for every goal, and prices that do not compare', () => {
    expect(GOALS).toHaveLength(6);
    GOALS.forEach(goal => expect(IDS.filter(id => COUNTERS[id].goal === goal).length).toBe(3));
    IDS.forEach(id => {
      const [a, b] = COUNTERS[id].prices.map(price => (Object.keys(price) as (keyof typeof price)[]).filter(key => price[key]).sort().join());
      expect(a, id).not.toBe('');
      expect(b, id).not.toBe('');
      // Neither is the other one with something on top.
      expect(a.split(',').every(k => b.split(',').includes(k)) || b.split(',').every(k => a.split(',').includes(k)), id).toBe(false);
    });
  });

  it.each(IDS)('%s can be raised, answered both ways and ignored, by all four powers', async id => {
    const { goal } = COUNTERS[id];
    let seen = 0;
    const texts = new Set<string>();
    for (const me of MAJOR_POWERS) {
      await breathe();
      const session = raised(me, id);
      const where = `${id}, ${me}`;
      if (!session) continue;
      seen++;
      const offer = offerOf(session)!;
      const counter = counterOf(session.game)!;
      texts.add(offer.text);
      sound(session, where);
      expect(counter).toMatchObject({ goal, offerId: offer.id, by: offer.partner });
      expect(counter.by).not.toBe(me);
      expect(counter.threat, where).toMatch(id === 'poach' ? /1 turn longer/ : /\d/);
      expect(offer.templateId).toBe(`counter_${id}`);
      expect(offer.options).toHaveLength(2);
      offer.options.forEach(o => expect(o.detail.length, where).toBeGreaterThan(8));
      const news = session.game.log!.filter(e => e.kind === 'world' && e.data.eventId === 'counter_raised');
      expect(news).toHaveLength(1);
      expect(news[0]).toMatchObject({ actor: counter.by, target: me });

      const rich = structuredClone(session);
      enrich(rich);
      const step = nextStepOf(rich);
      if (step) {
        expect(step.state).toBe('answer');
        expect(step.order!.gain).toBe(`or ${counterOf(rich.game)!.threat}`);
      }
      for (const option of offer.options) {
        const { ok, reason, session: after } = take(rich, option.id);
        expect(ok, `${where}, ${option.id}: ${reason}`).toBe(true);
        expect(counterOf(after.game)).toBeNull();
        expect(measure(after, goal) - measure(rich, goal), `${where}, ${option.id}`)
          .toBeCloseTo(goal === 'scientific' ? -(option.cost.legitimacy ?? 0) : 0);
        const settled = settledOf(after);
        expect(settled).toHaveLength(1);
        expect(settled[0]).toMatchObject({ actor: me, target: counter.by });
        sound(after, where);
        sound(endTurn(after), where);
      }

      const ignored = endTurn(session);
      if (ignored.game.outcome) continue;
      sound(ignored, where);
      expect(ignored.game.opportunities?.some(o => o.id === offer.id)).toBe(false);
      const lapsed = ignored.game.log!.find(e => e.title === `Offer lapsed: ${offer.title}`)!;
      if (!lapsed.text.startsWith('There is nothing left')) expect(settledOf(ignored), where).toMatchObject([{ actor: counter.by, target: me }]);
    }
    expect(seen, id).toBeGreaterThanOrEqual(2);
    expect(texts.size).toBeGreaterThanOrEqual(1);
  });

  it.each(IDS)('%s changes the number of the goal as it said', async id => {
    const { goal } = COUNTERS[id];
    let looked = 0;
    for (const me of MAJOR_POWERS) {
      await breathe();
      const session = raised(me, id);
      if (!session) continue;
      const { game } = session;
      const { threat } = counterOf(game)!;
      const [hit] = offerOf(session)!.silence!.effects;
      // The rest of the turn is left out, by a twin whose rival has changed its mind.
      const twin = structuredClone(session);
      offerOf(twin)!.silence!.effects = [{ kind: 'fend', text: 'nothing happens' }];
      const [with_, without] = [session, twin].map(s => runCommand(settle(s), { type: 'end_turn' }).session);
      if (with_.game.outcome || without.game.outcome || settledOf(with_).length === 0) continue;
      looked++;
      const where = `${id}, ${me}: ${threat}`;
      const change = measure(with_, goal) - measure(without, goal);
      switch (hit.kind) {
        case 'lose_treaty': case 'walkout': case 'estrange': expect(change, where).toBe(-1); break;
        case 'wear': case 'arm': {
          const [, after, before] = /has (\d+)% of your forces, not (\d+)%/.exec(threat)!;
          expect(Number(after)).toBeGreaterThan(Number(before));
          expect(Math.abs(change - (Number(after) - Number(before))), where).toBeLessThanOrEqual(Math.max(2, Number(before) * 0.03));
          break;
        }
        case 'smear': expect(change, where).toBeCloseTo(-hit.amount, 0); break;
        case 'delay': expect(change, where).toBe(-100); break;
        case 'cut_income': case 'lose_stream': {
          const said = hit.kind === 'cut_income' ? hit.about : hit.perTurn;
          // What the next turn will pay, before a rival walks off with a zone. A full treasury would hide it.
          const [a, b] = [with_, without].map(s => {
            s.game.factions[me].resources.economicOutput = 20;
            return incomeForecast(s).economicOutput ?? 0;
          });
          expect(Math.abs(b - a - said), `${where}: ${b} to ${a}`).toBeLessThanOrEqual(3);
          break;
        }
        default: throw new Error(`Not a set-back: ${hit.kind}`);
      }
    }
    expect(looked, id).toBeGreaterThanOrEqual(1);
  });

  it('gives back what was only taken for a while', () => {
    for (const me of MAJOR_POWERS) {
      let session = raised(me, 'undercut');
      if (!session) continue;
      session = endTurn(session);
      const [cut] = session.game.counterCuts ?? [];
      if (!cut) continue;
      const total = (s: GameSession): number => { const r = s.game.zones[cut.zoneId].resources; return r.oil + r.gas + r.shipping; };
      const low = total(session);
      while (!session.game.outcome && session.game.turn <= cut.untilTurn) session = endTurn(session);
      if (session.game.outcome) continue;
      expect(session.game.counterCuts?.some(c => c.untilTurn === cut.untilTurn) ?? false).toBe(false);
      expect(total(session)).toBeGreaterThan(low);
      return;
    }
    throw new Error('No cut was seen.');
  });

  it('is off the desk without a word of harm when there is nothing left to undo', () => {
    const session = raised('eu', 'courted')!;
    const { game } = session;
    const [hit] = offerOf(session)!.silence!.effects;
    if (hit.kind !== 'lose_treaty') throw new Error(hit.kind);
    const relation = game.relations.find(r => r.factions.includes('eu') && r.factions.includes(hit.with))!;
    relation.treaties = relation.treaties.filter(name => name !== hit.name);
    const held = newTreaties(game, 'eu');
    const after = runCommand(session, { type: 'fund_project', projectId: game.grandProjects![0].id }).ok
      ? runCommand(session, { type: 'fund_project', projectId: game.grandProjects![0].id }).session : endTurn(session);
    expect(counterOf(after.game)).toBeNull();
    expect(newTreaties(after.game, 'eu')).toBeGreaterThanOrEqual(held);
    expect(after.game.log!.some(e => e.text.startsWith('There is nothing left there to spoil'))).toBe(true);
    expect(settledOf(after)).toEqual([]);
  });
});

describe('how often it comes', () => {
  const tally = async (level: DifficultyId, seeds: number): Promise<number[]> => {
    const all: number[] = [];
    for (const [n, me] of MAJOR_POWERS.entries()) for (let i = 0; i < seeds; i++) {
      await breathe();
      const from = openingOf(me, 1500 + n * 20 + i, i % 3, level);
      if (!from) continue;
      let last = '';
      let before = 0;
      let offerId = '';
      const end = playOut(from, theLine, i, { onTurn: session => {
        const { game } = session;
        const offer = offerOf(session);
        if (!offer || offer.id === offerId) return;
        offerId = offer.id;
        const where = `${me}, turn ${game.turn}`;
        expect(game.turn, where).toBeLessThan(RULES.maxTurns);
        expect(game.turn, where).toBeGreaterThan(game.ambitions![me]!.declaredTurn);
        expect(game.turn - before, where).toBeGreaterThanOrEqual(2);
        expect(offer.templateId, where).not.toBe(last);
        expect(openOffers(game).filter(o => o.kind === 'counter' || o.kind === 'ultimatum'), where).toHaveLength(1);
        expect(finishLines(session).filter(l => !l.mine), where).toEqual([]);
        expect(offer.options.some(o => previewCommand(session, { type: 'take_opportunity', opportunityId: offer.id, optionId: o.id }).ok), where).toBe(true);
        last = offer.templateId;
        before = game.turn;
      } });
      all.push(end.game.counters?.raised ?? 0);
    }
    return all;
  };
  const mean = (list: number[]): number => list.reduce((sum, n) => sum + n, 0) / list.length;

  it('is three to five times a match on Diplomat, and less on Observer', async () => {
    const [diplomat, observer] = [await tally('diplomat', 10), await tally('observer', 5)];
    console.log(`Countermoves a match: ${mean(diplomat).toFixed(1)} on Diplomat (${[0, 1, 2, 3, 4, 5].map(n => diplomat.filter(c => c === n).length).join(', ')} matches with 0 to 5), ${mean(observer).toFixed(1)} on Observer`);
    expect(diplomat.length).toBeGreaterThanOrEqual(38);
    expect(mean(diplomat)).toBeGreaterThanOrEqual(3);
    expect(Math.max(...diplomat)).toBeLessThanOrEqual(5);
    expect(diplomat.filter(n => n >= 2).length / diplomat.length).toBeGreaterThan(0.8);
    expect(mean(observer)).toBeLessThan(mean(diplomat) - 0.8);
  });

  it('uses every kind before one comes back, and never the same words twice in a match (ISS-336)', async () => {
    let moves = 0;
    let encores = 0;
    for (const [n, me] of MAJOR_POWERS.entries()) for (let i = 0; i < 8; i++) {
      await breathe();
      const from = openingOf(me, 1700 + n * 20 + i, i % 3, i % 2 ? 'commander' : 'diplomat');
      if (!from) continue;
      const seen: Opportunity[] = [];
      playOut(from, theLine, i, { onTurn: session => {
        const offer = offerOf(session);
        if (offer && !seen.some(o => o.id === offer.id)) seen.push(offer);
      } });
      moves += seen.length;
      const kinds = seen.map(o => o.templateId);
      expect(new Set(kinds.slice(0, 3)).size, kinds.join()).toBe(Math.min(3, kinds.length));
      encores += Math.max(0, kinds.length - 3);
      // Names and numbers may come back. The sentences around them may not.
      const bare = (text: string): string => text.replace(/\d+/g, 'n');
      const said = seen.flatMap(o => [...o.text.split(/(?<=[.!?]) /).slice(0, 2), ...o.options.map(option => option.label), o.silence!.text ?? '']).map(bare).filter(Boolean);
      const twice = said.filter((line, at) => said.indexOf(line) !== at);
      expect(twice, `${me} ${i}`).toEqual([]);
    }
    expect(moves).toBeGreaterThan(70);
    expect(encores).toBeGreaterThan(0);
  });

  it('shuts the door of a zone that walked out, for some turns and with a reason (ISS-337)', () => {
    for (const id of ['walkout', 'census'] as const) {
      const session = raised('russia', id);
      if (!session) throw new Error('No zone was stirred up.');
      const { zoneId, threat } = counterOf(session.game)!;
      expect(threat).toContain(`for ${DOOR_SHUT} turns or more`);
      const gone = endTurn(session);
      if (settledOf(gone).length === 0 || gone.game.outcome) continue;
      const opens = session.game.turn + DOOR_SHUT + 1;
      for (let turn = gone.game.turn; turn < opens; turn++) {
        gone.game.turn = turn;
        expect(doorProblem(gone.game, 'russia', zoneId!)).toMatch(new RegExp(`has just walked out on you\\. The door opens again on turn ${opens}\\.$`));
        expect(claimableZones(gone.game, 'russia')).not.toContain(zoneId);
        expect(previewCommand(gone, { type: 'zone_action', actionId: 'claim', zoneId: zoneId! })).toMatchObject({ ok: false, reason: expect.stringContaining('walked out') });
        gone.game.zones[zoneId!].controller = 'usa';
        expect(campaignProblem(gone.game, 'russia', zoneId!)).toContain('walked out');
        gone.game.zones[zoneId!].controller = null;
        // Everybody else is welcome.
        expect(doorProblem(gone.game, 'usa', zoneId!)).toBeNull();
      }
      gone.game.turn = opens;
      expect(doorProblem(gone.game, 'russia', zoneId!)).toBeNull();
      return;
    }
  });

  it('never comes to somebody who has declared nothing', () => {
    playMatch('usa', 77, 'claimer', { onTurn: ({ game }) => expect(game.counters).toBeUndefined() });
  });

  it('joins a match that was saved before there was any', () => {
    const from = structuredClone(openingOf('china', 61, 1)!);
    const old = JSON.parse(JSON.stringify(from)) as GameSession;
    delete old.game.counters;
    delete old.game.counterCuts;
    delete old.game.counterDebts;
    expect(counterOf(old.game)).toBeNull();
    const end = playOut(old, theLine, 3);
    expect(end.game.outcome).toBeTruthy();
    expect(end.game.counters?.raised).toBeGreaterThan(0);
    expect(needOf(end.game, 'china')).toBeDefined();
  });
});
