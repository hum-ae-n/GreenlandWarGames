import type { FactionId, GameState, TensionLevel } from '../types/game';
import { LEADER_FACTIONS } from '../components/PixelArt';
import type { LeaderId, PortraitMood } from '../components/PixelArt';
import { ZONES } from '../data/zones';
import { CRISIS_ANYONE, LINES, OPENINGS, STANCE, TALK } from '../features/leaders/lines';
import type { Cause, CrisisTone } from '../features/leaders/lines';
import { ambitionOf } from '../game/ambitions';
import type { GameEvt } from '../game/events';
import { GRAND_PROJECTS } from '../game/grandProjects';
import { getLeaderForFaction, getLeaderReaction } from '../game/leaders';
import type { VoiceTopic } from '../game/leaders';
import { rivalView } from '../game/rivalMind';
import type { GameSession } from '../game/session';
import { endName, MAJOR_POWERS } from '../game/victory';
import { cosmeticPick, cosmeticRandom } from '../utils/random';
import type { LeaderTone, Moment } from './moments';

/**
 * What leaders say. Nobody speaks without a cause: every automatic line answers one event the player knows about,
 * names it, and is used once in a match. The words are in features/leaders/lines.ts.
 */

type LateLines = typeof import('../features/leaders/lateLines');
let lateLines: LateLines | null = null;

/** Fetches what leaders can only say later in a match. Without it they keep quiet about those things. */
export const loadLateLines = (): Promise<void> => (lateLines ? Promise.resolve()
  : import('../features/leaders/lateLines').then(m => { lateLines = m; }).catch(() => undefined));

const linesOf = (leader: LeaderId, cause: Cause): readonly string[] => LINES[leader][cause] ?? lateLines?.LATE_LINES[leader]?.[cause] ?? [];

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

const SPOKEN_CRISES: Record<string, string> = {
  'Fishing boats caught in the ice': 'the fishing boats in the ice',
  'Aircraft approaching': 'the approaching aircraft',
  'Spy captured': 'the captured spy',
  'Defector opportunity': 'the defector',
  'Ally requests aid': 'the call for aid',
  'Somebody is under your ice': 'the submarine under the ice',
  'Two planes and no manners': 'the two planes',
  'Your bird expert is arrested': 'the arrested bird expert',
  'Warships on a short cut': 'the warships on their short cut',
  'A general with two suitcases': 'the general with two suitcases',
  'Greenland would like a word': 'the question from Nuuk',
  'The road is closed': 'the road block',
  'Every screen says hello': 'the trouble with the screens',
  'A hole in the pipeline': 'the hole in the pipeline',
  'The ice shelf has left': 'the ice shelf',
  'Your ally is on the phone': 'the call for help',
  'A ship under arrest': 'the ship under arrest',
  'The base with no date': 'the base with no date',
  'The base still has no date': 'the base that still has no date',
};

/** "Submarine contact" is "the submarine contact" in a sentence. */
export const spokenCrisis = (title: string): string =>
  SPOKEN_CRISES[title] ?? `the ${/^(Greenland|Indigenous|Arctic|NATO|[A-Z]{2})/.test(title) ? title : lower(title)}`;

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

export const fill = (line: string, x: string): string => line.replace(/\{x\}/g, x).replace(/\{X\}/g, upper(x));

// ---------------------------------------------------------------- what was said before

interface Spoken {
  match: string;
  used: string[];
  /** The last answer, so that the same deed is not answered twice. */
  last?: { leader: LeaderId; cause: Cause; turn: number };
  /** Lines that belong to one thing, such as a battle report. Opening it again finds the same words. */
  kept?: Record<string, string>;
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
export const memoryOf = ({ rng, playerFaction }: GameState): Spoken => {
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

const RECENT_KEY = 'arctic_dominion_said';
/** About five matches' worth. */
const RECENT_LIMIT = 90;
let recent: string[] | null = null;

/** Lines said lately, in whatever match. They wait until the others have had their turn. */
const recentLines = (): string[] => {
  if (recent) return recent;
  try {
    const kept = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]') as unknown;
    recent = Array.isArray(kept) ? kept.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    recent = [];
  }
  return recent;
};

/** Marks a line as said, in this match and across matches. */
export const remember = (memory: Spoken, id: string): void => {
  memory.used.push(id);
  recent = [...recentLines().filter(old => old !== id), id].slice(-RECENT_LIMIT);
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(recent));
  } catch {
    // The same as above.
  }
};

interface Pick {
  line: string;
  id: string;
}

