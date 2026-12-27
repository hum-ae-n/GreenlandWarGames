import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { arrowOf, covers, dimPath, overlap, placeCard, placeInTurn } from '../../src/features/guide/place';
import type { Box } from '../../src/features/guide/place';
import { RULES } from '../../src/game/rules';
import { guideStore, isGuideOn, isLeaving, isWalking, leaveGuide, looked, progressFor, replayGuide, tipLeft, withShown } from '../../src/features/guide/progress';
import type { GuideProgress, StepId } from '../../src/features/guide/progress';
import { MAX_WORDS, PLAIN_VIEW, SKIPPED, STEPS, nextCard } from '../../src/features/guide/steps';
import type { GuideCard, GuideView } from '../../src/features/guide/steps';
import { runCommand } from '../../src/game/commands';
import type { GameCommand, GameSession } from '../../src/game/session';
import { createSession } from '../../src/game/session';
import { GUIDED_CAMPAIGNS_FROM, campaignsAgainst, mayStart } from '../../src/game/support';
import { claimableZones } from '../../src/game/threats';
import { MAJOR_POWERS } from '../../src/game/victory';
import { playMatch } from '../engine/bots';

vi.setConfig({ testTimeout: 120_000 });

const SEEDS = [1, 2, 3, 4];
const wordsIn = (text: string): number => text.split(/\s+/).length;

const fresh = (session: GameSession): GuideProgress => ({ match: 'm', fromTurn: session.game.turn, looked: [], tipTurn: 0, left: false });
const run = (session: GameSession, command: GameCommand): GameSession => {
  const result = runCommand(session, command);
  expect(result.ok, `${command.type}: ${result.reason}`).toBe(true);
  return result.session;
};
const view = (patch: Partial<GuideView> = {}): GuideView => ({ ...PLAIN_VIEW, ...patch });

/** Ends the turn, answering a question the cheap way first so that the match goes on. */
const nextTurn = (session: GameSession): GameSession => {
  let next = run(session, { type: 'end_turn' });
  if (!next.game.outcome && next.game.nuclearPrompt) next = run(next, { type: 'resolve_nuclear', choice: 'deescalate' });
  if (!next.game.outcome && next.game.activeCrisis) next = run(next, { type: 'resolve_crisis', choiceId: next.game.activeCrisis.choices[0].id });
  return next;
};

const ORDER = { type: 'policy', actionId: 'icebreaker_construction' } as const;
const PORT = { type: 'policy', actionId: 'shipping_investment' } as const;
const giveOrder = (session: GameSession): GameSession => {
  const port = runCommand(session, PORT);
  return port.ok ? port.session : run(session, ORDER);
};

/** A player who does what every card says, from here until the walkthrough is over. */
const follow = (start: GameSession, from: GuideProgress): { cards: GuideCard[]; session: GameSession; progress: GuideProgress } => {
  let session = start;
  let progress = from;
  const cards: GuideCard[] = [];
  const see = (patch: Partial<GuideView> = {}): GuideCard | null => {
    const card = nextCard(session, progress, [], view(patch));
    if (card) cards.push(card);
    return card;
  };
  const look = (step: string): void => { progress = { ...progress, looked: [...progress.looked, step as StepId] }; };
  for (let presses = 0; presses < 40; presses++) {
    const card = see();
    if (!card || card.id.startsWith('tip:')) break;
    if (card.id === 'claim') {
      expect(claimableZones(session.game, session.game.playerFaction)).toContain(card.zoneId);
      expect(see({ claimOpen: true })!.targets).toEqual(['claim']);
      session = run(session, { type: 'zone_action', actionId: 'claim', zoneId: card.zoneId! });
    } else if (card.id === 'policy') {
      expect(card.targets).toEqual(['actions']);
      expect(see({ orders: 'empty' })!.targets).toEqual(['economy']);
      expect(see({ orders: 'ready' })!.targets).toEqual(['policy']);
      session = giveOrder(session);
    } else if (card.id === 'end') {
      session = nextTurn(session);
      expect(see({ scene: 'film' })!.id).toBe('film');
      look('film');
      expect(see({ scene: 'film' })).toBeNull();
      expect(see({ scene: 'briefing' })!.targets).toEqual(['continue']);
      look('briefing');
    } else {
      expect(card.read, card.id).toBe(true);
      look(card.id);
    }
  }
  return { cards, session, progress };
};
const idsOf = (cards: GuideCard[]): string[] => [...new Set(cards.map(c => c.id))];

