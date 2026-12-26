import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ADVISORS, adviceFor, inVoice, spokenTip } from '../../src/app/advisorTips';
import { battleLine } from '../../src/app/battleLine';
import { aboutLine, automaticLine, forgetLines, loadLateLines, talkTo } from '../../src/app/leaderLines';
import type { Moment } from '../../src/app/moments';
import { voiceBlip } from '../../src/audio/voice';
import { LEADER_FACTIONS, LEADER_NAMES } from '../../src/components/PixelArt';
import type { LeaderId } from '../../src/components/PixelArt';
import { ADVISOR_WORDS } from '../../src/features/leaders/advisorWords';
import { BATTLE_LINES } from '../../src/features/leaders/battleWords';
import { GOAL_WORDS, LAST_OF_THE_ICE, LAST_WORDS, OUTREAD, lastWordsOf } from '../../src/features/leaders/lastWords';
import { CRISIS_LINES, LAST_CALLS, LATE_ADVICE, LATE_LINES } from '../../src/features/leaders/lateLines';
import { LINES as EARLY_LINES } from '../../src/features/leaders/lines';
import type { Cause, Lines } from '../../src/features/leaders/lines';
import { LEADER_IDS, portraitShapes } from '../../src/features/leaders/portrait';
import { CAST } from '../../src/features/title/Credits';
import type { BattleReport, GameEvt } from '../../src/game/events';
import { finishLinesOf } from '../../src/game/finishLine';
import { trackOf } from '../../src/game/history';
import { RULES, needOf } from '../../src/game/rules';
import { LEADERS, STANCE } from '../../src/game/leaders';
import { createSession } from '../../src/game/session';
import type { GameSession } from '../../src/game/session';
import type { FactionId } from '../../src/types/game';

const engine = vi.hoisted(() => ({ playVoices: vi.fn() }));
vi.mock('../../src/audio/ChiptuneEngine', () => ({ getChiptuneEngine: () => engine }));

type Line = Extract<Moment, { kind: 'leader' }>;
const IDS = Object.keys(LEADER_NAMES) as LeaderId[];
const POWERS: FactionId[] = ['usa', 'russia', 'china', 'eu'];
const LINES = Object.fromEntries(IDS.map(id => [id, { ...EARLY_LINES[id], ...LATE_LINES[id] }])) as Record<LeaderId, Lines>;

const PAPER: Cause[] = ['torn', 'quit', 'treaty', 'hit', 'hitting', 'notice', 'expired'];
const GROUND: Cause[] = ['won', 'lost', 'beaten', 'held', 'massing'];
const MOOD: Cause[] = ['angry', 'pleased'];
const GREAT: Cause[] = [...PAPER, ...GROUND, ...MOOD, 'elected', 'outvoted', 'raced', 'outraced', 'prize', 'outprized', 'opens', 'outshone', 'closing', 'declares', 'delayed', 'counters', 'countered'];
/** What can happen to whom. Smaller powers run no projects, win no prizes and are not asked for their votes; Greenland's zones can be given back. */
const REACH: Partial<Record<LeaderId, Cause[]>> = {
  trump: GREAT, putin: GREAT, xi: GREAT, eu_president: GREAT,
  carney: [...PAPER, ...GROUND, ...MOOD], store: [...PAPER, ...GROUND, ...MOOD], frederiksen: [...PAPER, ...GROUND, ...MOOD],
  nielsen: [...PAPER, ...GROUND, ...MOOD, 'elected'],
  nato_chief: ['torn', 'treaty', 'hit', 'notice', 'expired', 'lost', 'held', ...MOOD], indigenous_elder: ['torn', 'treaty', 'hit', 'notice', 'expired', 'lost', 'held', ...MOOD],
};

const evt = (rest: Partial<GameEvt> & Pick<GameEvt, 'kind' | 'data'>): GameEvt =>
  ({ id: 'x', turn: 3, importance: 2, scope: 'you', title: '', text: '', actor: 'usa', ...rest }) as unknown as GameEvt;
