import { describe, expect, it } from 'vitest';
import { effectsOf } from '../../src/app/orderEffects';
import { beatMs, filmMs, planBeats, startingOwners } from '../../src/features/map/playback';
import type { Beat } from '../../src/features/map/playback';
import { MAX_RAW_MS } from '../../src/features/map/timing';
import { GRAND_PROJECTS } from '../../src/game/grandProjects';
import type { GameEvt } from '../../src/game/events';
import type { FactionId } from '../../src/types/game';
import { battle, capture, claim, event, everywhere, game, income, move, news, realTurns, words } from './helpers';

const plan = (events: GameEvt[]): Beat[] => planBeats(events, game, { visible: everywhere });
/** News that is worth telling on any turn. */
const headline = (title: string): GameEvt => news(title, { importance: 3 });
/** Without the season card, which opens every turn. */
const story = (events: GameEvt[]): Beat[] => plan(events).slice(1);

describe('the order of a turn', () => {
  it('opens with the season card, then goes power by power, battles, world, nuclear steps and income', () => {
    const beats = plan([
      headline('Rare earth prices spike'), battle('china', 'alaska', 'usa', false),
      capture('china', 'barents_no', 'norway'), claim('russia', 'high_arctic_west'), income(),
    ]);
    expect(beats.map(b => (b.kind === 'move' ? b.faction : b.kind)))
      .toEqual(['card', 'russia', 'china', 'battle', 'news', 'income']);
    const tail = story([
      income(),
      event({ kind: 'nuclear', actor: 'world', scope: 'world', title: 'Up', data: { from: 'elevated', to: 'defcon3', cause: '' } }),
      headline('Rare earth prices spike'), capture('norway', 'greenland_east', 'denmark'), claim('russia', 'high_arctic_west'),
    ]);
    expect(tail.map(b => (b.kind === 'move' ? b.faction : b.kind))).toEqual(['russia', 'norway', 'news', 'news', 'income']);
    expect(tail[3].steps[0][0]).toMatchObject({ kind: 'wide', picture: 'nuclear', rising: true });
  });

  it('leaves out the orders the player has already seen', () => {
    const mine = event({ kind: 'claim', actor: 'usa', scope: 'you', zoneId: 'fram_strait', data: { previousOwner: null } });
    expect(story([mine, claim('russia', 'north_pole')]).map(b => b.focus)).toEqual([['north_pole']]);
    expect(planBeats([mine], game, { visible: everywhere, what: 'order' })).toEqual([]);
  });

  it('shows a battle and the capture it led to as one beat, even with other news in between', () => {
    const beats = story([battle('russia', 'barents_no', 'norway'), claim('russia', 'north_pole'), capture('russia', 'barents_no', 'norway')]);
    const fight = beats.find(b => b.kind === 'battle')!;
    expect(fight.steps.map(s => s[0].kind)).toEqual(['battle', 'capture']);
    expect(fight.intro!.map(p => p.text).join(' ')).toContain('attacks Barents Sea');
    expect(words(fight)).toBe('RUSSIA captures Barents Sea (NO) from NORWAY');
  });

  it('keeps the order within one zone when the sections would turn it round', () => {
    // China claims first, then Russia takes it. Russia's part of the film normally comes first.
    const beats = story([claim('china', 'north_pole'), battle('russia', 'north_pole', 'china'), capture('russia', 'north_pole', 'china')]);
    expect(beats.map(b => b.faction)).toEqual(['china', 'russia']);
    expect(beats[1].before.get('north_pole')).toBe('china');
    expect(startingOwners(beats).get('north_pole')).toBeNull();
  });
});