describe('the walkthrough', () => {
  it.each(MAJOR_POWERS)('is finished by doing as %s, one step at a time and in order', faction => {
    for (const seed of SEEDS) {
      const start = createSession(faction, seed, { guided: true });
      const { cards, session, progress } = follow(start, fresh(start));
      expect(idsOf(cards).filter(id => !id.startsWith('tip:'))).toEqual(STEPS);
      expect(session.game.turn).toBe(2);
      expect(progress.looked).toContain('done');
      cards.forEach((card, i) => { if (card.step && cards[i + 1]?.step) expect(cards[i + 1].step!).toBeGreaterThanOrEqual(card.step); });
      // The same from a save.
      expect(nextCard(JSON.parse(JSON.stringify(session)), progress, [])).toEqual(nextCard(session, progress, []));
      expect(nextCard(session, { ...progress, left: true }, [])).toBeNull();
    }
  });

  it('covers every subject a new player needs', () => {
    const start = createSession('usa', 3, { guided: true });
    const { cards } = follow(start, fresh(start));
    const said = (id: string): string => cards.filter(c => c.id === id).map(c => c.text).join(' ');
    const lit = (id: string): string[] => cards.filter(c => c.id === id).flatMap(c => [...c.targets, ...(c.also ?? [])]);
    expect(said('goal')).toMatch(/Most points after 20 turns wins/);
    expect(lit('goal')).toContain('standing');
    expect(lit('purse')).toContain('resources');
    expect(lit('alert')).toContain('tension');
    expect(lit('claim')).toEqual(expect.arrayContaining(['zone', 'claim']));
    expect(said('policy')).toMatch(/2 actions left/);
    expect(lit('policy')).toEqual(expect.arrayContaining(['points', 'actions', 'policy']));
    expect(said('end')).toContain('End turn');
    expect(lit('briefing')).toEqual(expect.arrayContaining(['briefing', 'continue']));
    expect(said('lose')).toMatch(/nuclear war.*legitimacy.*zones/);
    expect(lit('next')).toContain('goals');
  });

  it('says at most 12 words in a step and 15 in a tip, and each tip once', () => {
    const texts = new Map<string, string>();
    const note = (card: GuideCard | null): void => { if (card) texts.set(card.text, card.id); };
    for (const faction of MAJOR_POWERS) for (const seed of SEEDS) {
      const start = createSession(faction, seed, { guided: true });
      // Every zone the card could name.
      for (const zone of Object.values(start.game.zones)) {
        const only = structuredClone(start);
        only.game.zones[zone.id].resources = { oil: 99, gas: 99, minerals: 9, fish: 9, shipping: 99 };
        note(nextCard(only, { ...fresh(only), looked: ['goal'] }, []));
      }
      follow(start, fresh(start)).cards.forEach(note);
    }
    for (const faction of MAJOR_POWERS) for (const seed of [11]) {
      const told: string[] = [];
      playMatch(faction, seed, 'claimer', {
        onTurn: session => {
          const card = nextCard(session, { match: 'm', fromTurn: 1, looked: [...STEPS], tipTurn: 0, left: false }, told);
          if (!card) return;
          note(card);
          expect(card.id).toMatch(/^tip:/);
          told.push(card.id.slice(4));
        },
      });
      expect(new Set(told).size).toBe(told.length);
    }
    expect(new Set(texts.values()).size).toBeGreaterThan(STEPS.length + 3);
    texts.forEach((id, text) => {
      expect(wordsIn(text), `${id}: ${text}`).toBeLessThanOrEqual(id.startsWith('tip:') ? MAX_WORDS.tip : MAX_WORDS.step);
      expect(text).not.toMatch(/undefined|null|\.\./);
    });
    expect(wordsIn(SKIPPED)).toBeLessThanOrEqual(MAX_WORDS.step);
  });

  it('counts things done in another order, and passes over what cannot be done', () => {
    const start = createSession('china', 2, { guided: true });
    let session = giveOrder(start);
    const progress = (...steps: StepId[]): GuideProgress => ({ ...fresh(start), looked: steps });
    // The order came first, so after the claim nobody asks for one.
    const zoneId = nextCard(session, progress('goal'), [])!.zoneId!;
    session = run(session, { type: 'zone_action', actionId: 'claim', zoneId });
    expect(nextCard(session, progress('goal', 'purse', 'alert'), [])!.id).toBe('end');
    // End turn before anything else: the first evening can still be made up for on turn 2.
    const early = nextTurn(start);
    expect(nextCard(early, progress('goal', 'film'), [], view({ scene: 'briefing' }))!.id).toBe('briefing');
    expect(nextCard(early, progress('goal'), [])!.id).toBe('claim');
    // Nothing left to pay with.
    const broke = structuredClone(start);
    Object.assign(broke.game.factions.china.resources, { influencePoints: 0, economicOutput: 0 });
    expect(nextCard(broke, progress('goal'), [])!.id).toBe('purse');
    expect(nextCard(broke, progress('goal', 'purse', 'alert'), [])!.id).toBe('end');
    const spent = structuredClone(start);
    spent.game.actionPoints!.china = 0;
    expect(nextCard(spent, progress('goal', 'purse', 'alert'), [])!.id).toBe('end');
  });

  it('comes back to a step when the order is taken back', () => {
    const start = createSession('eu', 1, { guided: true });
    const seen: GuideProgress = { ...fresh(start), looked: ['goal', 'purse'] };
    const { zoneId } = nextCard(start, seen, [])!;
    const claimed = run(start, { type: 'zone_action', actionId: 'claim', zoneId: zoneId! });
    expect(nextCard(claimed, seen, [])!.id).toBe('alert');
    expect(nextCard(start, seen, [])!.id).toBe('claim');
  });

  it('is quiet while something else has the stage, and speaks of the slip when no briefing opened', () => {
    const start = createSession('russia', 4, { guided: true });
    expect(nextCard(start, fresh(start), [], view({ scene: 'none' }))).toBeNull();
    expect(nextCard(start, fresh(start), [], view({ scene: 'briefing' }))).toBeNull();
    const later = nextTurn(start);
    const seen: GuideProgress = { ...fresh(start), looked: ['goal', 'claim', 'purse', 'alert', 'policy'] };
    expect(nextCard(later, seen, [], view({ slip: true }))).toMatchObject({ id: 'briefing', read: true });
    expect(nextCard(later, seen, [])!.id).toBe('lose');
  });
});

