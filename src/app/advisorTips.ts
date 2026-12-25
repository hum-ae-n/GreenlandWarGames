import type { FactionId } from '../types/game';
import type { LeaderId } from '../components/PixelArt';
import { FACTIONS } from '../data/factions';
import { ADVISOR_WORDS } from '../features/leaders/advisorWords';
import type { AdviceKind, AdvisorWords, LateAdvice } from '../features/leaders/advisorWords';
import { ambitionChoices } from '../game/ambitions';
import { finishLinesOf } from '../game/finishLine';
import type { FinishLine } from '../game/finishLine';
import { flashpointLeader, flashpointTurnsLeft, openFlashpoints } from '../game/flashpoints';
import { grandProjectViews } from '../game/grandProjects';
import { rivalView } from '../game/rivalMind';
import { joinList } from '../game/commands/effects';
import { RULES, apOf } from '../game/rules';
import type { GameSession } from '../game/session';
import { waitsForFriend } from '../game/technology';
import { claimableZones, threatsTo } from '../game/threats';
import { treatiesOf } from '../game/treaties';
import { MAJOR_POWERS, goalProgress, standings } from '../game/victory';
import { several } from '../features/ending/words';
import { nuclearStatus, waitingFor } from './hud';
import { lateWords } from './leaderLines';

export type AdviceTone = 'urgent' | 'warning' | 'chance' | 'plan';

export interface Advice {
  id: string;
  tone: AdviceTone;
  /** Higher is said first. */
  priority: number;
  message: string;
  /** What to do about it, naming the place in the interface. */
  next: string;
  /** The zone it is about, so the advisor can point at it. */
  zoneId?: string;
}

/** Hawks answer with strength, everyone else with caution. The facts are the same. */
type Temper = 'hawk' | 'calm';

export const ADVISORS: Record<FactionId, { leader: LeaderId; title: string; temper: Temper }> = {
  usa: { leader: 'burnham', title: 'UK Special Advisor', temper: 'calm' },
  russia: { leader: 'lukashenko', title: 'Belarus Strategic Counsel', temper: 'hawk' },
  china: { leader: 'kim', title: 'DPRK Military Liaison', temper: 'hawk' },
  eu: { leader: 'stubb', title: 'Finnish Strategic Advisor', temper: 'calm' },
  canada: { leader: 'carney', title: 'Arctic Council Representative', temper: 'calm' },
  norway: { leader: 'store', title: 'Nordic Coordinator', temper: 'calm' },
  denmark: { leader: 'nielsen', title: 'Knows Where Everything Is', temper: 'calm' },
  nato: { leader: 'nato_chief', title: 'Alliance Commander', temper: 'calm' },
  indigenous: { leader: 'indigenous_elder', title: 'Thirty Years of Minutes', temper: 'calm' },
};

/** For a power without an advisor in full voice, and until the words for later turns have been fetched: the bare facts. */
const PLAIN: Record<AdviceKind, string> = {
  nuclear: 'We are at {x}. One mistake ends everything.',
  crisis: 'We are in crisis with {x}. Incidents can start on their own now.',
  legitimacy: 'Legitimacy is down to {n}%. At zero our government falls.',
  economy: 'The treasury is nearly empty. We cannot build or survey.',
  fronts: 'We face {x} at once. Pick one rival.',
  danger: '{x}', watch: '{x}', goal: '{x}', contest: '{x}', project: '{x}', intent: '{x}', expand: '{x}', late: '{x}',
  countdown: '{x}', closer: '{x}', last_call: '{x}', finish: '{x}', treaty: '{x}',
  ambition: 'We have not declared an ambition. Declaring one pays in three steps.',
  delivery: 'The ships we bought are waiting, because we cooperate with nobody.',
  behind: '{x} leads us by {n} points.',
  research: 'Our laboratories are idle. Technology pays off for the rest of the match.',
  unarmed: 'We have no forces at all. Any rival can walk in.',
  zone_free: '{x} is free to take.',
  zone_foreign: '{x} belongs to {y}.',
  spent: 'We have done what we can for now.',
  calm: 'All quiet. A good time to build for later.',
};

