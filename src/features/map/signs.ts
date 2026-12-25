import type { FactionId, GameState } from '../../types/game';
import { iceView } from '../../game/ice';
import { isBlocked } from '../../game/rules';
import { canSee } from '../../game/visibility';
import { FACTION_VISUALS } from '../../ui/factionVisuals';
import { zoneIce } from './iceLook';
import type { ZoneIce } from './iceLook';
import type { MarkState } from './marks';
import { INTENT_WORDS } from './objectiveMarks';
import type { FlashpointMark, IntentMark, ProjectMark, SupportMark, ThreatMark } from './types';

/**
 * What may stand on a zone, and what goes first. Each zone shows its first plate and its first sign.
 * The rest is a number until somebody asks.
 */

/** In the order of importance. The legend, the hover card and the list for screen readers follow it too. */
export const SIGN_ORDER = ['attack', 'vote', 'contest', 'campaign', 'storm', 'ice', 'project', 'intent', 'garrison', 'choke'] as const;
export type SignKind = (typeof SIGN_ORDER)[number];

/** Plates stand at the foot of a zone and hold a number, signs are discs in its right corner. */
export const PLATES: readonly SignKind[] = ['vote', 'contest', 'campaign', 'garrison'];

export type ZoneSign = {
  /** It concerns the player: bright. What others do to each other is quieter. */
  mine: boolean;
} & (
  | { kind: 'attack'; threat: ThreatMark }
  | { kind: 'vote' | 'campaign'; support: SupportMark }
  | { kind: 'contest'; prize: FlashpointMark }
  | { kind: 'storm' }
  | { kind: 'ice'; missing: number }
  | { kind: 'project'; project: ProjectMark }
  | { kind: 'intent'; intent: IntentMark }
  /** Null while nobody has counted it. */
  | { kind: 'garrison'; owner: FactionId; size: number | null }
  | { kind: 'choke' }
);

/** What the state says about a zone, apart from the marks. */
export interface ZoneFacts {
  id: string;
  owner: FactionId | null;
  garrison: number;
  visible: boolean;
  blocked: boolean;
  choke: boolean;
  ice: ZoneIce | null;
}

export const factsOf = (state: GameState, id: string): ZoneFacts => {
  const zone = state.zones[id];
  const owner = zone.controller;
  return {
    id, owner,
    garrison: owner ? Math.round(zone.militaryPresence[owner] ?? 0) : 0,
    visible: owner === state.playerFaction || canSee(state, state.playerFaction, id),
    blocked: isBlocked(state, id),
    choke: zone.type === 'chokepoint',
    ice: zoneIce(state, id),
  };
};

/** Everything there is to say about a zone, the most important first. */
export const signsOf = (zone: ZoneFacts, marks: MarkState, me: FactionId, turn: number): ZoneSign[] => {
  const { id, owner } = zone;
  const own = owner === me;
  const here = <T extends { zoneId: string }>(list: T[]): T[] => list.filter(m => m.zoneId === id);
  const attacks = here(marks.threatened).filter(m => m.level === 'danger');
  const signs: ZoneSign[] = [
    ...attacks.map((threat): ZoneSign => ({ kind: 'attack', mine: true, threat })),
    ...here(marks.supports).map((support): ZoneSign => ({
      kind: support.voteTurn !== null && support.voteTurn <= turn ? 'vote' : 'campaign', mine: support.mine || support.by === me || own, support,
    })),
    // A prize is there for everybody.
    ...here(marks.flashpoints).map((prize): ZoneSign => ({ kind: 'contest', mine: true, prize })),
    ...(zone.blocked ? [{ kind: 'storm', mine: own || marks.targets.includes(id) } as const] : []),
    ...(zone.ice?.kind === 'shut' ? [{ kind: 'ice', mine: true, missing: zone.ice.missing } as const] : []),
    ...here(marks.projects).map((project): ZoneSign => ({ kind: 'project', mine: project.faction === me, project })),
    ...here(marks.intents)
      // An attack that is announced already has a sign of its own.
      .filter(m => m.kind !== 'strike' || !m.exact || !attacks.some(t => t.by === m.by))
      .map((intent): ZoneSign => ({ kind: 'intent', mine: own && intent.exact, intent })),
    ...(owner ? [{ kind: 'garrison', mine: own || marks.targets.includes(id), owner, size: zone.visible ? zone.garrison : null } as const] : []),
    ...(zone.choke ? [{ kind: 'choke', mine: false } as const] : []),
  ];
  // What concerns the player goes first among things of the same kind.
  return signs.sort((a, b) => SIGN_ORDER.indexOf(a.kind) - SIGN_ORDER.indexOf(b.kind) || Number(b.mine) - Number(a.mine));
};

