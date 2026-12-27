// The End Turn pipeline. Crises, the nuclear ladder, world events, income and offers live in files of their own.
// Every function here changes the state it is given and announces what it did with emit().

import type { FactionId, GameState, Resources } from '../types/game';
import { stepActs } from './acts';
import { runRivals } from './ai';
import { stepAmbitions } from './ambitions';
import { stepCountermoves } from './countermoves';
import { stepCrisis } from './commands/crisis';
import { deltaParts, joinList, shortName } from './commands/effects';
import { stepNuclear } from './commands/nuclear';
import { ACHIEVEMENTS, generateEnvironmentalEvent, generateResourceDiscovery } from './drama';
import { emit } from './events';
import { announceCountdown, stepSessions } from './finishLine';
import { stepFlashpoints } from './flashpoints';
import { collectIncome, coolTensions } from './forecast';
import { updateGoals } from './goals';
import { stepGrandProjects } from './grandProjects';
import { eventsThisTurn, recordTurn, trackOf } from './history';
import { stepIce } from './ice';
import { stepOdds } from './odds';
import { closeOpportunities, offerOpportunities } from './opportunities';
import { stepModifiers } from './modifiers';
import { stepRivalDiplomacy } from './rivalDiplomacy';
import { chooseIntents, ensureMinds, rememberTurn, rememberVotes } from './rivalMind';
import { RULES, realmUpkeep, refreshActionPoints } from './rules';
import type { GameSession } from './session';
import { addResources, calculateVictoryPoints, meltIce } from './state';
import { stepSpace } from './space';
import { stepStories } from './stories';
import { stepCampaigns } from './support';
import { processResearch } from './technology';
import { dropLostPlans, measurePlans } from './threats';
import { stepTreaties } from './treaties';
import { MAJOR_POWERS, pointParts, settleMatch, updateStreaks } from './victory';
import { runWorldEvents } from './worldEvents';

export { applyCrisisChoice } from './commands/crisis';
export { resolveNuclear } from './commands/nuclear';
export { capResources } from './state';

const factionIds = (state: GameState): FactionId[] => Object.keys(state.factions) as FactionId[];

// --- Finds and weather ---

const rollDiscovery = (state: GameState): void => {
  const found = generateResourceDiscovery(state);
  const zone = found && state.zones[found.zoneId];
  if (!found || !zone) return;
  state.pendingDiscovery = found;
  (Object.keys(found.bonus) as (keyof typeof found.bonus)[]).forEach(key => {
    zone.resources[key] += found.bonus[key] ?? 0;
  });
  const bonus = found.economicBonus ?? 0;
  addResources(state, state.playerFaction, { economicOutput: bonus });
  const gains = Object.entries(found.bonus).map(([key, amount]) => `+${amount} ${key}`);
  emit(state, {
    kind: 'discovery',
    actor: state.playerFaction,
    importance: 2,
    zoneId: zone.id,
    title: `${found.name} in ${zone.name}`,
    text: `${zone.name} gains ${joinList(gains)}, and you receive ${bonus} economy.`,
    data: { name: found.name },
  });
};

