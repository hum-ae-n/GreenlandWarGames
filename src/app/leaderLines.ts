import type { FactionId, GameState, TensionLevel } from '../types/game';
import type { LeaderId, PortraitMood } from '../components/PixelArt';
import { ZONES } from '../data/zones';
import { LINES, OPENINGS, STANCE, TALK } from '../features/leaders/lines';
import type { Cause } from '../features/leaders/lines';
import type { GameEvt } from '../game/events';
import { GRAND_PROJECTS } from '../game/grandProjects';
import { getLeaderForFaction, getLeaderReaction } from '../game/leaders';
import { rivalView } from '../game/rivalMind';
import type { GameSession } from '../game/session';
import { endName, MAJOR_POWERS } from '../game/victory';
import { cosmeticPick, cosmeticRandom } from '../utils/random';
import type { LeaderTone, Moment } from './moments';

/**
 * What leaders say. Nobody speaks without a cause: every automatic line answers one event the player knows about,
 * names it, and is used once in a match. The words are in features/leaders/lines.ts.
 */

// ---------------------------------------------------------------- names as they are spoken

const upper = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);
const lower = (text: string): string => (text.startsWith('Arctic') ? text : text.charAt(0).toLowerCase() + text.slice(1));

/** "Kara Sea" is "the Kara Sea" in a sentence, and nobody says the brackets of "Chukchi Sea (RU)". */
export const spokenZone = (name: string): string => {
  const plain = name.replace(/ \([A-Z]+\)$/, '');
  return /(Sea|Pole|Ridge|Coast|Strait|Gap|Archipelago)$|Route|Passage/.test(plain) ? `the ${plain}` : plain;
};

/** "Full Trade Embargo against Russia" is "full trade embargoes". The lines treat sanctions as many. */
const spokenSanction = (name: string): string => {
  const plain = name.split(' against ')[0].toLowerCase();
  return plain.endsWith('s') ? plain : plain.endsWith('o') ? `${plain}es` : `${plain}s`;
};

/** The same for a zone somewhere inside a longer text. */
const withSpokenZone = (text: string): string => {
  const zone = Object.values(ZONES).find(({ name }) => text.includes(name));
  return zone ? text.replace(zone.name, spokenZone(zone.name)) : text;
};

/** "Energy Contract with Russia" is "energy contract"; a joint venture keeps the name of its zone. */
const spokenDeal = (name: string): string =>
  name.includes(' with ') ? name.split(' with ')[0].toLowerCase() : withSpokenZone(lower(name));

/** Memories speak about the rival as "it". Here the rival speaks for itself, or the heading speaks about its people. */
const inPerson = (deed: string, [they, them, their]: readonly string[]): string => deed
  .replace(/\.$/, '')
  .replace(/\bit was\b/g, `${they} were`).replace(/\bit (?=want)/g, `${they} `)
  .replace(/\bits\b/g, their).replace(/\bit\b/g, them);

const inFirstPerson = (deed: string): string => inPerson(withSpokenZone(deed), ['we', 'us', 'our']);
/** For headings: "You took Kara Sea from them". */
export const inThirdPerson = (deed: string): string => inPerson(deed, ['they', 'them', 'their']);

const fill = (line: string, x: string): string => line.replace(/\{x\}/g, x).replace(/\{X\}/g, upper(x));

// ---------------------------------------------------------------- what was said before

interface Spoken {
  match: string;
  used: string[];
  /** The last answer, so that the same deed is not answered twice. */
  last?: { leader: LeaderId; cause: Cause; turn: number };
}

const KEY = 'arctic_dominion_spoken';
let spoken: Spoken = { match: '', used: [] };

const save = (): void => {
  try {
    localStorage.setItem(KEY, JSON.stringify(spoken));
  } catch {
    // Without storage a line may come back after a reload, and nothing else is lost.
  }
};

/** Lines used in this match. A match that is resumed after a reload keeps its list. */
const memoryOf = ({ rng, playerFaction }: GameState): Spoken => {
  const match = `${playerFaction}:${rng?.seed ?? 0}`;
  if (spoken.match === match) return spoken;
  spoken = { match, used: [] };
  try {
    const kept = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Spoken | null;
    if (kept?.match === match && Array.isArray(kept.used)) spoken = kept;
  } catch {
    // The same: start with an empty list.
  }
  return spoken;
};

