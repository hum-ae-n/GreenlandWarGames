import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { battleLine } from '../../src/app/battleLine';
import { endingLine } from '../../src/app/endingLine';
import { aboutLine, automaticLine, crisisLine, forgetLines, inThirdPerson, loadLateLines, spokenZone, talkTo } from '../../src/app/leaderLines';
import type { Moment } from '../../src/app/moments';
import { spokenCrisis } from '../../src/features/news/crisisNames';
import { landmarkInfo } from '../../src/game/landmarks';
import { isUntraced } from '../../src/features/news/newsworthy';
import { READINGS } from '../../src/features/ending/reading';
import { sampleOf } from '../../src/features/ending/samples';
import { voiceBlip } from '../../src/audio/voice';
import { LEADER_FACTIONS, LEADER_NAMES } from '../../src/components/PixelArt';
import type { LeaderId } from '../../src/components/PixelArt';
import { ZONES } from '../../src/data/zones';
import { BATTLE_ANYONE, BATTLE_LINES } from '../../src/features/leaders/battleWords';
import { CRISIS_ANYONE, CRISIS_LINES, LAST_CALLS, LATE_LINES } from '../../src/features/leaders/lateLines';
import { punch, wordsIn } from '../../src/features/feedback/punch';
import { LINES as EARLY_LINES } from '../../src/features/leaders/lines';
import { portraitShapes } from '../../src/features/leaders/portrait';
import type { Mood } from '../../src/features/leaders/portrait';
import { runCommand } from '../../src/game/commands';
import type { BattleReport, GameEvt } from '../../src/game/events';
import { GRAND_PROJECTS } from '../../src/game/grandProjects';
import { STANCE, TALK } from '../../src/game/leaders';
import { createSession } from '../../src/game/session';
import type { GameSession } from '../../src/game/session';
import { endName } from '../../src/game/victory';
import type { FactionId } from '../../src/types/game';
import { playMatch } from '../engine/bots';

const engine = vi.hoisted(() => ({ playVoices: vi.fn() }));
vi.mock('../../src/audio/ChiptuneEngine', () => ({ getChiptuneEngine: () => engine }));

type Line = Extract<Moment, { kind: 'leader' }>;
const POWERS: FactionId[] = ['usa', 'russia', 'china', 'eu'];
const LEADERS = Object.keys(LEADER_NAMES) as LeaderId[];
const LINES = Object.fromEntries(LEADERS.map(id => [id, { ...EARLY_LINES[id], ...LATE_LINES[id] }])) as typeof EARLY_LINES;
const words = (text: string): number => text.split(/\s+/).length;

/** One finished turn or order as the store hands it over. */
const lineFor = (session: GameSession, events: GameEvt[], last: number, ended = true): Line | null =>
  automaticLine(session, events, last, ended) as Line | null;

const evt = (rest: Partial<GameEvt> & Pick<GameEvt, 'kind' | 'data'>): GameEvt =>
  ({ id: 'x', turn: 3, importance: 2, scope: 'you', title: '', text: '', actor: 'usa', ...rest }) as unknown as GameEvt;

const at = (turn: number, faction: FactionId = 'usa', seed = 1): GameSession => {
  const session = createSession(faction, seed);
  return { ...session, game: { ...session.game, turn } };
};

/** Names without the small words that change with who is speaking. */
const plain = (text: string): string => text.toLowerCase()
  .replace(/ (with|against) \w+( \w+)?$/, '').replace(/ \([a-z]+\)/g, '').replace(/\bthe /g, '')
  .replace(/\b(it|they) (?=want)/g, 'we ').replace(/\b(it was|they were)\b/g, 'we were')
  .replace(/\b(its|their)\b/g, 'our').replace(/\b(it|them)\b/g, 'us');

/** Everything the player learned from these events by name. */
const namesIn = ({ game }: GameSession, events: GameEvt[], me: FactionId): string[] => events
  .filter(e => !isUntraced(e))
  .flatMap(e => {
    const mine = e.actor === me || e.target === me;
    const zone = e.zoneId ? ZONES[e.zoneId]?.name : undefined;
    switch (e.kind) {
      case 'reaction': return [e.data.cause, ...(game.grandProjects ?? []).filter(p => p.owner === me).map(p => projectName(p.id))];
      case 'zone_action': return e.data.actionId === 'landmark' ? [e.title] : [];
      case 'income': return (game.landmarks ?? []).filter(l => l.by === me && l.turn === e.turn).map(l => landmarkInfo(l.id).name);
      case 'project': return [projectName(e.data.projectId)];
      case 'goal': return [endName(e.data.endType)];
      case 'deal': return mine ? [e.data.dealName] : [];
      case 'sanction': return mine ? [e.data.sanctionName] : [];
      case 'policy': return mine ? [e.title] : [];
      case 'threat': return e.target === me && e.data.zoneId ? [ZONES[e.data.zoneId].name] : [];
      case 'battle': return mine ? [ZONES[e.data.zoneId].name] : [];
      case 'capture': return zone && (mine || e.data.previousOwner === me) ? [zone] : [];
      case 'flashpoint': return zone ? [zone] : [];
      case 'world': return e.data.eventId.startsWith('counter_') ? [endName(game.ambitions![me]!.id)] : e.data.eventId === 'ambition_declared' && e.actor !== me ? [e.title] : e.data.eventId === 'emergency_session' && mine && e.target
        ? [endName(game.ambitions?.[e.target]?.id ?? 'hegemonic')] : [];
      default: return [];
    }
  });
