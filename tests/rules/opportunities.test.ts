import { describe, expect, it } from 'vitest';
import { previewCommand, runCommand } from '../../src/game/commands';
import { effectProblem, hurts } from '../../src/game/commands/offerEffects';
import { OFFER_TEMPLATES } from '../../src/game/commands/offerTemplates';
import { OPPORTUNITY_TEMPLATE_IDS, openOpportunities } from '../../src/game/opportunities';
import { RULES } from '../../src/game/rules';
import type { GameCommand, GameSession } from '../../src/game/session';
import { MAJOR_POWERS } from '../../src/game/victory';
import { playMatch } from '../engine/bots';

const optionsOf = (session: GameSession): GameCommand[] =>
  openOpportunities(session.game).flatMap(o => o.options.map(option =>
    ({ type: 'take_opportunity', opportunityId: o.id, optionId: option.id }) as const));

describe('opportunities (ISS-165)', () => {
  it('has at least 14 templates with unique ids', () => {
    expect(OPPORTUNITY_TEMPLATE_IDS.length).toBeGreaterThanOrEqual(14);
    expect(new Set(OPPORTUNITY_TEMPLATE_IDS).size).toBe(OPPORTUNITY_TEMPLATE_IDS.length);
  });

  it('come from turn 4 in every match, never more than two, never impossible, never twice', () => {
    const seen = new Set<string>();
    let turns = 0;
    let withOffer = 0;
    for (let seed = 1; seed <= 48; seed++) {
      const faction = MAJOR_POWERS[seed % 4];
      const used: string[] = [];
      const known = new Set<string>();
      playMatch(faction, seed, seed % 3 ? 'passive' : 'competent', {
        onTurn: session => {
          const { game } = session;
          const open = openOpportunities(game);
          expect(open.length).toBeLessThanOrEqual(RULES.opportunities.maxOpen);
          if (game.turn < RULES.opportunities.fromTurn) expect(open).toEqual([]);
          if (game.turn === RULES.opportunities.fromTurn) expect(open.length).toBeGreaterThan(0);
          if (game.turn >= RULES.opportunities.fromTurn) {
            turns++;
            if (open.length > 0) withOffer++;
          }
          open.forEach(offer => {
            if (known.has(offer.id)) return;
            known.add(offer.id);
            used.push(offer.templateId);
            seen.add(offer.templateId);
            expect(offer.expiresTurn).toBe(game.turn + 1);
            expect(offer.options.length).toBeGreaterThanOrEqual(2);
            expect(offer.options.length).toBeLessThanOrEqual(3);
            offer.options.forEach(option => {
              option.effects.forEach(e => expect(effectProblem(game, e)).toBeNull());
              expect(option.cost.ap).toBe(1);
              expect((option.cost.ip ?? 0) + (option.cost.eo ?? 0) + (option.cost.legitimacy ?? 0) > 0
                || option.effects.some(hurts)).toBe(true);
              expect(option.detail.length).toBeGreaterThan(5);
              expect(option.detail).not.toMatch(/undefined|NaN/);
            });
            const { id } = offer;
            expect(offer.options.some(option =>
              previewCommand({ ...session, game: { ...game, nuclearPrompt: null, activeCrisis: null } },
                { type: 'take_opportunity', opportunityId: id, optionId: option.id }).ok), offer.templateId).toBe(true);
          });
        },
      });
      expect(new Set(used).size).toBe(used.length);
    }
    expect(withOffer / turns).toBeGreaterThan(0.75);
    expect(seen.size).toBeGreaterThanOrEqual(OFFER_TEMPLATES.length - 3);
  }, 240_000);

  it('every option of every template changes the match, inside the limits, and is the same each time', () => {
    const tried = new Set<string>();
    for (let seed = 1; seed <= 24; seed++) {
      playMatch(MAJOR_POWERS[seed % 4], seed, seed % 2 ? 'claimer' : 'competent', {
        onTurn: session => {
          optionsOf(session).forEach(command => {
            if (command.type !== 'take_opportunity' || !previewCommand(session, command).ok) return;
            const offer = session.game.opportunities!.find(o => o.id === command.opportunityId)!;
            tried.add(offer.templateId);
            const a = runCommand(session, command);
            expect(a).toEqual(runCommand(session, command));
            const { game } = a.session;
            expect(a.events[0]).toMatchObject({ kind: 'opportunity', data: { status: 'taken' } });
            expect(a.events[0].text).not.toMatch(/undefined|NaN|\.\./);
            expect(openOpportunities(game).some(o => o.id === offer.id)).toBe(false);
            Object.values(game.factions).forEach(({ resources: r }) => {
              expect(r.economicOutput).toBeLessThanOrEqual(RULES.economyCap);
              expect(r.influencePoints).toBeLessThanOrEqual(RULES.influenceCap);
              expect(Math.max(r.legitimacy, r.militaryReadiness)).toBeLessThanOrEqual(100);
              expect(Math.min(...Object.values(r))).toBeGreaterThanOrEqual(0);
            });
            game.relations.forEach(r => {
              expect(r.tensionValue).toBeGreaterThanOrEqual(0);
              expect(r.tensionValue).toBeLessThanOrEqual(100);
            });
            Object.values(game.zones).forEach(z => {
              if (z.controller) expect(z.militaryPresence[z.controller] ?? 0).toBeLessThanOrEqual(30);
              expect(Math.max(z.resources.shipping, z.resources.minerals)).toBeLessThanOrEqual(20);
            });
          });
        },
      });
    }
    expect(tried.size).toBeGreaterThanOrEqual(OFFER_TEMPLATES.length - 4);
  }, 240_000);

  it('last two turns and then lapse with a quiet event', () => {
    let waited = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const at4 = playMatch('usa', seed, 'passive', { untilTurn: 4 });
      const [offer] = openOpportunities(at4.session.game);
      if (!offer) continue;
      const { events } = playMatch('usa', seed, 'passive', { from: at4.session, untilTurn: 6 });
      const end = events.find(e => e.kind === 'opportunity' && e.data.opportunityId === offer.id);
      expect(end).toMatchObject({ importance: 1, data: { status: 'expired' } });
      // Some are overtaken by events, for example when the zone changes hands.
      if (end!.turn === 5) waited++;
    }
    expect(waited).toBeGreaterThanOrEqual(4);
  }, 60_000);

  it('lapse at once, with the reason in the log, when what they were about is gone (ISS-183)', () => {
    let lapsed = 0;
    for (let seed = 1; seed <= 40 && lapsed < 3; seed++) {
      const { session } = playMatch('usa', seed, 'passive', { untilTurn: 4 });
      const offer = openOpportunities(session.game).find(o => o.zoneId && session.game.zones[o.zoneId].controller !== 'indigenous');
      if (!offer) continue;
      const moved = structuredClone(session);
      moved.game.zones[offer.zoneId!].controller = 'indigenous';
      Object.assign(moved.game.factions.usa.resources, { economicOutput: 300, influencePoints: 200, legitimacy: 90 });
      const zoneId = Object.keys(moved.game.zones).find(id =>
        previewCommand(moved, { type: 'zone_action', actionId: 'patrol', zoneId: id }).ok);
      if (!zoneId) continue;
      const { session: after, events } = runCommand(moved, { type: 'zone_action', actionId: 'patrol', zoneId });
      expect(openOpportunities(after.game).some(o => o.id === offer.id)).toBe(false);
      const gone = events.find(e => e.kind === 'opportunity' && e.data.opportunityId === offer.id)!;
      expect(gone.title).toBe(`Offer lapsed: ${offer.title}`);
      expect(gone.text).toMatch(/has changed hands/);
      lapsed++;
    }
    expect(lapsed).toBe(3);
  }, 60_000);

  it('are refused once gone or when the zone has changed hands', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const { session } = playMatch('russia', seed, 'passive', { untilTurn: 4 });
      const offer = openOpportunities(session.game).find(o => o.zoneId);
      if (!offer) continue;
      const command = { type: 'take_opportunity', opportunityId: offer.id, optionId: offer.options[0].id } as const;
      const lost = structuredClone(session);
      lost.game.zones[offer.zoneId!].controller = lost.game.zones[offer.zoneId!].controller === 'eu' ? 'china' : 'eu';
      expect(runCommand(lost, command)).toMatchObject({ ok: false, reason: expect.stringMatching(/changed hands/) });
      expect(runCommand(session, { ...command, opportunityId: 'nope' }).ok).toBe(false);
      return;
    }
    throw new Error('No offer with a zone in 60 seeds');
  });
});