/** What is shown of them, and what is folded away. */
export interface Pick {
  plate: ZoneSign | null;
  sign: ZoneSign | null;
  /** The rest, the most important first. */
  rest: ZoneSign[];
  /** How many of those count as news. Garrisons and the shape of the coast do not. */
  folded: number;
}

/** `tiny`: a zone has room for one thing only. `open`: the player could take this zone, so its lie matters now. */
export const pickSigns = (all: ZoneSign[], { tiny = false, full = false, open = false } = {}): Pick => {
  const known = full ? all : all.filter(s => s.kind !== 'garrison' || s.size !== null);
  let plate = known.find(s => PLATES.includes(s.kind)) ?? null;
  let sign = known.find(s => !PLATES.includes(s.kind) && (s.kind !== 'choke' || open || full)) ?? null;
  if (tiny && plate && sign) {
    if (known.indexOf(plate) < known.indexOf(sign)) sign = null;
    else plate = null;
  }
  const rest = known.filter(s => s !== plate && s !== sign);
  return { plate, sign, rest, folded: rest.filter(s => s.kind !== 'garrison' && s.kind !== 'choke').length };
};

/** The words on a plate. `short` for a small map. */
export const plateText = (s: ZoneSign, short: boolean): string => {
  switch (s.kind) {
    case 'vote': return short ? `${s.support.support}%!` : `${s.support.support}% now`;
    case 'campaign': return short || s.support.voteTurn === null ? `${s.support.support}%` : `${s.support.support}% T${s.support.voteTurn}`;
    case 'contest': return short || !s.prize.leader ? `${s.prize.turnsLeft}` : `${s.prize.turnsLeft} ${FACTION_VISUALS[s.prize.leader].code}`;
    case 'garrison': return `${FACTION_VISUALS[s.owner].code} ${s.size ?? '?'}`;
    default: return '';
  }
};

/** The same thing in words, for the hover card and for screen readers. */
export const signWords = (state: GameState, zoneId: string, s: ZoneSign): string => {
  const name = (id: FactionId): string => state.factions[id]?.shortName ?? id;
  switch (s.kind) {
    case 'attack': return `${name(s.threat.by)} is about to attack`;
    case 'vote': return `Votes this turn: ${name(s.support.by)} has ${s.support.support}% support here`;
    case 'campaign':
      return `${name(s.support.by)} has ${s.support.support}% support here, ${s.support.voteTurn === null ? 'too late for a vote' : `vote on turn ${s.support.voteTurn} at the earliest`}`;
    case 'contest':
      return `Contested: ${s.prize.turnsLeft} ${s.prize.turnsLeft === 1 ? 'turn' : 'turns'} left, ${s.prize.leader ? `${name(s.prize.leader)} leads` : 'nobody leads'}`;
    case 'storm': return 'Closed by weather';
    case 'ice': return iceView(state, state.playerFaction, zoneId).text;
    case 'project':
      return `Grand project of ${name(s.project.faction)}, ${s.project.finished ? 'finished' : `stage ${s.project.paid} of ${s.project.stages}`}`;
    case 'intent': return `${name(s.intent.by)} ${INTENT_WORDS[s.intent.kind]}${s.intent.exact ? ' here' : ', exact place unknown'}`;
    case 'garrison': return s.size === null ? 'Forces unknown' : `Garrison ${s.size}`;
    case 'choke': return 'Chokepoint';
  }
};
