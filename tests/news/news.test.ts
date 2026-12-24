import { describe, expect, it, vi } from 'vitest';
import { RULES } from '../../src/game/rules';
import type { EventData, EventKind, GameEvt } from '../../src/game/events';
import type { GameSession } from '../../src/game/session';
import { dateOf, dateText, lastFinishedTurn, openingState } from '../../src/features/news/calendar';
import { buildEdition, editionFor, placesFor } from '../../src/features/news/edition';
import type { Edition, Story } from '../../src/features/news/edition';
import { isOfferTitle } from '../../src/features/news/offers';
import { OUTLET_ORDER } from '../../src/features/news/outlets';
import { EVENT_HEADLINES, HEADLINES, SECOND_LOOK } from '../../src/features/news/templates';
import type { NewsKind } from '../../src/features/news/templates';
import { play, POWERS } from './play';

// Whole matches are played here, which is slow on a busy machine.
vi.setConfig({ testTimeout: 60_000 });

const evt = <K extends EventKind>(kind: K, data: EventData[K], rest: Partial<GameEvt> = {}): GameEvt => ({
  id: 'e1', turn: 3, actor: 'russia', scope: 'rival', importance: 2, title: 'Title', text: 'Text.', kind, data, ...rest,
}) as GameEvt;

const edition = (events: GameEvt[], turn = 3): Edition => buildEdition({
  seed: 11, turn, events, player: 'usa', owners: { alaska: 'usa' }, zoneName: id => (id === 'alaska' ? 'Alaska Coast' : 'Fram Strait'),
});

const told = ({ lead, echoes, rest }: Edition): Story[] => [...(lead ? [lead] : []), ...echoes, ...rest];

describe('headlines', () => {
  it('come in enough variants to stay under two uses in a full match', () => {
    const kinds = Object.keys(HEADLINES) as NewsKind[];
    for (const kind of kinds) {
      const all = HEADLINES[kind].flat();
      expect(new Set(all).size, kind).toBe(all.length);
      expect(all.length * 2, kind).toBeGreaterThanOrEqual(RULES.maxTurns * placesFor(kind));
      HEADLINES[kind].forEach(lines => expect(lines.length).toBeGreaterThanOrEqual(3));
    }
    for (const kind of ['claim', 'capture', 'battle'] as const)
      HEADLINES[kind].forEach(lines => expect(lines.length).toBeGreaterThanOrEqual(6));
    SECOND_LOOK.forEach(lines => expect(lines.length * 2).toBeGreaterThanOrEqual(RULES.maxTurns));
  });

  it('name who and where from the event itself', () => {
    const { lead, echoes } = edition([evt('claim', { previousOwner: null }, { zoneId: 'fram_strait' })]);
    expect(lead!.headline).toContain('Russia');
    expect(lead!.headline).toContain('Fram Strait');
    expect(new Set([lead!.outlet, ...echoes.map(e => e.outlet)]).size).toBe(OUTLET_ORDER.length);
    echoes.forEach(echo => expect(echo.headline.toLowerCase()).toContain('the claim on fram strait'));
  });
});

describe('what gets printed', () => {
  it('keeps hidden and covert moves of rivals out of the paper', () => {
    const hidden = [
      evt('build', { unitId: 'u', unitType: 'submarine' }, { zoneId: 'fram_strait' }),
      evt('move', { unitIds: ['u'], unitType: 'submarine', path: [] }, { zoneId: 'fram_strait' }),
      evt('intel', { lines: [] }, { zoneId: 'alaska', target: 'usa' }),
      evt('zone_action', { actionId: 'fortify' }, { zoneId: 'fram_strait' }),
      evt('zone_action', { actionId: 'blockade' }, { zoneId: 'fram_strait', target: 'norway' }),
      evt('policy', { actionId: 'influence_campaign', accepted: true }, { target: 'usa' }),
      evt('policy', { actionId: 'propose_treaty', accepted: false }, { target: 'norway' }),
      evt('threat', { by: 'russia', zoneId: 'fram_strait' }, { zoneId: 'fram_strait', target: 'norway' }),
    ];
    expect(told(edition(hidden))).toEqual([]);
  });

  it('speaks of an offer by what it is about, never by its title', () => {
    const titles: string[] = [];
    for (const faction of POWERS) for (const seed of [1, 2, 3]) play(faction, seed, {
      active: false,
      onTurn: (_, after) => titles.push(...(after.game.opportunities ?? []).map(o => o.title)),
    });
    const offers = [...new Set(titles)];
    expect(offers.length).toBeGreaterThan(15);
    for (const title of offers) {
      expect(isOfferTitle(title), title).toBe(true);
      const page = edition([evt('opportunity', { opportunityId: 'o', status: 'taken' }, { actor: 'usa', scope: 'you', title: `${title}: take it` })]);
      expect(page.lead!.kind).toBe('venture');
      told(page).forEach(s => {
        expect(s.headline.toLowerCase()).not.toContain(title.toLowerCase());
        expect(s.headline).not.toMatch(/quiet arrangement|: take it|[{}]/);
      });
    }
  });

  it('prints projects, contests and what the rivals think of the player', () => {
    const kindOf = (e: GameEvt) => edition([e]).lead?.kind ?? null;
    const project = (status: EventData['project']['status']) => evt('project', { projectId: 'sensor_net', status, paid: 1, stages: 3 });
    expect((['started', 'stage', 'finished', 'lost'] as const).map(status => kindOf(project(status)))).toEqual(['project', 'project', 'monument', null]);
    expect(kindOf(evt('flashpoint', { flashpointId: 'f', status: 'opened' }, { actor: 'world' }))).toBe('contest');
    expect(kindOf(evt('flashpoint', { flashpointId: 'f', status: 'settled', winner: 'russia' }))).toBe('prize');
    expect(kindOf(evt('flashpoint', { flashpointId: 'f', status: 'settled', winner: null }, { actor: 'world' }))).toBeNull();
    expect(kindOf(evt('reaction', { by: 'russia', mood: 'angry', cause: 'x' }, { target: 'usa' }))).toBe('anger');
    expect(kindOf(evt('reaction', { by: 'russia', mood: 'pleased', cause: 'x' }, { target: 'usa' }))).toBe('praise');
  });

  it('has headlines of its own for a new act and the pact, which name nobody', () => {
    for (const eventId of ['act_2', 'act_3', 'pact_formed', 'pact_broken'] as const) {
      const page = edition([evt('world', { eventId }, { actor: 'world', title: 'Raw title' })]);
      expect(page.lead!.templateId.startsWith(`${eventId}:`)).toBe(true);
      expect(EVENT_HEADLINES[eventId].flat()).toContain(page.lead!.headline);
      page.echoes.forEach(echo => expect(echo.headline).not.toMatch(/top story|[{}]/i));
      const all = EVENT_HEADLINES[eventId].flat();
      expect(new Set(all).size).toBe(all.length);
      all.forEach(line => expect(line).not.toMatch(/[{}]/));
    }
    expect(edition([evt('world', { eventId: 'something_else' }, { actor: 'world', title: 'Raw title' })]).lead!.headline).toContain('Raw title');
  });

  it('tells a battle and the capture that follows as one story', () => {
    const captured = { attacker: 'russia', defender: 'usa', success: true, captured: true } as EventData['battle'];
    const page = edition([
      evt('battle', captured, { id: 'b', zoneId: 'alaska', target: 'usa' }),
      evt('capture', { previousOwner: 'usa' }, { id: 'c', zoneId: 'alaska', target: 'usa' }),
    ]);
    expect(page.lead!.kind).toBe('capture');
    expect(page.rest).toEqual([]);
  });
});