const forget = (): void => {
  spoken = { match: '', used: [] };
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Nothing was kept.
  }
};

// ---------------------------------------------------------------- moments

/** The face that goes with a line. */
export const TONE_MOODS: Record<LeaderTone, PortraitMood> = {
  greeting: 'pleased', negotiation: 'neutral', taunt: 'pleased', victory: 'pleased', threat: 'angry', defeat: 'angry',
};

let lineCount = 0;

/** What each line is about, for the heading over it. Only recent ones are kept. */
const subjects = new Map<string, string>();
const SUBJECT_LIMIT = 40;

const noteSubject = (message: string, about: string): void => {
  subjects.set(message, about);
  if (subjects.size > SUBJECT_LIMIT) subjects.delete(subjects.keys().next().value!);
};

/** The heading for a line, such as "Kara Sea". Undefined when it was not written here. */
export const aboutLine = (message: string): string | undefined => subjects.get(message);

/** Without a message this is a leader's answer to what the player chose in a crisis. */
export const leaderMoment = (leaderId: LeaderId, tone: LeaderTone, message?: string): Moment => {
  const text = message ?? getLeaderReaction(leaderId, tone);
  if (message === undefined) noteSubject(text, 'Your answer to the crisis');
  return { key: `leader:${++lineCount}`, kind: 'leader', leaderId, tone, message: text };
};

const speak = (leaderId: LeaderId, tone: LeaderTone, message: string, about: string): Moment => {
  noteSubject(message, about);
  return leaderMoment(leaderId, tone, message);
};

const POWER_NAMES: Partial<Record<FactionId, string>> = {
  usa: 'America', russia: 'Russia', china: 'China', eu: 'Europe',
};

/** Opens a match, so everything may be said again. */
export const greetingFor = (faction: FactionId): Moment => {
  forget();
  const speaker: LeaderId = faction === 'russia' || faction === 'china' ? 'trump' : 'putin';
  const lines = OPENINGS[faction];
  if (!lines) return speak(speaker, 'greeting', getLeaderReaction(speaker, 'greeting'), 'The race begins');
  return speak(speaker, 'greeting', fill(cosmeticPick(lines), POWER_NAMES[faction]!), 'The race begins');
};

// ---------------------------------------------------------------- talking

const TONE_BY_TENSION: Record<TensionLevel, LeaderTone> = {
  cooperation: 'greeting',
  competition: 'negotiation',
  confrontation: 'threat',
  crisis: 'threat',
  conflict: 'threat',
};

/** How often the player has called each power, so that the next call is about something else. */
const calls = new Map<string, number>();

/** The player asked to speak with a rival: it talks about what it remembers, how things stand, or what it wants. */
export const talkTo = (game: GameState, faction: FactionId): Moment | null => {
  const leaderId = getLeaderForFaction(faction);
  if (!leaderId) return null;
  const level = game.relations.find(
    r => r.factions.includes(faction) && r.factions.includes(game.playerFaction),
  )?.tensionLevel ?? 'competition';
  const tone = TONE_BY_TENSION[level];
  const view = rivalView(game, faction);
  const talk = TALK[leaderId];
  const memory = view.memory
    .filter(m => m.about === game.playerFaction)
    .sort((a, b) => b.weight - a.weight || b.turn - a.turn)[0];

  const key = `${game.rng?.seed}:${faction}`;
  const count = calls.get(key) ?? 0;
  calls.set(key, count + 1);
  /** Each round of calls takes the next variant. */
  const say = (lines: readonly string[], x: string, topics: number): string =>
    fill(lines[Math.floor(count / topics) % lines.length], x);

  const topics: ((n: number) => Moment)[] = [];
  if (memory && talk) {
    const lines = memory.kind === 'slight' ? talk.slight : talk.favour;
    topics.push(n => speak(
      leaderId, memory.kind === 'slight' ? 'threat' : 'greeting', say(lines, inFirstPerson(memory.text), n), inThirdPerson(memory.text),
    ));
  }
  const stance = STANCE[leaderId]?.[level];
  if (stance) topics.push(n => speak(leaderId, tone, upper(say(stance, level, n)), `Relations: ${level}`));
  if (talk && view.publicAgenda) {
    const { name } = view.publicAgenda;
    topics.push(n => speak(leaderId, tone === 'threat' ? 'negotiation' : tone, say(talk.agenda, name, n), `Their plan: ${name}`));
  }
  if (topics.length === 0) return speak(leaderId, tone, getLeaderReaction(leaderId, tone), `Relations: ${level}`);
  return topics[count % topics.length](topics.length);
};

