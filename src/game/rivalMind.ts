// What a rival wants, what it remembers and what it means to do next. How that turns into orders is in ai.ts.
// Screens read rivalView. The rest is for the rules: it holds things the player has not found out.
import type { FactionId, GameState, MapZone } from '../types/game';
import { ZONES } from '../data/zones';
import { neighborsOf } from './adjacency';
import { AI_PROFILES, planNextMove } from './ai';
import { READINESS_ORDER, callerOf } from './drama';
import { emit } from './events';
import type { GameEvt } from './events';
import { eventsThisTurn } from './history';
import { landmarkIn } from './landmarks';
import { pick } from './rng';
import { canSee } from './visibility';

export interface Agenda {
  id: string;
  name: string;
  /** One sentence in plain words, e.g. "Wants every chokepoint on the Northern Sea Route." */
  text: string;
}

/** Something a power did to a rival, as the rival remembers it. */
export interface Memory {
  id: string;
  turn: number;
  about: FactionId;
  kind: 'favour' | 'slight';
  /** Names the deed, e.g. "You took Chukchi Sea". */
  text: string;
  /** What it does now, e.g. "Less willing to sign with you". */
  effect: string;
  /** 1-3. Fades with time. */
  weight: number;
  /** The zone it lost, while it wants it back. */
  lostZone?: string;
  /** Something between two rivals that the player never heard of. rivalView leaves it out. */
  secret?: true;
}

export type IntentKind =
  | 'expand' | 'strike' | 'build' | 'fortify' | 'court' | 'pressure' | 'invest' | 'project' | 'contest' | 'campaign' | 'consolidate';

/** What a rival means to do in the coming End Turn. */
export interface Intent {
  kind: IntentKind;
  /** The turn whose end brings it. */
  turn: number;
  zoneId?: string;
  target?: FactionId;
  /** One sentence, e.g. "Russia is about to claim Fram Strait." */
  text: string;
  /** Names the order for ai.ts. Missing when it is an attack that has already been announced. */
  move?: string;
}

/** What a rival is in the mood for, settled together with its intent so that the two agree. */
export interface Temper {
  turn: number;
  focus: string;
  belligerent: boolean;
  plotting: boolean;
}

export interface RivalMind {
  publicAgenda: Agenda;
  hiddenAgenda: Agenda;
  /** The player has found out the hidden one. */
  revealed?: boolean;
  /** At most 5, newest first. */
  memory: Memory[];
  intent?: Intent;
  temper?: Temper;
}

declare module '../types/game' {
  interface GameState {
    rivalMinds?: Partial<Record<FactionId, RivalMind>>;
  }
}

/** What the player may know about a rival. Every screen reads this and never `rivalMinds`. */
export interface RivalView {
  faction: FactionId;
  publicAgenda: Agenda | null;
  /** Null until found out. */
  hiddenAgenda: Agenda | null;
  memory: Memory[];
  intent: {
    kind: IntentKind;
    /** Missing while the player only knows roughly. */
    zoneId?: string;
    target?: FactionId;
    text: string;
    /** 'rough' without intelligence, 'exact' with it. */
    detail: 'rough' | 'exact';
  } | null;
  /** Intelligence reports still needed to learn the hidden agenda. 0 once it is known. */
  reportsMissing: number;
}

const MAJORS: readonly FactionId[] = ['usa', 'russia', 'china', 'eu'];

/** Names as they stand inside a sentence. */
const named = (state: GameState, faction: FactionId): string => {
  const name = state.factions[faction].shortName;
  return faction === 'usa' || faction === 'eu' ? `the ${name}` : name;
};

// ---------------------------------------------------------------- agendas

/** The part of an idea an agenda has an opinion on. */
export interface Leaning {
  /** The kind of order, e.g. 'claim', 'build' or 'war_strike'. */
  key: string;
  kind: IntentKind;
  zoneId?: string;
  target?: FactionId;
}

interface AgendaRule {
  name: string;
  text: string;
  /** Multiplies how good an idea looks. */
  lean: (idea: Leaning, zone: MapZone | undefined, state: GameState, me: FactionId) => number;
  /** Multiplies how often it is ready to attack. */
  warlike?: number;
}

const isWar = (idea: Leaning): boolean => idea.key.startsWith('war_');
const isPort = (key: string): boolean =>
  key === 'invest' || key === 'shipping_investment' || key === 'resource_extraction' || key === 'icebreaker_construction';
const isIncome = (key: string): boolean => key === 'extract' || key === 'toll' || key === 'explore';
const isTalk = (key: string): boolean =>
  key === 'propose_treaty' || key === 'arctic_council_motion' || key === 'negotiate';
const isGuard = (key: string): boolean => key === 'fortify' || key === 'base_expansion' || key === 'defense' || key === 'answer_campaign';
const isBullying = (key: string): boolean =>
  key === 'pressure' || key === 'diplomatic_protest' || key === 'show_of_force' || key === 'patrol'
  || key === 'naval_patrol' || key === 'military_exercise';
const takesGround = (idea: Leaning): boolean => idea.key === 'claim' || idea.key === 'campaign' || idea.key === 'war_invasion' || idea.key === 'move';

