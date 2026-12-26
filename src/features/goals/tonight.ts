// What the last evenings of a match decide: everything that settles tonight, in points and with signs, and the gap to the neighbours in the table.
// Only what anybody may know: votes, contests and announced attacks are public, and so are the points.
import { flashpointStandings, flashpointTurnsLeft, canContest, openFlashpoints } from '../../game/flashpoints';
import { checkFunding, grandProjectViews } from '../../game/grandProjects';
import { landmarkIn, landmarkWorth, withFreshLandmark } from '../../game/landmarks';
import { treatyWorth } from '../../game/modifiers';
import { RULES } from '../../game/rules';
import type { GameSession } from '../../game/session';
import { campaignOf, campaignOptions, campaignsAgainst, voteOutlook } from '../../game/support';
import { activePlans } from '../../game/threats';
import { treatiesOf } from '../../game/treaties';
import { MAJOR_POWERS, pointParts } from '../../game/victory';
import type { FactionId, GameState } from '../../types/game';
import { EVENINGS, outOfReach } from './reach';

export interface Stake {
  kind: 'vote' | 'contest' | 'project' | 'attack' | 'treaty';
  /** What it does to the points of the player if it goes the way the text says. */
  points: number;
  /** "Kara Sea votes for the EU", ten words at most. */
  text: string;
  zoneId?: string;
}

export interface Neighbour { faction: FactionId; gap: number }

export interface LastNight {
  /** At most twelve words, for the one line that is always there. */
  line: string;
  /** What can be lost tonight and what can be won, the larger first. Losses are negative. */
  stakes: Stake[];
  lose: number;
  win: number;
  /** The powers right above and right below the player, as the points stand now. */
  above: Neighbour | null;
  below: Neighbour | null;
  /** Set when first place cannot be had any more: what is left to play for. */
  left?: string;
}

const totalOf = (state: GameState, faction: FactionId): number => Object.values(pointParts(state, faction)).reduce((sum, n) => sum + n, 0);

const inText = (state: GameState, faction: FactionId): string => `${faction === 'usa' || faction === 'eu' ? 'the ' : ''}${state.factions[faction].shortName}`;

/** Points that the player gains or loses when this zone changes hands. */
const swing = (state: GameState, zoneId: string, to: FactionId): number => {
  const me = state.playerFaction;
  const after = { ...state, zones: { ...state.zones, [zoneId]: { ...state.zones[zoneId], controller: to } } };
  return Math.round(totalOf(after, me) - totalOf(state, me));
};

