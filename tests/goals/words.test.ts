import { describe, expect, it, vi } from 'vitest';
import { forwardHook } from '../../src/features/briefing/hook';
import { rivalMoves } from '../../src/features/briefing/rivals';
import { lastTurnEvents } from '../../src/features/briefing/summary';
import { editionFor } from '../../src/features/news/edition';
import { openFlashpoints } from '../../src/game/flashpoints';
import { grandProjectViews } from '../../src/game/grandProjects';
import { rivalView } from '../../src/game/rivalMind';
import { RULES } from '../../src/game/rules';
import { getResearchSummary } from '../../src/game/technology';
import { claimableZones, threatsTo } from '../../src/game/threats';
import { MAJOR_POWERS } from '../../src/game/victory';
import { playMatch } from '../engine/bots';
import type { BotName } from '../engine/bots';

// Whole matches are played here, which is slow on a busy machine.
vi.setConfig({ testTimeout: 600_000, hookTimeout: 60_000 });

const SEEDS = Array.from({ length: 40 }, (_, i) => i + 101);
const BOTS: BotName[] = ['passive', 'claimer', 'competent'];

describe.each(MAJOR_POWERS)('everything said at the end of a turn as %s', faction => {
  it('is true, new and complete', async () => {
    let turns = 0;
    let repeated = 0;
    const kinds = new Set<string>();
    for (const seed of SEEDS) {
      // Lets the test runner breathe between matches.
      await new Promise(resolve => setTimeout(resolve));
      let before = '';
      playMatch(faction, seed, BOTS[seed % 3], {
        onTurn: session => {
          const { game, tech } = session;
          const where = `${faction} ${seed}, turn ${game.turn}`;
          if (game.turn === 1) return;
          turns++;

          const hook = forwardHook(session);
          kinds.add(hook.kind);
          // A clock that an emergency session holds at one turn is the news of every evening it does so.
          if (hook.title === before && !/ wins? (in \d turn|this turn)/.test(hook.title)) repeated++;
          before = hook.title;
          const said = `${hook.title} ${hook.text}`;
          expect(said, where).not.toMatch(/undefined|NaN|null|\.\.|[{}]/);
          const name = game.zones[hook.zoneId ?? '']?.name;
          switch (hook.kind) {
            case 'attack': expect(threatsTo(game, faction).some(t => t.level === 'danger' && t.zoneId === hook.zoneId), said).toBe(true); break;
            case 'contest': expect(openFlashpoints(game).some(f => f.zoneId === hook.zoneId && said.includes(name)), said).toBe(true); break;
            case 'project': expect(grandProjectViews(game).some(v =>
              !v.state.owner && said.toLowerCase().includes(v.info.name.toLowerCase())
              && (v.yours > 0 && v.info.stages - v.yours <= RULES.maxTurns - game.turn + 1 || v.rival?.paid === v.info.stages - 1)), said).toBe(true); break;
            case 'opportunity': expect(game.opportunities!.some(o => o.expiresTurn >= game.turn && said.includes(o.title)), said).toBe(true); break;
            case 'intent': expect(MAJOR_POWERS.some(f => rivalView(game, f).intent?.text.startsWith(hook.title)), said).toBe(true); break;
            case 'research': expect(said).toContain(getResearchSummary(tech).currentTech!.name); break;
            case 'claim': expect(claimableZones(game, faction)).toContain(hook.zoneId); break;
          }

          const events = lastTurnEvents(session);
          for (const move of rivalMoves(session, events)) {
            expect(move.text.startsWith(game.factions[move.faction].shortName), `${where}: ${move.text}`).toBe(true);
            expect(move.text.split(' ').length, move.text).toBeGreaterThan(2);
            expect(move.text, where).not.toMatch(/undefined|null|\.$|Quiet turn/);
          }

          const { lead, echoes, rest } = editionFor(session, game.turn - 1);
          const offers = events.filter(e => e.kind === 'opportunity').map(e => e.title.replace(/^Offer lapsed: /, '').split(': ')[0].toLowerCase());
          [...(lead ? [lead] : []), ...echoes, ...rest].forEach(({ headline }) => {
            expect(headline, where).not.toMatch(/[{}]|undefined|null/);
            offers.forEach(title => expect(headline.toLowerCase(), where).not.toContain(title));
          });
        },
      });
    }
    expect(turns).toBeGreaterThan(400);
    expect(repeated / turns).toBeLessThan(0.03);
    expect(kinds.size).toBeGreaterThanOrEqual(8);
  });
});