const rollEnvironment = (state: GameState): void => {
  const event = generateEnvironmentalEvent(state);
  if (!event) return;
  state.pendingEnvironmentalEvent = event;
  const { globalIceMelt = 0, unitEffects = [], zoneEffects = [] } = event.effects;
  const effects: string[] = [];

  if (globalIceMelt) {
    meltIce(state, globalIceMelt);
    effects.push(`Ice falls ${globalIceMelt} points to ${Math.round(state.globalIceExtent)}%`);
  }
  unitEffects.forEach(({ factionId, damagePercent }) => {
    state.militaryUnits
      .filter(u => u.owner === factionId && u.status !== 'destroyed')
      .forEach(u => {
        u.strength = Math.max(10, Math.round(u.strength * (1 - damagePercent / 100)));
      });
    effects.push(`${shortName(state, factionId)} units lose ${damagePercent}% strength`);
  });
  const closed = zoneEffects.filter(z => z.blocked && state.zones[z.zoneId]);
  if (closed.length > 0) {
    // One extra, because the countdown at the end of this turn takes one off straight away.
    state.blockedZones = {
      ...state.blockedZones,
      ...Object.fromEntries(closed.map(z => [z.zoneId, z.turns + 1])),
    };
    const turns = closed[0].turns;
    effects.push(
      `${joinList(closed.map(z => state.zones[z.zoneId].name))} closed for ${turns} ${turns === 1 ? 'turn' : 'turns'}: no claims, moves or operations`
    );
  }
  emit(state, {
    kind: 'environment',
    actor: 'world',
    importance: 2,
    zoneId: closed[0]?.zoneId,
    title: event.name,
    text: `${event.description} ${effects.join('; ')}.`,
    data: { name: event.name, iceChange: -globalIceMelt },
  });
};

const countDownBlocks = (state: GameState): void => {
  state.blockedZones = Object.fromEntries(
    Object.entries(state.blockedZones ?? {})
      .map(([id, turns]) => [id, turns - 1] as const)
      .filter(([, turns]) => turns > 0)
  );
};

// --- Income and research ---

const ORDINALS = ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth'];

const runIncome = (session: GameSession): void => {
  const state = session.game;
  const { delta, wasted } = collectIncome(session);
  const player = state.factions[state.playerFaction].resources;
  const parts = deltaParts(delta);
  const upkeep = realmUpkeep(state, state.playerFaction);
  emit(state, {
    kind: 'income',
    actor: state.playerFaction,
    title: `Income: ${parts.length > 0 ? parts.join(', ') : 'no change'}`,
    text: `You now have ${Math.round(player.economicOutput)} economy and ${Math.round(player.influencePoints)} influence.${
      upkeep > 0 ? ` Zones beyond your ${ORDINALS[RULES.realm.freeZones]} cost ${upkeep} to run.` : ''}${
      wasted >= 1 ? ` ${Math.round(wasted)} economy was wasted because you can store only ${RULES.economyCap}.` : ''
    }`,
    data: { delta, ...(wasted >= 1 ? { wasted: Math.round(wasted) } : {}) },
  });
};

const runResearch = ({ game: state, tech }: GameSession): void => {
  const result = processResearch(state, tech);
  if (!result.completed || !result.tech) return;
  emit(state, {
    kind: 'research',
    actor: state.playerFaction,
    importance: 2,
    title: `Research complete: ${result.tech.name}`,
    text: `${result.tech.description}. ${tech.researched.length} ${tech.researched.length === 1 ? 'technology' : 'technologies'} finished so far.`,
    data: { techId: result.tech.id, status: 'completed' },
  });
};

// --- Achievements ---

const LEVELS = ['cooperation', 'competition', 'confrontation', 'crisis', 'conflict'];

const checkAchievements = (state: GameState): void => {
  const player = state.playerFaction;
  const track = trackOf(state);

  for (const evt of eventsThisTurn(state)) {
    if (evt.kind === 'battle') {
      const { attacker, defender, success } = evt.data;
      if ((attacker === player && success) || (defender === player && !success)) track.battlesWon++;
    } else if (evt.kind === 'capture') {
      const { previousOwner, peaceful } = evt.data;
      if (!peaceful && evt.actor === player && previousOwner && previousOwner !== player && evt.zoneId && !track.captured.includes(evt.zoneId))
        track.captured.push(evt.zoneId);
    } else if (evt.kind === 'tension' && LEVELS.indexOf(evt.data.to) >= 3 && !track.crisisWith.includes(evt.data.with)) {
      track.crisisWith.push(evt.data.with);
    }
  }
  const own = state.relations.filter(r => r.factions.includes(player));
  const calmedDown = own.some(r =>
    LEVELS.indexOf(r.tensionLevel) < 3 && r.factions.some(f => track.crisisWith.includes(f))
  );
  track.calmTurns = own.every(r => r.tensionLevel === 'cooperation') ? track.calmTurns + 1 : 0;
  const zones = Object.values(state.zones);
  const held = zones.filter(z => z.controller === player).length;

  if (track.battlesWon > 0) unlockAchievement(state, 'first_blood');
  if (track.captured.length >= 3) unlockAchievement(state, 'zone_conqueror');
  if (held > zones.length / 2) unlockAchievement(state, 'arctic_hegemon');
  if (calmedDown) unlockAchievement(state, 'nuclear_brinksman');
  if (track.calmTurns >= 5) unlockAchievement(state, 'peacemaker');
};

