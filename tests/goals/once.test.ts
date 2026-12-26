import { describe, expect, it, vi } from 'vitest';
import { alertsFor } from '../../src/features/goals/alerts';
import { sayOnce } from '../../src/features/goals/once';
import { leadsTo, remarkOf, shortPrice, stripOf, verbOf, voteFirst } from '../../src/features/goals/stepWords';
import { trayGoals } from '../../src/game/goals';
import type { TrayGoal } from '../../src/game/goals';
import { nextStepOf } from '../../src/game/nextStep';
import type { NextStep, StepOrder } from '../../src/game/nextStep';
import { createSession } from '../../src/game/session';
import type { GameSession } from '../../src/game/session';
import { MAJOR_POWERS } from '../../src/game/victory';
import { playMatch } from '../engine/bots';

// Whole matches are played here, which is slow on a busy machine.
vi.setConfig({ testTimeout: 400_000 });

const step = (order: StepOrder | null, state: NextStep['state'] = 'order', ideas?: StepOrder[]): NextStep => ({
  goal: 'hegemonic', declared: true, name: 'Arctic Hegemony', title: 'Hold 6 zones', have: 5, need: 6, state, order, zones: [], ideas,
});
const answer = (zoneId: string): StepOrder => ({ label: `Answer in ${zoneId}`, gain: 'keeps 1 zone', ok: true, zoneId, command: { type: 'answer_campaign', zoneId } });
const take = (opportunityId: string): StepOrder => ({
  label: 'Sign it', gain: '+1 treaty', ok: true, panel: 'actions', command: { type: 'take_opportunity', opportunityId, optionId: 'sign' },
});
const goal = (task: TrayGoal['task'], status: TrayGoal['status'] = 'open'): TrayGoal =>
  ({ id: JSON.stringify(task), span: 'turn', title: 'A goal', text: '', have: 0, need: 1, task, status, fromTurn: 8 }) as TrayGoal;

/** A match on turn 9 with a campaign that votes tonight in one of the player's zones. */
const voteNight = (faction: (typeof MAJOR_POWERS)[number]): { session: GameSession; zoneId: string } => {
  const session = createSession(faction, 5);
  // China and the EU begin without a zone of their own.
  const zone = Object.values(session.game.zones).find(z => z.controller === faction) ?? session.game.zones.lomonosov_ridge ?? Object.values(session.game.zones)[0];
  zone.controller = faction;
  const zoneId = zone.id;
  Object.assign(session.game, {
    turn: 9, activeCrisis: null, opportunities: [], flashpoints: [], trayGoals: undefined, spareGoals: undefined,
    campaigns: [{ zoneId, by: faction === 'china' ? 'russia' : 'china', against: faction, support: 80, startedTurn: 6, lastTurn: 8 }],
  });
  return { session, zoneId };
};

