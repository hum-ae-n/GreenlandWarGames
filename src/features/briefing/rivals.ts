import type { GameEvt } from '../../game/events';
import type { GameSession } from '../../game/session';
import { MAJOR_POWERS } from '../../game/victory';
import type { FactionId } from '../../types/game';
import { mayReport } from '../news/newsworthy';

export interface RivalMove {
  faction: FactionId;
  /** The one act that mattered most, or null after a quiet turn. */
  main: GameEvt | null;
  text: string;
  /** How many other acts of this turn the player may know about. */
  more: number;
}

/** Lower comes first. Kinds that are missing are not worth naming as a rival's main move. */
const consequence = (evt: GameEvt): number | null => {
  switch (evt.kind) {
    case 'capture': return 0;
    case 'battle': return 1;
    case 'claim': return 2;
    case 'threat': return 3;
    case 'sanction': return 4;
    case 'deal': return 5;
    // Signing a treaty is a deal by another name. Everything else a rival does here is pressure on the player.
    case 'policy': return evt.data.actionId === 'propose_treaty' ? (evt.data.accepted ? 5 : null) : 6;
    case 'nuclear': return 4;
    case 'zone_action': return 6;
    case 'build': return 7;
    default: return null;
  }
};

const lineFor = (evt: GameEvt, name: string): string => {
  const line = evt.title.startsWith(`${name} `) ? evt.title.slice(name.length + 1) : evt.title;
  return line.charAt(0).toUpperCase() + line.slice(1);
};

/** Each major rival's main move, from public events and those aimed at the player. Hidden moves are left out entirely. */
export const rivalMoves = ({ game }: GameSession, events: GameEvt[]): RivalMove[] => {
  const me = game.playerFaction;
  const owners = Object.fromEntries(Object.values(game.zones).map(z => [z.id, z.controller]));
  return MAJOR_POWERS.filter(f => f !== me).map(faction => {
    const known = events
      .map((evt, order) => ({ evt, order, rank: consequence(evt) }))
      .filter((e): e is typeof e & { rank: number } =>
        e.evt.actor === faction && e.rank !== null && mayReport(e.evt, me, owners))
      // Between equals, the one that was aimed at the player counts more.
      .sort((a, b) => a.rank - b.rank || Number(b.evt.target === me) - Number(a.evt.target === me) || a.order - b.order);
    const main = known[0]?.evt ?? null;
    return {
      faction,
      main,
      text: main ? lineFor(main, game.factions[faction].shortName) : 'Quiet turn',
      more: Math.max(0, known.length - 1),
    };
  });
};
