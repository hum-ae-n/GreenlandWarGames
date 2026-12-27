import { beforeEach, describe, expect, it } from 'vitest';
import { cardsFor } from '../../src/features/briefing/cards';
import { forwardHook } from '../../src/features/briefing/hook';
import { rivalMoves } from '../../src/features/briefing/rivals';
import { knownLog } from '../../src/features/feedback/knownLog';
import { planBeats } from '../../src/features/map/playback';
import { supportMarks } from '../../src/features/map/objectiveMarks';
import { buildEdition } from '../../src/features/news/edition';
import { runRivals } from '../../src/game/ai';
import { neighborsOf } from '../../src/game/adjacency';
import { runCommand } from '../../src/game/commands';
import { factionIntel, zoneIntel } from '../../src/game/commands/intel';
import { addProject } from '../../src/game/commands/projects';
import { drainEvents } from '../../src/game/events';
import { trackOf } from '../../src/game/history';
import type { GameEvt } from '../../src/game/events';
import { REPORTS_TO_REVEAL, chooseIntents, rivalView } from '../../src/game/rivalMind';
import { AMBITIONS, RULES, apOf } from '../../src/game/rules';
import { createSession } from '../../src/game/session';
import { SIGNATURE_NUMBERS } from '../../src/game/signatures';
import type { GameSession } from '../../src/game/session';
import { setZoneController } from '../../src/game/state';
import {
  SUPPORT, answerCampaigns, answerCost, campaignCost, campaignOf, campaignOptions, campaignProblem, checkAnswer, checkCampaign, describeAnswer, describeCampaign, describeUnrest,
  describeVote, easeCampaigns, earliestVote, gainOf, isFoothold, isHeartland, isRestless, openCampaigns, paidFor, restlessZones, runCampaign, stepCampaigns, voteOutlook,
} from '../../src/game/support';
import type { FactionId, GameState } from '../../src/types/game';
import { BOT_NAMES, playMatch } from '../engine/bots';

const POWERS: FactionId[] = ['usa', 'russia', 'china', 'eu'];

let session: GameSession;
let game: GameState;

/** What an underdog brings with one order: the USA and China are far behind Russia on this board. */
const UNDERDOG = SUPPORT.gain + SUPPORT.underdog.gain;

/** A quiet board: everyone can pay, and the points are as given. */
const setUp = (player: FactionId, points: Partial<Record<FactionId, number>> = {}): void => {
  session = createSession(player, 11);
  game = session.game;
  POWERS.forEach(f => {
    Object.assign(game.factions[f].resources, { influencePoints: 500, economicOutput: 300, legitimacy: 80 });
    game.factions[f].victoryPoints = { usa: 200, russia: 400, china: 80, eu: 70, ...points }[f as 'usa'];
  });
  drainEvents(game);
};

const support = (events: GameEvt[]) => events.filter((e): e is GameEvt<'support'> => e.kind === 'support');
/** Everything a turn's end does to campaigns, and the next morning. */
const endTurn = (): GameEvt[] => {
  stepCampaigns(game);
  game.turn++;
  game.usedThisTurn = [];
  POWERS.forEach(f => { game.actionPoints[f] = 3; });
  return drainEvents(game);
};

const order = (by: FactionId, zoneId: string): void => {
  expect(checkCampaign(game, by, zoneId).reason).toBeUndefined();
  runCampaign(game, by, zoneId);
  drainEvents(game);
};

/** Orders until the zone votes. Returns the events of the last turn. */
const win = (by: FactionId, zoneId: string): GameEvt[] => {
  for (let i = 0; i < 6; i++) {
    if ((campaignOf(game, by, zoneId)?.support ?? 0) < SUPPORT.needed) order(by, zoneId);
    const events = endTurn();
    if (game.zones[zoneId].controller === by) return events;
  }
  throw new Error('no vote');
};

describe('who may be won over', () => {
  beforeEach(() => setUp('usa'));

  it('needs a great power ahead on points, and says why not with the numbers', () => {
    expect(campaignProblem(game, 'usa', 'chukchi_ru')).toBeNull();
    expect(campaignProblem(game, 'russia', 'bering_us')).toMatch(/Only a power that is behind.*400 points.*200/);
    game.factions.usa.victoryPoints = 400;
    expect(campaignProblem(game, 'usa', 'chukchi_ru')).toMatch(/behind/);
    expect(campaignOptions(game, 'usa')).toEqual([]);
  });

  it('leaves out homelands, regional states, free zones, own zones and small powers', () => {
    expect(campaignProblem(game, 'china', 'murmansk')).toMatch(/homeland of Russia/);
    expect(campaignProblem(game, 'china', 'alaska')).toMatch(/homeland of the USA/);
    expect(campaignProblem(game, 'usa', 'svalbard')).toMatch(/stand by Norway.*great power/);
    expect(campaignProblem(game, 'usa', 'north_pole')).toMatch(/Claim it/);
    expect(campaignProblem(game, 'usa', 'alaska')).toMatch(/already hold/);
    expect(campaignProblem(game, 'norway', 'kara')).toMatch(/great powers/);
    expect(campaignProblem(game, 'usa', 'atlantis')).toMatch(/Unknown/);
  });

  it('needs a zone next door, a unit nearby or a venture there', () => {
    game.militaryUnits = game.militaryUnits.filter(u => u.owner !== 'china');
    expect(campaignProblem(game, 'china', 'kara')).toMatch(/neighbouring zone, a unit/);
    setZoneController(game, neighborsOf('kara').find(id => game.zones[id].controller === null)!, 'china');
    expect(campaignProblem(game, 'china', 'kara')).toBeNull();
  });

  it.each(['china', 'eu'] as const)('gives %s, which begins without a zone, a target on turn 1', faction => {
    expect(campaignOptions(createSession(faction, 3).game, faction).filter(o => o.check.ok).length).toBeGreaterThan(0);
  });

  it('is not offered when the vote could not come in time', () => {
    game.turn = RULES.maxTurns - 1;
    expect(campaignProblem(game, 'usa', 'chukchi_ru')).toMatch(/Too late/);
    game.turn = RULES.maxTurns - 2;
    expect(campaignProblem(game, 'usa', 'chukchi_ru')).toBeNull();
  });
});

