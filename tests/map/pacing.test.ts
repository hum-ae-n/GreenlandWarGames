import { describe, expect, it } from 'vitest';
import { isQuiet, planBeats, playMs } from '../../src/features/map/playback';
import { flashpointMarks, intentMarks, projectMarks } from '../../src/features/map/objectiveMarks';
import { LEAD_MS } from '../../src/features/map/timing';
import type { GameSession } from '../../src/game/session';
import { createSession } from '../../src/game/session';
import { canSee } from '../../src/game/visibility';
import type { FactionId } from '../../src/types/game';
import { playMatch } from '../engine/bots';
import type { BotName } from '../engine/bots';

const POWERS: FactionId[] = ['usa', 'russia', 'china', 'eu'];
const BOTS: BotName[] = ['passive', 'claimer', 'competent', 'competent'];

describe('forty seeded matches', () => {
  const films: { ms: number; quiet: boolean }[] = [];
  const leaks: string[] = [];

  for (let seed = 0; seed < 40; seed++) {
    let session: GameSession = createSession(POWERS[seed % 4], 900 + seed);
    for (let i = 0; i < 30 && !session.game.outcome; i++) {
      const before = session.game;
      const run = playMatch(before.playerFaction, 0, BOTS[Math.floor(seed / 4) % 4], { from: session, untilTurn: before.turn + 1 });
      if (run.session.game.turn === before.turn) break;
      ({ session } = run);
      const visible = (id: string): boolean =>
        canSee(session.game, before.playerFaction, id) || canSee(before, before.playerFaction, id);
      const beats = planBeats(run.events, session.game, { visible, old: before });
      films.push({ ms: playMs(beats) + LEAD_MS, quiet: isQuiet(beats) });
      // Units on the move and at work are only known where the player sees something.
      beats.filter(b => b.quiet).flatMap(b => b.steps.flat()).forEach(e => {
        const zones = e.kind === 'move' ? e.path : e.kind === 'build' || e.kind === 'work' ? [e.zoneId] : null;
        if (!zones) return;
        if (!zones.some(visible)) leaks.push(`${seed}/${before.turn}: ${e.kind} in ${zones}`);
      });
      [...intentMarks(session.game), ...projectMarks(session.game), ...flashpointMarks(session.game)]
        .forEach(m => { if (!session.game.zones[m.zoneId]) leaks.push(`mark in ${m.zoneId}`); });
    }
  }
  const quiet = films.filter(f => f.quiet).map(f => f.ms);
  const all = films.map(f => f.ms).sort((a, b) => a - b);
  const at = (p: number): number => Math.round(all[Math.min(all.length - 1, Math.floor(all.length * p))]);
  console.info(`${films.length} turns, ${quiet.length} quiet up to ${Math.round(Math.max(...quiet))} ms; all: median ${at(0.5)}, p90 ${at(0.9)}, longest ${at(1)} ms`);

  it('keep a quiet turn between three and four seconds', () => {
    expect(quiet.length).toBeGreaterThan(20);
    quiet.forEach(ms => {
      expect(ms).toBeGreaterThanOrEqual(3000);
      expect(ms).toBeLessThanOrEqual(4000);
    });
  });

  it('never take more than ten seconds', () => {
    films.forEach(({ ms }) => expect(ms).toBeLessThanOrEqual(10000));
  });

  it('take less than eight and a half in most cases', () => {
    expect(at(0.5)).toBeLessThan(8500);
  });

  it('show nothing the player cannot see', () => {
    expect(leaks).toEqual([]);
  });
});