const PUBLIC: Partial<Record<FactionId, AgendaRule & { id: string }>> = {
  usa: {
    id: 'open_seas', name: 'Open seas',
    text: 'Wants the chokepoints in its own hands, and sends the fleet when a rival closes one.',
    lean: (idea, zone) => (zone?.type !== 'chokepoint' ? 1
      : takesGround(idea) ? 1.4 : isWar(idea) || idea.key === 'patrol' || idea.key === 'pressure' ? 1.5 : 1),
  },
  russia: {
    id: 'fortress_north', name: 'Fortress North',
    text: 'Wants a wall of garrisons along its coast and a buffer of conquered water beyond it.',
    lean: (idea, zone, state, me) => (isGuard(idea.key) ? 1.4 : isWar(idea) ? 1.3
      : idea.key === 'claim' && zone && neighborsOf(zone.id).some(id => state.zones[id].controller === me) ? 1.25 : 1),
  },
  china: {
    id: 'polar_silk_road', name: 'The Polar Silk Road',
    text: 'Wants ports, joint ventures and footholds along every route between the two oceans.',
    lean: idea => (isPort(idea.key) ? 1.5 : idea.kind === 'project' ? 1.25 : idea.key === 'claim' ? 1.15 : 1),
  },
  eu: {
    id: 'rules_first', name: 'Rules before flags',
    text: 'Wants the Arctic run by treaties, and offers one to anyone who may keep it.',
    lean: idea => (isTalk(idea.key) ? 1.45 : idea.key === 'campaign' ? 1.3 : isWar(idea) ? 0.8 : 1),
  },
};

const POLE = ['north_pole', ...neighborsOf('north_pole')];

/** The great power with the most points, whoever that is. */
export const leaderOf = (state: GameState): FactionId =>
  [...MAJORS].sort((a, b) => state.factions[b].victoryPoints - state.factions[a].victoryPoints)[0];

/** Drawn once per match. `not` keeps an agenda away from a power whose public one says the same. */
const HIDDEN: Record<string, AgendaRule & { not?: FactionId }> = {
  pole: {
    name: 'First to the Pole',
    text: 'Wants the North Pole and the waters around it, whatever they are worth.',
    lean: (idea, zone) => (zone && POLE.includes(zone.id) && (takesGround(idea) || isWar(idea) || isGuard(idea.key)) ? 1.8 : 1),
  },
  toll_keeper: {
    name: 'The toll keeper', not: 'usa',
    text: 'Wants to hold the narrow passages and charge every ship that sails through.',
    lean: (idea, zone) => (idea.key === 'toll' ? 2 : zone?.type === 'chokepoint' && (takesGround(idea) || isGuard(idea.key)) ? 1.7 : 1),
  },
  old_score: {
    name: 'An old score',
    text: 'Will pay almost any price to see {rival} humbled.',
    lean: idea => (idea.target && (isWar(idea) || isBullying(idea.key)) ? 1 : 0.95),
    warlike: 1.3,
  },
  treasure: {
    name: 'The treasure chest', not: 'china',
    text: 'Puts money before flags: ports, oil fields and tolls first, everything else later.',
    lean: idea => (isPort(idea.key) || isIncome(idea.key) ? 1.8 : isWar(idea) ? 0.7 : 1),
    warlike: 0.6,
  },
  arsenal: {
    name: 'The quiet arsenal',
    text: 'Is building the largest force in the Arctic and hopes nobody counts.',
    lean: idea => (idea.key === 'build' ? 1.8 : idea.key === 'military_exercise' ? 1.6 : 1),
  },
  short_war: {
    name: 'A short, sharp war',
    text: 'Believes a quick war now is better than a long rivalry later.',
    lean: idea => (isWar(idea) ? 1.5 : isTalk(idea.key) ? 0.7 : 1),
    warlike: 2,
  },
  peacemaker: {
    name: 'A place in history', not: 'eu',
    text: 'Wants to be remembered for the treaties that ended the scramble.',
    lean: idea => (isTalk(idea.key) ? 2.4 : idea.key === 'campaign' ? 1.2 : isWar(idea) ? 0.6 : 1),
    warlike: 0.35,
  },
  not_one_step: {
    name: 'Not one step back', not: 'russia',
    text: 'Would rather dig in than give up a single zone it holds.',
    lean: idea => (isGuard(idea.key) ? 2 : idea.key === 'war_intercept' ? 1.3 : isWar(idea) ? 0.8 : 1),
    warlike: 0.7,
  },
  monument: {
    name: 'A monument of its own',
    text: 'Wants to finish a grand project before anyone else, and puts up landmarks while it waits.',
    lean: idea => (idea.kind === 'project' ? 1.9 : idea.key === 'landmark' ? 2 : idea.key === 'shipping_investment' || idea.key === 'extract' ? 1.25 : 1),
  },
  spoiler: {
    name: 'Nobody else first',
    text: 'Works against whoever is ahead, friend or not.',
    lean: (idea, _zone, state, me) => {
      const leader = leaderOf(state);
      return leader !== me && idea.target === leader && (isWar(idea) || isBullying(idea.key) || idea.key === 'campaign') ? 1.8 : 1;
    },
  },
};