describe('the walkthrough in any match', () => {
  beforeEach(() => { vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }); });
  afterEach(() => { vi.useRealTimers(); });

  it('is off in a match that began without it, and on from this turn once it was asked for', () => {
    let session = createSession('russia', 21);
    for (let i = 0; i < 4; i++) session = nextTurn(session);
    expect(isGuideOn(session)).toBe(false);
    replayGuide(session);
    expect(isGuideOn(session)).toBe(true);
    const progress = progressFor(session, guideStore());
    expect(progress.fromTurn).toBe(session.game.turn);
    const { cards } = follow(session, progress);
    // By turn 5 the free zones may be gone. The rest is always there.
    expect(idsOf(cards)).toEqual(expect.arrayContaining(STEPS.filter(s => s !== 'claim')));
    // The same board from the start is another match.
    expect(isGuideOn(createSession('russia', 21))).toBe(false);
  });

  it('stops for good when it is skipped, says goodbye, and starts again only from How to play', () => {
    const session = createSession('usa', 22, { guided: true });
    replayGuide(session);
    looked(progressFor(session, guideStore()), 'goal');
    expect(progressFor(session, guideStore()).looked).toEqual(['goal']);
    const drawn = progressFor(session, guideStore());
    leaveGuide(drawn);
    // The card that was up says that it was seen only after Skip was pressed.
    looked(drawn, 'film');
    expect([isGuideOn(session), isLeaving(session)]).toEqual([true, true]);
    vi.advanceTimersByTime(10_000);
    expect([isGuideOn(session), isLeaving(session)]).toEqual([false, false]);
    expect(isGuideOn(nextTurn(session))).toBe(false);
    replayGuide(session);
    expect(isGuideOn(session)).toBe(true);
    expect(nextCard(session, progressFor(session, guideStore()), [])!.id).toBe('goal');
  });
});

