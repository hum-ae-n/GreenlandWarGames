import { describe, expect, it } from 'vitest';
import { effectsOf } from '../../src/app/orderEffects';
import { beatMs, filmMs, planBeats, startingOwners } from '../../src/features/map/playback';
import type { Beat } from '../../src/features/map/playback';
import type { GameEvt } from '../../src/game/events';
import { battle, capture, claim, event, everywhere, game, income, move, news, realTurns, words } from './helpers';

const plan = (events: GameEvt[]): Beat[] => planBeats(events, game, { visible: everywhere });
/** Without the season card, which opens every turn. */
const story = (events: GameEvt[]): Beat[] => plan(events).slice(1);

describe('the order of a turn', () => {
  it('opens with the season card, then goes power by power, battles, world, nuclear steps and income', () => {
    const beats = plan([
      news('Rare earth prices spike'), battle('china', 'alaska', 'usa', false),
      claim('china', 'north_pole'), claim('russia', 'high_arctic_east'), income(),
    ]);
    expect(beats.map(b => (b.kind === 'move' ? b.faction : b.kind)))
      .toEqual(['card', 'russia', 'china', 'battle', 'news', 'income']);
    const tail = story([
      income(),
      event({ kind: 'nuclear', actor: 'world', scope: 'world', title: 'Up', data: { from: 'elevated', to: 'defcon3', cause: '' } }),
      news('Rare earth prices spike'), claim('norway', 'giuk_gap'), claim('russia', 'north_pole'),
    ]);
    expect(tail.map(b => (b.kind === 'move' ? b.faction : b.kind))).toEqual(['russia', 'norway', 'news', 'news', 'income']);
    expect(tail[3].steps[0][0]).toMatchObject({ kind: 'wide', picture: 'nuclear', rising: true });
  });

  it('leaves out the orders the player has already seen', () => {
    const mine = event({ kind: 'claim', actor: 'usa', scope: 'you', zoneId: 'fram_strait', data: { previousOwner: null } });
    expect(story([mine, claim('russia', 'north_pole')]).map(b => b.focus)).toEqual([['north_pole']]);
    const order = planBeats([mine], game, { visible: everywhere, what: 'order' });
    expect(order.map(b => b.cues)).toEqual([[mine]]);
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
    const beats = story([move('russia', 'murmansk', 'kara'), claim('china', 'north_pole'), move('russia', 'kara', 'laptev')]);
    expect(beats).toHaveLength(2);
    expect(words(beats[0])).toBe('RUSSIA moves forces to Kara Sea and Laptev Sea');
    expect(beats[0].steps[0]).toHaveLength(2);
    expect(beats[0].focus).toEqual(['kara', 'laptev']);
  });

  it('does not join a beat across something else that happened in the zone', () => {
    const build = (zoneId: string) => event({ kind: 'build', importance: 1, zoneId, data: { unitId: 'u', unitType: 'aircraft' } });
    const beats = story([build('kara'), battle('russia', 'barents_no', 'norway'), capture('russia', 'barents_no', 'norway'), build('barents_no')]);
    const kinds = beats.map(b => b.steps[0][0].kind);
    expect(kinds.indexOf('battle')).toBeLessThan(kinds.lastIndexOf('build'));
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
      news('Ice is melting faster than forecast'), news('Rare earth prices spike'),
      event({ kind: 'environment', actor: 'world', scope: 'world', title: 'Polar vortex', data: { name: 'Polar vortex', iceChange: 0 } }),
    ]);
    expect(beats.every(b => b.focus.length === 0)).toBe(true);
    const picture = (title: string): unknown => beats.find(b => words(b) === title)!.steps[0]?.[0];
    expect(picture('Ice is melting faster than forecast')).toMatchObject({ kind: 'wide', picture: 'ice' });
    expect(picture('Polar vortex')).toMatchObject({ kind: 'wide', picture: 'storm' });
    expect(beats.find(b => b.news)?.news).toEqual({ title: 'Rare earth prices spike', text: 'First.', tone: 'neutral' });
  });

  it('marks every zone that a storm closes', () => {
    const now = { ...game, blockedZones: { north_pole: 2, high_arctic_west: 2 } };
    const storm = event({ kind: 'environment', actor: 'world', scope: 'world', zoneId: 'north_pole', title: 'Arctic superstorm', data: { name: '', iceChange: 0 } });
    const beat = planBeats([storm], now, { visible: everywhere, old: game })[1];
    expect(beat.focus.sort()).toEqual(['high_arctic_west', 'north_pole']);
    expect(words(beat)).toBe('Arctic superstorm: North Pole and High Arctic West');
  });
});

describe('real turns', () => {
  const turns = (['usa', 'russia', 'china', 'eu'] as const).flatMap((f, i) => realTurns(f, 40 + i, 20));

  it('stay short enough for the director to fit them into ten seconds', () => {
    expect(turns.length).toBeGreaterThan(40);
    turns.forEach(({ events, after }) => {
      const beats = planBeats(events, after.game, { visible: everywhere });
      expect(filmMs(beats)).toBeLessThanOrEqual(15600);
      expect(beats[0].kind).toBe('card');
      beats.forEach(b => expect(beatMs(b)).toBeGreaterThan(1000));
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