const at = (turn: number, faction: FactionId = 'usa', seed = 1): GameSession => {
  const session = createSession(faction, seed);
  return { ...session, game: { ...session.game, turn } };
};
// Not at the end of a turn, when a guest may speak in their place.
const said = (events: GameEvt[]): Line => automaticLine(at(9), events, 1, false) as Line;

beforeAll(loadLateLines);
beforeEach(() => { forgetLines(); });

describe('every leader', () => {
  it.each(IDS)('%s has a face, a voice, a name, a title, a place in the credits and lines for what can happen', id => {
    expect(LEADER_IDS).toContain(id);
    expect(portraitShapes(id, { mood: 'neutral', blink: false, mouth: 0 }).length).toBeGreaterThan(6);
    vi.useFakeTimers();
    vi.setSystemTime(3e12 + IDS.indexOf(id) * 9000);
    engine.playVoices.mockClear();
    voiceBlip(id);
    vi.useRealTimers();
    expect(engine.playVoices).toHaveBeenCalledOnce();
    expect(LEADERS[id]).toMatchObject({ id, name: LEADER_NAMES[id], factionId: LEADER_FACTIONS[id] });
    expect(LEADERS[id].title.length).toBeGreaterThan(8);
    expect(CAST.map(c => c.id)).toContain(id);
    for (const cause of REACH[id] ?? (['watch', 'fell'] as Cause[])) expect(LINES[id][cause]?.length ?? 0, cause).toBeGreaterThan(0);
  });

  it('Greenland\'s prime minister has three lines for everything, and an answer to each tension and crisis', () => {
    for (const cause of REACH.nielsen!) expect(LINES.nielsen[cause]!.length, cause).toBeGreaterThanOrEqual(3);
    expect(Object.keys(STANCE.nielsen!)).toHaveLength(5);
    expect(Object.keys(CRISIS_LINES.nielsen!).sort()).toEqual(['defeat', 'negotiation', 'threat', 'victory']);
    expect(Object.keys(BATTLE_LINES.nielsen!)).toHaveLength(4);
  });

  it('the four great powers get about as many jokes as each other, in every pool', () => {
    const four = ['trump', 'putin', 'xi', 'eu_president'] as const;
    const fair = (what: string, sizes: number[]): void => expect(Math.max(...sizes), what).toBeLessThanOrEqual(2 * Math.min(...sizes));
    const size = (pool: unknown): number => (typeof pool === 'string' ? 1 : Object.values(pool ?? {}).reduce<number>((sum, x) => sum + size(x), 0));
    fair('all lines', four.map(id => size(LINES[id])));
    GREAT.forEach(cause => fair(cause, four.map(id => LINES[id][cause]!.length)));
    fair('stances', four.map(id => size(STANCE[id])));
    fair('crises', four.map(id => size(CRISIS_LINES[id])));
    fair('battles', four.map(id => size(BATTLE_LINES[id])));
    fair('last words', four.map(id => size(LAST_WORDS[id])));
    fair('last calls', four.map(id => size(LAST_CALLS[id])));
    fair('words for a goal', four.map(id => size(GOAL_WORDS[id])));
  });

  it('the EU is led by a person with a name, like everybody else', () => {
    expect(LEADERS.eu_president).toMatchObject({ id: 'eu_president', name: 'Ursula von der Leyen', title: 'President of the European Commission' });
    for (const { name } of Object.values(LEADERS)) expect(name).not.toMatch(/^EU /);
  });

  it('nobody speaks in proverbs about wise ice any more', () => {
    const { indigenous_elder: lines } = LINES;
    const all = [...Object.values(lines).flat(), ...Object.values(STANCE.indigenous_elder!).flat(), ...Object.values(CRISIS_LINES.indigenous_elder!).flat(),
      ...LAST_OF_THE_ICE].join(' ');
    expect(all).not.toMatch(/\bice (speaks|will tell|does not like)|grand(mother|children)|homeland|wind there|forty words/i);
  });
});