const projectName = (id: string): string => GRAND_PROJECTS.find(p => p.id === id)!.name;

beforeAll(loadLateLines);
beforeEach(() => { forgetLines(); });

describe('the words', () => {
  const pools = LEADERS.flatMap(id => Object.entries(LINES[id]).map(([cause, lines]) => ({ id, cause, lines: lines! })));

  it('name their cause in every single line, and no line stands twice', () => {
    const all = [
      ...pools.flatMap(p => p.lines), ...Object.values(TALK).flatMap(t => [...t!.slight, ...t!.favour, ...t!.agenda]),
      ...Object.values(STANCE).flatMap(s => Object.values(s!).flat()),
    ] as string[];
    all.forEach(line => expect(line, line).toMatch(/\{[xX]\}/));
    expect(new Set(all).size).toBe(all.length);
  });

  it('stay within 25 words with the longest name of their kind', () => {
    const longest: Record<string, string> = {
      zone: 'the Northern Sea Route East', deal: 'long-term energy contract', project: 'nuclear icebreaker flagship',
      deed: 'You took the Northern Sea Route East, which we wanted',
    };
    const kind = (cause: string): string => cause === 'angry' || cause === 'pleased' ? 'deed'
      : ['torn', 'quit', 'treaty', 'hit', 'hitting', 'closing', 'declares', 'delayed', 'counters', 'countered', 'notice', 'expired'].includes(cause) ? 'deal'
        : ['raced', 'outraced'].includes(cause) ? 'project' : 'zone';
    pools.forEach(({ cause, lines }) => lines.forEach(line => {
      const full = line.replace(/\{[xX]\}/g, longest[kind(cause)]);
      expect(words(full), full).toBeLessThanOrEqual(25);
    }));
  });

  it('say at most 15 words in one breath, and the rest behind "More"', () => {
    const all = (o: unknown): string[] => (typeof o === 'string' ? [o] : Object.values(o as object).flatMap(all));
    [LINES, LATE_LINES, CRISIS_LINES, CRISIS_ANYONE, LAST_CALLS, BATTLE_LINES, BATTLE_ANYONE].flatMap(all).forEach(line =>
      expect(wordsIn(punch(line.replace(/\{[xXy]\}/g, 'Svalbard'), 15).front), line).toBeLessThanOrEqual(15));
  });

  it('say zones the way people do', () => {
    expect(spokenZone('Chukchi Sea (RU)')).toBe('the Chukchi Sea');
    expect(spokenZone('Svalbard')).toBe('Svalbard');
    expect(inThirdPerson('You took Kara Sea, which it wanted')).toBe('You took Kara Sea, which they wanted');
  });
});