export const HIDDEN_AGENDAS: readonly string[] = Object.keys(HIDDEN);

/** 'old_score' names its rival in the id, e.g. 'old_score:russia'. */
const ruleOf = (id: string): AgendaRule | undefined => HIDDEN[id.split(':')[0]];

export const grudgeTarget = (mind: RivalMind | undefined): FactionId | undefined =>
  mind?.hiddenAgenda.id.startsWith('old_score:') ? mind.hiddenAgenda.id.split(':')[1] as FactionId : undefined;

const ENVY = 1.25;

/** How much more, or less, an idea appeals to this rival because of its agendas. 1 changes nothing. */
export const agendaLean = (state: GameState, me: FactionId, idea: Leaning): number => {
  const mind = state.rivalMinds?.[me];
  if (!mind) return 1;
  const zone = idea.zoneId ? state.zones[idea.zoneId] : undefined;
  const target = idea.target ?? (zone?.controller !== me ? zone?.controller ?? undefined : undefined);
  const known = { ...idea, target };
  const score = grudgeTarget(mind);
  const vendetta = score && target === score && (isWar(idea) || isBullying(idea.key)) ? 2
    : score && target === score && isTalk(idea.key) ? 0.5 : 1;
  // Somebody else's opera house looks best with one's own flag on it.
  const envy = zone && zone.controller !== me && landmarkIn(state, zone.id) && (takesGround(idea) || isWar(idea)) ? ENVY : 1;
  return envy * (PUBLIC[me]?.lean(known, zone, state, me) ?? 1)
    * (ruleOf(mind.hiddenAgenda.id)?.lean(known, zone, state, me) ?? 1) * vendetta;
};

/** How much more, or less, often this rival is ready to attack because of its hidden agenda. */
export const agendaWarlike = (state: GameState, me: FactionId): number => {
  const mind = state.rivalMinds?.[me];
  return mind ? ruleOf(mind.hiddenAgenda.id)?.warlike ?? 1 : 1;
};

/** True for a rival that secretly wants peace: it offers treaties to enemies too. */
export const seeksPeace = (state: GameState, me: FactionId): boolean => state.rivalMinds?.[me]?.hiddenAgenda.id === 'peacemaker';

const drawHidden = (state: GameState, me: FactionId): Agenda => {
  const id = pick(state, HIDDEN_AGENDAS.filter(key => HIDDEN[key].not !== me));
  const rule = HIDDEN[id];
  if (id !== 'old_score') return { id, name: rule.name, text: rule.text };
  const rival = AI_PROFILES[me].rivals[0];
  return { id: `${id}:${rival}`, name: rule.name, text: rule.text.replace('{rival}', named(state, rival)) };
};

/** Draws agendas for a new match, and for a saved one that has none. Safe to call again. */
export const ensureMinds = (state: GameState): void => {
  const minds = (state.rivalMinds ??= {});
  MAJORS.forEach(me => {
    const open = PUBLIC[me];
    if (me === state.playerFaction || minds[me] || !open) return;
    minds[me] = {
      publicAgenda: { id: open.id, name: open.name, text: open.text },
      hiddenAgenda: drawHidden(state, me),
      memory: [],
    };
  });
};

// ---------------------------------------------------------------- memory

const MEMORY_LIMIT = 5;
/** A memory loses one point of weight each time this many turns pass, and is gone at 0. */
const FADES_AFTER = 4;
const HOMELAND_FADES_AFTER = 7;

/** How each power carries a grudge, or a debt. Said after the fact, which is the same for all of them. */
const TEMPERS: Partial<Record<FactionId, Record<'thanks' | 'sulk' | 'rage', readonly string[]>>> = {
  usa: {
    thanks: ['There is talk of a hat with a name on it.', 'It has told everybody that this was its own idea.'],
    sulk: ['The matter has been raised at a rally, by name.', 'It says that it has forgotten all about it, daily.'],
    rage: ['A tariff has been found that fits.', 'The big marker is out, and so is the map.'],
  },
  russia: {
    thanks: ['The good tea has been put on. Nobody has said for whom.', 'A file has been moved to a warmer shelf.'],
    sulk: ['It has been filed under history, which is a busy department.', 'A long table has been ordered, and a short chair.'],
    rage: ['The file has its own room now.', 'Somebody has asked for the old map, the large one.'],
  },
  china: {
    thanks: ['The next five-year plan has a kind footnote.', 'A panda has been mentioned, but not promised.'],
    sulk: ['A committee has been told not to forget. It has never been told anything else.', 'It is not angry. It has merely started counting.'],
    rage: ['The timetable has a new line in it, in red.', 'The feelings of a whole ministry have been hurt, in alphabetical order.'],
  },
  eu: {
    thanks: ['A working lunch has been upgraded to a lunch.', 'It is in the minutes, in the good font.'],
    sulk: ['The complaint is being translated, one language at a time.', 'A working group will be disappointed until further notice.'],
    rage: ['All twenty-seven agreed on something, and it was this.', 'The letter is strongly worded, and the stamp is already on it.'],
  },
};