// ---------------------------------------------------------------- lines with a cause

interface Occasion {
  leader: LeaderId;
  cause: Cause;
  /** The thing the line names, as it is spoken. */
  x: string;
  about: string;
}

const TONES: Record<Cause, LeaderTone> = {
  angry: 'threat', pleased: 'greeting', won: 'victory', lost: 'defeat', beaten: 'defeat', held: 'taunt',
  massing: 'taunt', torn: 'defeat', quit: 'negotiation', treaty: 'greeting', hit: 'defeat', hitting: 'threat',
  raced: 'victory', outraced: 'defeat', prize: 'victory', outprized: 'defeat', closing: 'victory',
  watch: 'negotiation', fell: 'negotiation',
};

/** Most deserving first. An answer to what the player did comes before all else. */
const RANK: Cause[] = [
  'angry', 'pleased', 'won', 'lost', 'torn', 'quit', 'treaty', 'hit', 'hitting', 'raced', 'outraced',
  'prize', 'outprized', 'closing', 'beaten', 'held', 'massing',
];

/** What a leader answers on the spot, before the turn has ended. */
const PLAYER_DEEDS: Cause[] = ['lost', 'held', 'torn', 'hit', 'outraced'];

const occasionsIn = (game: GameState, events: GameEvt[]): Occasion[] => {
  const me = game.playerFaction;
  const list: Occasion[] = [];
  const add = (faction: FactionId | 'world' | null | undefined, cause: Cause, x: string, about: string): void => {
    const leader = faction && faction !== 'world' && faction !== me ? getLeaderForFaction(faction) : null;
    if (leader) list.push({ leader, cause, x, about });
  };
  const addZone = (faction: FactionId | null | undefined, cause: Cause, zoneId: string | undefined, about?: string): void => {
    const name = zoneId && game.zones[zoneId]?.name;
    if (name) add(faction, cause, spokenZone(name), about ?? name);
  };
  /** The rival with the most to say about something the player won. */
  const runnerUp = (score: Partial<Record<FactionId, number>> = {}): FactionId =>
    MAJOR_POWERS.filter(f => f !== me).sort((a, b) =>
      (score[b] ?? 0) - (score[a] ?? 0) || game.factions[b].victoryPoints - game.factions[a].victoryPoints)[0];

  for (const evt of events) {
    const mine = evt.actor === me;
    // What rivals do to each other is their business: they talk to the player about the player.
    const between = mine || evt.target === me;
    const other = mine ? evt.target : evt.actor === 'world' ? undefined : evt.actor;
    switch (evt.kind) {
      case 'reaction': {
        // "You finished a grand project" can be said by its name.
        const built = evt.data.cause.includes('finished a grand project')
          && game.grandProjects?.find(p => p.owner === me && (p.finishedTurn ?? 0) >= evt.turn - 1);
        const project = built && GRAND_PROJECTS.find(p => p.id === built.id);
        if (project) add(evt.data.by, 'outraced', lower(project.name), project.name);
        else add(evt.data.by, evt.data.mood, inFirstPerson(evt.data.cause), inThirdPerson(evt.data.cause));
        break;
      }
      case 'capture':
        if (mine) addZone(evt.data.previousOwner, 'lost', evt.zoneId);
        else if (evt.data.previousOwner === me) addZone(other, 'won', evt.zoneId);
        break;
      case 'battle':
        if (between && evt.data.operation === 'invasion' && !evt.data.success) addZone(other, mine ? 'held' : 'beaten', evt.data.zoneId);
        break;
      case 'deal':
        if (between && evt.data.status === 'cancelled')
          add(other, mine ? 'torn' : 'quit', spokenDeal(evt.data.dealName), evt.data.dealName);
        break;
      case 'policy': {
        // The treaty is named in the headline only.
        const treaty = evt.data.actionId === 'propose_treaty' && evt.data.accepted && / sign the (.+)$/.exec(evt.title)?.[1];
        if (between && treaty) add(other, 'treaty', treaty, treaty);
        break;
      }
      case 'sanction':
        if (between && evt.data.status === 'imposed')
          add(other, mine ? 'hit' : 'hitting', spokenSanction(evt.data.sanctionName), evt.data.sanctionName);
        break;
      case 'project': {
        const project = GRAND_PROJECTS.find(p => p.id === evt.data.projectId);
        if (!project || evt.data.status !== 'finished') break;
        const paid = game.grandProjects?.find(p => p.id === project.id)?.paid;
        add(mine ? runnerUp(paid) : other, mine ? 'outraced' : 'raced', lower(project.name), project.name);
        break;
      }
      case 'flashpoint': {
        const { status, winner, flashpointId } = evt.data;
        if (status !== 'settled' || !winner) break;
        const point = game.flashpoints?.find(f => f.id === flashpointId);
        addZone(winner === me ? runnerUp(point?.score) : winner, winner === me ? 'outprized' : 'prize', evt.zoneId ?? point?.zoneId, point?.title);
        break;
      }
      case 'goal':
        if (!mine) add(other, 'closing', endName(evt.data.endType), endName(evt.data.endType));
        break;
      case 'threat':
        if (evt.target === me) addZone(evt.data.by, 'massing', evt.data.zoneId);
        break;
      default:
        break;
    }
  }
  return list.sort((a, b) => RANK.indexOf(a.cause) - RANK.indexOf(b.cause));
};