describe('the two voices of Greenland', () => {
  const capture = (zoneId: string) => evt({ kind: 'capture', actor: 'usa', zoneId, data: { previousOwner: 'denmark' } as never });

  it('Nielsen speaks about its zones, Frederiksen about paper and about ground elsewhere', () => {
    expect(said([capture('greenland_north')]).leaderId).toBe('nielsen');
    expect(said([evt({ kind: 'policy', target: 'denmark', title: 'USA and Greenland sign the Arctic Security Pact',
      data: { actionId: 'propose_treaty', accepted: true } as never })]).leaderId).toBe('frederiksen');
    expect(said([evt({ kind: 'sanction', target: 'denmark', data: { sanctionName: 'Technology Ban against Greenland', status: 'imposed' } as never })]).leaderId).toBe('frederiksen');
    expect(said([capture('svalbard')]).leaderId).toBe('frederiksen');
  });

  it('Frederiksen signs, so she also hears of notice and of the end', () => {
    const notice = evt({ kind: 'policy', target: 'denmark', title: 'USA gives notice on the Arctic Security Pact with Greenland', data: { actionId: 'give_notice', accepted: true } as never });
    const over = evt({ kind: 'deal', target: 'denmark', title: 'The Arctic Security Pact with Greenland has ended', data: { dealName: 'Arctic Security Pact', status: 'expired' } as never });
    for (const event of [notice, over]) {
      const line = said([event]);
      expect(line.leaderId).toBe('frederiksen');
      expect(line.message).toContain('Arctic Security Pact');
    }
  });

  it('and one takes over when the other has said it all', () => {
    const treaty = evt({ kind: 'policy', target: 'denmark', title: 'USA and Greenland sign the Arctic Security Pact', data: { actionId: 'propose_treaty', accepted: true } as never });
    const speakers = Array.from({ length: 5 }, () => said([treaty])?.leaderId);
    expect(new Set(speakers)).toEqual(new Set(['frederiksen', 'nielsen']));
  });

  it('take turns on the telephone, and remember what you did', () => {
    const session = at(6);
    session.game.log = [{ ...capture('greenland_south'), turn: 5 }];
    const calls = Array.from({ length: 4 }, () => talkTo(session.game, 'denmark') as Line);
    expect(calls.map(c => c.leaderId)).toEqual(['nielsen', 'frederiksen', 'nielsen', 'frederiksen']);
    expect(calls[0].message).toContain('You took South Greenland from us');
    expect(aboutLine(calls[0].message)).toBe('You took South Greenland from them');
  });

  it('a battle over Greenland is Nielsen\'s, a Danish fleet elsewhere is not', () => {
    const report = (rest: Partial<BattleReport>): BattleReport => ({
      attacker: 'usa', defender: 'denmark', operation: 'strike', zoneId: 'greenland_east', success: true, captured: false, odds: 55,
      attackerUnits: [], defenderUnits: [], losses: [], stance: 'standard', description: '', worldReaction: '', tensionChange: 0, legitimacyCost: 0, ...rest,
    }) as BattleReport;
    expect(battleLine(at(5), report({}))!.leaderId).toBe('nielsen');
    expect(battleLine(at(5), report({ attacker: 'denmark', defender: 'usa', zoneId: 'svalbard' }))!.leaderId).toBe('frederiksen');
  });
});

describe('the race to the finish', () => {
  it('a rival says what it is after, and answers a session that holds it up', () => {
    const session = at(9);
    session.game.ambitions = { russia: { id: 'hegemonic', declaredTurn: 8, stepsDone: 0 } } as never;
    const hear = (event: GameEvt): Line => automaticLine(session, [event], 1, false) as Line;
    const declared = hear(evt({ kind: 'world', actor: 'russia', data: { eventId: 'ambition_declared' } as never }));
    expect(declared).toMatchObject({ leaderId: 'putin' });
    expect(declared.message).toContain('Arctic Hegemony');
    const delayed = hear(evt({ kind: 'world', actor: 'usa', target: 'russia', data: { eventId: 'emergency_session' } as never }));
    expect(delayed).toMatchObject({ leaderId: 'putin', tone: 'threat' });
    // Sessions that others hold about each other are between them.
    expect(hear(evt({ kind: 'world', actor: 'china', target: 'russia', data: { eventId: 'emergency_session' } as never }))).toBeNull();
  });
});