describe('an order', () => {
  beforeEach(() => setUp('usa'));

  it('costs what it says, works once a turn, and goes through runCommand', () => {
    const first = runCommand(session, { type: 'campaign', zoneId: 'chukchi_ru' });
    expect(first.ok).toBe(true);
    const after = first.session.game;
    expect(campaignOf(after, 'usa', 'chukchi_ru')).toMatchObject({ against: 'russia', support: UNDERDOG, startedTurn: 1 });
    expect(after.factions.usa.resources.influencePoints).toBe(500 - SUPPORT.cost.ip!);
    expect(after.actionPoints.usa).toBe(apOf(game, 'usa') - 1);
    expect(support(first.events)[0].data).toMatchObject({ status: 'started', by: 'usa', against: 'russia' });
    expect(runCommand(first.session, { type: 'campaign', zoneId: 'chukchi_ru' }).reason).toMatch(/Already done/);
    // The match that was passed in stays as it was.
    expect(openCampaigns(game)).toEqual([]);
  });

  it('says how many orders are needed and when the vote can come, and keeps to it', () => {
    const [option] = campaignOptions(game, 'usa').filter(o => o.zoneId === 'chukchi_ru');
    expect(option).toMatchObject({ support: 0, gain: UNDERDOG, orders: 3, voteTurn: 3 });
    win('usa', 'chukchi_ru');
    expect(game.turn - 1).toBe(option.voteTurn);
  });

  it('grows by itself with a joint venture in the zone', () => {
    order('usa', 'chukchi_ru');
    addProject(game, { kind: 'venture', name: 'Venture', owner: 'usa', zoneId: 'chukchi_ru', turnsLeft: 5 });
    endTurn();
    expect(campaignOf(game, 'usa', 'chukchi_ru')!.support).toBe(UNDERDOG + SUPPORT.venture);
  });

  it('fades when left alone and ends at zero, with a word to both sides', () => {
    order('usa', 'chukchi_ru');
    endTurn();
    expect(campaignOf(game, 'usa', 'chukchi_ru')!.support).toBe(UNDERDOG);
    endTurn();
    expect(campaignOf(game, 'usa', 'chukchi_ru')!.support).toBe(UNDERDOG - SUPPORT.fade);
    let events: GameEvt[] = [];
    while (openCampaigns(game).length) events = endTurn();
    expect(support(events).filter(e => e.data.by === 'usa').map(e => e.data.status)).toEqual(['faded']);
  });
});

describe('the vote', () => {
  beforeEach(() => setUp('usa'));

  it('hands the zone over in peace', () => {
    const units = game.militaryUnits.map(u => `${u.id}:${u.strength}`);
    const legitimacy = game.factions.usa.resources.legitimacy;
    const events = win('usa', 'chukchi_ru');
    expect(events.map(e => e.kind)).toEqual(['support', 'capture']);
    expect(support(events)[0].data.status).toBe('won');
    expect(events[1]).toMatchObject({ actor: 'usa', target: 'russia', zoneId: 'chukchi_ru', data: { previousOwner: 'russia', peaceful: true } });
    expect(game.votesWon).toEqual({ usa: 1 });
    expect(game.zones.chukchi_ru.militaryPresence.russia ?? 0).toBe(0);
    expect(game.zones.chukchi_ru.militaryPresence.usa).toBeGreaterThan(0);
    expect(game.militaryUnits.map(u => `${u.id}:${u.strength}`)).toEqual(units);
    expect(game.factions.usa.resources.legitimacy).toBe(legitimacy);
    expect(openCampaigns(game)).toEqual([]);
    // The people are left in peace for a while.
    game.factions.russia.victoryPoints = 10;
    expect(campaignProblem(game, 'russia', 'chukchi_ru')).toMatch(/just voted.*from turn/);
    game.turn += SUPPORT.rest;
    expect(campaignProblem(game, 'russia', 'chukchi_ru')).toBeNull();
  });

  it('never comes with less than two full turns to answer in', () => {
    game.militaryUnits.find(u => u.owner === 'china')!.location = 'nsr_east';
    order('china', 'nsr_east');
    campaignOf(game, 'china', 'nsr_east')!.support = SUPPORT.needed;
    endTurn();
    expect(game.zones.nsr_east.controller).toBe('russia');
    endTurn();
    expect(game.zones.nsr_east.controller).toBe('russia');
  });

  it('goes to whoever began first when two are ready, and to the one with fewer points when they began together', () => {
    const race = (usaBegan: number, chinaBegan: number): FactionId | null => {
      setUp('eu');
      game.turn = 5;
      game.campaigns = [['usa', usaBegan] as const, ['china', chinaBegan] as const].map(([by, startedTurn]) =>
        ({ zoneId: 'nsr_east', by, against: 'russia', support: 100, startedTurn, lastTurn: 5 }));
      const events = endTurn();
      expect(support(events).filter(e => e.data.by !== e.data.against).map(e => e.data.status).sort()).toEqual(['faded', 'won']);
      return game.zones.nsr_east.controller;
    };
    expect(race(1, 2)).toBe('usa');
    expect(race(2, 1)).toBe('china');
    expect(race(2, 2)).toBe('china');
  });

  it('is off when the zone changes hands in another way', () => {
    order('usa', 'chukchi_ru');
    setZoneController(game, 'chukchi_ru', 'china');
    const events = endTurn();
    expect(openCampaigns(game)).toEqual([]);
    expect(support(events)[0].text).toMatch(/China holds/);
  });

  it('can still be finished by a campaigner that has caught up on points, who may start nothing new', () => {
    order('usa', 'chukchi_ru');
    endTurn();
    game.factions.usa.victoryPoints = 900;
    expect(checkCampaign(game, 'usa', 'chukchi_ru').ok).toBe(true);
    expect(checkCampaign(game, 'usa', 'nsr_east').ok).toBe(false);
    win('usa', 'chukchi_ru');
  });

  it('leaves a grudge with the holder, but a lighter one than an attack', () => {
    game.campaigns = [{ zoneId: 'laptev', by: 'china', against: 'russia', support: 90, startedTurn: 3, lastTurn: 4 }];
    game.turn = 5;
    game.militaryUnits.find(u => u.owner === 'china')!.location = 'laptev';
    game.campaigns[0].support = SUPPORT.needed;
    game.campaigns[0].lastTurn = 5;
    const { session: after } = runCommand(session, { type: 'end_turn' });
    expect(after.game.zones.laptev.controller).toBe('china');
    const memory = after.game.rivalMinds!.russia!.memory.find(m => m.text.includes('won the vote'))!;
    expect(memory).toMatchObject({ about: 'china', kind: 'slight', weight: 1 });
    expect(memory.text).toMatch(/won the vote in Laptev Sea/);
  });

  it('takes the aim from an attack announced on the zone, and says so', () => {
    setUp('russia');
    game.turn = 5;
    game.campaigns = [{ zoneId: 'laptev', by: 'china', against: 'russia', support: 100, startedTurn: 3, lastTurn: 5 }];
    game.attackPlans = [{ by: 'usa', zoneId: 'laptev', turn: 6, calmBelow: 0 }];
    const { session: after, events } = runCommand(session, { type: 'end_turn' });
    expect(after.game.zones.laptev.controller).toBe('china');
    expect(events.find(e => e.kind === 'world' && e.data.eventId === 'attack_called_off')).toMatchObject({ actor: 'usa', zoneId: 'laptev' });
    expect(after.game.attackPlans!.find(p => p.zoneId === 'laptev')!.calledOff).toBe(true);
  });

  it('is no conquest for the achievements, the briefing, the paper or the film', () => {
    setUp('russia');
    const memories = structuredClone(game.rivalMinds);
    const events = win('usa', 'chukchi_ru');
    expect(memories).toEqual(game.rivalMinds);
    const words = (text: string): void => { expect(text).not.toMatch(/captur|the fall of|\bfalls to\b|conquer|\btook\b|undefined/i); };
    events.forEach(e => { words(e.title); words(e.text); });
    const card = cardsFor(session, events).find(c => c.label.startsWith('Vote'))!;
    expect(card).toMatchObject({ tone: 'bad', title: 'Chukchi Sea (RU) votes to leave you' });
    words(rivalMoves(session, events).find(m => m.faction === 'usa')!.text);
    for (let turn = 1; turn <= 20; turn++) {
      const paper = buildEdition({ seed: 3, turn, events, player: 'russia', owners: { chukchi_ru: 'usa' }, zoneName: id => game.zones[id].name });
      expect(paper.lead!.kind).toBe('vote');
      expect(paper.rest).toEqual([]);
      [paper.lead!, ...paper.echoes].forEach(s => words(s.headline));
    }
    const beats = planBeats(events, game, { visible: () => true });
    const vote = beats.filter(b => b.steps.flat().some(fx => fx.kind === 'vote'));
    expect(vote).toHaveLength(1);
    expect(beats.flatMap(b => b.steps.flat()).some(fx => fx.kind === 'capture')).toBe(false);
    words(vote[0].caption.map(c => c.text).join(' '));
    expect(vote[0].owners.get('chukchi_ru')).toBe('usa');
    // The log tells it once.
    expect(knownLog(events, 'russia', {}).map(e => e.kind)).toEqual(['capture']);
  });
});