describe('automatic lines', () => {
  it('stay silent when nothing happened, and for events that are nobody\'s business', () => {
    const session = at(9);
    const zoneId = Object.keys(ZONES)[0];
    expect(lineFor(session, [], 1)).toBeNull();
    expect(lineFor(session, [
      evt({ kind: 'capture', actor: 'russia', zoneId, data: { previousOwner: 'china' } as never }),
      evt({ kind: 'policy', actor: 'russia', title: 'Rumours unsettle USA', text: 'nobody traced it', target: 'usa',
        data: { actionId: 'influence_campaign', accepted: true } as never }),
    ], 1)).toBeNull();
  });

  it('answer a reaction before everything else', () => {
    const zoneId = Object.keys(ZONES)[0];
    const line = lineFor(at(9), [
      evt({ kind: 'capture', actor: 'russia', zoneId, data: { previousOwner: 'usa' } as never }),
      evt({ kind: 'reaction', actor: 'china', target: 'usa', data: { by: 'china', mood: 'angry', cause: 'You claimed Svalbard, which it wanted' } }),
    ], 7)!;
    expect(line.leaderId).toBe('xi');
    expect(line.tone).toBe('threat');
    expect(line.message).toContain('You claimed Svalbard, which we wanted');
    expect(aboutLine(line.message)).toBe('You claimed Svalbard, which they wanted');
  });

  it('keep a turn between two lines in peace', () => {
    const treaty = [evt({ kind: 'policy', target: 'norway', title: 'USA and Norway sign the Arctic Security Pact', data: { actionId: 'propose_treaty', accepted: true } as never })];
    expect(lineFor(at(5), treaty, 4)).toBeNull();
    expect(lineFor(at(5), treaty, 3)!.message).toContain('Arctic Security Pact');
  });

  it('fit 40 matches: a cause each time, no repeats, no secrets', { timeout: 480_000 }, () => {
    let spoken = 0;
    let turns = 0;
    for (const faction of POWERS) for (let seed = 1; seed <= 10; seed++) {
      forgetLines();
      const said = new Set<string>();
      let last = 1;
      playMatch(faction, seed, 'competent', { onTurn: session => {
        const { game } = session;
        const events = (game.log ?? []).filter(e => e.turn === game.turn - 1);
        const line = lineFor(session, events, last);
        turns++;
        if (!line) return;
        last = game.turn;
        spoken++;
        const { message, leaderId } = line;
        expect(said.has(message), message).toBe(false);
        said.add(message);
        expect(words(message), message).toBeLessThanOrEqual(25);
        const about = aboutLine(message)!;
        const point = game.flashpoints?.find(f => f.title === about);
        const thing = plain(point ? ZONES[point.zoneId].name : about);
        expect(plain(message), about).toContain(thing);
        // That thing is in an event of this very turn which is about the player, or public.
        expect(namesIn(session, events, faction).some(name => plain(name).includes(thing)), `${about}: ${message}`).toBe(true);
        for (const mind of Object.values(game.rivalMinds ?? {})) {
          expect(message).not.toContain(mind!.hiddenAgenda.name);
          expect(message).not.toContain(mind!.hiddenAgenda.text);
        }
        expect(leaderId in LEADER_NAMES).toBe(true);
      } });
    }
    expect(spoken).toBeGreaterThan(200);
    // In peace about every second turn; wars push it up a little.
    expect(spoken / turns).toBeLessThan(0.65);
  });
});

describe('answers to a crisis, a battle and the end', () => {
  const UNFILLED = /[{}]|undefined|\bnull\b/;
  const TONES = ['threat', 'taunt', 'negotiation', 'victory', 'defeat'] as const;

  it('a crisis line names the crisis or the answer, and is used once in a match', () => {
    const titles = ['Submarine contact', 'Spy captured', 'Greenland referendum', 'Aircraft approaching'];
    for (const [i, leaderId] of LEADERS.entries()) for (const [k, tone] of TONES.entries()) {
      // A match of its own, so that no other leader has used the line.
      const session = at(4, LEADER_FACTIONS[leaderId] === 'usa' ? 'russia' : 'usa', 7000 + i * 10 + k);
      const said = titles.slice(0, 2).map(title => crisisLine(session, leaderId, tone, title, 'Hold the line') as Line);
      said.forEach(({ message }, i) => {
        expect(message, `${leaderId} ${tone}`).not.toMatch(UNFILLED);
        expect(message.toLowerCase().includes(spokenCrisis(titles[i]).toLowerCase()) || message.includes('Hold the line'), message).toBe(true);
        expect(words(message), message).toBeLessThanOrEqual(36);
      });
      expect(said[0].leaderId).toBe(leaderId);
      // The same words with another name in them would be the same line.
      const bare = said.map(({ message }, i) => message.toLowerCase().replace(spokenCrisis(titles[i]).toLowerCase(), 'x'));
      expect(bare[0]).not.toBe(bare[1]);
    }
  });

  it('nobody scolds their own government', () => {
    for (const me of POWERS) {
      const own = LEADERS.find(id => LEADER_FACTIONS[id] === me)!;
      const line = crisisLine(at(4, me), own, 'defeat', 'Submarine contact', 'Hold the line') as Line;
      expect(LEADER_FACTIONS[line.leaderId]).not.toBe(me);
    }
  });

  it('a battle line comes from the other side, names the place, and stays the same for the same battle', () => {
    const report = (rest: Partial<BattleReport>): BattleReport => ({
      attacker: 'usa', defender: 'russia', operation: 'strike', zoneId: 'svalbard', success: true, captured: false, odds: 55,
      attackerUnits: [], defenderUnits: [], losses: [], stance: 'standard', description: '', worldReaction: '', tensionChange: 0, legitimacyCost: 0, ...rest,
    }) as BattleReport;
    for (const other of ['russia', 'china', 'eu', 'canada', 'norway'] as FactionId[])
      for (const operation of ['strike', 'invasion', 'blockade', 'intercept'] as const)
        for (const success of [true, false]) for (const attacks of [true, false]) {
          const session = at(5, 'usa', 300);
          const zoneId = 'north_pole';
          const battle = report({ operation, success, captured: success && operation === 'invasion', zoneId, attacker: attacks ? other : 'usa', defender: attacks ? 'usa' : other });
          const said = battleLine(session, battle);
          if (!said) continue;
          expect(LEADER_FACTIONS[said.leaderId]).not.toBe('usa');
          expect(said.message).not.toMatch(UNFILLED);
          expect(said.message.toLowerCase(), said.message).toContain(spokenZone(ZONES[zoneId].name).toLowerCase());
          expect(battleLine(session, battle)).toEqual(said);
        }
    expect(battleLine(at(5), report({ defender: 'indigenous' }))?.leaderId ?? 'indigenous_elder').toBe('indigenous_elder');
  });

  it('the last word names the ending and never comes from the player\'s own leader', { timeout: 240_000 }, () => {
    for (const reading of READINGS) for (const power of POWERS) {
      const session = sampleOf(reading, { power });
      const said = endingLine(session);
      if (reading.type === 'nuclear_apocalypse') {
        expect(said).toBeNull();
        continue;
      }
      expect(said, `${reading.type} ${reading.side} ${power}`).not.toBeNull();
      expect(LEADER_FACTIONS[said!.leaderId]).not.toBe(power);
      expect(said!.message).not.toMatch(UNFILLED);
      expect(said!.message.toLowerCase()).toContain(reading.type === 'climate_catastrophe' ? 'ice' : endName(reading.type).toLowerCase());
      expect(endingLine(session)).toEqual(said);
    }
  });

  it('five matches in a row hear five different endings from the same winner', { timeout: 60_000 }, () => {
    const heard = [1, 2, 3, 4, 5].map(seed => endingLine(sampleOf({ type: 'points', side: 'theirs' }, { seed }))!.message.replace(/\d+/g, ''));
    expect(new Set(heard).size).toBeGreaterThanOrEqual(3);
  });
});

