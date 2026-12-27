import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { LEADER_NAMES } from '../../src/components/PixelArt';
import type { LeaderId } from '../../src/components/PixelArt';
import { PLAYABLE_FACTIONS } from '../../src/data/factions';
import { buildRecord } from '../../src/features/recap/build';
import { ALLY_LINE, AllyPicker, NO_ALLY_LINE } from '../../src/features/title/AllyPicker';
import { WorldLeaders } from '../../src/features/title/WorldLeaders';
import { WORLD_LEADERS } from '../../src/features/title/worldLeaders';
import { TREATIES, TREATY_TENSION } from '../../src/game/actions';
import { tensionScore } from '../../src/game/commands/effects';
import { tensionStep } from '../../src/game/drama';
import { hasTreaty } from '../../src/game/operations';
import { RULES } from '../../src/game/rules';
import { createSession } from '../../src/game/session';
import { newTreaties } from '../../src/game/state';
import { TREATY, treatiesOf, treatyPays } from '../../src/game/treaties';
import { playMatch } from '../engine/bots';
import { namesIn } from '../coplay/names';

vi.setConfig({ testTimeout: 120_000 });

// The settings store does not say what it would show on a server. Here it shows what it holds.
vi.mock('react', async original => {
  const react = await original<typeof import('react')>();
  const useSyncExternalStore = <T,>(_: unknown, snapshot: () => T): T => snapshot();
  return { ...react, default: { ...react, useSyncExternalStore }, useSyncExternalStore };
});

beforeAll(() => {
  vi.stubGlobal('window', { matchMedia: () => ({ matches: false, addEventListener: () => undefined, removeEventListener: () => undefined }) });
  vi.stubGlobal('document', { hidden: false, documentElement: { classList: { contains: () => true } } });
});

const PAIRS = PLAYABLE_FACTIONS.flatMap(me => PLAYABLE_FACTIONS.filter(f => f !== me).map(ally => ({ me, ally })));

describe('an ally chosen before the match', () => {
  it.each(PAIRS)('gives $me an ordinary first treaty with $ally, and nothing else', ({ me, ally }) => {
    const plain = createSession(me, 7).game;
    const { game } = createSession(me, 7, { ally });
    expect(game.ally).toBe(ally);
    expect(hasTreaty(game, me, ally)).toBe(true);
    expect(treatiesOf(game, me).find(t => t.signedInMatch)).toMatchObject({ partner: ally, name: TREATIES[0], turnsLeft: TREATY.turns, suspended: false });
    expect([newTreaties(game, me), newTreaties(game, ally)]).toEqual([1, 1]);
    expect(tensionScore(game, me, ally)).toBe(tensionScore(plain, me, ally) + TREATY_TENSION);
    for (const id of PLAYABLE_FACTIONS) {
      expect(game.factions[id].resources).toEqual(plain.factions[id].resources);
      expect(game.factions[id].victoryPoints - plain.factions[id].victoryPoints).toBe([me, ally].includes(id) ? RULES.treatyPoints : 0);
    }
    // No dice were rolled for it, and nothing waits to be told.
    expect(game.militaryUnits).toEqual(plain.militaryUnits);
    expect(game.eventQueue).toEqual([]);
  });

  it('is nobody unless chosen, and the match is then the old one', () => {
    const { game } = createSession('usa', 7);
    expect('ally' in game).toBe(false);
    expect(newTreaties(game, 'usa')).toBe(0);
    expect(createSession('usa', 7, { ally: undefined })).toEqual(createSession('usa', 7));
  });

  it('is nobody where the start is fixed, and never oneself or a small power', () => {
    expect(createSession('usa', 7, { ally: 'eu', daily: '2026-12-26' }).game.ally).toBeUndefined();
    expect(createSession('usa', 7, { ally: 'eu', ladderRank: 2 }).game.ally).toBeUndefined();
    expect(createSession('usa', 7, { ally: 'usa' })).toEqual(createSession('usa', 7));
    expect(createSession('usa', 7, { ally: 'norway' })).toEqual(createSession('usa', 7));
  });

  it('is saved, and the same seed gives the same match', () => {
    const play = () => playMatch('russia', 11, 'claimer', { from: createSession('russia', 11, { ally: 'china' }), untilTurn: 6 }).session;
    const session = play();
    expect(play()).toEqual(session);
    expect(JSON.parse(JSON.stringify(session))).toEqual(session);
    expect(session.game.ally).toBe('china');
  });

  it('plays to the end, and the film of the match starts with the treaty points', () => {
    const { session } = playMatch('usa', 5, 'competent', { from: createSession('usa', 5, { ally: 'russia' }) });
    expect(session.game.outcome).toBeTruthy();
    expect(buildRecord(session)?.turns[0].points.usa).toBe(createSession('usa', 5, { ally: 'russia' }).game.factions.usa.victoryPoints);
  });

  it('says what the rules do', () => {
    expect(ALLY_LINE).toContain(`${TREATY.turns}-turn treaty`);
    expect(ALLY_LINE).toContain(`${-tensionStep(TREATY_TENSION)} less tension`);
    expect(ALLY_LINE).toContain(`${RULES.treatyPoints} points`);
    expect(ALLY_LINE).toContain(`${treatyPays(TREATIES[0])} a turn`);
  });

  it('is offered as three powers or nobody', () => {
    const show = (ally: 'russia' | null) => renderToStaticMarkup(<AllyPicker power="usa" ally={ally} onChange={() => undefined} />);
    expect(namesIn(show(null))).toEqual(['No ally for USA', 'Russia as ally of USA', 'China as ally of USA', 'EU as ally of USA']);
    expect(show(null)).toContain(NO_ALLY_LINE);
    expect(show('russia')).toContain(ALLY_LINE);
  });
});

describe('the row of world leaders', () => {
  it('has everybody once, by name, with one short line', () => {
    const ids = WORLD_LEADERS.map(([id]) => id);
    expect([...ids].sort()).toEqual((Object.keys(LEADER_NAMES) as LeaderId[]).sort());
    expect(namesIn(renderToStaticMarkup(<WorldLeaders />))).toEqual(ids.map(id => LEADER_NAMES[id]));
    WORLD_LEADERS.forEach(([, line]) => expect(line.split(' ').length, line).toBeLessThanOrEqual(10));
    expect(new Set(WORLD_LEADERS.map(([, line]) => line)).size).toBe(ids.length);
  });
});