describe('the last turn before a win', () => {
  const GOALS = ['hegemonic', 'economic', 'diplomatic', 'military', 'nobel_peace'] as const;
  const LEAD: Partial<Record<FactionId, LeaderId>> = { usa: 'trump', russia: 'putin', china: 'xi', eu: 'eu_president' };

  it('each great power has words of its own for each goal, before it wins and after', () => {
    const all = POWERS.flatMap(p => GOALS.flatMap(goal => {
      const id = LEAD[p]!;
      const before = LAST_CALLS[id]![goal];
      const after = GOAL_WORDS[id]![goal];
      expect(before.length, `${id} ${goal}`).toBeGreaterThanOrEqual(2);
      expect(after.length, `${id} ${goal}`).toBeGreaterThanOrEqual(2);
      expect(lastWordsOf(id, 'goal', goal)).toBe(after);
      return [...before, ...after];
    }));
    POWERS.forEach(p => {
      expect(OUTREAD[LEAD[p]!]).toHaveLength(2);
      expect(lastWordsOf(LEAD[p]!, 'beaten', 'scientific')).toBe(OUTREAD[LEAD[p]!]);
      expect(lastWordsOf(LEAD[p]!, 'beaten', 'economic')).toBe(LAST_WORDS[LEAD[p]!]!.beaten);
    });
    all.push(...Object.values(OUTREAD).flatMap(x => [...x!]));
    all.forEach(line => {
      expect(line).toMatch(/\{[xX]\}/);
      expect(line.replace(/\{[xX]\}/, 'Climate Science Leadership').split(/\s+/).length, line).toBeLessThanOrEqual(25);
    });
    expect(new Set(all).size).toBe(all.length);
  });

  it('the winner speaks, before anything else and without waiting for its turn to talk', () => {
    const goal = (held: number): GameEvt => evt({ kind: 'goal', actor: 'china', scope: 'rival', data: { endType: 'economic', held, needed: 3 } as never });
    const angry = evt({ kind: 'reaction', actor: 'russia', target: 'usa', data: { by: 'russia', mood: 'angry', cause: 'You claimed Svalbard, which it wanted' } });
    const near = automaticLine(at(9), [angry, goal(2)], 8, true) as Line;
    expect(near.leaderId).toBe('xi');
    expect(LAST_CALLS.xi!.economic.map(l => l.replace(/\{[xX]\}/, 'Economic Leadership'))).toContain(near.message);
    // Two turns before there is time for the rest of the news, and for the usual pause.
    expect(automaticLine(at(9), [angry, goal(1)], 8, true)).toBeNull();
    expect((automaticLine(at(9), [angry, goal(1)], 6, true) as Line).leaderId).toBe('putin');
  });
});