/** Always the same line for the same thing. */
const lineFor = (key: string, lines: readonly string[]): string =>
  lines[[...key].reduce((sum, letter) => sum + letter.charCodeAt(0), 0) % lines.length];

/** What it does from now on, and then how it sounds from the outside. */
const effectOf = (state: GameState, me: FactionId, m: Omit<Memory, 'effect'>): string => {
  const them = m.about === state.playerFaction ? 'you' : named(state, m.about);
  const lost = m.lostZone && state.zones[m.lostZone]?.name;
  const temper = TEMPERS[me];
  const say = (fact: string, mood: 'thanks' | 'sulk' | 'rage'): string => (temper ? `${fact} ${lineFor(m.text, temper[mood])}` : fact);
  if (m.kind === 'favour') return say(m.weight >= 2
    ? `Offers ${them} treaties sooner and is slower to attack ${them}.` : `Slightly slower to move against ${them}.`, 'thanks');
  if (m.weight >= 3) return say(`Goes after ${them} first${lost ? `, wants ${lost} back` : ''} and offers ${them} no treaty.`, 'rage');
  if (m.weight >= 2) return say(`Offers ${them} no treaty and is quicker to attack ${them}${lost ? ` to win back ${lost}` : ''}.`, 'rage');
  return say(lost ? `Wants ${lost} back.` : `Slightly quicker to move against ${them}.`, 'sulk');
};

type Deed = Pick<Memory, 'about' | 'kind' | 'text' | 'weight' | 'lostZone'>;

/** Ways of answering a crisis or an offer that the other side would remember. */
const CRISIS_DEEDS: Record<string, [kind: Memory['kind'], weight: number, rest: string]> = {
  depth_charge: ['slight', 1, 'threatened its submarine'],
  weapons_lock: ['slight', 1, 'aimed at its aircraft'],
  warning_shots: ['slight', 1, 'fired warning shots at it'],
  military_response: ['slight', 2, 'struck back at it in a crisis'],
  negotiate_release: ['favour', 1, 'settled a spy affair with it quietly'],
  diplomatic_channel: ['favour', 1, 'settled a border incident with it quietly'],
  lights_on: ['slight', 1, 'filmed its submarine'],
  send_photograph: ['favour', 1, 'kept quiet about its submarine'],
  respect_court: ['slight', 1, 'left its ship in chains'],
  lose_key: ['favour', 2, 'let its arrested ship slip away'],
  pay_bill: ['favour', 1, 'paid the bill for its arrested ship'],
  open_cafe: ['slight', 1, 'opened a café on its ship'],
};
const OFFER_DEEDS: [ending: string, kind: Memory['kind'], weight: number, rest: string][] = [
  ['tow it to safety', 'favour', 2, 'towed its crippled ship to safety'],
  ['board it under salvage law', 'slight', 2, 'boarded its crippled ship'],
  ['send a helicopter now', 'favour', 2, 'rescued its people from the ice'],
  ['hand it back quietly', 'favour', 1, 'handed back its lost drone'],
  ['let a relief convoy through', 'favour', 1, 'let its relief convoy through'],
  ['lend them a ship', 'favour', 1, 'lent it a ship'],
];

const isHome = (zoneId: string, faction: FactionId): boolean => ZONES[zoneId]?.controller === faction;