describe.each(POWERS)('a full match as %s', faction => {
  const seeds = [3, 8, 21];
  const matches = seeds.map(seed => {
    const pages = new Map<number, Edition>();
    const active = seed !== 21;
    const session = play(faction, seed, {
      active,
      onTurn: (_, after) => {
        const turn = lastFinishedTurn(after.game);
        pages.set(turn, editionFor(after, turn));
      },
    });
    return { session, pages };
  });

  it('never runs a headline more than twice', () => {
    for (const { pages } of matches) {
      const uses = new Map<string, number>();
      [...pages.values()].flatMap(told).filter(s => s.templateId)
        .forEach(s => uses.set(s.templateId, (uses.get(s.templateId) ?? 0) + 1));
      expect(uses.size).toBeGreaterThan(10);
      expect(Math.max(...uses.values())).toBeLessThanOrEqual(2);
    }
  });

  it('prints the same page whenever it is opened', () => {
    for (const { session, pages } of matches) {
      expect(pages.size).toBe(session.game.turnHistory!.length);
      const first = session.game.log![0].turn;
      pages.forEach((page, turn) => {
        // A full log may have let go of the start of its oldest turn, so that turn is read from the record.
        if (session.game.log!.length < 500 || turn > first) expect(editionFor(session, turn)).toEqual(page);
        expect(told(page).length).toBeGreaterThan(0);
        told(page).forEach(s => expect(s.headline).not.toMatch(/[{}]|undefined|null/));
      });
      expect(editionFor(JSON.parse(JSON.stringify(session)), 2)).toEqual(editionFor(session, 2));
    }
  });

  it('falls back to the match record when the log has let go of a turn', () => {
    const { session } = matches[0];
    const cut: GameSession = { ...session, game: { ...session.game, log: session.game.log!.filter(e => e.turn > 3) } };
    const filled = { ...cut, game: { ...cut.game, log: Array.from({ length: 500 }, (_, i) => cut.game.log![i % cut.game.log!.length]) } };
    const record = filled.game.turnHistory!.find(r => r.turn === 2)!;
    // A rival's treaty question is on the record too, and is for the desk only.
    const notable = record.notable.filter(title => !isOfferTitle(title));
    expect(told(editionFor(filled, 2)).map(s => s.headline)).toEqual(notable);
    // An offer the player took is on the record too, and stays off the page.
    const withOffer = { ...filled, game: { ...filled.game, turnHistory: [{ ...record, notable: [...notable, 'Miners want Kara Sea: sell the licence'] }] } };
    expect(told(editionFor(withOffer, 2)).map(s => s.headline)).toEqual(notable);
  });
});

describe('dates', () => {
  it('match the calendar of the match, forwards and backwards', () => {
    const opening = openingState(play('usa', 5, { untilTurn: 2 }).game);
    const seen: string[] = [];
    const session = play('usa', 5, { untilTurn: 7, onTurn: before => seen.push(dateText(before.game)) });
    expect(seen.map((_, i) => dateText(dateOf(session.game, i + 1)))).toEqual(seen);
    expect(seen.map((_, i) => dateText(dateOf(opening, i + 1)))).toEqual(seen);
  });
});