describe('grouping', () => {
  it('puts small moves of one power into one line', () => {
    const beats = story([move('russia', 'murmansk', 'kara'), move('russia', 'kara', 'laptev')]);
    expect(beats).toHaveLength(1);
    expect(words(beats[0])).toBe('RUSSIA moves forces to Kara Sea and Laptev Sea');
    expect(beats[0].steps[0]).toHaveLength(2);
    expect(beats[0].quiet).toBe(true);
  });

  it('sums up the small acts of all rivals in one picture', () => {
    const build = (actor: FactionId, zoneId: string) => event({ kind: 'build', actor, importance: 1, zoneId, data: { unitId: 'u', unitType: 'aircraft' } });
    const beats = story([build('russia', 'kara'), move('china', 'north_pole', 'lomonosov_ridge'), build('russia', 'murmansk'), build('eu', 'svalbard')]);
    expect(beats).toHaveLength(1);
    expect(words(beats[0])).toBe('RUSSIA builds up, CHINA moves forces and EU builds up');
    expect(beats[0].steps).toHaveLength(1);
    expect(beats[0].steps[0].length).toBeLessThanOrEqual(5);
    expect(beatMs(beats[0])).toBeLessThan(1700);
  });

  it('leaves routine work out of a zone that is fought over', () => {
    const build = (zoneId: string) => event({ kind: 'build', importance: 1, zoneId, data: { unitId: 'u', unitType: 'aircraft' } });
    const beats = story([build('kara'), battle('russia', 'barents_no', 'norway'), capture('russia', 'barents_no', 'norway'), build('barents_no')]);
    const builds = beats.flatMap(b => b.steps.flat()).filter(e => e.kind === 'build');
    expect(builds.map(e => 'zoneId' in e && e.zoneId)).toEqual(['kara']);
  });
});

describe('threats', () => {
  const threat = (zoneId: string) => event({ kind: 'threat', actor: 'russia', target: 'usa', zoneId, data: { by: 'russia', zoneId } });

  it('points at the zone from a neighbour the rival holds', () => {
    const [beat] = story([threat('alaska')]);
    expect(beat.kind).toBe('threat');
    expect(words(beat)).toBe('RUSSIA is massing next to Alaska Coast');
    const fx = beat.steps[0][0];
    expect(fx.kind === 'threat' && fx.fromZoneId && game.zones[fx.fromZoneId].controller).toBe('russia');
    expect(beat.focus).toContain('alaska');
  });

  it('is never dropped from a full turn', () => {
    const busy = ['north_pole', 'fram_strait', 'high_arctic_east', 'high_arctic_west', 'lomonosov_ridge']
      .flatMap((z, i) => [battle(i % 2 ? 'china' : 'eu', z, 'canada'), capture(i % 2 ? 'china' : 'eu', z, 'canada')]);
    expect(story([...busy, threat('alaska')]).some(b => b.kind === 'threat')).toBe(true);
  });
});

describe('news without a zone', () => {
  it('has the whole map and a picture or a card of its own', () => {
    const beats = story([
      headline('Ice is melting faster than forecast'),      event({ kind: 'environment', actor: 'world', scope: 'world', importance: 3, title: 'Polar vortex', data: { name: 'Polar vortex', iceChange: 0 } }),
    ]);
    beats.push(...story([headline('Rare earth prices spike')]));
    expect(beats.every(b => b.focus.length === 0)).toBe(true);
    const picture = (title: string): unknown => beats.find(b => words(b) === title)!.steps[0]?.[0];
    expect(picture('Ice is melting faster than forecast')).toMatchObject({ kind: 'wide', picture: 'ice' });
    expect(picture('Polar vortex')).toMatchObject({ kind: 'wide', picture: 'storm' });
    expect(beats.find(b => b.news)?.news).toEqual({ title: 'Rare earth prices spike', text: 'First.', tone: 'neutral' });
  });

  it('comes up as a minor story only when nothing else concerns the player', () => {
    const minor = news('A convoy passes');
    expect(story([minor]).map(words)).toEqual(['A convoy passes']);
    expect(story([minor, battle('china', 'alaska', 'usa')])).toHaveLength(1);
  });

  it('marks every zone that a storm closes', () => {
    const now = { ...game, blockedZones: { north_pole: 2, high_arctic_west: 2 } };
    const storm = event({ kind: 'environment', actor: 'world', scope: 'world', zoneId: 'north_pole', title: 'Arctic superstorm', data: { name: '', iceChange: 0 } });
    const beat = planBeats([storm], now, { visible: everywhere, old: game })[1];
    expect(beat.focus.sort()).toEqual(['high_arctic_west', 'north_pole']);
    expect(words(beat)).toBe('Arctic superstorm: North Pole and High Arctic West');
  });
});