const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

interface Facts { x?: string; y?: string; n?: number }

/** The wording follows the turn: it never changes within one, and always changes with the next. */
export const inVoice = (leader: LeaderId, kind: AdviceKind, turn: number, { x = '', y = '', n = 0 }: Facts = {}): string => {
  const words: Partial<AdvisorWords & LateAdvice> = { ...ADVISOR_WORDS[leader], ...lateWords.get()?.LATE_ADVICE[leader] };
  const lines = words[kind] ?? [PLAIN[kind]];
  // Each kind starts somewhere else, so that two tips of one turn do not move in step.
  const line = lines[(turn + kind.length) % lines.length];
  return line.replace('{x}', line.startsWith('{x}') ? capital(x) : x).replace('{y}', y).replace('{n}', String(n));
};

const LOW_ECONOMY = 25;
const LOW_LEGITIMACY = 40;
const LEAD_THAT_WORRIES = 30;
const GOAL_IN_REACH = 50;
const LATE_TURN = 16;

const lowerFirst = (text: string): string => text.charAt(0).toLowerCase() + text.slice(1);

const holdText = ({ help: [guard] }: FinishLine): string =>
  (guard ? `Hold what counts: ${lowerFirst(guard.label)}.` : 'Hold what counts until the turn ends.');

/** An order that helps against somebody else's clock, with its price. When none can be given, what is in the way. */
const stopText = ({ help, turnsLeft }: FinishLine): string => {
  const order = help.find(h => h.ok && !h.takes) ?? help.find(h => h.ok);
  if (order) return `Stop it: ${lowerFirst(order.label)}${order.price ? ` (${order.price})` : ''}.${
    order.takes ? ` It takes ${order.takes.n} ${order.takes.of}, so begin now.` : ''}`;
  const [first] = help;
  if (!first) return 'Objectives shows what it needs. Take that away.';
  return `${turnsLeft === 1 ? 'No order of ours stops it now' : 'Not this turn'}. ${first.label}: ${first.reason ?? `costs ${first.price}`}`;
};