/** What an event means to this rival, or null when it does not care or could not know who was behind it. */
const judge = (state: GameState, me: FactionId, evt: GameEvt): Deed | null => {
  const { actor, target, zoneId } = evt;
  if (actor === 'world') return null;
  const profile = AI_PROFILES[me];
  const zone = zoneId ? state.zones[zoneId]?.name ?? '' : '';
  // Signing takes two, so a signature by this rival is also something the other side did for it.
  const signed = (evt.kind === 'policy' && evt.data.actionId === 'propose_treaty' && evt.data.accepted)
    || (evt.kind === 'deal' && evt.data.status === 'signed');
  const about = actor === me && signed && target ? target : actor;
  if (about === me) return null;
  const who = about === state.playerFaction ? 'You' : state.factions[about].shortName;
  const deed = (kind: Memory['kind'], weight: number, rest: string, lostZone?: string): Deed =>
    ({ about, kind, weight, text: `${who} ${rest}`, ...(lostZone ? { lostZone } : {}) });
  const wanted = (id: string): boolean => profile.expansionTargets.slice(0, 2).includes(id);

  switch (evt.kind) {
    case 'capture': {
      const from = evt.data.previousOwner;
      // The people chose. It hurts and the zone is wanted back, but nobody was attacked.
      if (evt.data.peaceful) {
        if (from === me) return deed('slight', 1, `won the vote in ${zone} against it`, zoneId);
        return wanted(zoneId!) ? deed('slight', 1, `won over ${zone}, which it wanted`) : null;
      }
      if (from === me) {
        return isHome(zoneId!, me) ? deed('slight', 3, `took ${zone}, part of its homeland`, zoneId)
          : deed('slight', 2, `took ${zone} from it`, zoneId);
      }
      if (from && profile.allies.includes(from) && from !== about && isHome(zoneId!, from))
        return deed('slight', 1, `took ${zone} from ${named(state, from)}, its friend`);
      if (wanted(zoneId!)) return deed('slight', 1, `took ${zone}, which it wanted`);
      return from && profile.rivals.includes(from) ? deed('favour', 1, `took ${zone} from ${named(state, from)}, its rival`) : null;
    }
    case 'support':
      return target === me && (evt.data.status === 'started' || evt.data.status === 'grew')
        ? deed('slight', 1, `campaigned against it in ${zone}`) : null;
    case 'claim':
      return wanted(zoneId!) ? deed('slight', 1, `claimed ${zone}, which it wanted`) : null;
    case 'battle': {
      if (target !== me || evt.data.captured) return null;
      if ((state.brokenTreaties ?? []).some(b => b.turn === evt.turn && b.by === about && b.with === me))
        return deed('slight', 3, `broke a treaty to attack ${zone}`);
      const provoked = [...(state.log ?? []), ...(state.eventQueue ?? [])]
        .some(e => e.kind === 'battle' && e.actor === me && e.target === about && e.turn >= state.turn - 3);
      return provoked ? deed('slight', 1, `fought it at ${zone}`) : deed('slight', 2, `struck first, at ${zone}`);
    }
    case 'sanction':
      if (target !== me) return null;
      return evt.data.status === 'imposed' ? deed('slight', 2, 'imposed sanctions on it') : deed('favour', 1, 'lifted sanctions on it');
    case 'deal':
      if (target !== me && actor !== me) return null;
      if (evt.data.status === 'cancelled') return deed('slight', 2, 'broke off a trade deal with it');
      return signed ? deed('favour', 1, 'signed a trade deal with it') : null;
    case 'policy':
      if (signed) return target === me || actor === me ? deed('favour', 2, 'signed a treaty with it') : null;
      if (target !== me) return null;
      if (evt.data.actionId === 'show_of_force') return deed('slight', 1, 'made a show of force against it');
      if (evt.data.actionId === 'diplomatic_protest') return deed('slight', 1, 'accused it before the world');
      if (evt.data.actionId === 'military_exercise') return deed('slight', 1, 'held an exercise aimed at it');
      if (evt.data.actionId === 'give_notice') return deed('slight', 1, 'gave notice on a treaty with it');
      // Nobody can hold a grudge over a campaign that was never traced.
      return evt.data.actionId === 'influence_campaign' && !evt.data.accepted
        ? deed('slight', 2, 'ran a secret campaign against it') : null;
    case 'zone_action':
      if (target !== me) return null;
      if (evt.data.actionId === 'blockade') return deed('slight', 2, `blockaded ${zone}`);
      if (evt.data.actionId === 'pressure') return deed('slight', 1, `put pressure on it over ${zone}`);
      if (evt.data.actionId === 'invest') return deed('favour', 1, `invested in ${zone}`);
      return evt.data.actionId === 'negotiate' ? deed('favour', 1, `opened talks with it over ${zone}`) : null;
    case 'nuclear':
      return target === me && READINESS_ORDER.indexOf(evt.data.to) > READINESS_ORDER.indexOf(evt.data.from)
        ? deed('slight', 3, 'raised a nuclear alert against it') : null;
    case 'crisis_resolved': {
      // The friend that called is in the name of the crisis. In matches from before that it was always the same one.
      if (evt.data.crisisId.startsWith('crisis_ally')) {
        const ally = callerOf(evt.data.crisisId) ?? { russia: 'china', china: 'russia' }[about as string];
        if (ally !== me) return null;
        if (evt.data.choiceId === 'full_support') return deed('favour', 2, 'came to its aid in a crisis');
        return evt.data.choiceId === 'limited_support' ? null : deed('slight', 2, 'left it alone in a crisis');
      }
      const known = target === me ? CRISIS_DEEDS[evt.data.choiceId] : undefined;
      return known ? deed(...known) : null;
    }
    case 'opportunity': {
      if (target !== me || evt.data.status !== 'taken') return null;
      const known = OFFER_DEEDS.find(([ending]) => evt.title.endsWith(ending));
      return known ? deed(known[1], known[2], known[3]) : null;
    }
    case 'project':
      return evt.data.status === 'finished' && (state.grandProjects ?? []).some(p => p.id === evt.data.projectId && (p.paid[me] ?? 0) > 0)
        ? deed('slight', 1, 'finished a grand project it was building too') : null;
    default:
      return null;
  }
};

/** What two rivals do to each other in public. The rest is between them. */
const isOpen = (evt: GameEvt): boolean =>
  ['capture', 'claim', 'battle', 'sanction', 'project', 'nuclear', 'support'].includes(evt.kind)
  || (evt.kind === 'deal' && evt.data.status === 'signed')
  || (evt.kind === 'policy' && evt.data.actionId === 'propose_treaty');

const noteId = (evt: GameEvt): string => `memory_${evt.id}`;