/** A player who reads every card and does nothing about it. Returns the cards of each turn. */
const ignore = (start: GameSession, turns: number, initial: GuideProgress, act?: (session: GameSession) => GameSession) => {
  let session = start;
  let progress = initial;
  const seen: { turn: number; id: string; text: string }[] = [];
  for (let n = 0; n < turns && !session.game.outcome; n++) {
    const card = nextCard(session, progress, []);
    if (card) {
      seen.push({ turn: session.game.turn, id: card.id, text: card.text });
      progress = withShown(progress, card.id, session.game.turn);
      // The same card again on the same turn: showing it must not take it away.
      expect(nextCard(session, progress, [])?.id).toBe(card.id);
    }
    if (act) session = act(session);
    session = nextTurn(session);
  }
  return { seen, progress, session };
};

const turnsOf = (seen: { turn: number; id: string }[], id: string): number[] => seen.filter(c => c.id === id).map(c => c.turn);

describe('a walkthrough nobody listens to', () => {
  it.each(MAJOR_POWERS)('lets every card go after two turns as %s', faction => {
    for (const seed of [1, 2]) {
      const start = createSession(faction, seed, { guided: true });
      const { seen } = ignore(start, 16, { ...fresh(start), looked: ['goal'] });
      for (const id of new Set(seen.map(c => c.id))) {
        const turns = turnsOf(seen, id);
        expect(turns.length, `${faction} ${seed} ${id}: ${turns.join()}`).toBeLessThanOrEqual(2);
      }
      // The first evening belongs to the first two turns, and the later steps still come.
      expect(turnsOf(seen, 'claim')[0]).toBe(1);
      expect(Math.max(...turnsOf(seen, 'claim'))).toBeLessThanOrEqual(2);
      expect(seen.map(c => c.id)).toEqual(expect.arrayContaining(['lose', 'next', 'done']));
      // The last word goes to what was ignored.
      expect(seen.find(c => c.id === 'done')!.text).toMatch(/waiting by the phone/);
    }
  });

  it('does not bring a card back when the thing is done after all', () => {
    const start = createSession('usa', 2, { guided: true });
    const { progress, session } = ignore(start, 4, fresh(start));
    const [zoneId] = claimableZones(session.game, 'usa');
    const claimed = zoneId ? run(session, { type: 'zone_action', actionId: 'claim', zoneId }) : session;
    expect(nextCard(claimed, progress, [])?.id).not.toBe('claim');
    expect(nextCard(claimed, progress, [], view({ claimOpen: true }))?.id).not.toBe('claim');
  });

  it('starts afresh when replayed in the middle of a match', () => {
    const start = createSession('eu', 5, { guided: true });
    const first = ignore(start, 9, fresh(start));
    const again = ignore(first.session, 6, fresh(first.session));
    for (const id of new Set(again.seen.map(c => c.id))) expect(turnsOf(again.seen, id).length).toBeLessThanOrEqual(2);
    expect(again.seen[0].id).toBe('goal');
  });

  it('reads progress stored by an older version', () => {
    let session = createSession('usa', 6, { guided: true });
    for (let n = 0; n < 11; n++) session = nextTurn(session);
    const old = { match: `usa:${session.game.rng?.seed ?? 0}`, fromTurn: 1, looked: ['move', 'spend'], tipTurn: 0, left: false } as unknown as GuideProgress;
    const kept = progressFor(session, { seen: false, tips: [], progress: old });
    expect(kept).toBe(old);
    // Turn 12 is no time to learn how to claim.
    expect(nextCard(session, kept, [])?.id).toBe('lose');
  });
});