/** A line not yet said in this match. Of those, one that has not been heard lately, or the one heard longest ago. */
export const freshLine = (memory: Spoken, name: string, lines: readonly string[]): Pick | null => {
  const open = lines.map((line, i) => ({ line, id: `${name}.${i}` })).filter(({ id }) => !memory.used.includes(id));
  if (open.length === 0) return null;
  const heard = recentLines();
  const unheard = open.filter(({ id }) => !heard.includes(id));
  return unheard.length > 0 ? cosmeticPick(unheard) : open.sort((a, b) => heard.indexOf(a.id) - heard.indexOf(b.id))[0];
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

export const noteSubject = (message: string, about: string): void => {
  subjects.set(message, about);
  if (subjects.size > SUBJECT_LIMIT) subjects.delete(subjects.keys().next().value!);
};

/** The heading for a line, such as "Kara Sea". Undefined when it was not written here. */
export const aboutLine = (message: string): string | undefined => subjects.get(message);

const speak = (leaderId: LeaderId, tone: LeaderTone, message: string, about: string): Moment => {
  noteSubject(message, about);
  return { key: `leader:${++lineCount}`, kind: 'leader', leaderId, tone, message };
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

// ---------------------------------------------------------------- the two voices of Greenland

/** Paper and money are Copenhagen's business. */
const STATE_CAUSES: Cause[] = ['torn', 'quit', 'treaty', 'hit', 'hitting', 'notice', 'expired'];

/** At home the prime minister of Greenland speaks. For a fleet away from home, and for anything signed, it is Denmark's. */
export const topicOf = (zoneId?: string): VoiceTopic =>
  !zoneId || ZONES[zoneId]?.controller === 'denmark' ? 'home' : 'state';

/** When one of the two has said everything there is to say, the other takes over. */
const COLLEAGUE: Partial<Record<LeaderId, LeaderId>> = { nielsen: 'frederiksen', frederiksen: 'nielsen' };

// ---------------------------------------------------------------- talking

const TONE_BY_TENSION: Record<TensionLevel, LeaderTone> = {
  cooperation: 'greeting',
  competition: 'negotiation',
  confrontation: 'threat',
  crisis: 'threat',
  conflict: 'threat',
};

/** How long a smaller power brings something up. */
const GRUDGE_TURNS = 8;

/** The last thing the player did to a power that keeps no file of its own. "it" is that power, as in the rivals' memories. */
const lastDeed = ({ game, faction }: { game: GameState; faction: FactionId }): { cause: 'angry' | 'pleased'; text: string } | null => {
  const me = game.playerFaction;
  const events = (game.log ?? []).filter(e => e.actor === me && e.turn >= game.turn - GRUDGE_TURNS);
  for (const evt of events.reverse()) {
    if (evt.kind === 'capture' && evt.data.previousOwner === faction && evt.zoneId && game.zones[evt.zoneId])
      return { cause: 'angry', text: `You took ${game.zones[evt.zoneId].name} from it` };
    if (evt.target !== faction) continue;
    if (evt.kind === 'sanction' && evt.data.status === 'imposed')
      return { cause: 'angry', text: `You put ${spokenSanction(evt.data.sanctionName)} on it` };
    if (evt.kind === 'deal' && evt.data.status === 'cancelled') return { cause: 'angry', text: `You cancelled a deal with it` };
    if (evt.kind === 'policy' && evt.data.actionId === 'propose_treaty' && evt.data.accepted)
      return { cause: 'pleased', text: `You signed a treaty with it` };
  }
  return null;
};

/** How often the player has called each power, so that the next call is about something else. */
const calls = new Map<string, number>();

/** The player asked to speak with a rival: it talks about what it remembers, how things stand, or what it wants. */
export const talkTo = (game: GameState, faction: FactionId): Moment | null => {
  const key = `${game.rng?.seed}:${faction}`;
  // Where a power has two voices, they take turns at the telephone.
  const called = calls.get(key) ?? 0;
  const first = getLeaderForFaction(faction);
  const second = first && COLLEAGUE[first];
  const leaderId = second && called % 2 === 1 ? second : first;
  const count = second ? Math.floor(called / 2) : called;
  if (!leaderId) return null;
  calls.set(key, called + 1);
  const level = game.relations.find(
    r => r.factions.includes(faction) && r.factions.includes(game.playerFaction),
  )?.tensionLevel ?? 'competition';
  const tone = TONE_BY_TENSION[level];
  const view = rivalView(game, faction);
  const talk = TALK[leaderId];
  const memory = view.memory
    .filter(m => m.about === game.playerFaction)
    .sort((a, b) => b.weight - a.weight || b.turn - a.turn)[0];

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
  const deed = talk ? null : lastDeed({ game, faction });
  const pool = deed && LINES[leaderId][deed.cause];
  if (deed && pool)
    topics.push(n => speak(leaderId, deed.cause === 'angry' ? 'threat' : 'greeting', say(pool, inFirstPerson(deed.text), n), inThirdPerson(deed.text)));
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
  elected: 'victory', outvoted: 'defeat',
  massing: 'taunt', torn: 'defeat', quit: 'negotiation', treaty: 'greeting', hit: 'defeat', hitting: 'threat',
  raced: 'victory', outraced: 'defeat', prize: 'victory', outprized: 'defeat', closing: 'victory',
  watch: 'negotiation', fell: 'negotiation',
  declares: 'taunt', delayed: 'threat', notice: 'defeat', expired: 'negotiation',
};

/** Most deserving first. An answer to what the player did comes before all else. */
const RANK: Cause[] = [
  'delayed', 'angry', 'pleased', 'won', 'lost', 'elected', 'outvoted', 'torn', 'notice', 'quit', 'treaty', 'hit', 'hitting', 'raced', 'outraced',
  'prize', 'outprized', 'closing', 'declares', 'expired', 'beaten', 'held', 'massing',
];

/** What a leader answers on the spot, before the turn has ended. */
const PLAYER_DEEDS: Cause[] = ['lost', 'held', 'torn', 'hit', 'outraced', 'delayed', 'notice'];

const occasionsIn = (game: GameState, events: GameEvt[]): Occasion[] => {
  const me = game.playerFaction;
  const list: Occasion[] = [];
  const add = (faction: FactionId | 'world' | null | undefined, cause: Cause, x: string, about: string, zoneId?: string): void => {
    const topic = STATE_CAUSES.includes(cause) ? 'state' : topicOf(zoneId);
    const leader = faction && faction !== 'world' && faction !== me ? getLeaderForFaction(faction, topic) : null;
    if (leader) list.push({ leader, cause, x, about });
  };
  const addZone = (faction: FactionId | null | undefined, cause: Cause, zoneId: string | undefined, about?: string): void => {
    const name = zoneId && game.zones[zoneId]?.name;
    if (name) add(faction, cause, spokenZone(name), about ?? name, zoneId);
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
        // A zone that voted was not conquered, and nobody talks about it as if it had been.
        if (mine) addZone(evt.data.previousOwner, evt.data.peaceful ? 'outvoted' : 'lost', evt.zoneId);
        else if (evt.data.previousOwner === me) addZone(other, evt.data.peaceful ? 'elected' : 'won', evt.zoneId);
        break;
      case 'battle':
        if (between && evt.data.operation === 'invasion' && !evt.data.success) addZone(other, mine ? 'held' : 'beaten', evt.data.zoneId);
        break;
      case 'deal':
        if (between && evt.data.status === 'cancelled')
          add(other, mine ? 'torn' : 'quit', spokenDeal(evt.data.dealName), evt.data.dealName);
        // Deals run out as well, but only a treaty was meant to be looked after. The world warns of an end, and does not mourn it.
        else if (mine && evt.data.status === 'expired' && evt.title.startsWith(`The ${evt.data.dealName} with `))
          add(other, 'expired', evt.data.dealName, evt.data.dealName);
        break;
      case 'policy': {
        // The treaty is named in the headline only.
        const treaty = evt.data.actionId === 'propose_treaty' && evt.data.accepted && / sign the (.+)$/.exec(evt.title)?.[1];
        if (between && treaty) add(other, 'treaty', treaty, treaty);
        const noticed = mine && evt.data.actionId === 'give_notice' && / gives notice on the (.+) with /.exec(evt.title)?.[1];
        if (noticed) add(other, 'notice', noticed, noticed);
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
      case 'world': {
        // The goal is the ambition it declared. In a match without one there is nothing to name.
        const { eventId } = evt.data;
        const about = eventId === 'ambition_declared' ? evt.actor : eventId === 'emergency_session' && mine ? evt.target : undefined;
        const aim = about && about !== 'world' && ambitionOf(game, about);
        if (aim) add(about, eventId === 'ambition_declared' ? 'declares' : 'delayed', endName(aim.id), endName(aim.id));
        break;
      }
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
  || events.some(e => e.kind === 'capture' && !e.data.peaceful && (e.actor === game.playerFaction || e.data.previousOwner === game.playerFaction));

/** At most one line, about something in these events. Null when nothing happened that is worth one. */
export const automaticLine = (
  { game }: GameSession,
  events: GameEvt[],
  lastLineTurn: number,
  endedTurn: boolean,
): Moment | null => {
  if (game.outcome) return null;
  if (endedTurn || game.turn > 1) void loadLateLines();
  if (game.turn - lastLineTurn < (atWar(game, events) ? WAR_GAP : LINE_GAP)) return null;
  const memory = memoryOf(game);

  const say = ({ leader, cause, x, about }: Occasion): Moment | null => {
    const fresh = freshLine(memory, `${leader}.${cause}`, linesOf(leader, cause));
    if (!fresh) return null;
    const { line, id } = fresh;
    remember(memory, id);
    memory.last = { leader, cause, turn: game.turn };
    save();
    return speak(leader, TONES[cause], fill(line, x), about);
  };

  // The other side answers a battle of the player's in the report itself. A second speech about it would be one too many.
  const reported = endedTurn ? [] : events.filter(evt => evt.kind === 'battle' && evt.actor === game.playerFaction).map(evt => evt.zoneId);
  const rest = events.filter(evt => !((evt.kind === 'battle' || evt.kind === 'capture') && reported.includes(evt.zoneId)));

  for (const occasion of occasionsIn(game, rest)) {
    const { cause, leader, x, about } = occasion;
    // It spoke the moment the player acted. The formal answer when that turn ends is about the same deed.
    const { last } = memory;
    if ((cause === 'angry' || cause === 'outraced') && last?.leader === leader && last.turn === game.turn - 1 && PLAYER_DEEDS.includes(last.cause)) continue;
    if (cause === 'pleased' && last?.leader === leader && last.turn === game.turn - 1 && last.cause === 'treaty') continue;
    const battle = cause === 'won' || cause === 'lost';
    const guest = (): Moment | null =>
      say({ leader: cosmeticPick(GUESTS), cause: cause === 'lost' ? 'watch' : 'fell', x, about });
    const other = COLLEAGUE[leader];
    const colleague = (): Moment | null => (other ? say({ ...occasion, leader: other }) : null);
    const line = (battle && endedTurn && cosmeticRandom() < GUEST_CHANCE ? guest() : null)
      ?? say(occasion) ?? colleague() ?? (battle ? guest() : null);
    if (line) return line;
  }
  return null;
};

// ---------------------------------------------------------------- crises
// Battles and the end have files of their own, battleLine.ts and endingLine.ts, loaded with the screens that need them.

/** Says the line kept under this key, or finds one and keeps it. The same key always gives the same words. */
export const keep = (memory: Spoken, key: string, find: () => string): string => {
  const found = memory.kept?.[key];
  if (found) return found;
  const text = find();
  memory.kept = { ...memory.kept, [key]: text };
  save();
  return text;
};

/** From the leader's own words first, then from those anyone may say. Repeats only when everything has been said. */
export const choose = (memory: Spoken, name: string, own: readonly string[] | undefined, anyone: readonly string[]): string => {
  const [where, tail] = name.split('/');
  const pick = freshLine(memory, `${where}.${tail}`, own ?? []) ?? freshLine(memory, `anyone.${tail}`, anyone);
  if (!pick) return cosmeticPick(own ?? anyone);
  remember(memory, pick.id);
  return pick.line;
};

const CRISIS_TONES: Partial<Record<LeaderTone, CrisisTone>> = {
  threat: 'threat', taunt: 'threat', negotiation: 'negotiation', victory: 'victory', greeting: 'victory', defeat: 'defeat',
};

/** Nobody scolds their own government. When a crisis names the player's own leader, the rival behind it speaks instead. */
const speakerFor = ({ game }: GameSession, leaderId: LeaderId): LeaderId => {
  if (LEADER_FACTIONS[leaderId] !== game.playerFaction) return leaderId;
  const other = game.activeCrisis?.instigator;
  const rival = other && other !== game.playerFaction ? getLeaderForFaction(other) : null;
  return rival ?? getLeaderForFaction(MAJOR_POWERS.find(f => f !== game.playerFaction)!) ?? leaderId;
};

/** What a leader says to the player's answer in a crisis: about that crisis, and about that answer. */
export const crisisLine = (
  session: GameSession, leaderId: LeaderId, tone: LeaderTone, crisisTitle: string, choiceLabel: string,
): Moment => {
  const memory = memoryOf(session.game);
  const speaker = speakerFor(session, leaderId);
  const kind = CRISIS_TONES[tone] ?? 'negotiation';
  // Only a match resumed in the middle of a crisis can get here before them.
  void loadLateLines();
  const line = choose(memory, `${speaker}/crisis.${kind}`, lateLines?.CRISIS_LINES[speaker]?.[kind], CRISIS_ANYONE[kind]);
  save();
  const message = fill(line, spokenCrisis(crisisTitle)).replace(/\{y\}/g, choiceLabel);
  return speak(speaker, tone, message, `${crisisTitle}: ${choiceLabel}`);
};