const stakesOf = ({ game }: GameSession): Stake[] => {
  const me = game.playerFaction;
  const name = (zoneId: string): string => game.zones[zoneId].name;
  const landmark = (zoneId: string): string => (landmarkIn(game, zoneId) ? `, ${landmarkWorth(game, zoneId)} of them the landmark` : '');
  const lost = new Set<string>();
  const leaving = (zoneId: string, stake: Omit<Stake, 'points' | 'zoneId'>, to: FactionId): Stake[] => {
    // A zone can only be lost once.
    if (lost.has(zoneId)) return [];
    lost.add(zoneId);
    return [{ ...stake, points: swing(game, zoneId, to), zoneId }];
  };
  return [
    ...campaignsAgainst(game, me).filter(c => voteOutlook(game, c).voteTurn <= game.turn).flatMap(c =>
      leaving(c.zoneId, { kind: 'vote', text: `${name(c.zoneId)} may vote for ${inText(game, c.by)}${landmark(c.zoneId)}` }, c.by)),
    ...activePlans(game).filter(p => p.turn === game.turn).flatMap(p =>
      leaving(p.zoneId, { kind: 'attack', text: `${name(p.zoneId)} may be attacked by ${inText(game, p.by)}${landmark(p.zoneId)}` }, p.by)),
    ...campaignOptions(game, me).filter(o => o.voteTurn <= game.turn && campaignOf(game, me, o.zoneId)).map((o): Stake => ({
      kind: 'vote', zoneId: o.zoneId, points: swing(game, o.zoneId, me),
      text: `${name(o.zoneId)} votes for you${o.orders > 0 ? ', after one more order' : ''}${landmark(o.zoneId)}`,
    })),
    ...openFlashpoints(game).filter(f => flashpointTurnsLeft(game, f) <= 1).flatMap((f): Stake[] => {
      const rows = flashpointStandings(game, f).map(row => ({ ...row, ends: row.points + row.adding }));
      const mine = rows.find(row => row.faction === me)?.ends ?? 0;
      const [best] = rows.filter(row => row.faction !== me).sort((a, b) => b.ends - a.ends);
      const rival = best?.ends ?? 0;
      // A contest that is lost already is not at stake. One patrol may still turn a close one.
      if (mine + (canContest(game, me, f.zoneId) ? RULES.flashpoints.score.presence : 0) <= rival) return [];
      return [{ kind: 'contest', zoneId: f.zoneId, points: f.points ?? 0, text: `The contest for ${name(f.zoneId)} ends: you ${mine}${best ? `, ${inText(game, best.faction)} ${rival}` : ''}` }];
    }),
    ...grandProjectViews(game).filter(({ info, state: p }) => !p.owner && (p.paid[me] ?? 0) === info.stages - 1 && checkFunding(game, me, info.id).ok).map(({ info }): Stake => ({
      kind: 'project', points: info.points, text: `The ${info.name} needs one more payment`,
    })),
    ...treatiesOf(game, me).filter(t => t.signedInMatch && !t.suspended && t.turnsLeft === 1).map((t): Stake => ({
      kind: 'treaty', points: -Math.round(treatyWorth(game, RULES.treatyPoints)), text: `The ${t.name.replace('Arctic ', '')} with ${inText(game, t.partner)} runs out`,
    })),
  ].filter(s => s.points !== 0).sort((a, b) => Math.abs(b.points) - Math.abs(a.points));
};

/** With a sign, because it says which way it goes. */
export const signed = (n: number): string => (n > 0 ? `+${n}` : String(n));

/** Null before the last two evenings and after the match. Pure. */
export const lastNightOf = (session: GameSession): LastNight | null => {
  const { game } = session;
  if (game.outcome || game.turn <= RULES.maxTurns - EVENINGS) return null;
  const me = game.playerFaction;
  const stakes = stakesOf(session);
  const lose = stakes.reduce((sum, s) => sum + Math.min(0, s.points), 0);
  const win = stakes.reduce((sum, s) => sum + Math.max(0, s.points), 0);
  // The same numbers as in the table beside it.
  const counted = withFreshLandmark(game).factions;
  const table = MAJOR_POWERS.map(faction => ({ faction, points: Math.round(counted[faction].victoryPoints) })).sort((a, b) => b.points - a.points || Number(b.faction === me) - Number(a.faction === me));
  const at = table.findIndex(row => row.faction === me);
  const next = (i: number): Neighbour | null => (table[i] ? { faction: table[i].faction, gap: Math.abs(table[i].points - table[at].points) } : null);
  const [above, below] = [at > 0 ? next(at - 1) : null, next(at + 1)];
  const short = (n: Neighbour): string => game.factions[n.faction].shortName;
  const risk = lose && win ? `${signed(lose)} or ${signed(win)} tonight` : lose || win ? `${signed(lose || win)} tonight` : 'A quiet night';
  const gapTo = (other: Neighbour, side: string): string => `${short(other)} ${other.gap === 0 ? 'level' : `${other.gap} ${side}`}`;
  const gone = outOfReach(game);
  // Whoever is third or fourth hears about the leader first: the neighbours alone made a lost match look close (ISS-392).
  const first = table[0];
  const lead = Math.round(first.points - table[at].points);
  const gaps = gone ? `First is out of reach: ${short({ faction: first.faction, gap: lead })} ${lead} ahead`
    : at > 1 ? `${short({ faction: first.faction, gap: lead })} leads by ${lead}, ${gapTo(above!, 'ahead')}`
      : [above ? gapTo(above, 'ahead') : 'You lead', below && gapTo(below, 'behind')].filter(Boolean).join(', ');
  return { line: `${risk}. ${gaps}.`, stakes, lose, win, above, below, ...(gone ? { left: gone.act } : {}) };
};