describe('the holder', () => {
  beforeEach(() => setUp('russia'));

  it('answers every campaign in a zone with one order, once a turn', () => {
    game.militaryUnits.find(u => u.owner === 'china')!.location = 'nsr_east';
    order('usa', 'nsr_east');
    order('china', 'nsr_east');
    expect(checkAnswer(game, 'russia', 'kara').reason).toMatch(/Nobody/);
    expect(checkAnswer(game, 'usa', 'nsr_east').reason).toMatch(/own zones/);
    const result = runCommand(session, { type: 'answer_campaign', zoneId: 'nsr_east' });
    expect(openCampaigns(result.session.game).map(c => c.support)).toEqual([UNDERDOG - SUPPORT.answer, UNDERDOG - SUPPORT.answer]);
    expect(support(result.events)[0].data).toMatchObject({ status: 'answered', against: 'russia' });
    expect(runCommand(result.session, { type: 'answer_campaign', zoneId: 'nsr_east' }).reason).toMatch(/Already done/);
  });

  it('delays the vote, but comes too late once support is complete', () => {
    order('usa', 'nsr_east');
    endTurn();
    order('usa', 'nsr_east');
    endTurn();
    expect(earliestVote(game, campaignOf(game, 'usa', 'nsr_east')!)).toBe(game.turn);
    answerCampaigns(game, 'russia', 'nsr_east');
    expect(earliestVote(game, campaignOf(game, 'usa', 'nsr_east')!)).toBeGreaterThan(game.turn);
    campaignOf(game, 'usa', 'nsr_east')!.support = SUPPORT.needed;
    game.usedThisTurn = [];
    expect(checkAnswer(game, 'russia', 'nsr_east').reason).toMatch(/too late/);
  });

  it('is warned in the briefing, by the hook and on the map from the first order on', () => {
    order('usa', 'nsr_east');
    const events = endTurn();
    drainEvents(game);
    const evt = { kind: 'support', actor: 'usa', target: 'russia', zoneId: 'nsr_east', importance: 2, scope: 'rival', title: '', text: '', id: 'x', turn: 1,
      data: { status: 'started', by: 'usa', against: 'russia', support: UNDERDOG } } as GameEvt;
    expect(cardsFor(session, [...events, evt])[0]).toMatchObject({ tone: 'bad', title: 'USA is winning over Northern Sea Route East' });
    expect(supportMarks(game)).toEqual([{ zoneId: 'nsr_east', by: 'usa', support: UNDERDOG, voteTurn: 3, mine: true }]);
    order('usa', 'nsr_east');
    endTurn();
    expect(forwardHook(session)).toMatchObject({ kind: 'vote', tone: 'bad', zoneId: 'nsr_east' });
  });
});

