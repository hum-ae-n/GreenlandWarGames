import type { GameEvt } from '../../game/events';
import type { GameSession } from '../../game/session';
import { newTreaties } from '../../game/state';
import type { IconName } from '../../ui/Icon';

export interface Fact {
  icon: IconName;
  value: string;
  label: string;
}

const word = (n: number, one: string, many: string): string => (n === 1 ? one : many);

/** The match in numbers, from the player's side. Nothing is counted that the save no longer knows for certain. */
export const factsOf = ({ game }: GameSession): Fact[] => {
  const me = game.playerFaction;
  const log = game.log ?? [];
  const zones = Object.values(game.zones).filter(z => z.controller === me).length;
  const projects = (game.grandProjects ?? []).filter(p => p.owner === me).length;
  const treaties = newTreaties(game, me);
  const fought = log.filter((e): e is GameEvt<'battle'> => e.kind === 'battle' && (e.data.attacker === me || e.data.defender === me));
  const won = fought.filter(e => e.data.success === (e.data.attacker === me)).length;
  const turns = game.outcome?.turn ?? game.turn;
  return [
    { icon: 'clock', value: String(turns), label: word(turns, 'turn played', 'turns played') },
    { icon: 'flag', value: String(zones), label: word(zones, 'zone held', 'zones held') },
    // The log keeps the last 500 events. A shorter one is complete.
    ...(log.length < 500 && fought.length > 0
      ? [{ icon: 'swords', value: `${won} of ${fought.length}`, label: word(fought.length, 'battle won', 'battles won') } as Fact] : []),
    { icon: 'project', value: String(projects), label: word(projects, 'grand project', 'grand projects') },
    { icon: 'handshake', value: String(treaties), label: word(treaties, 'new treaty', 'new treaties') },
    { icon: 'ice', value: `${Math.round(game.globalIceExtent)}%`, label: 'of the ice left' },
  ];
};