describe('the advisors', () => {
  const NEEDS: Record<string, RegExp> = {
    nuclear: /\{x\}/, crisis: /\{x\}/, legitimacy: /\{n\}%.*zero/, economy: /(treasury|money).*(build|building).*survey/, fronts: /\{x\}/,
    behind: /\{x\}.*\{n\} points/, ambition: /ambition.*pays|pays.*ambition/i, full: /full/i, delivery: /cooperat|[Nn]o friend/, research: /(laboratories are idle|No research is running)/, unarmed: /(No|no) (forces|army).*Any rival can walk in|any rival can walk in/,
    zone_free: /^\{x\} is free to take/, zone_foreign: /^\{x\} belongs to \{y\}/,
  };

  it.each(POWERS)('the advisor of %s says every fact, in a voice, and never the same words two turns running', me => {
    const { leader } = ADVISORS[me];
    const words = { ...ADVISOR_WORDS[leader]!, ...LATE_ADVICE[leader]! };
    expect(Object.keys(words)).toHaveLength(29);
    for (const [kind, lines] of Object.entries(words)) {
      lines.forEach(line => {
        expect(line, line).toMatch(NEEDS[kind] ?? (['spent', 'calm'].includes(kind) ? /./ : /^\{x\}/));
        // Without the fact that is put in, a joke takes one line of the box at most, and a full tip three.
        const own = line.replace(/\{\w\}/g, '');
        expect(own.length, line).toBeLessThanOrEqual(line.startsWith('{x} ') && !NEEDS[kind] ? 46 : 94);
      });
      for (let turn = 1; turn < 20; turn++) {
        const facts = { x: 'X', y: 'Y', n: 7 };
        const now = inVoice(leader, kind as never, turn, facts);
        expect(now).toBe(inVoice(leader, kind as never, turn, facts));
        expect(now).not.toBe(inVoice(leader, kind as never, turn + 1, facts));
        expect(now).not.toMatch(/[{}]/);
      }
    }
  });

  it.each([1, 2, 3])('with %i turns left before a rival wins, name an order that can be given', left => {
    for (const me of POWERS) {
      const rival = me === 'russia' ? 'usa' : 'russia';
      const session = at(RULES.end.fromTurn + 1, me, 5);
      const { game } = session;
      game.factions[me].resources.influencePoints = 90;
      const need = needOf(game, rival);
      Object.values(game.zones).filter(z => z.controller !== me).slice(0, need.hegemonicZones).forEach(z => { z.controller = rival; });
      trackOf(game).streaks[rival] = { hegemonic: need.turns.hegemonic - left };
      const clock = finishLinesOf(session).find(l => l.faction === rival && l.running);
      // The goal takes two turns, so with three to go nothing has started counting yet.
      if (!clock) { expect(left).toBe(3); continue; }
      const [first] = adviceFor(session, null);
      expect(first).toMatchObject({ id: 'countdown', tone: 'urgent' });
      expect(first.message).toContain('Arctic Hegemony');
      const kind = clock.turnsLeft === 1 ? 'last_call' : clock.turnsLeft === 2 ? 'closer' : 'countdown';
      const jokes = LATE_ADVICE[ADVISORS[me].leader]![kind].map(l => l.replace('{x} ', ''));
      expect(jokes.some(j => first.message.endsWith(j)), first.message).toBe(true);
      const works = clock.help.some(h => h.ok);
      expect(first.next, first.next).toMatch(works ? /^Stop it: .+\.$/ : /^(No order of ours stops it now|Not this turn)\. .+/);
      expect(first.next).not.toMatch(/undefined|null/);
    }
  });

  it('are Burnham, Lukashenko, Kim and Stubb, and no line stands twice', () => {
    expect(POWERS.map(p => ADVISORS[p].leader)).toEqual(['burnham', 'lukashenko', 'kim', 'stubb']);
    const all = [...Object.values(ADVISOR_WORDS), ...Object.values(LATE_ADVICE)].flatMap(w => Object.values(w!).flat());
    expect(new Set(all).size).toBe(all.length);
  });

  it.each(POWERS)('%s gets advice that is filled in, with something to do about it', me => {
    const session = createSession(me, 7);
    session.game.factions[me].resources.legitimacy = 31;
    const tips = adviceFor(session, 'svalbard');
    tips.forEach(tip => {
      expect(tip.message).not.toMatch(/[{}]|undefined/);
      expect(tip.next.length).toBeGreaterThan(10);
    });
    expect(tips.find(t => t.id === 'legitimacy')!.message).toContain('31%');
  });

  it.each(POWERS)('the advisor of %s says no line of his own twice in front, and then says what to do instead', me => {
    const front: string[] = [];
    for (let turn = 2; turn < 20; turn++) {
      const session = createSession(me, 77);
      session.game.turn = turn;
      session.game.activeCrisis = null;
      const [tip] = adviceFor(session, null);
      const said = spokenTip(session, tip);
      expect(spokenTip(session, tip)).toBe(said);
      if (said === tip.message) front.push(tip.line!);
      else expect(said).toBe(tip.next);
    }
    expect(front.length).toBeGreaterThan(1);
    expect(new Set(front).size).toBe(front.length);
  });
});