describe('the zone that the walkthrough told the player to claim', () => {
  /** What the player does each turn: nothing after the claim, so nobody defends it. */
  const holdOut = (faction: (typeof MAJOR_POWERS)[number], seed: number, guided: boolean) => {
    let session = createSession(faction, seed, { guided });
    const { zoneId } = nextCard(session, { ...fresh(session), looked: ['goal'] }, [])!;
    session = run(session, { type: 'zone_action', actionId: 'claim', zoneId: zoneId! });
    const asked: number[] = [];
    const held: boolean[] = [];
    while (session.game.turn < GUIDED_CAMPAIGNS_FROM - 1 && !session.game.outcome) {
      session = nextTurn(session);
      if (campaignsAgainst(session.game, faction).length > 0) asked.push(session.game.turn);
      held.push(session.game.zones[zoneId!].controller === faction);
    }
    return { asked, held, session };
  };

  it.each(MAJOR_POWERS)('is still held on turn 5 as %s, and nobody campaigned against it', faction => {
    for (const seed of SEEDS) {
      const { asked, held } = holdOut(faction, seed, true);
      expect(asked, `${faction} ${seed}`).toEqual([]);
      expect(held, `${faction} ${seed}`).toEqual(Array(GUIDED_CAMPAIGNS_FROM - 2).fill(true));
    }
  });

  it('is fair game without the walkthrough, so the rule is what keeps it', () => {
    const asked = MAJOR_POWERS.flatMap(faction => SEEDS.flatMap(seed => holdOut(faction, seed, false).asked));
    expect(asked.length).toBeGreaterThan(0);
  });

  it('spares nobody but the player, only until turn 6 and only when guided', () => {
    const { game } = createSession('usa', 9);
    game.factions.usa.victoryPoints = 500;
    game.factions.russia.victoryPoints = 400;
    const [mine, theirs] = (['usa', 'russia'] as const).map(id => Object.values(game.zones).find(z => z.controller === id)!.id);
    const answers = (guided: boolean | undefined, turn: number) => {
      Object.assign(game, { guided, turn });
      return [mayStart(game, 'eu', mine), mayStart(game, 'eu', theirs)];
    };
    for (let turn = 1; turn <= 8; turn++) {
      expect(answers(undefined, turn)).toEqual([true, true]);
      expect(answers(true, turn)).toEqual([turn >= GUIDED_CAMPAIGNS_FROM, true]);
    }
  });
});

describe('the place of a card', () => {
  it('is on the screen and never over what it points at', () => {
    for (const view of [{ width: 360, height: 640 }, { width: 412, height: 915 }, { width: 1366, height: 768 }, { width: 844, height: 390 }]) {
      const card = { width: Math.min(330, view.width - 16), height: 104 };
      for (let x = 0; x < view.width - 130; x += 40) for (let y = 0; y < view.height - 48; y += 40) {
        const target = { left: x, top: y, width: 130, height: 48 };
        const box = placeCard(card, view, target, []);
        expect(overlap(box, target)).toBe(0);
        expect(box.left).toBeGreaterThanOrEqual(8);
        expect(box.top).toBeGreaterThanOrEqual(8);
        expect(box.left + box.width).toBeLessThanOrEqual(view.width - 8);
        expect(box.top + box.height).toBeLessThanOrEqual(view.height - 8);
      }
    }
  });

  it('points the arrow at the target, and cuts one window for each light', () => {
    const card = { left: 100, top: 100, width: 300, height: 100 };
    expect(arrowOf(card, { left: 120, top: 20, width: 40, height: 40 })).toEqual({ side: 'top', at: 40 });
    expect(arrowOf(card, { left: 380, top: 300, width: 200, height: 40 })).toEqual({ side: 'bottom', at: 282 });
    expect(arrowOf(card, { left: 10, top: 130, width: 40, height: 40 })).toEqual({ side: 'left', at: 50 });
    expect(arrowOf(card, { left: 90, top: 90, width: 400, height: 200 })).toBeNull();
    const path = dimPath({ width: 400, height: 300 }, [card, { left: 0, top: 0, width: 10, height: 10 }]);
    expect(path.match(/M/g)).toHaveLength(3);
    expect(path).not.toMatch(/NaN/);
  });
});