/** Unlocks an achievement once, pays its reward and announces it. */
export const unlockAchievement = (state: GameState, id: string): void => {
  const achievement = ACHIEVEMENTS[id];
  if (!achievement || state.unlockedAchievements.includes(id)) return;
  state.unlockedAchievements.push(id);
  const { influencePoints, economicOutput, legitimacy } = achievement.reward;
  const reward: Partial<Resources> = {
    ...(influencePoints && { influencePoints }),
    ...(economicOutput && { economicOutput }),
    ...(legitimacy && { legitimacy }),
  };
  addResources(state, state.playerFaction, reward);
  emit(state, {
    kind: 'achievement',
    actor: state.playerFaction,
    importance: 2,
    title: `Achievement: ${achievement.name}`,
    text: `${achievement.description}. Reward: ${joinList(deltaParts(reward))}.`,
    data: { achievementId: id },
  });
};

// --- The turn ---

const noteHolders = (state: GameState): void => {
  const track = trackOf(state);
  Object.values(state.zones).forEach(z => {
    if (z.controller && !track.heldZone.includes(z.controller)) track.heldZone.push(z.controller);
  });
};

/** Resolves the whole End Turn for the session it is given. Does nothing once the match has ended. */
export const resolveTurn = (session: GameSession): void => {
  const state = session.game;
  if (state.outcome) return;
  state.phase = 'assessment';
  state.pendingDiscovery = null;
  state.pendingEnvironmentalEvent = null;
  noteHolders(state);
  ensureMinds(state);

  runWorldEvents(state);
  stepModifiers(state);
  stepIce(state);
  stepSessions(state);
  stepRivalDiplomacy(session);
  runRivals(state);
  rememberTurn(state);
  stepCampaigns(state);
  rememberVotes(state);
  stepTreaties(state);
  dropLostPlans(state);
  stepFlashpoints(state);
  stepCrisis(state);
  rollDiscovery(state);
  rollEnvironment(state);
  coolTensions(state);
  stepNuclear(state);
  stepGrandProjects(state);
  runIncome(session);
  stepSpace(state);
  runResearch(session);
  noteHolders(state);
  checkAchievements(state);
  factionIds(state).forEach(id => {
    state.factions[id].victoryPoints = calculateVictoryPoints(state, id);
  });
  // Noted with the points and not later: the rewards that follow count tomorrow, and the parts have to add up to the whole.
  const parts = Object.fromEntries(MAJOR_POWERS.map(id => [id, pointParts(state, id)]));
  updateStreaks(session);
  stepAmbitions(session);
  updateGoals(session);
  const over = settleMatch(state);
  measurePlans(state);
  closeOpportunities(state);
  if (!over) {
    // A rival's move that nobody answered may have cost a zone that somebody was about to attack.
    dropLostPlans(state);
    stepActs(state);
    offerOpportunities(state);
    stepStories(state);
    stepCountermoves(session);
    announceCountdown(session);
  }
  stepOdds(session);
  recordTurn(state, parts);
  state.phase = 'planning';
  if (over) return;

  state.turn++;
  state.season = state.season === 'summer' ? 'winter' : 'summer';
  if (state.season === 'summer') state.year++;
  refreshActionPoints(state);
  countDownBlocks(state);
  chooseIntents(state);
};