describe('the campaign duel (ISS-221)', () => {
  /** China campaigns in the player's zone and never misses a chance. Russia is the player, so it always moves first. */
  const duel = (answers: (turn: number) => boolean, turns = 12): { kept: boolean; warned: number; spent: number } => {
    let warned = 0;
    const before = game.factions.russia.resources.influencePoints;
    for (let i = 0; i < turns; i++) {
      const running = campaignOf(game, 'china', 'nsr_east');
      if (running) warned++;
      if (running && answers(warned) && checkAnswer(game, 'russia', 'nsr_east').ok) answerCampaigns(game, 'russia', 'nsr_east');
      if (checkCampaign(game, 'china', 'nsr_east').ok) runCampaign(game, 'china', 'nsr_east');
      endTurn();
      if (game.zones.nsr_east.controller !== 'russia') return { kept: false, warned, spent: before - game.factions.russia.resources.influencePoints };
    }
    return { kept: true, warned, spent: before - game.factions.russia.resources.influencePoints };
  };

  beforeEach(() => {
    setUp('russia');
    game.militaryUnits.find(u => u.owner === 'china')!.location = 'nsr_east';
  });

  it('a holder who answers every turn from the start keeps the zone', () => {
    expect(duel(() => true).kept).toBe(true);
  });

  it('even against a pact with a joint venture in the zone', () => {
    game.pact = { against: 'russia', members: ['china', 'usa'], startedTurn: 1 };
    addProject(game, { kind: 'venture', name: 'Venture', owner: 'china', zoneId: 'nsr_east', turnsLeft: 20 });
    expect(duel(() => true).kept).toBe(true);
  });

  it('a holder who ignores it loses the zone, after two turns of warning', () => {
    const { kept, warned } = duel(() => false);
    expect(kept).toBe(false);
    expect(warned).toBeGreaterThanOrEqual(SUPPORT.warning);
  });

  it('a holder who wakes up at the last warning gets exactly what voteOutlook says', () => {
    order('china', 'nsr_east');
    endTurn();
    order('china', 'nsr_east');
    endTurn();
    const campaign = campaignOf(game, 'china', 'nsr_east')!;
    const told = voteOutlook(game, campaign);
    expect(told).toEqual({ support: SUPPORT.before, voteTurn: game.turn, canStop: true, unpaid: false, orders: 4 });
    const spent = duel(() => true, told.orders);
    expect(spent.kept).toBe(true);
    // The last of those answers ended it.
    expect(game.turnedDown!['china:nsr_east']).toBe(game.turn - 1);
  });

  it('says so when it is too late or when the holder may not answer', () => {
    order('china', 'nsr_east');
    const campaign = campaignOf(game, 'china', 'nsr_east')!;
    expect(voteOutlook(game, campaign)).toMatchObject({ canStop: true, orders: 2 });
    game.turn = 3;
    campaign.support = SUPPORT.needed;
    expect(voteOutlook(game, campaign)).toMatchObject({ canStop: false, orders: 0, voteTurn: 3 });
    campaign.support = SUPPORT.before;
    game.actionPoints.russia = 0;
    expect(voteOutlook(game, campaign)).toMatchObject({ canStop: false, unpaid: true, orders: 0 });
  });

  it('leaves the match as it was when it looks ahead', () => {
    order('china', 'nsr_east');
    const before = structuredClone(game);
    voteOutlook(game, campaignOf(game, 'china', 'nsr_east')!);
    expect(game).toEqual(before);
  });

  it('makes three answers in a turn dearer than three times one', () => {
    const zones = ['nsr_east', 'kara', 'laptev'];
    game.campaigns = zones.map(zoneId => ({ zoneId, by: 'china' as const, against: 'russia' as const, support: 40, startedTurn: 1, lastTurn: 1 }));
    const prices = zones.map(zoneId => {
      const price = answerCost(game, 'russia').ip!;
      answerCampaigns(game, 'russia', zoneId);
      return price;
    });
    expect(prices[1] - prices[0]).toBe(SUPPORT.answerStep);
    expect(prices[2] - prices[1]).toBe(SUPPORT.answerStep);
  });

  it('counts the pact in what an order brings and in every forecast', () => {
    const alone = gainOf(game, 'china', 'russia');
    game.pact = { against: 'russia', members: ['china', 'usa'], startedTurn: 1 };
    const together = gainOf(game, 'china', 'russia');
    expect(together).toBeGreaterThan(alone);
    const option = campaignOptions(game, 'china').find(o => o.zoneId === 'nsr_east')!;
    expect(option.gain).toBe(together);
    expect(describeCampaign(game, 'china', 'nsr_east')).toContain(`Support 0 to ${together}.`);
    runCampaign(game, 'china', 'nsr_east');
    expect(campaignOf(game, 'china', 'nsr_east')!.support).toBe(together);
    // The change is not the usual one, so the event says where support stood.
    expect(support(drainEvents(game))[0].data).toMatchObject({ before: 0, support: together });
  });

  it('says in both button texts that the zone changes hands at 100', () => {
    expect(describeCampaign(game, 'china', 'nsr_east')).toMatch(/At 100 the zone changes hands/);
    order('china', 'nsr_east');
    expect(describeAnswer(game, 'russia', 'nsr_east')).toMatch(/At 100 the zone changes hands/);
  });

  it('lets an order with its own price ease every campaign that is not complete', () => {
    order('china', 'nsr_east');
    expect(easeCampaigns(game, 'russia', 20)).toBe(1);
    expect(campaignOf(game, 'china', 'nsr_east')!.support).toBe(UNDERDOG - 20);
    campaignOf(game, 'china', 'nsr_east')!.support = SUPPORT.needed;
    expect(easeCampaigns(game, 'russia', 20)).toBe(0);
  });
});

