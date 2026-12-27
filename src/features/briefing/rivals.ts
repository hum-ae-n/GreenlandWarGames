import { ZONES } from '../../data/zones';
import { grandProjectName } from '../../game/goals';
import type { GameEvt } from '../../game/events';
import { rivalView } from '../../game/rivalMind';
import type { GameSession } from '../../game/session';
import { MAJOR_POWERS } from '../../game/victory';
import type { FactionId } from '../../types/game';
import type { IconName } from '../../ui/Icon';
import { mayReport } from '../news/newsworthy';

export interface RivalMove {
  faction: FactionId;
  /** The one act that mattered most, or null after a quiet turn. */
  main: GameEvt | null;
  /** One whole sentence about this power, without the full stop. */
  text: string;
  /** How many other acts of this turn the player may know about. */
  more: number;
}

/** Lower comes first. Kinds that are missing are not worth naming as a rival's main move. */
const consequence = (evt: GameEvt): number | null => {
  switch (evt.kind) {
    case 'capture': return 0;
    case 'battle': return 1;
    case 'project': return evt.data.status === 'finished' ? 1 : evt.data.status === 'lost' ? null : 4;
    case 'flashpoint': return evt.data.status === 'settled' ? 1 : 5;
    case 'claim': return 2;
    case 'support': return evt.data.status === 'grew' ? 4 : evt.data.status === 'started' ? 5 : evt.data.status === 'answered' ? 6 : null;
    case 'threat': return 3;
    case 'sanction': return evt.data.status === 'imposed' ? 4 : 6;
    case 'deal': return evt.data.status === 'signed' ? 5 : null;
    case 'reaction': return 5;
    // Signing a treaty is a deal by another name. Everything else a rival does here is pressure on the player.
    case 'policy': return evt.data.actionId === 'propose_treaty' ? (evt.data.accepted ? 5 : null) : 6;
    case 'nuclear': return 4;
    case 'zone_action': return evt.data.actionId === 'landmark' ? 3.5 : 6;
    case 'space': return evt.data.act === 'jam' ? 3 : 5;
    case 'build': return 7;
    case 'intent': return 8;
    default: return null;
  }
};

/** A sentence with the acting power as its subject, whoever the event itself speaks about. */
const lineFor = (evt: GameEvt, name: string, nameOf: (id: FactionId) => string, me: FactionId): string => {
  const zone = evt.zoneId ? ZONES[evt.zoneId]?.name ?? 'the High Arctic' : 'the High Arctic';
  const other = evt.target ? (evt.target === me ? 'you' : nameOf(evt.target)) : 'its rivals';
  switch (evt.kind) {
    case 'capture': if (evt.data.peaceful) return `${name} won the vote in ${zone}, until now held by ${evt.data.previousOwner === me ? 'you' : nameOf(evt.data.previousOwner!)}`;
      return `${name} took ${zone} from ${evt.data.previousOwner === me ? 'you' : evt.data.previousOwner ? nameOf(evt.data.previousOwner) : 'nobody'}`;
    case 'battle': {
      const { operation, success } = evt.data;
      const place = other === 'you' ? `your forces in ${zone}` : `${other}'s forces in ${zone}`;
      if (operation === 'invasion') return success ? `${name} took ${zone}` : `${name} attacked ${zone} and was thrown back`;
      if (operation === 'blockade') return success ? `${name} closed the sea lanes of ${zone}` : `${name} tried to blockade ${zone} and failed`;
      return success ? `${name} struck ${place}` : `${name} attacked ${place} and got nowhere`;
    }
    case 'threat': return `${name} is massing next to ${zone}`;
    case 'project': {
      const project = grandProjectName(evt.data.projectId);
      return evt.data.status === 'finished' ? `${name} now owns the ${project}`
        : `${name} paid stage ${evt.data.paid} of ${evt.data.stages} of the ${project}`;
    }
    case 'flashpoint':
      return evt.data.status === 'settled' ? `${name} won the contest for ${zone}` : `${name} leads the contest for ${zone}`;
    default:
      return evt.title.startsWith(name) ? evt.title : `${name} made a move: ${evt.title.charAt(0).toLowerCase()}${evt.title.slice(1)}`;
  }
};

/** For a turn with nothing to report: what the power is after, as far as the player may know it. */
const aimOf = ({ game }: GameSession, faction: FactionId, name: string): string => {
  const { intent, publicAgenda } = rivalView(game, faction);
  if (intent) return intent.text.replace(/\.$/, '');
  if (publicAgenda) {
    const aim = publicAgenda.text.replace(/\.$/, '');
    return `${name} ${aim.charAt(0).toLowerCase()}${aim.slice(1)}`;
  }
  return `${name} made no move that you know of`;
};

/**
 * Each major rival's main move, from public events and those aimed at the player. Hidden moves are left out entirely.
 * `told` names events that the page tells in another place: the row then speaks about something else.
 */
export const rivalMoves = (session: GameSession, events: GameEvt[], told?: ReadonlySet<string>): RivalMove[] => {
  const { game } = session;
  const me = game.playerFaction;
  const owners = Object.fromEntries(Object.values(game.zones).map(z => [z.id, z.controller]));
  const nameOf = (id: FactionId): string => game.factions[id].shortName;
  // An invasion that worked is one move, told by the capture.
  const taken = new Set(events.filter(e => e.kind === 'capture').map(e => `${e.actor}:${e.zoneId}`));
  return MAJOR_POWERS.filter(f => f !== me).map(faction => {
    const known = events
      .map((evt, order) => ({ evt, order, rank: consequence(evt) }))
      .filter((e): e is typeof e & { rank: number } =>
        e.evt.actor === faction && e.rank !== null && mayReport(e.evt, me, owners)
        && !told?.has(e.evt.id)
        && !(e.evt.kind === 'battle' && e.evt.data.captured && taken.has(`${faction}:${e.evt.zoneId}`)))
      // Between equals, the one that was aimed at the player counts more.
      .sort((a, b) => a.rank - b.rank || Number(b.evt.target === me) - Number(a.evt.target === me) || a.order - b.order);
    const main = known[0]?.evt ?? null;
    return {
      faction,
      main,
      text: main ? lineFor(main, nameOf(faction), nameOf, me) : aimOf(session, faction, nameOf(faction)),
      more: Math.max(0, known.length - 1),
    };
  });
};

const SIGNS: Partial<Record<GameEvt['kind'], IconName>> = {
  capture: 'flag', battle: 'swords', project: 'project', flashpoint: 'contest', claim: 'flag', support: 'influence', threat: 'threat', sanction: 'coins',
  deal: 'handshake', reaction: 'warning', policy: 'influence', nuclear: 'nuclear', zone_action: 'actions', build: 'military', intent: 'eye', space: 'space',
};

/** The move as a picture: what kind it was, and whether it was done to the player. A quiet power is only being watched. */
export const signOf = ({ main }: RivalMove, me: FactionId): { icon: IconName; bad: boolean } => ({
  icon: main ? SIGNS[main.kind] ?? 'actions' : 'eye',
  bad: !!main && (main.target === me || (main.kind === 'capture' && main.data.previousOwner === me) || (main.kind === 'battle' && main.data.defender === me)),
});
