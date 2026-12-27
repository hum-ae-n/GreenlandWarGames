// Whether first place can still be had on the last evenings. Pure, and generous to the player: it only says no when no evening could bring that much.
import { clockOf } from '../../game/ambitions';
import { openFlashpoints } from '../../game/flashpoints';
import { grandProjectViews } from '../../game/grandProjects';
import { landmarkSites } from '../../game/landmarks';
import { suggestForce } from '../../game/operations';
import { RULES, apAllowance, apOf } from '../../game/rules';
import { campaignOptions } from '../../game/support';
import { claimableZones } from '../../game/threats';
import { MAJOR_POWERS, standings, zonePoints } from '../../game/victory';
import { treatyWorth } from '../../game/modifiers';
import type { FactionId, GameState } from '../../types/game';

/** From this many turns before the end on, the question has an answer. */
export const EVENINGS = 2;

export interface OutOfReach {
  leader: FactionId;
  gap: number;
  /** The nearest thing left to play for, a dozen words at most. */
  act: string;
}

const top = (values: number[], n: number): number => [...values].sort((a, b) => b - a).slice(0, n).reduce((sum, v) => sum + v, 0);

/** The most that the evenings which are left could close between the player and the leader: everything works, and the leader does nothing. */
const mostToClose = (state: GameState, leader: FactionId): number => {
  const me = state.playerFaction;
  const evenings = RULES.maxTurns - state.turn + 1;
  const orders = apOf(state, me) + (evenings - 1) * apAllowance(state, me);
  const mine = (id: string): number => zonePoints(state.zones[id], me);
  const claims = claimableZones(state, me).map(mine);
  // A zone that leaves the leader counts twice: the player has it, and the leader has not.
  const swing = (id: string): number => mine(id) + (state.zones[id].controller === leader ? zonePoints(state.zones[id], leader) + RULES.landmarks.points : 0);
  const votes = campaignOptions(state, me).filter(o => o.voteTurn <= RULES.maxTurns).map(o => swing(o.zoneId));
  // Tonight only what the forces can reach. With another evening left they may still move there.
  const armed = (zoneId: string): boolean => (evenings > 1 ? state.militaryUnits.some(u => u.owner === me && u.status !== 'destroyed')
    : suggestForce(state, me, 'invasion', zoneId).length > 0);
  const conquests = Object.values(state.zones).filter(z => z.controller && z.controller !== me && armed(z.id)).map(z => swing(z.id));
  const projects = grandProjectViews(state).filter(({ info, state: p, yours }) => !p.owner && info.stages - yours <= evenings).reduce((sum, { info }) => sum + info.points, 0);
  const contests = openFlashpoints(state).reduce((sum, f) => sum + (f.points ?? 0), 0);
  const landmarks = landmarkSites(state, me).length > 0 ? evenings * RULES.landmarks.points : 0;
  // An invasion takes two actions, a claim one, and a treaty one.
  const ground = Math.max(top(claims, orders), top(conquests, Math.floor(orders / 2)) + top(claims, orders % 2));
  return ground + top(votes, orders) + projects + contests + landmarks + evenings * treatyWorth(state, RULES.treatyPoints);
};

/** Set on the last two evenings when first place is gone. Null while the player leads, or could still get there. */
export const outOfReach = (state: GameState): OutOfReach | null => {
  if (state.outcome || state.turn <= RULES.maxTurns - EVENINGS) return null;
  const me = state.playerFaction;
  const table = standings(state);
  const at = table.findIndex(row => row.faction === me);
  // A clock of the player's own asks for no points.
  if (at <= 0 || clockOf(state, me)) return null;
  const gap = Math.round(table[0].points - table[at].points);
  if (gap <= mostToClose(state, table[0].faction)) return null;
  const above = at > 1 ? table[at - 1] : null;
  const below = table[at + 1];
  const name = (f: FactionId): string => state.factions[f].shortName;
  return {
    leader: table[0].faction, gap,
    act: above ? `Play for ${at === MAJOR_POWERS.length - 1 ? 'third' : 'second'}: ${name(above.faction)} is ${Math.round(above.points - table[at].points)} ahead.`
      : below ? `Hold second: ${name(below.faction)} is ${Math.round(table[at].points - below.points)} behind.` : 'Play for the photograph.',
  };
};