describe('money where influence has run out (ISS-241)', () => {
  const rate = SUPPORT.economyPerInfluence;
  const purse = (faction: FactionId, influencePoints: number, economicOutput: number): void => {
    Object.assign(game.factions[faction].resources, { influencePoints, economicOutput });
  };
  const listed = (): number => {
    purse('russia', 500, 300);
    return answerCost(game, 'russia', 'nsr_east').ip!;
  };

  // The holder is the player in one round and a rival in the other. The rule has to be the same.
  describe.each(['russia', 'china'] as const)('with %s at the table', player => {
    beforeEach(() => {
      setUp(player);
      game.militaryUnits.find(u => u.owner === 'china')!.location = 'nsr_east';
      order('china', 'nsr_east');
    });

    it('takes influence first and economy for the rest, and shows the price that is paid', () => {
      const price = listed();
      purse('russia', 5.7, 300);
      const { cost, ok } = checkAnswer(game, 'russia', 'nsr_east');
      expect(ok).toBe(true);
      expect(cost).toEqual({ ap: 1, ip: 5, eo: (price - 5) * rate });
      answerCampaigns(game, 'russia', 'nsr_east');
      const { influencePoints, economicOutput } = game.factions.russia.resources;
      expect([influencePoints, economicOutput]).toEqual([5.7 - 5, 300 - cost.eo!]);
      expect(paidFor(game, 'russia', 'answer', 'nsr_east')).toEqual(cost);
      expect(support(drainEvents(game))[0].text).toContain(`It took 5 influence and ${cost.eo} economy`);
      expect(campaignOf(game, 'china', 'nsr_east')!.support).toBe(UNDERDOG - SUPPORT.answer);
    });

    it('pays for a campaign by the same rule', () => {
      endTurn();
      purse('china', 8, 100 * rate);
      const { cost } = checkCampaign(game, 'china', 'nsr_east');
      expect(cost).toEqual({ ap: 1, ip: 8, eo: (SUPPORT.cost.ip! - 8) * rate });
      expect(campaignCost(game, 'china')).toEqual(cost);
      runCampaign(game, 'china', 'nsr_east');
      expect(game.factions.china.resources.influencePoints).toBe(0);
      expect(game.factions.china.resources.economicOutput).toBe(100 * rate - cost.eo!);
    });

    it('leaves the economy alone while there is influence enough', () => {
      const price = listed();
      expect(answerCost(game, 'russia', 'nsr_east')).toEqual({ ap: 1, ip: price });
      purse('russia', 0, 300);
      expect(answerCost(game, 'russia', 'nsr_east')).toEqual({ ap: 1, eo: price * rate });
    });

    it('names both purses and the rate when neither is deep enough', () => {
      const price = listed();
      purse('russia', 5, (price - 5) * rate - 1);
      const { ok, reason } = checkAnswer(game, 'russia', 'nsr_east');
      expect(ok).toBe(false);
      expect(reason).toBe(`Costs ${price} influence, or ${rate} economy for each point you lack. You have 5 influence and ${(price - 5) * rate - 1} economy.`);
      game.actionPoints!.russia = 0;
      expect(checkAnswer(game, 'russia', 'nsr_east').reason).toMatch(/No action points/);
    });
  });

  it('leaves the Silk loan the better way to turn economy into influence', () => {
    const { cost, influence } = SIGNATURE_NUMBERS.loan;
    expect(cost.eo / influence).toBeLessThan(rate);
  });

  it('asks more for each further answer to the same campaign, and forgets it when the campaign is over', () => {
    setUp('russia');
    game.militaryUnits.find(u => u.owner === 'china')!.location = 'nsr_east';
    order('china', 'nsr_east');
    endTurn();
    order('china', 'nsr_east');
    const prices: number[] = [];
    while (campaignOf(game, 'china', 'nsr_east')) {
      prices.push(answerCost(game, 'russia', 'nsr_east').ip!);
      answerCampaigns(game, 'russia', 'nsr_east');
      endTurn();
    }
    expect(prices.length).toBeGreaterThan(2);
    prices.slice(1).forEach((price, i) => expect(price - prices[i]).toBe(SUPPORT.answerAgain));
    expect(answerCost(game, 'russia', 'nsr_east').ip).toBe(prices[0]);
  });
});

describe('honest words about a vote (ISS-240)', () => {
  const lastTurn = () => {
    setUp('russia');
    game.militaryUnits.find(u => u.owner === 'china')!.location = 'nsr_east';
    order('china', 'nsr_east');
    endTurn();
    order('china', 'nsr_east');
    endTurn();
    return campaignOf(game, 'china', 'nsr_east')!;
  };

  it('tells what is missing from what is too late', () => {
    const campaign = lastTurn();
    expect(voteOutlook(game, campaign)).toMatchObject({ canStop: true, unpaid: false });
    Object.assign(game.factions.russia.resources, { influencePoints: 5, economicOutput: 10 });
    expect(voteOutlook(game, campaign)).toMatchObject({ canStop: false, unpaid: true });
    campaign.support = SUPPORT.needed;
    expect(voteOutlook(game, campaign)).toMatchObject({ canStop: false, unpaid: false });
  });

  it('still counts on an answer next turn when there is a turn left', () => {
    const campaign = lastTurn();
    game.turn--;
    campaign.support = 50;
    Object.assign(game.factions.russia.resources, { influencePoints: 0, economicOutput: 0 });
    expect(voteOutlook(game, campaign)).toMatchObject({ canStop: true, unpaid: true, orders: 2 });
  });
});

describe('the rush for a new sea route (ISS-216)', () => {
  beforeEach(() => {
    setUp('usa');
    game.militaryUnits.find(u => u.owner === 'usa')!.location = 'nsr_east';
    game.factions.usa.victoryPoints = 900;
  });

  it('lets a power that is ahead campaign on the route, with more behind each order, and only while it lasts', () => {
    game.turn = 8;
    expect(campaignProblem(game, 'usa', 'nsr_east')).toMatch(/behind/);
    const usual = gainOf(game, 'usa', 'russia', 'nsr_east');
    game.routesOpened = { nsr: 7 };
    expect(campaignProblem(game, 'usa', 'nsr_east')).toBeNull();
    expect(gainOf(game, 'usa', 'russia', 'nsr_east')).toBe(usual + SUPPORT.rush.gain);
    expect(gainOf(game, 'usa', 'russia', 'laptev')).toBe(usual);
    expect(describeCampaign(game, 'usa', 'nsr_east')).toMatch(/from the rush for the new sea route/);
    game.turn = 16;
    expect(campaignProblem(game, 'usa', 'nsr_east')).toMatch(/behind/);
  });

  it('keeps the warning: no vote before two full turns have passed', () => {
    game.turn = 8;
    game.routesOpened = { nsr: 7 };
    const option = campaignOptions(game, 'usa').find(o => o.zoneId === 'nsr_east')!;
    expect(option.voteTurn - game.turn).toBeGreaterThanOrEqual(SUPPORT.warning);
  });
});