/** Adds what is new in these events to one rival's memory. Returns the new entries. */
const remember = (state: GameState, me: FactionId, events: GameEvt[]): Memory[] => {
  const mind = state.rivalMinds?.[me];
  if (!mind) return [];
  const fresh: Memory[] = [];
  for (const evt of events) {
    if (mind.memory.some(m => m.id === noteId(evt))) continue;
    const deed = judge(state, me, evt);
    if (!deed) continue;
    const secret = deed.about !== state.playerFaction && !isOpen(evt) && !evt.seen;
    const base = { ...deed, id: noteId(evt), turn: evt.turn, ...(secret ? { secret: true as const } : {}) };
    const memory: Memory = { ...base, effect: effectOf(state, me, base) };
    // The same deed done again is one memory, as fresh as the last time.
    mind.memory = [memory, ...mind.memory.filter(m => m.about !== memory.about || m.text !== memory.text)];
    fresh.push(memory);
  }
  if (mind.memory.length > MEMORY_LIMIT) {
    const kept = [...mind.memory].sort((a, b) => b.weight - a.weight || b.turn - a.turn).slice(0, MEMORY_LIMIT);
    mind.memory = mind.memory.filter(m => kept.includes(m));
  }
  mind.memory.sort((a, b) => b.turn - a.turn || b.weight - a.weight);
  return fresh.filter(m => mind.memory.includes(m));
};

const fade = (state: GameState, me: FactionId): void => {
  const mind = state.rivalMinds?.[me];
  if (!mind) return;
  mind.memory = mind.memory.flatMap((m): Memory[] => {
    // A zone it has won back is no longer a grievance.
    if (m.lostZone && state.zones[m.lostZone]?.controller === me) return [];
    const age = state.turn - m.turn;
    const step = m.lostZone && isHome(m.lostZone, me) ? HOMELAND_FADES_AFTER : FADES_AFTER;
    if (age === 0 || age % step !== 0) return [m];
    const older = { ...m, weight: m.weight - 1 };
    return older.weight > 0 ? [{ ...older, effect: effectOf(state, me, older) }] : [];
  });
};

/** From about -10 (did it great favours) to 15 (did it great harm), as this rival sees the other power. */
export const grievance = (state: GameState, me: FactionId, about: FactionId): number =>
  (state.rivalMinds?.[me]?.memory ?? [])
    .filter(m => m.about === about)
    .reduce((sum, m) => sum + (m.kind === 'slight' ? 3 : -3) * m.weight, 0);

/** The heaviest live slight, 0 to 3. From 2 on this rival offers no treaty and treats the other as an enemy. */
export const worstSlight = (state: GameState, me: FactionId, about: FactionId): number =>
  Math.max(0, ...(state.rivalMinds?.[me]?.memory ?? [])
    .filter(m => m.about === about && m.kind === 'slight').map(m => m.weight));

/** True while a favour from this power is fresh enough to be returned. */
export const owesFavour = (state: GameState, me: FactionId, about: FactionId): boolean =>
  (state.rivalMinds?.[me]?.memory ?? []).some(m => m.about === about && m.kind === 'favour' && m.weight >= 2);

/** True while this rival remembers that this zone was taken from it. */
export const wantsBack = (state: GameState, me: FactionId, zoneId: string): boolean =>
  (state.rivalMinds?.[me]?.memory ?? []).some(m => m.lostZone === zoneId);

/** Called by resolveTurn after runRivals: turns what happened this turn into memories. */
export const rememberTurn = (state: GameState): void => {
  ensureMinds(state);
  const events = eventsThisTurn(state);
  (Object.keys(state.rivalMinds!) as FactionId[]).forEach(me => {
    fade(state, me);
    remember(state, me, events);
    const mind = state.rivalMinds![me]!;
    if (reportsOn(state, me) >= REPORTS_TO_REVEAL) mind.revealed = true;
  });
  state.brokenTreaties = (state.brokenTreaties ?? []).filter(b => b.turn >= state.turn);
};

/** Votes are counted after everyone has acted, so rivals learn of them on their own. Called by resolveTurn right after stepCampaigns. */
export const rememberVotes = (state: GameState): void => {
  const votes = eventsThisTurn(state).filter(e => e.kind === 'capture' && e.data.peaceful);
  if (votes.length === 0) return;
  (Object.keys(state.rivalMinds ?? {}) as FactionId[]).forEach(me => remember(state, me, votes));
};

// ---------------------------------------------------------------- reactions

export interface Reaction {
  by: FactionId;
  mood: 'pleased' | 'angry';
}

/** Reactions in one turn, all rivals together. More would drown the news of what they do. */
const REACTIONS_PER_TURN = 2;

/**
 * Rivals learn what the player did in the turn that is ending, before they decide anything.
 * Returns who answers, the most deeply touched first. Each says so with announceReaction when its turn comes.
 */
export const takeNotice = (state: GameState): (Reaction & { memory: Memory })[] => {
  const player = state.playerFaction;
  const deeds = eventsThisTurn(state).filter(e => e.actor === player);
  if (deeds.length === 0) return [];
  return (Object.keys(state.rivalMinds ?? {}) as FactionId[])
    .flatMap(by => {
      const memory = remember(state, by, deeds)
        .filter(m => m.about === player)
        .sort((a, b) => b.weight - a.weight || (a.kind === 'slight' ? -1 : 1))[0];
      return memory ? [{ by, mood: memory.kind === 'slight' ? 'angry' as const : 'pleased' as const, memory }] : [];
    })
    .sort((a, b) => b.memory.weight - a.memory.weight || a.by.localeCompare(b.by))
    .slice(0, REACTIONS_PER_TURN);
};