describe('the card never lies on what the player needs (ISS-366, ISS-367)', () => {
  type Rect = [number, number, number, number];
  const box = ([left, top, width, height]: Rect): Box => ({ left, top, width, height });
  /** The three shapes of the card as measured in a browser: as it is, lower, one slim row. */
  const SHAPES = [{ width: 330, height: 107 }, { width: 330, height: 94 }, { width: 344, height: 61 }];
  const grown = ({ left, top, width, height }: Box): Box => ({ left: left - 5, top: top - 5, width: width + 10, height: height + 10 });

  // Real boxes, read from the match screen at these sizes.
  const cases: [string, { width: number; height: number }, Rect, Rect[]][] = [
    ['the claim at 390x844', { width: 390, height: 844 }, [5, 604, 192, 80], [[137, 214, 116, 100], [0, 446, 390, 289], [0, 735, 390, 109]]],
    ['the claim at 360x640', { width: 360, height: 640 }, [3, 410, 179, 74], [[125, 163, 110, 95], [0, 279, 360, 252], [0, 531, 360, 109]]],
    ['the claim at 1440x900', { width: 1440, height: 900 }, [778, 677, 169, 96], [[410, 363, 220, 191], [772, 529, 346, 297]]],
    ['the policy at 390x844', { width: 390, height: 844 }, [8, 597, 330, 66], [[133, 164, 124, 107], [12, 482, 366, 46], [0, 735, 390, 109]]],
    ['the policy at 360x640', { width: 360, height: 640 }, [8, 393, 300, 66], [[124, 115, 112, 97], [12, 278, 336, 46], [0, 531, 360, 109]]],
    ['End turn at 390x844', { width: 390, height: 844 }, [219, 737, 166, 56], [[133, 132, 124, 107], [12, 418, 366, 46], [12, 473, 366, 57], [0, 735, 390, 109]]],
    ['the briefing at 390x844', { width: 390, height: 844 }, [113, 788, 261, 48], [[0, 0, 390, 73], [16, 87, 358, 132], [16, 738, 358, 44], [113, 788, 261, 48]]],
  ];

  it.each(cases)('%s', (_, view, target, never) => {
    const aim = grown(box(target));
    const held = never.map(box);
    const { box: card } = placeInTurn(SHAPES, view, aim, [], held);
    expect(covers(card, aim, held)).toBe(false);
    expect(card.left).toBeGreaterThanOrEqual(0);
    expect(card.top).toBeGreaterThanOrEqual(0);
    expect(card.left + card.width).toBeLessThanOrEqual(view.width);
    expect(card.top + card.height).toBeLessThanOrEqual(view.height);
  });

  it('lowers the card, then slims it, before it lets it cover anything', () => {
    const view = { width: 360, height: 640 };
    // Free: a band of 98 px, which the lower card fits, and then one of 70.
    const walls = (gap: number): Box[] => [box([0, 0, 360, 200]), box([0, 200 + gap, 360, 440 - gap])];
    expect(placeInTurn(SHAPES, view, null, [], walls(120)).shape).toBe(0);
    expect(placeInTurn(SHAPES, view, null, [], walls(98)).shape).toBe(1);
    expect(placeInTurn(SHAPES, view, null, [], walls(70)).shape).toBe(2);
  });

  it('goes to an edge as a slim row when there is no free place, and stays off its target', () => {
    const view = { width: 360, height: 640 };
    const all = [box([0, 0, 360, 640])];
    const target = box([100, 4, 100, 60]);
    const { box: card, shape } = placeInTurn(SHAPES, view, target, [], all);
    expect(shape).toBe(2);
    expect([8, view.height - card.height - 8]).toContain(card.top);
    expect(overlap(card, target)).toBe(0);
  });

  it('keeps the zone being claimed, and then the zone claimed, in sight', () => {
    const start = createSession('usa', 3, { guided: true });
    const progress: GuideProgress = { ...fresh(start), looked: ['goal'] };
    const ask = nextCard(start, progress, [])!;
    const pressed = nextCard(start, progress, [], view({ claimOpen: true, chosen: ask.zoneId }))!;
    expect(pressed.holds).toBe(ask.zoneId);
    const claimed = run(start, { type: 'zone_action', actionId: 'claim', zoneId: ask.zoneId! });
    const next = nextCard(claimed, progress, [])!;
    expect(next.id).toBe('purse');
    expect(next.holds).toBe(ask.zoneId);
  });
});