describe('one set of ballot boxes (ISS-279)', () => {
  const ZONE_IDS = ['nsr_east', 'kara', 'laptev'];
  beforeEach(() => {
    setUp('russia');
    game.turn = 3;
    game.campaigns = ZONE_IDS.map(zoneId => ({ zoneId, by: 'usa' as const, against: 'russia' as const, support: 100, startedTurn: 1, lastTurn: 3 }));
  });

  it('counts one vote a turn against each holder, and the others wait without losing support', () => {
    const lost = ZONE_IDS.map(() => {
      const before = ZONE_IDS.filter(id => game.zones[id].controller === 'russia').length;
      endTurn();
      return before - ZONE_IDS.filter(id => game.zones[id].controller === 'russia').length;
    });
    expect(lost).toEqual([1, 1, 1]);
    expect(openCampaigns(game)).toEqual([]);
  });

  it('tells each of them the turn on which it really votes', () => {
    const told = openCampaigns(game).map(c => ({ zoneId: c.zoneId, turn: earliestVote(game, c) }));
    expect(told.map(t => t.turn).sort()).toEqual([3, 4, 5]);
    const last = told.find(t => t.turn === 5)!;
    expect(checkCampaign(game, 'usa', last.zoneId).reason).toMatch(/votes on turn 5/);
    expect(describeVote(game, campaignOf(game, 'usa', last.zoneId)!)).toMatch(/turn 5/);
    while (game.zones[last.zoneId].controller === 'russia') endTurn();
    expect(game.turn - 1).toBe(5);
  });

  it('counts against two holders in the same turn', () => {
    setZoneController(game, 'kara', 'eu');
    game.campaigns![1].against = 'eu';
    endTurn();
    expect(game.zones.kara.controller).toBe('usa');
    expect(ZONE_IDS.filter(id => game.zones[id].controller === 'usa')).toHaveLength(2);
  });
});

describe('second place (ISS-216)', () => {
  beforeEach(() => {
    setUp('eu');
    game.turn = 5;
    game.campaigns = [
      { zoneId: 'nsr_east', by: 'usa', against: 'russia', support: 100, startedTurn: 1, lastTurn: 5 },
      { zoneId: 'nsr_east', by: 'china', against: 'russia', support: 81, startedTurn: 3, lastTurn: 5 },
    ];
    game.militaryUnits.find(u => u.owner === 'china')!.location = 'nsr_east';
    // Two zones of its own, so that it is not on the way back from nowhere.
    ['north_pole', 'lomonosov_ridge'].forEach(id => setZoneController(game, id, 'china'));
  });

  it('keeps half its support against the new holder, which has two full turns to answer', () => {
    const events = support(endTurn());
    const left = campaignOf(game, 'china', 'nsr_east')!;
    expect(left).toMatchObject({ against: 'usa', support: 40, startedTurn: 5 });
    expect(events.find(e => e.title.includes('comes second'))!.text).toMatch(new RegExp(`keeps 40 of its 81 support.*from turn ${game.lastVotes!.nsr_east + SUPPORT.rest + 1}\\b`));
    // The zone rests, and so does the campaign.
    expect(checkCampaign(game, 'china', 'nsr_east').reason).toMatch(/just voted/);
    expect(checkAnswer(game, 'usa', 'nsr_east').ok).toBe(true);
    for (let i = 0; i < SUPPORT.rest; i++) endTurn();
    expect(campaignOf(game, 'china', 'nsr_east')!.support).toBe(40);
    expect(game.turn).toBe(6 + SUPPORT.rest);
    expect(checkCampaign(game, 'china', 'nsr_east').ok).toBe(true);
    expect(earliestVote(game, campaignOf(game, 'china', 'nsr_east')!) - 5).toBeGreaterThan(SUPPORT.warning);
  });

  it('is over when next to nothing is left', () => {
    game.campaigns![1].support = SUPPORT.runnerUp.least * 2 - 2;
    expect(support(endTurn()).find(e => e.data.by === 'china')!.text).toMatch(/has chosen the USA/);
    expect(openCampaigns(game)).toEqual([]);
  });
});