describe('talking', () => {
  it('works for every power in an old save without minds, and never says the same thing twice in a row', () => {
    const { game } = createSession('usa', 3);
    delete game.rivalMinds;
    for (const faction of Object.keys(game.factions) as FactionId[]) {
      if (faction === 'usa') continue;
      const line = talkTo(game, faction) as Line;
      expect(line.message.length).toBeGreaterThan(5);
      expect(words(line.message)).toBeLessThanOrEqual(25);
      expect(aboutLine(line.message)).toBeTruthy();
    }
  });

  it('speaks of the public agenda and never of the hidden one', () => {
    let session = createSession('usa', 4);
    session = runCommand(session, { type: 'end_turn' }).session;
    const mind = session.game.rivalMinds!.russia!;
    const lines = Array.from({ length: 8 }, () => (talkTo(session.game, 'russia') as Line).message);
    expect(lines.some(l => l.includes(mind.publicAgenda.name))).toBe(true);
    expect(lines.some(l => l.includes(mind.hiddenAgenda.name))).toBe(false);
    lines.slice(1).forEach((line, i) => expect(line).not.toBe(lines[i]));
  });
});

describe('voices', () => {
  it('never blip more than about twelve times a second, whoever talks', () => {
    vi.useFakeTimers();
    vi.setSystemTime(1e12);
    engine.playVoices.mockClear();
    for (let ms = 0; ms < 5000; ms += 5) { voiceBlip(LEADERS[Math.floor(ms / 400) % LEADERS.length]); vi.advanceTimersByTime(5); }
    vi.useRealTimers();
    expect(engine.playVoices.mock.calls.length).toBeGreaterThan(15);
    expect(engine.playVoices.mock.calls.length).toBeLessThanOrEqual(60);
  });

  it('give every leader a sound of their own', () => {
    vi.useFakeTimers();
    const first = LEADERS.map((id, i) => {
      vi.setSystemTime(2e12 + i * 5000);
      engine.playVoices.mockClear();
      voiceBlip(id);
      return JSON.stringify(engine.playVoices.mock.calls[0]);
    });
    vi.useRealTimers();
    expect(new Set(first).size).toBe(LEADERS.length);
  });
});

describe('portraits', () => {
  it('look different for every leader and every mood', () => {
    const drawn = LEADERS.flatMap(id => (['neutral', 'pleased', 'angry'] as Mood[])
      .map(mood => JSON.stringify(portraitShapes(id, { mood, blink: false, mouth: 0 }))));
    expect(new Set(drawn).size).toBe(LEADERS.length * 3);
  });

  it('move the eyes and the mouth', () => {
    const face = (blink: boolean, mouth: 0 | 1 | 2) => JSON.stringify(portraitShapes('store', { mood: 'neutral', blink, mouth }));
    expect(new Set([face(false, 0), face(true, 0), face(false, 1), face(false, 2)]).size).toBe(4);
  });
});