describe('an order that several places want', () => {
  it.each(MAJOR_POWERS)('is named once on the turn of a vote, as %s', faction => {
    const { session, zoneId } = voteNight(faction);
    const { name } = session.game.zones[zoneId];
    const goals = trayGoals(session);
    const line = nextStepOf(session);
    const alerts = alertsFor(session, goals[0], goals[1], line?.order);
    expect(alerts[0]).toMatchObject({ kind: 'vote', zoneId, last: true });
    // Whatever the line and the goals make of the evening, both are asked to repeat it here.
    const asked = [...goals.filter(g => g.task.kind !== 'answer'), goal({ kind: 'answer', zoneId, by: 'china' })];
    const said = sayOnce(asked, step(answer(zoneId)), alerts);
    expect(said.lineWaits).toBe(true);
    expect(said.goals.some(g => g.task.kind === 'answer')).toBe(false);
    expect(said.byAlert?.task).toMatchObject({ kind: 'answer', zoneId });
    const real = sayOnce(goals, line, alerts);
    const words = [alerts[0].title, ...(real.lineWaits ? [] : [line?.order?.label ?? '']), ...real.goals.map(g => g.title)];
    expect(words.filter(text => text.includes(name) && !/Win|Claim/.test(text))).toEqual([name]);
    expect(voteFirst(9)).not.toContain(name);
  });

  it('is said by the line when no alert has it, and by the goal when neither has', () => {
    const own = goal({ kind: 'answer', zoneId: 'svalbard', by: 'china' });
    expect(sayOnce([own], step(answer('svalbard')), [])).toMatchObject({ lineWaits: false, byLine: own, goals: [] });
    expect(sayOnce([own], step(answer('kara_sea')), []).goals).toEqual([own]);
    expect(sayOnce([own], null, []).goals).toEqual([own]);
  });

  it('never hides a goal that is done, or a vote that is folded away behind another alert', () => {
    const done = goal({ kind: 'answer', zoneId: 'svalbard', by: 'china' }, 'done');
    const vote = { id: 'v', kind: 'vote' as const, urgency: 90, last: true, title: 'Svalbard', text: '', zoneId: 'svalbard' };
    const crisis = { id: 'c', kind: 'crisis' as const, urgency: 97, last: true, title: 'A crisis', text: '' };
    expect(sayOnce([done], null, [vote]).goals).toEqual([done]);
    expect(sayOnce([], step(answer('svalbard')), [crisis, vote]).lineWaits).toBe(false);
  });

  it('names an offer by its id: the line has it, so neither the alert nor the goal does', () => {
    const { session } = voteNight('eu');
    const { game } = session;
    const offer = (id: string) => ({ id, templateId: 't', title: 'Greenland offers you a treaty', text: '', expiresTurn: 9, options: [] });
    Object.assign(game, { campaigns: [], opportunities: [offer('o1'), offer('o2')] });
    const ids = (line?: StepOrder) => alertsFor(session, undefined, undefined, line).flatMap(a => [a, ...(a.others ?? [])]).filter(a => a.kind === 'offer').map(a => a.offerId);
    expect(ids()).toEqual(['o1', 'o2']);
    expect(ids(take('o1'))).toEqual(['o2']);
    const said = sayOnce([goal({ kind: 'offer', offerId: 'o1' }), goal({ kind: 'offer', offerId: 'o2' })], step(take('o1')), []);
    expect(said.goals.map(g => g.task)).toEqual([{ kind: 'offer', offerId: 'o2' }]);
  });

  it('leaves a rival at the goal to the line', () => {
    const { session } = voteNight('russia');
    Object.assign(session.game, { campaigns: [], opportunities: [{ id: 'c1', kind: 'counter', templateId: 't', title: 'A rival', text: '', expiresTurn: 9, options: [] }] });
    expect(alertsFor(session).filter(a => a.kind === 'offer')).toEqual([]);
  });

  it('is never named twice in a real match', () => {
    for (const faction of ['russia', 'eu'] as const) playMatch(faction, 3, 'competent', {
      onTurn: session => {
        const goals = trayGoals(session);
        const line = nextStepOf(session);
        const alerts = alertsFor(session, goals[0], goals[1], line?.order);
        const said = sayOnce(goals, line, alerts);
        const answers = [
          ...(alerts[0]?.kind === 'vote' ? [alerts[0].zoneId] : []),
          ...(!said.lineWaits && line?.order?.command?.type === 'answer_campaign' ? [line.order.command.zoneId] : []),
          ...said.goals.flatMap(g => (g.task.kind === 'answer' && g.status === 'open' ? [g.task.zoneId] : [])),
        ];
        expect(new Set(answers).size, `turn ${session.game.turn}`).toBe(answers.length);
      },
    });
  });
});

describe('the words of the line', () => {
  it('lead an offer to its card, wherever on the map it is about', () => {
    const offer = { ...take('o1'), zoneId: 'svalbard' };
    expect(verbOf(offer)).toBe('Open');
    expect(leadsTo(offer)).toBe('actions');
    expect(leadsTo({ label: '', gain: '', ok: false, zoneId: 'svalbard' })).toBe('zone');
    expect(leadsTo({ label: '', gain: '', ok: true, panel: 'tech' })).toBe('tech');
    expect(shortPrice('1 AP, 7 legitimacy')).toBe('1 AP, 7 legit.');
  });

  it.each(['answer', 'given', 'safe'] as const)('have at least three remarks for "%s", short enough for the column', state => {
    const lines = new Set(Array.from({ length: 20 }, (_, turn) => remarkOf(step(state === 'answer' ? take('o1') : null, state), turn)));
    expect(lines.size).toBeGreaterThanOrEqual(3);
    lines.forEach(line => expect(line.length, line).toBeLessThan(62));
  });

  it('say on a closed strip how it stands and how much there is to look at', () => {
    expect(stripOf(step(null, 'given', [take('a'), take('b')]))).toEqual({ icon: 'check', text: 'Order given. 2 ideas' });
    expect(stripOf(step(null, 'given', [take('a')])).text).toBe('Order given. One idea');
    expect(stripOf(step(null, 'safe'))).toEqual({ icon: 'shield', text: 'Held for today' });
    [0, 1, 2].forEach(turn => expect(voteFirst(turn).length).toBeLessThan(62));
  });
});