describe('overstretch (ISS-216)', () => {
  const holdOnly = (faction: FactionId, zones: number): string[] => {
    const own = Object.values(game.zones).filter(z => !isHeartland(z.id, faction) && z.type !== 'territorial').map(z => z.id);
    Object.keys(game.zones).filter(id => game.zones[id].controller === faction).forEach(id => setZoneController(game, id, null));
    return own.slice(0, zones).map(id => {
      setZoneController(game, id, faction);
      game.zones[id].militaryPresence[faction] = 20;
      return id;
    });
  };
  const LIMIT = SUPPORT.restless.zones;

  beforeEach(() => {
    setUp('usa');
    game.turn = 8;
  });

  it('makes one zone restless, the one with the smallest garrison, and says so with its numbers', () => {
    const zones = holdOnly('russia', LIMIT + 1);
    game.zones[zones[2]].militaryPresence.russia = 3;
    const told = support(endTurn()).filter(e => e.title.includes('restless'));
    expect(told).toHaveLength(1);
    expect(told[0]).toMatchObject({ zoneId: zones[2], data: { by: 'russia', against: 'russia' } });
    expect(told[0].text).toContain(`Russia holds ${LIMIT + 1} zones`);
    expect(told[0].text).toContain(describeUnrest(game, zones[2]));
    expect(restlessZones(game).map(z => z.zoneId)).toEqual([zones[2]]);
    expect(describeUnrest(game, zones[0])).toBe('');
  });

  it('leaves a power within the limit alone, and never touches a homeland', () => {
    holdOnly('russia', LIMIT);
    holdOnly('china', 0);
    endTurn();
    expect(restlessZones(game).filter(z => game.zones[z.zoneId].controller === 'russia')).toEqual([]);
    setUp('usa');
    game.turn = 8;
    game.zones.murmansk.militaryPresence.russia = 0;
    endTurn();
    expect(restlessZones(game).some(z => z.zoneId === 'murmansk')).toBe(false);
  });

  it('lets a power that is ahead campaign there, with more behind each order and support that grows by itself', () => {
    const [zone, other] = holdOnly('russia', LIMIT + 1);
    game.zones[zone].militaryPresence.russia = 1;
    game.militaryUnits.filter(u => u.owner === 'usa').slice(0, 1).forEach(u => { u.location = zone; });
    game.factions.usa.victoryPoints = 900;
    expect(campaignProblem(game, 'usa', zone)).toMatch(/behind/);
    endTurn();
    expect(isRestless(game, zone)).toBe(true);
    expect(campaignProblem(game, 'usa', zone)).toBeNull();
    expect(gainOf(game, 'usa', 'russia', zone) - gainOf(game, 'usa', 'russia', other)).toBe(SUPPORT.restless.gain);
    expect(describeCampaign(game, 'usa', zone)).toMatch(/from a zone that is restless/);
    const promised = campaignOptions(game, 'usa').find(o => o.zoneId === zone)!;
    expect(promised.voteTurn - game.turn).toBeGreaterThanOrEqual(SUPPORT.warning);
    order('usa', zone);
    const before = campaignOf(game, 'usa', zone)!.support;
    endTurn();
    expect(campaignOf(game, 'usa', zone)!.support).toBe(before + SUPPORT.restless.drift);
    win('usa', zone);
    expect(game.turn - 1).toBe(promised.voteTurn);
    expect(isRestless(game, zone)).toBe(false);
  });

  it('moves on when its time is up, but not while somebody is asking', () => {
    const [zone] = holdOnly('russia', LIMIT + 1);
    game.zones[zone].militaryPresence.russia = 1;
    endTurn();
    const until = game.restless!.russia!.untilTurn;
    game.campaigns = [{ zoneId: zone, by: 'china', against: 'russia', support: 90, startedTurn: game.turn, lastTurn: game.turn, heldTurn: 99 }];
    while (game.turn <= until) endTurn();
    expect(isRestless(game, zone)).toBe(true);
    game.campaigns = [];
    endTurn();
    expect(isRestless(game, zone)).toBe(false);
    expect(restlessZones(game).some(z => game.zones[z.zoneId].controller === 'russia')).toBe(true);
  });

  it('announces nothing that no vote could follow', () => {
    holdOnly('russia', LIMIT + 3);
    game.turn = RULES.maxTurns - SUPPORT.warning;
    expect(support(endTurn()).filter(e => e.title.includes('restless'))).toEqual([]);
  });
});

describe('a power on the clock', () => {
  it('wins others more support against it while the goal it declared is being held', () => {
    setUp('usa');
    game.turn = 9;
    const usual = gainOf(game, 'usa', 'russia');
    game.ambitions = { russia: { id: 'military', declaredTurn: 7, stepsDone: 0 } };
    expect(gainOf(game, 'usa', 'russia')).toBe(usual);
    trackOf(game).streaks.russia = { military: 1 };
    expect(gainOf(game, 'usa', 'russia')).toBe(usual + AMBITIONS.exposed);
    expect(describeCampaign(game, 'usa', 'chukchi_ru')).toMatch(/from the speech in which Russia said what it wants/);
  });
});

describe('a foothold (ISS-248)', () => {
  beforeEach(() => {
    setUp('china');
    game.militaryUnits = game.militaryUnits.filter(u => u.owner !== 'china');
    game.turn = 10;
  });

  it('lets a power with next to nothing ask in any zone of whoever leads, and nobody else', () => {
    expect(campaignProblem(game, 'china', 'kara')).toBeNull();
    expect(campaignProblem(game, 'china', 'bering_us')).toMatch(/neighbouring zone, a unit/);
    expect(describeCampaign(game, 'china', 'kara')).toMatch(/people who like a comeback/);
    expect(gainOf(game, 'china', 'russia', 'kara')).toBe(gainOf(game, 'china', 'russia') + SUPPORT.foothold.gain + SUPPORT.foothold.landless.gain);
    expect(isFoothold(game, 'eu', 'kara')).toBe(true);
    expect(isFoothold(game, 'usa', 'kara')).toBe(false);
  });

  it('gives a power that missed every flag a zone of its own by turn 9', () => {
    for (const faction of ['china', 'eu'] as const) {
      let held = 0;
      // Twenty of them: over eighty matches it is nine in ten, and ten alone swing by two.
      for (let seed = 1; seed <= 20; seed++) {
        const late = playMatch(faction, seed, 'passive', { untilTurn: 4 }).session;
        const { session } = playMatch(faction, seed, 'competent', { from: late, untilTurn: 9 });
        if (Object.values(session.game.zones).some(z => z.controller === faction)) held++;
      }
      expect(held, faction).toBeGreaterThanOrEqual(16);
    }
  }, 120_000);

  it('ends with the second zone, and does not exist in the opening', () => {
    const [first, second] = Object.keys(game.zones).filter(id => game.zones[id].controller === null);
    setZoneController(game, first, 'china');
    expect(isFoothold(game, 'china', 'kara')).toBe(true);
    setZoneController(game, second, 'china');
    expect(isFoothold(game, 'china', 'kara')).toBe(false);
    setZoneController(game, second, null);
    game.turn = SUPPORT.foothold.fromTurn - 1;
    expect(isFoothold(game, 'china', 'kara')).toBe(false);
    // Whoever has no zone at all need not wait as long, and people are kinder to it.
    setZoneController(game, first, null);
    expect(isFoothold(game, 'china', 'kara')).toBe(true);
    game.turn = SUPPORT.foothold.landless.fromTurn - 1;
    expect(isFoothold(game, 'china', 'kara')).toBe(false);
  });
});

