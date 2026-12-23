import type { FactionId } from '../types/game';
import type { LeaderId } from '../components/PixelArt';
import { FACTIONS } from '../data/factions';
import { flashpointLeader, flashpointTurnsLeft, openFlashpoints } from '../game/flashpoints';
import { grandProjectViews } from '../game/grandProjects';
import { rivalView } from '../game/rivalMind';
import { RULES, apOf } from '../game/rules';
import type { GameSession } from '../game/session';
import { claimableZones, threatsTo } from '../game/threats';
import { MAJOR_POWERS, goalProgress, standings } from '../game/victory';
import { nuclearStatus, waitingFor } from './hud';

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

/** Hawks phrase advice as strength, everyone else as caution. The facts are the same. */
type Temper = 'hawk' | 'calm';

export const ADVISORS: Record<FactionId, { leader: LeaderId; title: string; temper: Temper }> = {
  usa: { leader: 'starmer', title: 'UK Special Advisor', temper: 'calm' },
  russia: { leader: 'lukashenko', title: 'Belarus Strategic Counsel', temper: 'hawk' },
  china: { leader: 'kim', title: 'DPRK Military Liaison', temper: 'hawk' },
  eu: { leader: 'macron', title: 'French Strategic Advisor', temper: 'calm' },
  canada: { leader: 'carney', title: 'Arctic Council Representative', temper: 'calm' },
  norway: { leader: 'store', title: 'Nordic Coordinator', temper: 'calm' },
  denmark: { leader: 'frederiksen', title: 'Greenland Specialist', temper: 'calm' },
  nato: { leader: 'nato_chief', title: 'Alliance Commander', temper: 'calm' },
  indigenous: { leader: 'indigenous_elder', title: 'Elder Council', temper: 'calm' },
};

const LOW_ECONOMY = 25;
const LOW_LEGITIMACY = 40;
const LEAD_THAT_WORRIES = 30;
const GOAL_IN_REACH = 50;
const LATE_TURN = 16;

