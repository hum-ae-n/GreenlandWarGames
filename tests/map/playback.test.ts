import { describe, expect, it } from 'vitest';
import { effectsOf } from '../../src/app/orderEffects';
import { planBeats, startingOwners } from '../../src/features/map/playback';
import { runCommand } from '../../src/game/commands';
import { createSession } from '../../src/game/session';
import type { GameEvt } from '../../src/game/events';

const { game } = createSession('usa', 1);
const everywhere = () => true;
let id = 0;
const event = (patch: Partial<GameEvt>): GameEvt =>
  ({ id: `e${++id}`, turn: 1, scope: 'rival', actor: 'russia', importance: 2, title: '', text: '', ...patch }) as GameEvt;

const theirClaim = event({ kind: 'claim', zoneId: 'north_pole', data: { previousOwner: null } });
const myClaim = event({ kind: 'claim', zoneId: 'fram_strait', actor: 'usa', scope: 'you', data: { previousOwner: null } });

describe('turn playback (ISS-143)', () => {
  it('leaves out what the player did, because that was shown when it was ordered', () => {
    const beats = planBeats([myClaim, theirClaim], game, everywhere);
    expect(beats.map(b => b.focus)).toEqual([['north_pole']]);
    expect([...startingOwners([myClaim, theirClaim]).keys()]).toEqual(['north_pole']);
  });

  it('shows the player\'s own battle when that is all there is', () => {
    const beats = planBeats([myClaim], game, everywhere);
    expect(beats).toHaveLength(1);
    expect(beats[0].cues).toEqual([myClaim]);
  });

  it('keeps one sound for every step', () => {
    const { session, events } = runCommand(createSession('china', 5), { type: 'end_turn' });
    planBeats(events, session.game, everywhere).forEach(b => {
      if (b.steps[0].length > 0) expect(b.cues).toHaveLength(b.steps.length);
    });
  });
});

describe('orders on the map', () => {
  it('gives the player\'s claim an effect and the rival\'s none', () => {
    expect(effectsOf([theirClaim, myClaim])).toEqual([{ kind: 'claim', zoneId: 'fram_strait', faction: 'usa' }]);
  });

  it('floats only what was gained, or the name of the order', () => {
    const act = (delta: object) => event({ kind: 'zone_action', zoneId: 'alaska', actor: 'usa', scope: 'you', data: { actionId: 'fortify', delta } });
    const texts = effectsOf([act({ economicOutput: 8 }), act({ economicOutput: -30 })]).map(e => (e.kind === 'float' ? e.text : ''));
    expect(texts[0]).toBe('+8 economy');
    expect(texts[1]).toBe('Fortify');
  });
});
