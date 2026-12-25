import { describe, expect, it } from 'vitest';
import { performZoneAction } from '../../src/game/zoneActions';
import { runCommand } from '../../src/game/commands';
import { createSession } from '../../src/game/session';
import type { GameSession } from '../../src/game/session';
import { claimableZones, threatsTo } from '../../src/game/threats';
import { drainEvents } from '../../src/game/events';
import { runRivals } from '../../src/game/ai';
import { updateTension } from '../../src/game/state';
import { MAJOR_POWERS } from '../../src/game/victory';
import { BOT_NAMES, playMatch } from '../engine/bots';

/** Sessions at the start of a turn on which an attack on the player has been announced. */
const warnedSessions = (count: number): { session: GameSession; zoneId: string; by: string }[] => {
  const found: { session: GameSession; zoneId: string; by: string }[] = [];
  for (let seed = 1; seed < 400 && found.length < count; seed++) {
    playMatch(seed % 2 ? 'usa' : 'russia', seed, 'passive', {
      onTurn: session => {
        if (found.length >= count) return;
        const danger = threatsTo(session.game, session.game.playerFaction).find(t => t.level === 'danger');
        if (danger) found.push({ session: structuredClone(session), zoneId: danger.zoneId, by: danger.by });
      },
    });
  }
  return found;
};

const invadedBy = (session: GameSession, by: string, zoneId: string): boolean => {
  const game = structuredClone(session.game);
  drainEvents(game);
  runRivals(game);
  return drainEvents(game).some(e => e.kind === 'battle' && e.actor === by && e.zoneId === zoneId && e.data.operation === 'invasion');
};

describe('announced attacks (ISS-160)', () => {
  // 50 matches for each great power. Russia needs more of them for the same number of attacks: its coast changes sides by votes,
  // about eight times a match, and nobody storms a zone that is about to leave by itself.
  it.each(MAJOR_POWERS)('never invades a zone of the player (%s) without a threat event the turn before', faction => {
    let invasions = 0;
    let calledOff = 0;
    for (let seed = 1; seed <= (faction === 'russia' ? 90 : 50); seed++) {
      const { events, problems } = playMatch(faction, seed, BOT_NAMES[seed % BOT_NAMES.length]);
      expect(problems).toEqual([]);
      const warned = new Set<string>();
      events.forEach(e => {
        if (e.kind === 'threat') {
          expect(e).toMatchObject({ importance: 2, target: faction, zoneId: e.data.zoneId });
          expect(e.title).toMatch(/ is massing next to /);
          warned.add(`${e.turn + 1}|${e.data.by}|${e.data.zoneId}`);
        }
        if (e.kind === 'world' && e.data.eventId === 'attack_called_off') calledOff++;
        if (e.kind === 'battle' && e.data.operation === 'invasion' && e.data.defender === faction) {
          invasions++;
          expect(warned, `seed ${seed} turn ${e.turn}`).toContain(`${e.turn}|${e.data.attacker}|${e.data.zoneId}`);
        }
      });
    }
    // Enough of them for the check above to mean something. Rivals also win zones by a vote now.
    expect(invasions).toBeGreaterThan(12);
    expect(calledOff).toBeGreaterThan(5);
  }, 240_000);

  it('shows the announced attack as danger, first and once per zone', () => {
    for (const { session, zoneId, by } of warnedSessions(6)) {
      const threats = threatsTo(session.game, session.game.playerFaction);
      expect(threats[0]).toMatchObject({ level: 'danger' });
      expect(threats.find(t => t.zoneId === zoneId)).toMatchObject({ by, reason: expect.stringMatching(/massing/) });
      expect(new Set(threats.map(t => t.zoneId)).size).toBe(threats.length);
      threats.forEach(t => expect(session.game.zones[t.zoneId].controller).toBe(session.game.playerFaction));
      // Rivals do not learn what was announced to the player.
      expect(threatsTo(session.game, by as 'usa').every(t => t.level === 'watch')).toBe(true);
    }
  }, 300_000);

  it('can be averted by fortifying, or by calming relations', () => {
    const cases = warnedSessions(25);
    let attacked = 0;
    let averted = 0;
    for (const { session, zoneId, by } of cases) {
      const { game } = session;
      const me = game.playerFaction;
      if (!invadedBy(session, by, zoneId)) continue;
      attacked++;
      const fortified = structuredClone(session);
      performZoneAction(fortified.game, me, 'fortify', zoneId);
      if (!invadedBy(fortified, by, zoneId)) averted++;
      const calmer = structuredClone(session);
      updateTension(calmer.game, me, by as 'usa', -15);
      expect(invadedBy(calmer, by, zoneId)).toBe(false);
    }
    expect(attacked).toBeGreaterThan(5);
    expect(averted).toBeGreaterThan(0);
  }, 300_000);

  it('watches only forces that can be seen and could really come', () => {
    const { game } = createSession('usa', 3);
    const before = threatsTo(game, 'usa').length;
    game.militaryUnits.filter(u => u.owner === 'russia').forEach(u => { u.location = 'murmansk'; });
    expect(threatsTo(game, 'usa')).toEqual([]);
    const [a, b] = game.militaryUnits.filter(u => u.owner === 'russia' && ['ground_forces', 'surface_fleet'].includes(u.type));
    a.location = 'chukchi_ru';
    b.location = 'chukchi_ru';
    game.militaryUnits.filter(u => u.owner === 'russia').forEach(u => { u.location = 'chukchi_ru'; });
    expect(threatsTo(game, 'usa').some(t => t.by === 'russia' && t.level === 'watch')).toBe(true);
    expect(before).toBeLessThanOrEqual(3);
  });
});

describe('zones open to a claim (ISS-159)', () => {
  it.each(MAJOR_POWERS)('%s has at least two on turn 1, and every one can be claimed when it can be paid', faction => {
    const session = createSession(faction, 5);
    const open = claimableZones(session.game, faction);
    expect(open.length).toBeGreaterThanOrEqual(2);
    open.forEach(zoneId => {
      expect(runCommand(session, { type: 'zone_action', actionId: 'claim', zoneId }).ok).toBe(true);
    });
  });

  it('ignores price and points, but not weather', () => {
    const { game } = createSession('usa', 5);
    const open = claimableZones(game, 'usa');
    game.factions.usa.resources.influencePoints = 0;
    game.actionPoints = { usa: 0 };
    expect(claimableZones(game, 'usa')).toEqual(open);
    game.blockedZones = { [open[0]]: 1 };
    expect(claimableZones(game, 'usa')).toEqual(open.slice(1));
  });
});
