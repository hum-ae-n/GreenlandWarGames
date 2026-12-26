import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, describe, expect, it } from 'vitest';
import { landmarkHolders, landmarkOffer } from '../../src/features/landmarks/offer';
import { EARNED, namesFor } from '../../src/features/gags/threads';
import { LATE_LINES } from '../../src/features/leaders/lateLines';
import { OPENINGS } from '../../src/features/scenes/kinds/landmark';
import { buildEdition, press } from '../../src/features/news/edition';
import { treasuryFull, treasuryWaste } from '../../src/app/hud';
import { LANDMARKS } from '../../src/game/landmarks';
import type { GameEvt } from '../../src/game/events';
import { RULES } from '../../src/game/rules';
import { runCommand } from '../../src/game/commands';
import { createSession } from '../../src/game/session';
import type { GameSession } from '../../src/game/session';
import type { FactionId } from '../../src/types/game';

const POWERS: FactionId[] = ['usa', 'russia', 'china', 'eu'];
const at = (turn: number, economy: number, me: FactionId = 'usa'): GameSession => {
  const session = createSession(me, 5);
  session.game.turn = turn;
  session.game.factions[me].resources.economicOutput = economy;
  // Not everybody has a zone to begin with.
  session.game.zones.fram_strait.controller = me;
  return session;
};

let render: (session: GameSession) => string;
beforeAll(async () => {
  await press.load();
  const { LandmarkCard } = await import('../../src/features/landmarks/LandmarkCard');
  render = session => renderToStaticMarkup(<LandmarkCard session={session} dispatch={() => ({ ok: true, session, events: [] })} onShowZone={() => undefined} wanted={false} onFound={() => undefined} />);
});

describe('the landmark card', () => {
  it('is not there before turn 4, and not after the end', () => {
    expect(render(at(3, 300))).toBe('');
    const over = at(9, 300);
    over.game.outcome = { result: 'defeat' } as never;
    expect(render(over)).toBe('');
  });

  it.each(POWERS)('offers %s one that can be built, where, for how much, and what it is worth', me => {
    const session = at(6, 200, me);
    const offer = landmarkOffer(session)!;
    expect(offer).toMatchObject({ problem: null, points: 14, cost: { ap: 1, eo: 90 } });
    expect(session.game.zones[offer.zoneId!].controller).toBe(me);
    const html = render(session);
    for (const text of [offer.next.name, offer.next.line, 'Build landmark', '+14', '90', session.game.zones[offer.zoneId!].name]) expect(html).toContain(text);
    const done = runCommand(session, offer.command!);
    expect(done.ok).toBe(true);
    expect(landmarkHolders(done.session)).toEqual([{ faction: me, count: 1 }]);
    // The next one waits for a turn, and says so in one line.
    expect(landmarkOffer(done.session)).toMatchObject({ zoneId: null, problem: expect.stringMatching(/^One a turn/) });
  });

  it('gives one plain reason without money, and without a zone', () => {
    const poor = render(at(6, 20));
    expect(poor).toContain('Needs 90 economy, you have 20.');
    expect(poor).not.toContain('Build landmark');
    const homeless = at(6, 300);
    Object.values(homeless.game.zones).forEach(z => { if (z.controller === 'usa') z.controller = null; });
    expect(render(homeless)).toContain('No free zone of yours');
  });
});

describe('a full treasury', () => {
  it('says so from turn 4 on, and what is lost', () => {
    expect(treasuryFull(at(3, 300).game, RULES.economyCap)).toBe(false);
    expect(treasuryFull(at(4, 300).game, RULES.economyCap)).toBe(true);
    expect(treasuryFull(at(4, 300).game, RULES.economyCap - 1)).toBe(false);
    expect(treasuryWaste(at(4, 300).game)).toBe(0);
  });
});

describe('every landmark', () => {
  const event = (name: string, turn = 5): GameEvt => ({ id: 'l', turn, actor: 'russia', scope: 'rival', importance: 2, title: `Russia opens the ${name} in Kara Sea`, text: '', kind: 'zone_action',
    zoneId: 'kara', data: { actionId: 'landmark' } });

  it.each(LANDMARKS)('$name has its line, its opening, a headline, a running joke and a word from each leader', ({ id, name, line }) => {
    expect(line.split(' ').length).toBeLessThanOrEqual(9);
    expect(OPENINGS[id].length).toBeGreaterThan(20);
    const { lead } = buildEdition({ seed: 11, turn: 5, events: [event(name)], player: 'usa', owners: {}, zoneName: () => 'Kara Sea' });
    expect(lead!.kind).toBe('landmark');
    expect(lead!.headline).not.toMatch(/[{}]|undefined/);
    const thread = EARNED.find(t => t.id === 'landmark')!;
    const memory = thread.starts!(event(name))!;
    expect(memory).toMatchObject({ who: 'russia', building: name });
    for (const total of [1, 2, 7]) thread.lines.flat().forEach(say => expect(say(namesFor({ ...memory, total }, 'usa'))).not.toMatch(/undefined|null|NaN/));
    for (const leader of ['trump', 'putin', 'xi', 'eu_president'] as const) for (const cause of ['opens', 'outshone'] as const) {
      expect(LATE_LINES[leader]![cause]!.length).toBe(3);
      LATE_LINES[leader]![cause]!.forEach(l => expect(l).toContain('{x}'));
    }
  });
});