export const adviceFor = (session: GameSession, selectedZone: string | null): Advice[] => {
  const { game, tech } = session;
  const me = game.playerFaction;
  const hawk = ADVISORS[me].temper === 'hawk';
  const { resources } = game.factions[me];
  const tips: Advice[] = [];
  const say = (id: string, tone: AdviceTone, priority: number, message: string, next: string, zoneId?: string): void => {
    tips.push({ id, tone, priority, message, next, zoneId });
  };
  const nameOf = (id: FactionId): string => FACTIONS[id].shortName;

  const relations = game.relations
    .filter(r => r.factions.includes(me))
    .map(r => ({ other: r.factions[0] === me ? r.factions[1] : r.factions[0], level: r.tensionLevel }));
  const inCrisis = relations.filter(r => r.level === 'crisis' || r.level === 'conflict');
  const confronted = relations.filter(r => r.level === 'confrontation');

  const nuclear = nuclearStatus(game);
  if (nuclear.step >= 3) {
    say('nuclear', 'urgent', 99,
      hawk ? `We are at ${nuclear.label}. They must know we do not bluff, but nobody wins this one.`
        : `We are at ${nuclear.label}. One mistake ends everything.`,
      'Lower tension: propose a treaty or negotiate access.');
  }
  if (inCrisis.length > 0) {
    const name = nameOf(inCrisis[0].other);
    say('crisis', 'urgent', 92,
      hawk ? `${name} has pushed us to the brink. Make them blink.` : `We are in crisis with ${name}. Incidents can start on their own now.`,
      hawk ? 'Move units next to their zones, then talk.' : 'Negotiate access in one of their zones.');
  }
  if (resources.legitimacy < LOW_LEGITIMACY) {
    say('legitimacy', 'warning', resources.legitimacy < 20 ? 97 : 84,
      `Legitimacy is down to ${Math.round(resources.legitimacy)}%. At zero our government falls.`,
      'Hold off on force and sanctions, and sign treaties.');
  }
  if (resources.economicOutput < LOW_ECONOMY) {
    say('economy', 'warning', 88, 'The treasury is nearly empty. We cannot build or survey.',
      'Extract resources in one of our zones, or sign a trade deal in Economy.');
  }
  if (confronted.length >= 2) {
    say('fronts', 'warning', 80,
      `We face ${confronted.map(r => nameOf(r.other)).join(' and ')} at once. Pick one rival.`,
      'Calm the other side with a treaty.');
  }

  const threats = threatsTo(game, me);
  for (const threat of threats.slice(0, 2)) {
    const danger = threat.level === 'danger';
    say(`threat_${threat.zoneId}`, danger ? 'urgent' : 'warning', danger ? 98 : 76,
      threat.reason,
      danger
        ? `Fortify ${game.zones[threat.zoneId].name} or move units there before you end the turn.`
        : `Keep an eye on ${game.zones[threat.zoneId].name}. Units or a fortress there change their mind.`,
      threat.zoneId);
  }

  const table = standings(game);
  const leader = table[0];
  const mine = table.find(s => s.faction === me);
  if (mine && leader.faction !== me && leader.points > mine.points + LEAD_THAT_WORRIES) {
    say('behind', 'warning', 78, `${nameOf(leader.faction)} leads us by ${Math.round(leader.points - mine.points)} points.`,
      hawk ? 'Take a zone from them.' : 'Pressure or sanction them, and claim what is still free.');
  }

  for (const goal of goalProgress(session)) {
    if (goal.type === 'points' || !goal.reachable || waitingFor(goal) || goal.progress < GOAL_IN_REACH) continue;
    say(`goal_${goal.type}`, 'chance', 60 + goal.progress / 4, `${goal.name} is within reach: ${goal.detail}.`, goal.howToWin);
  }

  for (const contest of openFlashpoints(game)) {
    const left = flashpointTurnsLeft(game, contest);
    const zoneName = game.zones[contest.zoneId].name;
    const ahead = flashpointLeader(contest);
    say(`contest_${contest.id}`, left === 1 ? 'warning' : 'chance', left === 1 ? 87 : 72,
      `${zoneName} is contested, ${left === 1 ? 'and this turn settles it' : `with ${left} turns to go`}. ${
        ahead === me ? 'We lead.' : ahead ? `${nameOf(ahead)} leads.` : 'Nobody leads.'}`,
      'Hold the zone, keep units there, and patrol or fortify every turn.', contest.zoneId);
  }
  const race = grandProjectViews(game).filter(v => !v.state.owner && v.check.ok).sort((a, b) => b.yours - a.yours)[0];
  if (race) {
    const { info, yours, rival } = race;
    say('project', 'plan', yours > 0 ? 75 : 66,
      `${info.name}: we have paid ${yours} of ${info.stages} stages${rival ? `, ${nameOf(rival.faction)} ${rival.paid}` : ''}.`,
      'Pay a stage a turn under Actions. Only the first to finish keeps it.');
  }
  for (const rival of MAJOR_POWERS.filter(f => f !== me)) {
    const { intent } = rivalView(game, rival);
    if (intent?.detail !== 'exact' || (intent.target !== me && game.zones[intent.zoneId ?? '']?.controller !== me)) continue;
    say(`intent_${rival}`, 'warning', 79, intent.text, 'We know it in time. Answer before you end the turn.', intent.zoneId);
  }

  const claimable = claimableZones(game, me);
  const price = RULES.zoneActionCosts.claim;
  if (claimable.length > 0 && apOf(game, me) >= price.ap && resources.influencePoints >= price.ip) {
    const [first, ...others] = claimable.map(id => game.zones[id].name);
    // The opening move: nothing on the first turn is worth more than a zone nobody owns.
    const opening = game.turn === 1;
    say('expand', opening ? 'chance' : 'plan', opening ? 100 : 74,
      others.length === 0 ? `${first} belongs to no one, and we can reach it.`
        : `${first} and ${others.length} more ${others.length === 1 ? 'zone' : 'zones'} belong to no one, and we can reach them.`,
      `${opening ? 'Start there: choose it' : 'Choose it'} on the map and claim it for ${price.ip} influence.`,
      claimable[0]);
  }
  if (!tech.currentResearch && game.turn <= RULES.maxTurns - 4) {
    say('research', 'plan', 71, 'Our laboratories are idle. Technology pays off for the rest of the match.', 'Start a project in Technology.');
  }
  if (!game.militaryUnits.some(u => u.owner === me && u.status !== 'destroyed')) {
    say('unarmed', 'warning', 82, 'We have no forces at all. Any rival can walk in.', 'Build a unit in the Military tab.');
  }

  const zone = selectedZone ? game.zones[selectedZone] : null;
  if (selectedZone && zone && claimable.includes(selectedZone)) {
    say('zone_free', 'chance', 77, `${zone.name} is free to take.`, 'Claim it from its order bar.');
  } else if (zone?.controller && zone.controller !== me) {
    const level = relations.find(r => r.other === zone.controller)?.level;
    const friendly = level === 'cooperation' || level === 'competition';
    say('zone_foreign', 'chance', 62, `${zone.name} belongs to ${nameOf(zone.controller)}.`,
      friendly ? 'A joint venture there pays both sides.' : 'Pressure or a patrol there will be felt.');
  }

  const left = RULES.maxTurns - game.turn;
  if (game.turn >= LATE_TURN) {
    say('late', 'plan', 73, left === 0 ? 'This is the last turn.' : `Only ${left} ${left === 1 ? 'turn' : 'turns'} remain after this one.`,
      'Zones and chokepoints are worth the most points.');
  }
  if (apOf(game, me) === 0) {
    say('spent', 'plan', 90, 'We have done what we can for now.', 'End the turn.');
  }
  if (tips.length === 0) {
    say('calm', 'plan', 0, 'All quiet. A good time to build for later.', 'Fortify a border zone or invest abroad.');
  }
  return tips.sort((a, b) => b.priority - a.priority);
};