describe('rivals', () => {
  it('campaign against the player and each other, answer, and show it as their next move', () => {
    const seen = { player: 0, others: 0, answered: 0, shown: 0, kept: 0 };
    for (const faction of POWERS) for (let seed = 1; seed <= 6; seed++) {
      const shown: { turn: number; by: FactionId; zoneId?: string }[] = [];
      const { events } = playMatch(faction, seed, BOT_NAMES[seed % 3], {
        onTurn: ({ game: g }) => POWERS.filter(f => f !== faction).forEach(by => {
          const intent = g.rivalMinds?.[by]?.intent;
          if (intent?.kind === 'campaign' && intent.turn === g.turn) shown.push({ turn: g.turn, by, zoneId: intent.zoneId });
        }),
      });
      const told = support(events);
      told.filter(e => e.data.by !== faction && e.data.status === 'started').forEach(e => { seen[e.data.against === faction ? 'player' : 'others']++; });
      seen.answered += told.filter(e => e.data.status === 'answered' && e.data.against !== faction).length;
      seen.shown += shown.length;
      seen.kept += shown.filter(s => told.some(e => e.turn === s.turn && e.actor === s.by && e.zoneId === s.zoneId)).length;
    }
    expect(seen.player).toBeGreaterThan(10);
    expect(seen.others).toBeGreaterThan(10);
    expect(seen.answered).toBeGreaterThan(5);
    expect(seen.shown).toBeGreaterThan(10);
    expect(seen.kept / seen.shown).toBeGreaterThan(0.7);
  }, 240_000);

  it('never run or answer a campaign that the player could not', () => {
    // The checks and the zone actions are shared, so a banned order is the case left to look at.
    for (let seed = 1; seed <= 8; seed++) {
      const { game: g } = createSession('usa', seed, { modifiers: ['open_skies', 'free_trade'] });
      drainEvents(g);
      runRivals(g);
      drainEvents(g).forEach(e => {
        expect(e.kind).not.toBe('intel');
        expect(e.kind).not.toBe('sanction');
        if (e.kind === 'policy' || e.kind === 'zone_action') expect(['intel', 'intelligence_gathering', 'influence_campaign']).not.toContain(e.data.actionId);
      });
    }
  }, 60_000);

  it('never win a vote with less than two turns of warning in whole matches', () => {
    let votes = 0;
    for (const faction of POWERS) for (let seed = 21; seed <= 26; seed++) {
      const { events, problems } = playMatch(faction, seed, 'passive');
      expect(problems).toEqual([]);
      const began = new Map<string, number>();
      support(events).forEach(e => {
        const key = `${e.data.by}:${e.zoneId}`;
        if (e.data.status === 'started') began.set(key, e.turn);
        if (e.data.status !== 'won') return;
        votes++;
        expect(e.turn - began.get(key)!).toBeGreaterThanOrEqual(SUPPORT.warning);
      });
    }
    expect(votes).toBeGreaterThan(10);
  }, 240_000);
});

describe('old saves', () => {
  it('load without the new fields and play on', () => {
    const old = createSession('eu', 4);
    delete old.game.campaigns;
    delete old.game.votesWon;
    delete old.game.lastVotes;
    const loaded = JSON.parse(JSON.stringify(old)) as GameSession;
    expect(openCampaigns(loaded.game)).toEqual([]);
    expect(supportMarks(loaded.game)).toEqual([]);
    expect(campaignOptions(loaded.game, 'eu').length).toBeGreaterThan(0);
    expect(runCommand(loaded, { type: 'end_turn' }).ok).toBe(true);
  });
});

describe('intelligence and the shown move (ISS-202, ISS-209)', () => {
  it('names the move the map and the dossier show, in every report on a rival', () => {
    let named = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const { game: g } = createSession('usa', seed);
      g.turn = 3;
      chooseIntents(g);
      for (const by of ['russia', 'china', 'eu'] as const) {
        const plan = g.rivalMinds![by]!.intent;
        if (!plan) continue;
        const known = structuredClone(g);
        // Bought through the command, so that the report itself is in the log.
        known.factions.usa.resources.influencePoints = 500;
        known.actionPoints.usa = 3;
        const report = factionIntel(known, by).join(' ');
        expect(report).toContain(plan.text);
        expect(report).not.toMatch(/Likely intention/);
        named++;
      }
      const zone = zoneIntel(g, 'usa', 'kara').join(' ');
      const plan = g.rivalMinds!.russia!.intent;
      if (plan) expect(zone).toContain(plan.text);
    }
    expect(named).toBeGreaterThan(20);
  });

  it('agrees with the rival view after a report bought in play', () => {
    setUp('usa');
    game.turn = 3;
    chooseIntents(game);
    const result = runCommand(session, { type: 'zone_action', actionId: 'intel', zoneId: 'kara' });
    expect(result.ok).toBe(true);
    const evt = result.events.find((e): e is GameEvt<'intel'> => e.kind === 'intel')!;
    const { intent } = rivalView(result.session.game, 'russia');
    expect(intent!.detail).toBe('exact');
    expect(evt.data.lines.join(' ')).toContain(intent!.text);
  });

  it('counts the reports that are missing', () => {
    setUp('usa');
    const report = (n: number): GameEvt => ({ id: `r${n}`, kind: 'intel', actor: 'usa', target: 'russia', scope: 'you', turn: 1, importance: 2, title: '', text: '', data: { lines: [] } });
    const missing = (n: number): number => {
      game.log = Array.from({ length: n }, (_, i) => report(i));
      return rivalView(game, 'russia').reportsMissing;
    };
    expect([0, 1, 2, 3].map(missing)).toEqual([REPORTS_TO_REVEAL, 1, 0, 0]);
  });
});

describe('a campaigner that takes the zone by force', () => {
  it('ends its own campaign without a word', () => {
    setUp('usa');
    order('usa', 'chukchi_ru');
    setZoneController(game, 'chukchi_ru', 'usa');
    expect(support(endTurn())).toEqual([]);
    expect(openCampaigns(game)).toEqual([]);
  });
});
