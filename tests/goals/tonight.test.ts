// What takes the closed strip of a phone (ISS-370), and what the last two evenings say (ISS-380).
import { describe, expect, it, vi } from 'vitest';
import { wordsIn } from '../../src/features/feedback/punch';
import { alertsFor, stripAlert } from '../../src/features/goals/alerts';
import type { HudAlert } from '../../src/features/goals/alerts';
import { lastNightOf, signed } from '../../src/features/goals/tonight';
import { runCommand } from '../../src/game/commands';
import { RULES } from '../../src/game/rules';
import { createSession } from '../../src/game/session';
import type { GameSession } from '../../src/game/session';
import type { StepOrder } from '../../src/game/nextStep';
import { powerTable } from '../../src/app/hud';
import { MAJOR_POWERS, pointParts } from '../../src/game/victory';
import type { FactionId } from '../../src/types/game';
import { playMatch } from '../engine/bots';

vi.setConfig({ testTimeout: 600_000 });

const at = (turn: number): GameSession => {
  const session = createSession('usa', 5);
  Object.assign(session.game, { turn, activeCrisis: null, opportunities: [], flashpoints: [], campaigns: [], attackPlans: [], trayGoals: undefined, spareGoals: undefined });
  Object.assign(session.game.factions.usa.resources, { influencePoints: 100, economicOutput: 100 });
  return session;
};
const mine = ({ game }: GameSession): string[] => Object.values(game.zones).filter(z => z.controller === 'usa').map(z => z.id);
const campaign = (session: GameSession, zoneId: string, by: FactionId, against: FactionId, support: number, started = 3): void => {
  (session.game.campaigns ??= []).push({ zoneId, by, against, support, startedTurn: session.game.turn - started, lastTurn: session.game.turn - 1 });
};
const research: StepOrder = { label: 'Research Deep Sea Mining', gain: '', ok: true, panel: 'tech', command: { type: 'start_research', techId: 'deep_sea_mining' } };

describe('the closed strip', () => {
  it('is taken by a vote tonight only while an answer can still keep the zone', () => {
    const session = at(8);
    const [zone] = mine(session);
    campaign(session, zone, 'eu', 'usa', 75);
    expect(stripAlert(alertsFor(session), research)).toMatchObject({ kind: 'vote', zoneId: zone });
    const answered = runCommand(session, { type: 'answer_campaign', zoneId: zone }).session;
    expect(stripAlert(alertsFor(answered), research)).toBeNull();
    // Nothing can stop it any more, or there is nothing to pay with: then the next step is worth more than bad news.
    const lost = at(8);
    campaign(lost, zone, 'eu', 'usa', 100);
    expect(alertsFor(lost)[0]).toMatchObject({ kind: 'vote', last: true });
    expect(stripAlert(alertsFor(lost), research)).toBeNull();
    const broke = at(8);
    campaign(broke, zone, 'eu', 'usa', 75);
    Object.assign(broke.game.factions.usa.resources, { influencePoints: 0, economicOutput: 0 });
    expect(stripAlert(alertsFor(broke), research)).toBeNull();
  });

  it('is left to the line when the line has the same order and the button for it', () => {
    const session = at(8);
    const [zone] = mine(session);
    campaign(session, zone, 'eu', 'usa', 75);
    const answer: StepOrder = { label: '', gain: '', ok: true, zoneId: zone, command: { type: 'answer_campaign', zoneId: zone } };
    expect(stripAlert(alertsFor(session), answer)).toBeNull();
  });

  it('is never taken by what only ends: a contest, an offer, a crisis, a vote of another day', () => {
    const alert = (kind: HudAlert['kind'], last: boolean): HudAlert => ({ id: kind, kind, last, urgency: 1, title: '', text: '' });
    expect(stripAlert([alert('contest', true), alert('offer', true), alert('crisis', true), alert('vote', false), alert('watch', false)], research)).toBeNull();
    expect(stripAlert([alert('contest', true), alert('attack', true)], research)).toMatchObject({ kind: 'attack' });
  });
});