export const adviceFor = (session: GameSession, selectedZone: string | null): Advice[] => {
  const { game, tech } = session;
  const me = game.playerFaction;
  const { leader: advisor, temper } = ADVISORS[me];
  const hawk = temper === 'hawk';
  const voice = (kind: AdviceKind, facts?: Facts): string => inVoice(advisor, kind, game.turn, facts);
  const { resources } = game.factions[me];
  const tips: Advice[] = [];
  const say = (id: string, tone: AdviceTone, priority: number, message: string, next: string, zoneId?: string): void => {
    tips.push({ id, tone, priority, message, next, zoneId });
  };
  const nameOf = (id: FactionId): string => FACTIONS[id].shortName;
  /** The name inside a sentence. */
  const named = (id: FactionId): string => (id === 'usa' || id === 'eu' ? `the ${nameOf(id)}` : nameOf(id));

  const relations = game.relations
    .filter(r => r.factions.includes(me))
    .map(r => ({ other: r.factions[0] === me ? r.factions[1] : r.factions[0], level: r.tensionLevel }));
  const inCrisis = relations.filter(r => r.level === 'crisis' || r.level === 'conflict');
  const confronted = relations.filter(r => r.level === 'confrontation');

  const nuclear = nuclearStatus(game);
  if (nuclear.step >= 3) {
    say('nuclear', 'urgent', 99,
      voice('nuclear', { x: nuclear.label }),
      'Lower tension: propose a treaty or negotiate access.');
  }
  if (inCrisis.length > 0) {
    say('crisis', 'urgent', 92, voice('crisis', { x: named(inCrisis[0].other) }),
      hawk ? 'Move units next to their zones, then talk.' : 'Negotiate access in one of their zones.');
  }
  if (resources.legitimacy < LOW_LEGITIMACY) {
    say('legitimacy', 'warning', resources.legitimacy < 20 ? 97 : 84,
      voice('legitimacy', { n: Math.round(resources.legitimacy) }),
      'Hold off on force and sanctions, and sign treaties.');
  }
  if (resources.economicOutput < LOW_ECONOMY) {
    say('economy', 'warning', 88, voice('economy'),
      'Extract resources in one of our zones, or sign a trade deal in Economy.');
  }
  if (confronted.length >= 2) {
    say('fronts', 'warning', 80,
      voice('fronts', { x: joinList(confronted.map(r => named(r.other))) }),
      'Pick one rival, and calm the other side with a treaty.');
  }

  const threats = threatsTo(game, me);
  for (const threat of threats.slice(0, 2)) {
    const danger = threat.level === 'danger';
    say(`threat_${threat.zoneId}`, danger ? 'urgent' : 'warning', danger ? 98 : 76,
      voice(danger ? 'danger' : 'watch', { x: threat.reason }),
      danger
        ? `Fortify ${game.zones[threat.zoneId].name} or move units there before you end the turn.`
        : `Keep an eye on ${game.zones[threat.zoneId].name}. Units or a fortress there change their mind.`,
      threat.zoneId);
  }

  const table = standings(game);
  const leader = table[0];
  const mine = table.find(s => s.faction === me);
  if (mine && leader.faction !== me && leader.points > mine.points + LEAD_THAT_WORRIES) {
    say('behind', 'warning', 78, voice('behind', { x: named(leader.faction), n: Math.round(leader.points - mine.points) }),
      hawk ? 'Take a zone from them.' : 'Pressure or sanction them, and claim what is still free.');
  }

  // Somebody is about to win early: nothing else is worth a word before that.
  const [clock] = finishLinesOf(session).filter(line => line.running);
  if (clock) {
    const kind = clock.mine ? 'finish' : clock.turnsLeft === 1 ? 'last_call' : clock.turnsLeft === 2 ? 'closer' : 'countdown';
    say('countdown', clock.mine ? 'chance' : 'urgent', clock.mine ? 91 : 99.5, voice(kind, { x: `${clock.title}.` }),
      clock.mine ? holdText(clock) : stopText(clock), clock.help.find(h => h.ok)?.zoneId);
  }

  const [ending] = treatiesOf(game, me).filter(t => t.turnsLeft !== null && t.turnsLeft <= 2 && !t.notice && game.turn + t.turnsLeft <= RULES.maxTurns);
  if (ending) {
    const when = ending.turnsLeft === 1 ? 'ends with this turn' : 'ends next turn';
    say('treaty', 'warning', ending.turnsLeft === 1 ? 86 : 75.5, voice('treaty', { x: `The ${ending.name} with ${named(ending.partner)} ${when}.` }),
      'Renew it under Economy, Contracts.');
  }

  if (ambitionChoices(session).length > 0) say('ambition', 'chance', 74.5, voice('ambition'), 'Choose one under Objectives. It costs no action.');
  if (waitsForFriend(game, tech)) say('delivery', 'warning', 81, voice('delivery'), 'Get one power back to cooperation, with a treaty or talks.');

  for (const goal of goalProgress(session)) {
    // The clock has said it already.
    if (clock?.mine && clock.type === goal.type) continue;
    if (goal.type === 'points' || !goal.reachable || waitingFor(goal) || goal.progress < GOAL_IN_REACH) continue;
    say(`goal_${goal.type}`, 'chance', 60 + goal.progress / 4, voice('goal', { x: `${goal.name} is within reach: ${goal.detail}.` }), goal.howToWin);
  }

  for (const contest of openFlashpoints(game)) {
    const left = flashpointTurnsLeft(game, contest);
    const zoneName = game.zones[contest.zoneId].name;
    const ahead = flashpointLeader(contest);
    say(`contest_${contest.id}`, left === 1 ? 'warning' : 'chance', left === 1 ? 87 : 72,
      voice('contest', {
        x: `${zoneName} is contested, ${left === 1 ? 'and this turn settles it' : `with ${left} turns to go`}. ${
          ahead === me ? 'We lead.' : ahead ? `${nameOf(ahead)} leads.` : 'Nobody leads.'}`,
      }),
      'Hold the zone, keep units there, and patrol or fortify every turn.', contest.zoneId);
  }
  const race = grandProjectViews(game).filter(v => !v.state.owner && v.check.ok).sort((a, b) => b.yours - a.yours)[0];
  if (race) {
    const { info, yours, rival } = race;
    say('project', 'plan', yours > 0 ? 75 : 66,
      voice('project', { x: `${info.name}: we have paid ${yours} of ${info.stages} stages${rival ? `, ${nameOf(rival.faction)} ${rival.paid}` : ''}.` }),
      'Pay a stage a turn under Actions. Only the first to finish keeps it.');
  }
  for (const rival of MAJOR_POWERS.filter(f => f !== me)) {
    const { intent } = rivalView(game, rival);
    if (intent?.detail !== 'exact' || (intent.target !== me && game.zones[intent.zoneId ?? '']?.controller !== me)) continue;
    say(`intent_${rival}`, 'warning', 79, voice('intent', { x: intent.text }), 'We know it in time. Answer before you end the turn.', intent.zoneId);
  }

  const claimable = claimableZones(game, me);
  const price = RULES.zoneActionCosts.claim;
  if (claimable.length > 0 && apOf(game, me) >= price.ap && resources.influencePoints >= price.ip) {
    const [first, ...others] = claimable.map(id => game.zones[id].name);
    // The opening move: nothing on the first turn is worth more than a zone nobody owns.
    const opening = game.turn === 1;
    say('expand', opening ? 'chance' : 'plan', opening ? 100 : 74,
      voice('expand', {
        x: others.length === 0 ? `${first} belongs to no one and is in reach.`
          : `${first} and ${several(others.length, 'more free zone')} are in reach.`,
      }),
      `${opening ? 'Start there: choose it' : 'Choose it'} on the map and claim it for ${price.ip} influence.`,
      claimable[0]);
  }
  if (!tech.currentResearch && game.turn <= RULES.maxTurns - 4) {
    say('research', 'plan', 71, voice('research'), 'Start a project in Technology.');
  }
  if (!game.militaryUnits.some(u => u.owner === me && u.status !== 'destroyed')) {
    say('unarmed', 'warning', 82, voice('unarmed'), 'Build a unit in the Military tab.');
  }

  const zone = selectedZone ? game.zones[selectedZone] : null;
  if (selectedZone && zone && claimable.includes(selectedZone)) {
    say('zone_free', 'chance', 77, voice('zone_free', { x: zone.name }), 'Claim it from its order bar.');
  } else if (zone?.controller && zone.controller !== me) {
    const level = relations.find(r => r.other === zone.controller)?.level;
    const friendly = level === 'cooperation' || level === 'competition';
    say('zone_foreign', 'chance', 62, voice('zone_foreign', { x: zone.name, y: named(zone.controller) }),
      friendly ? 'A joint venture there pays both sides.' : 'Pressure or a patrol there will be felt.');
  }

  const left = RULES.maxTurns - game.turn;
  if (game.turn >= LATE_TURN) {
    say('late', 'plan', 73, voice('late', { x: left === 0 ? 'This is the last turn.' : `Only ${left} ${left === 1 ? 'turn remains' : 'turns remain'} after this one.` }),
      'Zones and chokepoints are worth the most points.');
  }
  if (apOf(game, me) === 0) {
    say('spent', 'plan', 90, voice('spent'), 'End the turn.');
  }
  if (tips.length === 0) {
    say('calm', 'plan', 0, voice('calm'), 'Fortify a border zone or invest abroad.');
  }
  return tips.sort((a, b) => b.priority - a.priority);
};
