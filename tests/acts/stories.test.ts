import { describe, expect, it } from 'vitest';
import { yearOf } from '../../src/game/calendar';
import { effectProblem } from '../../src/game/commands/offerEffects';
import type { GameEvt } from '../../src/game/events';
import { SILENT, openOpportunities } from '../../src/game/opportunities';
import type { Opportunity } from '../../src/game/opportunities';
import { createSession } from '../../src/game/session';
import type { GameSession } from '../../src/game/session';
import { STORIES, stepStories } from '../../src/game/stories';
import type { Story } from '../../src/game/stories';
import { RANDOM_EVENTS } from '../../src/game/worldEvents';
import type { FactionId } from '../../src/types/game';
import { playMatch } from '../engine/bots';
import { POWERS, at, canTake, endTurn, offersOf, take } from './helpers';

const UGLY = /undefined|NaN|\.\.|\u2014|\u2013| the the /i;

/** Plays one story through every answer and through silence, and returns the ends it came to. */
const allEnds = (story: Story, faction: FactionId, prepare?: (s: GameSession) => void): Set<string> => {
  const ends = new Set<string>();
  const start = at(16, faction);
  prepare?.(start);
  start.game.stories = { plan: [{ id: story.id, due: story.chapters.map(() => 1) }], told: {}, partner: {}, ended: {} };
  const walk = (before: GameSession): void => {
    const s = structuredClone(before);
    s.game.turn = 16;
    s.game.actionPoints = {};
    Object.assign(s.game.factions[faction].resources, { influencePoints: 200, economicOutput: 200, legitimacy: 80 });
    s.game.eventQueue = [];
    stepStories(s.game);
    const [offer] = offersOf(s, 'story');
    if (!offer) {
      expect(s.game.stories!.ended[story.id]).toBeTruthy();
      ends.add(s.game.stories!.ended[story.id]);
      return;
    }
    s.game.turn = 17;
    const chapter = (s.game.stories!.told[story.id] ?? []).length;
    expect(offer.story).toEqual({ id: story.id, name: story.name, chapter: chapter + 1, chapters: story.chapters.length });
    expect(offer.options.length).toBeGreaterThanOrEqual(2);
    expect(`${offer.title} ${offer.text} ${offer.options.map(o => `${o.label} ${o.detail}`).join(' ')} ${offer.silence!.text}`).not.toMatch(UGLY);
    // From the second chapter on, the text belongs to the answer given before.
    const told = s.game.stories!.told[story.id] ?? [];
    if (told.length > 0) {
      const other = story.chapters[told.length](s.game, { told: [...told.slice(0, -1), 'something else'], partner: s.game.stories!.partner[story.id] });
      if (told[told.length - 1] !== SILENT) expect(other.text).not.toBe(offer.text);
    }
    for (const option of offer.options) {
      option.effects.forEach(e => expect(effectProblem(s.game, e), `${story.id} ${option.id}`).toBeNull());
      expect(canTake(s, offer, option.id)).toMatchObject({ ok: true });
      const { session, events } = take(s, offer, option.id);
      expect(session.game.stories!.told[story.id]).toEqual([...told, option.id]);
      expect(events.map(e => `${e.title} ${e.text}`).join(' ')).not.toMatch(UGLY);
      expect(events.some(e => e.kind === 'world' && e.data.eventId === `story_${story.id}_${option.end?.id}`)).toBe(!!option.end);
      if (!session.game.outcome) walk(session);
    }
    // And once without an answer.
    const quiet = structuredClone(s);
    quiet.game.opportunities = [{ ...offer, expiresTurn: 17 }];
    const { session, events } = endTurn(quiet);
    const lapsed = events.find(e => e.kind === 'opportunity' && e.data.opportunityId === offer.id && e.data.status === 'expired')!;
    expect(lapsed.text.startsWith(offer.silence!.text)).toBe(true);
    expect(lapsed.text.length).toBeGreaterThan(offer.silence!.text.length);
    const memory = session.game.stories!;
    expect(memory.told[story.id]).toEqual([...told, SILENT]);
    if (session.game.outcome) return;
    if (told.length + 1 === story.chapters.length) ends.add(memory.ended[story.id]);
    else walk({ ...s, game: { ...s.game, stories: memory, opportunities: [] } });
  };
  walk(start);
  return ends;
};