/** The first words of a reaction, by how deep it goes. {deed} follows, with the place. */
type Depth = 'noted' | 'grateful' | 'objects' | 'hurt' | 'furious';
const REACTIONS: Partial<Record<FactionId, Record<Depth, readonly string[]>>> = {
  usa: {
    noted: ['The USA gives you a thumbs up, the big one', 'The USA calls you classy, twice', 'The USA may name a parking space after you'],
    grateful: ['The USA loves you today', 'The USA says that you are the best, after itself'],
    objects: ['The USA calls it very unfair', 'The USA puts you on a list', 'The USA saw it on television and is typing'],
    hurt: ['The USA says that this is a disaster for you', 'The USA has cancelled a golf game over this'],
    furious: ['The USA is typing in capitals', 'The USA has thrown a perfectly good map'],
  },
  russia: {
    noted: ['Russia nods, slowly', 'Russia opens a second file on you, a thin one', 'Russia says nothing, warmly'],
    grateful: ['Russia pours you a tea and drinks from it first', 'Russia will remember this kindly, and has the paperwork'],
    objects: ['Russia raises one eyebrow', 'Russia is not surprised, and says so for an hour', 'Russia moves your chair to the far end'],
    hurt: ['Russia speaks more quietly than before', 'Russia has underlined your name'],
    furious: ['Russia has stopped blinking', 'Russia is reading out history from the beginning'],
  },
  china: {
    noted: ['China finds this constructive', 'China sends a fruit basket with an agenda', 'China moves you up one line in the report'],
    grateful: ['China is deeply moved, by eleven officials', 'China applauds for nineteen seconds'],
    objects: ['China has opened a drawer with your name on it', 'China finds this regrettable, on a scale it has not published', 'China reminds you of the map'],
    hurt: ['China will review the tea arrangements', 'China has lowered your chair'],
    furious: ['China has run out of polite words', 'China cancels your panda'],
  },
  eu: {
    noted: ['The EU welcomes this in twenty-four languages', 'The EU enters you in the minutes, favourably', 'The EU offers you a biscuit'],
    grateful: ['The EU is moved, and has voted to be', 'The EU names a corridor after you'],
    objects: ['The EU is concerned', 'The EU sends you a form', 'The EU objects, reserves its rights and asks about lunch'],
    hurt: ['The EU is deeply concerned', 'The EU has set up a working group about you'],
    furious: ['The EU has left out the "Dear"', 'The EU is united, and you did that'],
  },
};
const PLAIN_REACTIONS: Record<Depth, string> = {
  noted: '{who} takes note', grateful: '{who} is grateful', objects: '{who} objects', hurt: '{who} will not forget this', furious: '{who} is furious',
};

export const announceReaction = (state: GameState, { by, mood, memory }: Reaction & { memory: Memory }): void => {
  const name = state.factions[by].shortName;
  const cause = memory.text;
  const deed = cause.charAt(0).toLowerCase() + cause.slice(1);
  const depth: Depth = mood === 'angry'
    ? memory.weight >= 3 ? 'furious' : memory.weight === 2 ? 'hurt' : 'objects'
    : memory.weight >= 2 ? 'grateful' : 'noted';
  const words = REACTIONS[by]?.[depth] ?? [PLAIN_REACTIONS[depth].replace('{who}', name)];
  emit(state, {
    kind: 'reaction', actor: by, target: state.playerFaction, importance: 2,
    // Turn by turn the next one, so that two quarrels in a row do not sound alike.
    title: `${words[state.turn % words.length]}: ${deed}`,
    text: memory.effect,
    data: { by, mood, cause },
  });
};

// ---------------------------------------------------------------- intents

/** Every zone belongs to one of five regions. This is all the player learns without intelligence. */
const REGIONS: [name: string, zones: string[]][] = [
  ['in the central Arctic', ['north_pole', 'lomonosov_ridge', 'high_arctic_west', 'high_arctic_east']],
  ['along the Russian coast', ['murmansk', 'kara', 'laptev', 'east_siberian', 'chukchi_ru', 'nsr_west', 'nsr_east']],
  ['off North America', ['alaska', 'beaufort_us', 'bering_us', 'beaufort_ca', 'canadian_archipelago', 'nwp_west', 'nwp_east']],
  ['around Greenland', ['greenland_north', 'greenland_south', 'greenland_east', 'fram_strait', 'giuk_gap']],
  ['in Norwegian waters', ['svalbard', 'barents_no', 'norwegian_sea']],
];

export const regionOf = (zoneId: string): string => REGIONS.find(([, zones]) => zones.includes(zoneId))?.[0] ?? 'in the Arctic';

/** Each begins with "is" or "has", because announceChange puts it into the past, and each reads on into a region. */
const ROUGH: Record<IntentKind, string> = {
  expand: 'is measuring the curtains for new territory', strike: 'is preparing to use force', build: 'is building up its forces',
  fortify: 'is piling up sandbags and calling it a beach', court: 'is ironing a shirt for talks', pressure: 'is about to lean on somebody',
  invest: 'is about to pay for something with a view', project: 'is passing the hat round for a grand project', contest: 'has its eye on a prize',
  campaign: 'is handing out soup to another power\'s voters', consolidate: 'is tidying its own house',
};