describe('the season card', () => {
  const card = (events: GameEvt[], ice: number, before: number): Beat =>
    planBeats(events, { ...game, season: 'winter', year: 2031, globalIceExtent: ice }, { visible: everywhere, old: { ...game, globalIceExtent: before } })[0];

  it('names the season that begins, and the ice only when it is news', () => {
    expect(words(card([], 62.4, 63.1))).toBe('Winter 2031 begins');
    expect(card([], 62.4, 63.1).steps.flat().some(e => e.kind === 'wide')).toBe(false);
    expect(words(card([], 59, 61))).toBe('Winter 2031 begins. Ice shrinks to 59%');
    expect(card([], 59, 61).steps[0][0]).toMatchObject({ kind: 'wide', picture: 'ice', rising: false });
  });

  it('leaves the ice to a headline that tells of it', () => {
    const melt = event({ kind: 'environment', actor: 'world', scope: 'world', title: 'Ice shelf breaks', data: { name: '', iceChange: -4 } });
    expect(words(card([melt], 58, 62))).toBe('Winter 2031 begins');
  });

  it('does not report the small loss of every summer', () => {
    const retreat = event({ kind: 'environment', actor: 'world', scope: 'world', importance: 1, title: 'Summer ice retreat', data: { name: '', iceChange: -1 } });
    expect(story([retreat])).toEqual([]);
  });
});

describe('the player\'s own attack', () => {
  const report = (success: boolean, captured: boolean): GameEvt => {
    const fight = battle('usa', 'chukchi_ru', 'russia', success);
    return {
      ...fight, scope: 'you', data: {
        ...fight.data, operation: 'invasion', captured, attackerUnits: ['surface_fleet'],
        losses: [{ owner: success ? 'russia' : 'usa', unitId: 'x', unitType: 'surface_fleet', damage: 20, destroyed: true }],
      },
    } as GameEvt;
  };
  const film = (events: GameEvt[]): Beat[] => planBeats(events, game, { visible: everywhere, what: 'order', old: game });

  it('shows forces setting out and nothing of how it ends', () => {
    const won = film([report(true, true), capture('usa', 'chukchi_ru', 'russia')]);
    const lost = film([report(false, false)]);
    expect(won).toHaveLength(1);
    expect(won[0].steps.flat().map(e => e.kind)).toEqual(['muster']);
    // Won or lost, the film is the same to the letter.
    expect({ ...won[0], order: 0 }).toEqual({ ...lost[0], order: 0 });
    expect(words(won[0])).toBe('USA moves on Chukchi Sea (RU)');
    // The sound of an event would tell too.
    expect(won[0].cues).toEqual([]);
    expect(won[0].owners.size + won[0].before.size).toBe(0);
  });

  it('stays short', () => {
    expect(filmMs(film([report(true, true)]))).toBeLessThan(3200);
  });
});

describe('the long game', () => {
  const site = GRAND_PROJECTS[0];
  const project = (actor: FactionId, status: 'started' | 'stage' | 'finished' | 'lost', paid: number): GameEvt => event({
    kind: 'project', actor, zoneId: 'kara', scope: actor === 'usa' ? 'you' : 'rival', title: `${actor === 'usa' ? 'USA' : 'Russia'} builds`,
    data: { projectId: site.id, status, paid, stages: site.stages },
  });
  const prize = (status: 'opened' | 'lead' | 'settled', winner?: FactionId): GameEvt => event({
    kind: 'flashpoint', actor: winner ?? 'world', scope: 'world', zoneId: 'north_pole', title: 'The North Pole is contested',
    data: { flashpointId: 'x', status, winner },
  });

  it('gives every new kind of event a beat', () => {
    const kinds = (events: GameEvt[]): string[] => story(events).flatMap(b => b.steps.flat()).map(e => e.kind);
    (['started', 'stage', 'finished'] as const).forEach(status => expect(kinds([project('russia', status, 1)])).toEqual(['project']));
    (['opened', 'lead', 'settled'] as const).forEach(status => expect(kinds([prize(status, 'russia')])).toEqual(['flashpoint']));
    const angry = event({ kind: 'reaction', actor: 'russia', target: 'usa', title: 'Russia is angry', data: { by: 'russia', mood: 'angry', cause: 'x' } });
    expect(story([angry])).toHaveLength(1);
  });

  it('makes a finished project the last word before the income', () => {
    const beats = story([income(), project('russia', 'finished', site.stages), project('usa', 'lost', 1), claim('china', 'north_pole')]);
    expect(beats.map(b => b.steps[0][0].kind)).toEqual(['claim', 'project', 'income']);
    expect(words(beats[1])).toContain('Your work on it is lost');
  });

  it('tells that a plan changed, and no more', () => {
    const secret = event({ kind: 'intent', actor: 'russia', zoneId: 'alaska', title: 'Russia drops its attack on Alaska', data: { by: 'russia', status: 'changed' } });
    const [beat] = story([secret]);
    expect(words(beat)).toBe('RUSSIA changes its plans');
    expect(beat.zoneIds.length + beat.focus.length + beat.steps.length).toBe(0);
  });

  it('leaves milestones to the goal tray', () => {
    expect(story([event({ kind: 'milestone', actor: 'usa', data: { goalId: 'x', span: 'turn' } })])).toEqual([]);
  });
});