describe('the last evenings', () => {
  it('say nothing before turn 19, nor after the match', () => {
    expect(lastNightOf(at(18))).toBeNull();
    expect(lastNightOf(at(19))).not.toBeNull();
    const over = at(20);
    over.game.outcome = { result: 'defeat', type: 'points', winner: 'eu', runnerUp: null, margin: 1, turn: 20 };
    expect(lastNightOf(over)).toBeNull();
  });

  it('count a vote with its sign, the landmark in the zone included, and a zone only once', () => {
    const session = at(20);
    const [zone, other] = mine(session);
    const before = Object.values(pointParts(session.game, 'usa')).reduce((sum, n) => sum + n, 0);
    campaign(session, zone, 'eu', 'usa', 80);
    campaign(session, zone, 'china', 'usa', 78);
    const plain = lastNightOf(session)!;
    expect(plain.stakes).toHaveLength(1);
    const after = structuredClone(session.game);
    after.zones[zone].controller = 'eu';
    expect(plain.lose).toBe(Math.round(Object.values(pointParts(after, 'usa')).reduce((sum, n) => sum + n, 0) - before));
    expect(plain.win).toBe(0);
    session.game.landmarks = [{ id: 'sauna', zoneId: zone, by: 'usa', turn: 9 }];
    const rich = lastNightOf(session)!;
    expect(rich.lose).toBe(plain.lose - RULES.landmarks.points);
    expect(rich.stakes[0].text).toContain('the landmark');
    // An attack on another zone comes on top.
    session.game.attackPlans = [{ by: 'russia', zoneId: other, turn: 20, calmBelow: 0 }];
    expect(lastNightOf(session)!.lose).toBeLessThan(rich.lose);
  });

  it('count a contest that ends tonight only while it can still be won', () => {
    const session = at(20);
    const [zone] = mine(session);
    const contest = (usa: number, eu: number) => {
      session.game.flashpoints = [{ id: 'f', zoneId: zone, prizeId: 'hearing', points: 25, title: '', text: '', prize: '', startedTurn: 17, endsTurn: 20, score: { usa, eu } }];
      return lastNightOf(session)!;
    };
    expect(contest(8, 3)).toMatchObject({ win: 25, lose: 0 });
    expect(contest(8, 3).stakes[0].text).toMatch(/ends: you \d+/);
    expect(contest(0, 40).stakes).toEqual([]);
  });

  it('fit in one line of twelve words on every last evening of whole matches, with the right neighbours', () => {
    let looked = 0;
    let staked = 0;
    for (const faction of MAJOR_POWERS) for (const seed of [2, 3]) playMatch(faction, seed, 'claimer', { onTurn: session => {
      const night = lastNightOf(session);
      if (!night) return;
      looked++;
      const { line, stakes, above, below, lose, win } = night;
      expect(wordsIn(line), line).toBeLessThanOrEqual(12);
      expect(line.split(/\s+/).length, line).toBeLessThanOrEqual(12);
      expect(line).not.toMatch(/undefined|NaN|\+-|--/);
      expect(line.startsWith(stakes.length > 0 ? signed(lose || win) : 'A quiet night')).toBe(true);
      expect(stakes.reduce((sum, s) => sum + s.points, 0)).toBe(lose + win);
      if (stakes.length > 0) staked++;
      // What the table of the powers says at the same moment.
      const total = (f: FactionId): number => powerTable(session.game).find(row => row.faction === f)!.points;
      if (above) expect(total(above.faction) - total(faction)).toBe(above.gap);
      if (below) expect(total(faction) - total(below.faction)).toBe(below.gap);
      expect(above ?? below).not.toBeNull();
    } });
    expect(looked).toBeGreaterThanOrEqual(8);
    expect(staked).toBeGreaterThan(0);
  });
});