describe('the tip about landmarks', () => {
  const done: GuideProgress = { match: 'm', fromTurn: 1, looked: [...STEPS], tipTurn: 0, left: false };
  const others = ['vote', 'attack', 'crisis', 'nuclear', 'contest', 'offer', 'project', 'plan'];
  const at = (turn: number, money: number): GameSession => {
    const session = createSession('usa', 3, { guided: true });
    session.game.turn = turn;
    session.game.factions.usa.resources.economicOutput = money;
    return session;
  };

  it('is told once, from the first turn a landmark can be paid for', () => {
    expect(nextCard(at(RULES.landmarks.fromTurn - 1, 500), done, others)?.id).not.toBe('tip:landmark');
    expect(nextCard(at(RULES.landmarks.fromTurn, 10), done, others)?.id).not.toBe('tip:landmark');
    const card = nextCard(at(RULES.landmarks.fromTurn, 500), done, others)!;
    expect(card).toMatchObject({ id: 'tip:landmark', targets: ['actions'], read: true });
    expect(wordsIn(card.text)).toBeLessThanOrEqual(MAX_WORDS.tip);
    expect(nextCard(at(RULES.landmarks.fromTurn, 500), done, [...others, 'landmark'])?.id).not.toBe('tip:landmark');
  });
});

describe('a panel that is open is there to be read', () => {
  const session = createSession('usa', 4, { guided: true });
  const late = (): GuideProgress => ({ ...fresh(session), looked: [...STEPS] });

  it('no step speaks over World, Military or Log, and over Actions only the one about it', () => {
    for (const sheet of ['World', 'Military', 'Log', 'More']) expect(nextCard(session, fresh(session), [], view({ sheet }))).toBeNull();
    expect(nextCard(session, fresh(session), [], view({ sheet: 'Actions' }))).toBeNull();
    const ready: GuideProgress = { ...fresh(session), looked: ['goal', 'claim', 'purse', 'alert'] };
    expect(nextCard(session, ready, [], view({ sheet: 'Actions', orders: 'ready' }))).toMatchObject({ id: 'policy' });
  });

  it('End turn is said over the open Actions of a phone, where the policy was just ordered', () => {
    const given: GuideProgress = { ...fresh(session), looked: ['goal', 'claim', 'purse', 'alert', 'policy'] };
    expect(nextCard(session, given, [], view({ sheet: 'Actions', orders: 'ready' }))).toMatchObject({ id: 'end', targets: ['end-turn'] });
    expect(nextCard(session, given, [], view({ sheet: 'World' }))).toBeNull();
  });

  it('nobody asks "End turn anyway?" while the walkthrough runs', () => {
    replayGuide(session);
    expect(isWalking(session)).toBe(true);
    const later = structuredClone(session);
    later.game.turn = 9;
    expect(isWalking(later)).toBe(false);
    expect(isWalking(createSession('usa', 99))).toBe(false);
    leaveGuide(progressFor(session, guideStore()));
    expect(isWalking(session)).toBe(false);
    replayGuide(session);
  });

  it('no tip stands beside an open sheet', () => {
    const { session: later } = playMatch('usa', 4, 'passive', { untilTurn: 9 });
    const tip = nextCard(later, late(), [], view());
    expect(tip?.id).toMatch(/^tip:/);
    for (const sheet of ['World', 'Actions', 'Military', 'Log']) expect(nextCard(later, late(), [], view({ sheet }))).toBeNull();
  });

  it('a tip that was left is over for this turn, and for good once it was up long enough to read', () => {
    replayGuide(session);
    const known = progressFor(session, guideStore());
    tipLeft(known, 'project', 14, false);
    expect(guideStore().progress!.tipTurn).toBe(14);
    expect(guideStore().tips).not.toContain('project');
    tipLeft(known, 'project', 15, true);
    expect(guideStore().tips).toContain('project');
  });
});