describe('real turns', () => {
  const turns = (['usa', 'russia', 'china', 'eu'] as const).flatMap((f, i) => realTurns(f, 40 + i, 20));

  it('stay short enough for the director to fit them into ten seconds', () => {
    expect(turns.length).toBeGreaterThan(40);
    turns.forEach(({ events, after }) => {
      const beats = planBeats(events, after.game, { visible: everywhere });
      expect(filmMs(beats)).toBeLessThanOrEqual(MAX_RAW_MS);
      expect(beats[0].kind).toBe('card');
      beats.forEach(b => expect(beatMs(b)).toBeGreaterThanOrEqual(1000));
    });
  });

  it('never show a capture before the battle for that zone', () => {
    turns.forEach(({ events, after }) => {
      const steps = planBeats(events, after.game, { visible: everywhere }).flatMap(b => b.steps.flat());
      events.forEach((e, i) => {
        if (e.kind !== 'capture') return;
        const fight = events.slice(0, i).some(x => x.kind === 'battle' && x.zoneId === e.zoneId && x.actor === e.actor);
        const at = steps.findIndex(s => s.kind === 'capture' && s.zoneId === e.zoneId && s.faction === e.actor);
        if (fight && at >= 0) expect(steps.slice(0, at).some(s => s.kind === 'battle' && s.zoneId === e.zoneId)).toBe(true);
      });
    });
  });

  it('keep one sound for every step that has an event', () => {
    turns.forEach(({ events, after }) => planBeats(events, after.game, { visible: everywhere })
      .filter(b => b.kind !== 'card' && b.steps.length > 0)
      .forEach(b => expect(b.cues).toHaveLength(b.steps.length)));
  });
});

describe('orders on the map', () => {
  it('gives the player\'s claim an effect and the rival\'s none', () => {
    const mine = event({ kind: 'claim', actor: 'usa', scope: 'you', zoneId: 'fram_strait', data: { previousOwner: null } });
    expect(effectsOf([claim('russia', 'north_pole'), mine])).toEqual([{ kind: 'claim', zoneId: 'fram_strait', faction: 'usa' }]);
  });

  it('floats only what was gained, or the name of the order', () => {
    const act = (delta: object) => event({ kind: 'zone_action', zoneId: 'alaska', actor: 'usa', scope: 'you', data: { actionId: 'fortify', delta } });
    const texts = effectsOf([act({ economicOutput: 8 }), act({ economicOutput: -30 })]).map(e => (e.kind === 'float' ? e.text : ''));
    expect(texts[0]).toBe('+8 economy');
    expect(texts[1]).toBe('Fortify');
  });
});

describe('landmarks in the film', () => {
  const landmark = (actor: FactionId, zoneId: string): GameEvt =>
    event({ kind: 'zone_action', actor, zoneId, data: { actionId: 'landmark' } } as Partial<GameEvt>);

  it('are seen by everybody, in the picture that all small things share', () => {
    const beats = planBeats([landmark('russia', 'murmansk')], game, { visible: () => false }).slice(1);
    expect(beats).toHaveLength(1);
    expect(beats[0]).toMatchObject({ quiet: true, zoneIds: ['murmansk'], steps: [[{ kind: 'landmark', zoneId: 'murmansk', faction: 'russia' }]] });
    expect(words(beats[0])).toContain('large and useless in Murmansk Coast');
  });

  it('cost a full turn no more time than any other small thing', () => {
    const busy = [move('russia', 'kara', 'laptev'), move('eu', 'svalbard', 'fram_strait')];
    const small = filmMs(planBeats(busy, game, { visible: everywhere }));
    expect(filmMs(planBeats([...busy, landmark('russia', 'murmansk'), landmark('china', 'kara')], game, { visible: everywhere }))).toBeLessThan(small + 60);
  });

  it('do not play the one that the player has just built', () => {
    expect(planBeats([landmark(game.playerFaction, 'alaska')], game, { visible: everywhere })).toHaveLength(1);
  });
});