/** Leaders who hold no power in this match and still have a view on it. */
const GUESTS = (Object.keys(LINES) as LeaderId[]).filter(id => LINES[id].watch);
const GUEST_CHANCE = 0.2;

/** Turns between two automatic lines. In a war there is more to say. */
const LINE_GAP = 2;
const WAR_GAP = 1;

const atWar = (game: GameState, events: GameEvt[]): boolean =>
  game.relations.some(r => r.factions.includes(game.playerFaction) && r.tensionLevel === 'conflict')
  || events.some(e => e.kind === 'capture' && (e.actor === game.playerFaction || e.data.previousOwner === game.playerFaction));

/** At most one line, about something in these events. Null when nothing happened that is worth one. */
export const automaticLine = (
  { game }: GameSession,
  events: GameEvt[],
  lastLineTurn: number,
  endedTurn: boolean,
): Moment | null => {
  if (game.outcome) return null;
  if (game.turn - lastLineTurn < (atWar(game, events) ? WAR_GAP : LINE_GAP)) return null;
  const memory = memoryOf(game);

  const say = ({ leader, cause, x, about }: Occasion): Moment | null => {
    const fresh = (LINES[leader][cause] ?? [])
      .map((line, i) => ({ line, id: `${leader}.${cause}.${i}` }))
      .filter(({ id }) => !memory.used.includes(id));
    if (fresh.length === 0) return null;
    const { line, id } = cosmeticPick(fresh);
    memory.used.push(id);
    memory.last = { leader, cause, turn: game.turn };
    save();
    return speak(leader, TONES[cause], fill(line, x), about);
  };

  for (const occasion of occasionsIn(game, events)) {
    const { cause, leader, x, about } = occasion;
    // It spoke the moment the player acted. The formal answer when that turn ends is about the same deed.
    const { last } = memory;
    if ((cause === 'angry' || cause === 'outraced') && last?.leader === leader && last.turn === game.turn - 1 && PLAYER_DEEDS.includes(last.cause)) continue;
    if (cause === 'pleased' && last?.leader === leader && last.turn === game.turn - 1 && last.cause === 'treaty') continue;
    const battle = cause === 'won' || cause === 'lost';
    const guest = (): Moment | null =>
      say({ leader: cosmeticPick(GUESTS), cause: cause === 'lost' ? 'watch' : 'fell', x, about });
    const line = (battle && endedTurn && cosmeticRandom() < GUEST_CHANCE ? guest() : null)
      ?? say(occasion) ?? (battle ? guest() : null);
    if (line) return line;
  }
  return null;
};