describe('stories', () => {
  it('are eight: one about Greenland in three chapters, and short ones with three ends or more, one of them for silence', () => {
    expect(STORIES).toHaveLength(8);
    for (const story of STORIES) expect(Object.keys(story.ends).length, story.id).toBeGreaterThanOrEqual(3);
    expect(STORIES[0]).toMatchObject({ id: 'greenland', name: 'Greenland' });
    expect(STORIES[0].chapters).toHaveLength(3);
    expect(STORIES.slice(1).filter(s => s.chapters.length === 2).length).toBeGreaterThanOrEqual(4);
  });

  it.each(STORIES.map(s => [s.id, s] as const))('%s can be played to each of its ends', (id, story) => {
    const faction = POWERS[STORIES.findIndex(s => s.id === id) % 4];
    expect([...allEnds(story, faction)].sort()).toEqual(Object.keys(story.ends).sort());
  }, 120_000);

  it.each(['field', 'block'].flatMap(id => POWERS.map(f => [id, f] as const)))('%s makes sense whoever plays: %s', (id, faction) => {
    const story = STORIES.find(s => s.id === id)!;
    expect(allEnds(story, faction).size).toBe(Object.keys(story.ends).length);
    // Nobody is told about its own capital as if it were somebody else's.
    for (const make of story.chapters) for (const told of [[], ['sell'], ['buy'], ['keep'], ['lawyer'], ['drill'], [SILENT]]) {
      const page = make(at(8, faction).game, { told, partner: faction === 'russia' ? 'usa' : 'russia' });
      expect(page.partner).not.toBe(faction);
      if (faction === 'usa') expect(`${page.text} ${page.silence.text}`).not.toContain('Washington');
      page.answers.flatMap(a => a.effects).forEach(e => { if (e.kind === 'tension') expect(e.with).not.toBe(faction); });
    }
  }, 120_000);

  it('dates the warships by the calendar of the match', () => {
    const { chapters: [first] } = STORIES.find(s => s.id === 'field')!;
    const text = (turn: number) => first({ ...at(turn).game, year: yearOf(turn) }, { told: [], partner: 'russia' }).text;
    expect(text(4)).toContain('are due in 2030');
    expect(text(6)).toContain('are due this year');
    expect(text(12)).toContain('were due in 2030');
  });

  it('Greenland can also be played by a power that has soldiers there, and by one it no longer trusts', () => {
    const [story] = STORIES;
    const ends = allEnds(story, 'usa', s => {
      s.game.zones.greenland_south.controller = 'usa';
      s.game.relations.find(r => r.factions.includes('usa') && r.factions.includes('denmark'))!.tensionLevel = 'crisis';
    });
    expect(ends.size).toBe(4);
  }, 120_000);

  it('leaves Greenland to its people when that is the answer', () => {
    const s = at(16);
    s.game.zones.greenland_south.controller = 'usa';
    s.game.stories = { plan: [{ id: 'greenland', due: [1, 1, 1] }], told: { greenland: ['promise', 'towns'] }, partner: {}, ended: {} };
    stepStories(s.game);
    s.game.turn = 17;
    s.game.eventQueue = [];
    const [offer] = offersOf(s, 'story');
    expect(offer.text).toContain('You agreed that the towns decide');
    const { session, events } = take(s, offer, 'recognise');
    expect(session.game.zones.greenland_south.controller).toBe('denmark');
    expect(events.find(e => e.kind === 'capture')).toMatchObject({ actor: 'denmark', zoneId: 'greenland_south', data: { peaceful: true } });
    expect(session.game.stories!.ended.greenland).toBe('state');
  });

  it('come to every match: at least three chapters, never more than two at once, something in most turns', () => {
    let due = 0;
    let turns = 0;
    let questions = 0;
    const short = new Set<string>();
    for (let seed = 1; seed <= 50; seed++) {
      const chapters = new Set<string>();
      const lastWorld = new Map<string, number>();
      const run = playMatch(POWERS[seed % 4], seed, seed % 3 ? 'competent' : 'passive', {
        onTurn: session => {
          const open = offersOf(session, 'story');
          expect(open.length).toBeLessThanOrEqual(2);
          expect(openOpportunities(session.game).some(o => o.kind)).toBe(false);
          const asked = offersOf(session, 'treaty').map(o => o.partner);
          expect(new Set(asked).size).toBe(asked.length);
          questions += asked.length;
          open.forEach((o: Opportunity) => {
            chapters.add(`${o.story!.id}${o.story!.chapter}`);
            expect(o.options.some(option => canTake({ ...session, game: { ...session.game, activeCrisis: null, nuclearPrompt: null } }, o, option.id).ok)).toBe(true);
          });
          if (session.game.turn >= 6 && session.game.turn <= 18) {
            turns++;
            if (open.length > 0) due++;
          }
        },
      });
      expect(run.problems).toEqual([]);
      expect(chapters.size, `seed ${seed}, ended on ${run.session.game.outcome?.turn}`).toBeGreaterThanOrEqual(3);
      run.session.game.stories!.plan.slice(1).forEach(p => short.add(p.id));
      run.events.forEach((e: GameEvt) => {
        if (e.kind !== 'world' || !RANDOM_EVENTS.some(x => x.id === e.data.eventId)) return;
        const last = lastWorld.get(e.data.eventId);
        if (last !== undefined) expect(e.turn - last).toBeGreaterThan(5);
        lastWorld.set(e.data.eventId, e.turn);
      });
      if (run.session.game.outcome!.turn >= 18) expect(run.session.game.stories!.plan).toHaveLength(3);
    }
    expect(due / turns).toBeGreaterThan(0.7);
    // Seven short stories share two places, and fifty matches show all of them.
    expect(short.size).toBe(7);
    expect(questions).toBeGreaterThan(20);
  }, 240_000);

  it('are the same for the same seed and orders', () => {
    const play = () => playMatch('china', 31, 'competent').session;
    expect(play()).toEqual(play());
  }, 60_000);

  it('join an older save in the middle of any act', () => {
    for (const turn of [3, 9, 12, 16, 19]) {
      const { session } = playMatch('eu', 12, 'passive', { untilTurn: turn });
      const old = structuredClone(session);
      for (const key of ['stories', 'pact', 'pactEnded'] as const) delete old.game[key];
      old.game.opportunities = openOpportunities(old.game);
      const { session: end, problems } = playMatch('eu', 12, 'passive', { from: old });
      expect(problems).toEqual([]);
      expect(end.game.outcome).toBeTruthy();
      // The last chapter comes on turn 16 or 17, unless somebody has won by then.
      if (turn === 9) {
        const told = end.game.stories!.told.greenland!.length;
        expect(told).toBeGreaterThan(0);
        if (end.game.outcome!.turn > 17) expect(told).toBe(3);
      }
    }
  }, 60_000);

  it('start with their first chapter in act I', () => {
    const s = createSession('usa', 3);
    s.game.turn = 4;
    stepStories(s.game);
    expect(offersOf(s, 'story')[0].story).toMatchObject({ id: 'greenland', chapter: 1 });
  });
});
