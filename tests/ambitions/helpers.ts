// States and whole matches for the tests of ambitions and countdowns.
import { TREATIES } from '../../src/game/actions';
import { ambitionChoices } from '../../src/game/ambitions';
import type { AmbitionId } from '../../src/game/ambitions';
import { runCommand } from '../../src/game/commands';
import { drainEvents } from '../../src/game/events';
import type { GameEvt } from '../../src/game/events';
import { trackOf } from '../../src/game/history';
import { needOf } from '../../src/game/rules';
import { createSession } from '../../src/game/session';
import type { GameSession } from '../../src/game/session';
import { setZoneController } from '../../src/game/state';
import { MAJOR_POWERS } from '../../src/game/victory';
import type { FactionId } from '../../src/types/game';
import { playMatch } from '../engine/bots';
import type { BotName } from '../engine/bots';

export const at = (turn: number, player: FactionId = 'usa', seed = 7): GameSession => {
  const s = createSession(player, seed);
  Object.assign(s.game, { turn, activeCrisis: null, nuclearPrompt: null, opportunities: [], flashpoints: [], campaigns: [] });
  MAJOR_POWERS.forEach(f => Object.assign(s.game.factions[f].resources, { influencePoints: 150, economicOutput: 150, legitimacy: 70 }));
  trackOf(s.game).income = { usa: 30, russia: 30, china: 30, eu: 30 };
  drainEvents(s.game);
  return s;
};

/** Makes the condition of a goal true. */
export const meet = ({ game, tech }: GameSession, f: FactionId, id: AmbitionId): void => {
  const need = needOf(game, f);
  switch (id) {
    case 'hegemonic': Object.keys(game.zones).slice(0, need.hegemonicZones).forEach(z => setZoneController(game, z, f)); break;
    case 'economic': trackOf(game).income[f] = need.economicIncome; break;
    case 'military': {
      const [unit] = game.militaryUnits;
      game.militaryUnits = MAJOR_POWERS.map(owner => ({ ...unit, id: `only-${owner}`, owner, strength: owner === f ? 1000 : 100, status: 'ready' }));
      break;
    }
    case 'nobel_peace':
      game.relations.filter(r => r.factions.includes(f) && r.factions.every(x => MAJOR_POWERS.includes(x)))
        .forEach(r => Object.assign(r, { tensionLevel: 'cooperation', tensionValue: 20 }));
      break;
    case 'diplomatic': {
      let left = need.diplomaticTreaties;
      game.relations.filter(r => r.factions.includes(f)).forEach(r => {
        r.tensionLevel = 'competition';
        TREATIES.filter(name => !r.treaties.includes(name)).forEach(name => { if (left-- > 0) r.treaties.push(name); });
      });
      break;
    }
    case 'scientific':
      tech.researched = ['arctic_treaty_system', 'rare_earth_processing'].slice(0, need.scientificTechs);
      game.factions[f].resources.legitimacy = need.scientificLegitimacy;
  }
};

export const copy = (s: GameSession): GameSession => JSON.parse(JSON.stringify(s)) as GameSession;

/** Plays a match turn by turn with one of the bots. The player declares its first choice as soon as there is one. */
export const playDeclared = (
  faction: FactionId, seed: number, onTurn: (s: GameSession) => void = () => undefined,
  { from, bot = 'competent' }: { from?: GameSession; bot?: BotName } = {},
): { session: GameSession; events: GameEvt[]; problems: string[] } => {
  let session = from ?? createSession(faction, seed);
  const events: GameEvt[] = [];
  const problems: string[] = [];
  while (!session.game.outcome) {
    const [choice] = ambitionChoices(session);
    if (choice) {
      const said = runCommand(session, { type: 'declare_ambition', ambition: choice.id });
      if (!said.ok) problems.push(said.reason!);
      session = said.session;
      events.push(...said.events);
    }
    onTurn(session);
    const run = playMatch(faction, seed, bot, { from: session, untilTurn: session.game.turn + 1 });
    session = run.session;
    events.push(...run.events);
    problems.push(...run.problems);
  }
  return { session, events, problems };
};