const roughText = (state: GameState, by: FactionId, intent: Intent): string =>
  `${state.factions[by].shortName} ${ROUGH[intent.kind]}${intent.zoneId ? ` ${regionOf(intent.zoneId)}` : ''}.`;

/** Reports on a rival, or on zones of its own, that bring its hidden agenda to light. */
export const REPORTS_TO_REVEAL = 2;

const isReportOn = (state: GameState, evt: GameEvt, faction: FactionId): boolean =>
  evt.kind === 'intel' && evt.actor === state.playerFaction && evt.target === faction;

const reportsOn = (state: GameState, faction: FactionId): number =>
  [...(state.log ?? []), ...(state.eventQueue ?? [])].filter(e => isReportOn(state, e, faction)).length;

/** An intelligence report on this rival, or on a zone of its own, from this turn or the last. */
const hasFreshReport = (state: GameState, faction: FactionId): boolean => {
  const log = state.log ?? [];
  for (let i = log.length - 1; i >= 0 && log[i].turn >= state.turn - 1; i--) if (isReportOn(state, log[i], faction)) return true;
  return false;
};

/** Whether the player knows exactly what this rival is about to do. */
const knowsExactly = (state: GameState, by: FactionId, intent: Intent): boolean =>
  !intent.move || hasFreshReport(state, by) || (!!intent.zoneId && canSee(state, state.playerFaction, intent.zoneId));

export const rivalView = (state: GameState, faction: FactionId): RivalView => {
  const mind = faction === state.playerFaction ? undefined : state.rivalMinds?.[faction];
  if (!mind) return { faction, publicAgenda: null, hiddenAgenda: null, memory: [], intent: null, reportsMissing: 0 };
  const reports = reportsOn(state, faction);
  const found = mind.revealed || reports >= REPORTS_TO_REVEAL;
  const { intent } = mind;
  // An intent belongs to one turn. Once that turn is over it says nothing any more.
  const current = intent && intent.turn === state.turn && !state.outcome ? intent : undefined;
  const exact = !!current && knowsExactly(state, faction, current);
  return {
    faction,
    publicAgenda: mind.publicAgenda,
    hiddenAgenda: found ? mind.hiddenAgenda : null,
    memory: mind.memory.filter(m => !m.secret),
    reportsMissing: found ? 0 : REPORTS_TO_REVEAL - reports,
    intent: !current ? null : exact
      ? { kind: current.kind, text: current.text, detail: 'exact',
          ...(current.zoneId ? { zoneId: current.zoneId } : {}), ...(current.target ? { target: current.target } : {}) }
      : { kind: current.kind, text: roughText(state, faction, current), detail: 'rough' },
  };
};

/**
 * The line about the next move in an intelligence report, so that report, map and dossier always agree.
 * `onThem` is true for a report on this rival or one of its zones: such a report makes the move known exactly.
 * Null for a power that never shows a move.
 */
export const intentReport = (state: GameState, faction: FactionId, onThem: boolean): string | null => {
  const mind = faction === state.playerFaction ? undefined : state.rivalMinds?.[faction];
  if (!mind) return null;
  const { intent } = mind;
  if (!intent || intent.turn !== state.turn || state.outcome) return `${state.factions[faction].shortName} has not settled on a next move.`;
  if (onThem || knowsExactly(state, faction, intent)) return `Next move: ${intent.text}`;
  return `Next move: ${roughText(state, faction, intent)} The exact plan stays hidden. A report on ${named(state, faction)} would show it.`;
};

/** Called by resolveTurn when the new turn has begun: every rival settles on its next move. */
export const chooseIntents = (state: GameState): void => {
  ensureMinds(state);
  if (state.outcome) return;
  const order = Object.keys(state.rivalMinds!) as FactionId[];
  // Someone else starts every turn, so nobody always has first pick.
  order.map((_, i) => order[(i + state.turn) % order.length]).forEach(by => {
    const mind = state.rivalMinds![by]!;
    const next = planNextMove(state, by);
    mind.temper = next.temper;
    mind.intent = next.intent;
  });
};

/** Why a shown move did not happen. `exact` words name zones and powers, `rough` ones only what everybody may hear. */
export interface ChangeOfMind {
  exact: string;
  rough: string;
}

/** Tells the player that a move it had been shown is off, in no more detail than it was shown. */
export const announceChange = (state: GameState, by: FactionId, intent: Intent, why: ChangeOfMind): void => {
  const name = state.factions[by].shortName;
  const exact = knowsExactly(state, by, intent);
  const plan = (exact ? intent.text : roughText(state, by, intent)).replace(`${name} is `, `${name} was `).replace(`${name} has `, `${name} had `);
  emit(state, {
    kind: 'intent', actor: by, target: state.playerFaction, importance: 1,
    ...(exact && intent.zoneId ? { zoneId: intent.zoneId } : {}),
    title: `${name} changes its plans`,
    text: `${plan} ${exact ? why.exact : why.rough}`,
    data: { by, status: 'changed' },
  });
};
