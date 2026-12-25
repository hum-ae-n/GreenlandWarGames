// A finished match for every reading, for the workbench and the tests. Not part of the game.
import { ZONES } from '../../data/zones';
import { previewCommand, runCommand } from '../../game/commands';
import { trackOf } from '../../game/history';
import { RULES, endOf } from '../../game/rules';
import { createSession } from '../../game/session';
import type { GameCommand, GameSession } from '../../game/session';
import { settleMatch } from '../../game/victory';
import type { FactionId } from '../../types/game';
import type { Reading } from './types';

/** Plays some turns the simple way: answer what is asked, claim what can be claimed. */
const play = (start: GameSession, turns: number): GameSession => {
  let session = start;
  const run = (command: GameCommand): boolean => {
    const result = runCommand(session, command);
    session = result.session;
    return result.ok;
  };
  while (session.game.turn < turns && !session.game.outcome) {
    const { activeCrisis } = session.game;
    if (activeCrisis) run({ type: 'resolve_crisis', choiceId: activeCrisis.choices[activeCrisis.choices.length - 1].id });
    if (session.game.nuclearPrompt) run({ type: 'resolve_nuclear', choice: 'deescalate' });
    for (const zoneId of Object.keys(ZONES)) {
      const command: GameCommand = { type: 'zone_action', actionId: 'claim', zoneId };
      if (previewCommand(session, command).ok) run(command);
    }
    if (!run({ type: 'end_turn' })) break;
  }
  return session;
};

export interface SampleOptions {
  power?: FactionId;
  rival?: FactionId;
  turns?: number;
  seed?: number;
  /** Gives the winner every grand project nobody finished. */
  projects?: boolean;
}

/** A match that really was played for some turns and then brought to the ending asked for, judged by the game itself. */
export const sampleOf = ({ type, side }: Reading, { power = 'usa', rival = power === 'russia' ? 'usa' : 'russia', turns = 9, seed = 4711, projects = false }: SampleOptions = {}): GameSession => {
  const session = play(createSession(power, seed), type === 'points' ? RULES.maxTurns : turns);
  const { game } = session;
  // The game may have ended by itself on the way.
  game.outcome = undefined;
  game.gameOver = false;
  const track = trackOf(game);
  track.streaks = {};
  track.nuclearWar = undefined;
  if (type !== 'climate_catastrophe') game.globalIceExtent = Math.max(12, game.globalIceExtent);
  const mine = game.factions[power];
  mine.resources.legitimacy = Math.max(20, mine.resources.legitimacy);
  const winner = side === 'theirs' ? rival : power;
  const { end } = RULES;

  switch (type) {
    case 'nuclear_apocalypse': track.nuclearWar = { cause: 'A false alarm was answered as if it were a real one.' }; break;
    case 'climate_catastrophe': game.globalIceExtent = 0; break;
    case 'regime_collapse': mine.resources.legitimacy = 0; break;
    case 'total_defeat':
      if (!track.heldZone.includes(power)) track.heldZone.push(power);
      for (const zone of Object.values(game.zones)) if (zone.controller === power) zone.controller = rival;
      game.militaryUnits = game.militaryUnits.filter(unit => unit.owner !== power);
      break;
    case 'points':
      game.phase = 'assessment';
      game.turn = RULES.maxTurns;
      game.factions[winner].victoryPoints = Math.max(...Object.values(game.factions).map(f => f.victoryPoints)) + 23;
      break;
    default: {
      const needed = {
        hegemonic: end.hegemonicTurns, economic: end.economicTurns, diplomatic: end.diplomaticTurns,
        military: end.militaryTurns, scientific: endOf(winner).scientificTurns, nobel_peace: end.peaceTurns,
      }[type];
      track.streaks[winner] = { [type]: needed };
      if (type === 'hegemonic')
        for (const zone of Object.values(game.zones)) {
          if (Object.values(game.zones).filter(z => z.controller === winner).length >= end.hegemonicZones) break;
          if (zone.controller !== rival && zone.controller !== power) zone.controller = winner;
        }
    }
  }
  // Something to show on the shore
  if (projects) for (const project of game.grandProjects ?? []) if (!project.owner) Object.assign(project, { owner: winner, finishedTurn: game.turn });
  settleMatch(game);
  return session;
};
