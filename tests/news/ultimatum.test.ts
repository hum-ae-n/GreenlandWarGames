import { beforeAll, describe, expect, it } from 'vitest';
import { buildEdition, press } from '../../src/features/news/edition';
import { ultimatumStep } from '../../src/features/news/ultimatum';
import type { UltimatumStep } from '../../src/features/news/ultimatum';
import { ULTIMATUM_HEADLINES } from '../../src/features/news/ultimatumTemplates';
import { runCommand } from '../../src/game/commands';
import type { GameEvt } from '../../src/game/events';
import type { GameSession } from '../../src/game/session';
import { ultimatumOf } from '../../src/game/ultimatum';
import { MAJOR_POWERS } from '../../src/game/victory';
import { playMatch } from '../engine/bots';

beforeAll(() => press.load());

const page = (events: GameEvt[], turn: number) => buildEdition({
  seed: 5, turn, events, player: 'usa', owners: {}, zoneName: () => 'Fram Strait',
});

/** Real ultimatums, as the rules make them. */
const collect = (): GameSession[] => {
  const found: GameSession[] = [];
  for (let seed = 1; seed <= 24 && found.length < 6; seed++) playMatch(MAJOR_POWERS[seed % 4], seed, 'claimer', { difficulty: 'commander', onTurn: s => {
    if (ultimatumOf(s.game)?.answered === 'open') found.push(s);
  } });
  return found;
};

describe('an ultimatum in the news', () => {
  it('has words from every newsroom for each step, and no headline twice', () => {
    const all = Object.values(ULTIMATUM_HEADLINES).flat(2);
    expect(new Set(all).size).toBe(all.length);
    Object.values(ULTIMATUM_HEADLINES).forEach(set => set.forEach(lines => expect(lines.length).toBeGreaterThanOrEqual(2)));
    all.forEach(line => expect(line.replace(/\{(who|target|zone)\}/g, '')).not.toMatch(/[{}]/));
  });

  it('is recognised in what the rules really say: made, paid, refused, called and not meant', { timeout: 300_000 }, () => {
    const sessions = collect();
    expect(sessions.length).toBeGreaterThan(2);
    const seen = new Set<UltimatumStep>();
    const print = (events: GameEvt[], player: GameSession['game']): void => events.forEach(evt => {
      const step = ultimatumStep(evt);
      if (!step) return;
      seen.add(step);
      const { lead, echoes } = buildEdition({ seed: 5, turn: evt.turn, events: [evt], player: player.playerFaction, owners: {}, zoneName: id => player.zones[id]?.name });
      expect(lead!.templateId.startsWith(`${step}:`)).toBe(true);
      [lead!, ...echoes].forEach(story => expect(story.headline).not.toMatch(/[{}]|undefined|top story|quiet arrangement/));
    });
    for (const session of sessions) {
      const { game } = session;
      const made = game.log!.filter(e => e.turn === game.turn - 1 && e.kind === 'threat');
      expect(made.some(e => ultimatumStep(e) === 'ultimatum')).toBe(true);
      print(made, game);
      const { offerId } = ultimatumOf(game)!;
      for (const optionId of ['pay', 'refuse', 'call']) {
        const answer = runCommand(session, { type: 'take_opportunity', opportunityId: offerId, optionId });
        if (!answer.ok) continue;
        print(answer.events, game);
        if (optionId !== 'refuse') answer.events.filter(e => e.kind === 'opportunity').forEach(e => expect(ultimatumStep(e)).toBeNull());
        if (optionId === 'refuse') print(runCommand(answer.session, { type: 'end_turn' }).events, game);
      }
    }
    expect([...seen]).toEqual(expect.arrayContaining(['ultimatum', 'ultimatum_paid', 'ultimatum_refused']));
  });

  it('leaves a retreat for any other reason to the ordinary headlines', () => {
    const evt = { id: 'e', turn: 4, kind: 'world', actor: 'russia', target: 'usa', scope: 'rival', importance: 2, zoneId: 'fram_strait', title: 'Russia pulls back from Fram Strait',
      text: 'The weather over Fram Strait makes an attack impossible.', data: { eventId: 'attack_called_off' } } as unknown as GameEvt;
    expect(ultimatumStep(evt)).toBeNull();
    expect(page([evt], 4).lead!.templateId.startsWith('world:')).toBe(true);
  });
});
