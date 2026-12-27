// Plays seeded matches without a browser and prints how the rules behave.
// Run: npx vite-node scripts/sim.ts [matches per faction and player, default 200]
//   [--difficulty=observer|diplomat|commander, default diplomat] [--powers=usa,russia,china,eu]
//   [--players=passive,claimer,competent], and only when asked for: peacemaker, and line, ideas, hammer and legal, who take over from the
//   competent player on turn 7 with the three ambitions in turn (see tests/spine/followers.ts)
import { spawn } from 'node:child_process';
import { availableParallelism } from 'node:os';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { knownLog } from '../src/features/feedback/knownLog';
import { ambitionOf } from '../src/game/ambitions';
import { counterOf } from '../src/game/countermoves';
import type { DifficultyId } from '../src/game/difficulty';
import { DEFAULT_DIFFICULTY, DIFFICULTIES } from '../src/game/difficulty';
import type { EndType, GameEvt } from '../src/game/events';
import { breakersNeeded, icebreakersOf } from '../src/game/ice';
import type { Intent } from '../src/game/rivalMind';
import { RULES } from '../src/game/rules';
import type { GameSession } from '../src/game/session';
import type { AttackFate } from '../src/game/threats';
import { MAJOR_POWERS } from '../src/game/victory';
import type { FactionId } from '../src/types/game';
import type { BotName, MatchRun } from '../tests/engine/bots';
import { BOT_NAMES, playMatch } from '../tests/engine/bots';
import { FOLLOWERS, followMatch } from '../tests/spine/followers';
import type { FollowerName } from '../tests/spine/followers';

const args = process.argv.slice(2);
const option = (name: string): string | undefined => args.find(a => a.startsWith(`--${name}=`))?.slice(name.length + 3);

const matches = Math.max(1, Number(args.find(a => /^\d+$/.test(a)) ?? 200));
const difficulty = (option('difficulty') ?? DEFAULT_DIFFICULTY) as DifficultyId;
if (!DIFFICULTIES.some(d => d.id === difficulty)) throw new Error(`Unknown difficulty "${difficulty}".`);
type PlayerName = BotName | FollowerName;
const isFollower = (name: PlayerName): name is FollowerName => name in FOLLOWERS;
const EVERYBODY: readonly PlayerName[] = [...BOT_NAMES, 'peacemaker', ...Object.keys(FOLLOWERS) as FollowerName[]];
const asked = option('players')?.split(',') ?? BOT_NAMES;
const players = EVERYBODY.filter(name => (asked as readonly string[]).includes(name));

type Deeds = 'military' | 'pressure' | 'talks' | 'economy' | 'ground' | 'defence' | 'projects' | 'votes';
const DEED_NAMES: Deeds[] = ['military', 'pressure', 'talks', 'economy', 'ground', 'defence', 'projects', 'votes'];

/** What one rival did in all matches with one hidden agenda. */
interface AgendaTally {
  turns: number;
  deeds: Partial<Record<Deeds, number>>;
}

interface Tally {
  faction: FactionId;
  bot: PlayerName;
  wins: number;
  winners: Partial<Record<FactionId | 'nobody', number>>;
  endings: Partial<Record<EndType, number>>;
  battles: number;
  captures: number;
  unclaimed: number;
  reachedTen: number;
  openings: string[];
  warnings: number;
  averted: number;
  unwarned: number;
  offers: number;
  taken: number;
  events: number;
  earlyAlarms: number;
  everDefcon2: number;
  turns: number;
  /** The player's points less those of the best rival, summed. */
  margin: number;
  /** Turns the player began with a full treasury or full influence. */
  capped: number;
  intents: number;
  kept: number;
  reactions: number;
  rivalTurns: number;
  unseenTurns: number;
  projects: Partial<Record<FactionId, number>>;
  flashpoints: Partial<Record<FactionId | 'nobody', number>>;
  /** Campaigns for local support begun by anybody, and by the player. */
  campaigns: number;
  ownCampaigns: number;
  /** Zones won by a vote. */
  votes: Partial<Record<FactionId, number>>;
  votesLost: number;
  /** Votes the player lost with less than two full turns to answer. */
  rushedVotes: number;
  /** Turns from turn 8 on, and those that left the player with as many zones as before. */
  lateTurns: number;
  stillTurns: number;
  /** Standoffs begun, and the longest run of turns that began at DEFCON 2 or worse. */
  standoffs: number;
  longestAlarm: number;
  /** Turns begun at DEFCON 2 or worse. */
  alarmTurns: number;
  /** How often each power gave the order that only it has. */
  ownOrders: Partial<Record<FactionId, number>>;
  /** Joint ventures begun by the player. */
  ventures: number;
  /** Answers given by the player. */
  answers: number;
  /** Economy the player paid in place of influence, for answers and for campaigns. */
  boughtAnswers: number;
  boughtCampaigns: number;
  /** Ambitions declared by the player and by its rivals. */
  ambitions: { player: number; rivals: number };
  /** Early wins by "type said" when the winner had declared that goal, and "type unsaid" when it had not. */
  earlyWins: Record<string, number>;
  /** The turn of every early win, by the power that won. */
  winTurns: Partial<Record<FactionId, number[]>>;
  /** Emergency sessions called by the player and by rivals. */
  sessions: { player: number; rivals: number };
  /** Treaties of anybody, signed and renewed, and those of the player that ran out. */
  treaties: { signed: number; renewed: number; expired: number };
  /** Trade deals that rivals put on the player's desk, those of them that were signed, and those between rivals. */
  rivalOffers: number;
  offersSigned: number;
  rivalDeals: number;
  /** Sanctions that rivals impose, on anybody. */
  rivalSanctions: number;
  /** The player's lead over the best rival when turn 3 begins, one number a match. */
  earlyLeads: number[];
  /** Matches in which the player began one of the turns 3 to 5 with fewer than five zones. */
  fellBelowFive: number;
  /** Zones that grew restless, and votes won in one. */
  unrest: number;
  unrestVotes: number;
  /** Turns, summed over rivals and zones, in which only an armed icebreaker kept a frozen zone open for a rival. */
  channels: number;
  /** Keyed by "rival agenda". */
  agendas: Record<string, AgendaTally>;
  /** Attacks announced on the player and what became of them, see AttackFate in threats.ts. */
  attacks: Partial<Record<AttackFate | 'announced', number>>;
  /** The player's answers to ultimatums, by option. */
  answersGiven: Record<string, number>;
  /** Moves of rivals against the player's goal: raised, answered, and left alone until they came true. */
  counters: { raised: number; answered: number; ignored: number };
  /** What the player declared: how often, wins by that goal, and wins at all. */
  said: Record<string, { n: number; by: number; won: number }>;
  /** Landmarks built, and those whose zone went to somebody else, once for each time. */
  landmarks: { player: number; rivals: number; moved: number };
  /** Turns from turn 8 on whose end moved the player's points by 5 or more. The other half of the sum is lateTurns. */
  liveTurns: number;
  /** Matches that went to the last turn, those in which it changed the player's place, and those in which it changed who was first. */
  lastTurns: { played: number; place: number; leader: number };
  problems: Record<string, number>;
}

const bump = <K extends string>(map: Partial<Record<K, number>>, key: K, by = 1): void => {
  map[key] = (map[key] ?? 0) + by;
};

/** Ids of the orders that belong to one power, see signatures.ts. */
const OWN_ORDERS = ['carrier_group', 'ice_convoy', 'silk_loan', 'green_standard'];

/** Ways to win before the last turn. A government that falls hands the match to somebody, but nobody has won it early. */
const WINS: EndType[] = ['hegemonic', 'economic', 'diplomatic', 'military', 'scientific', 'nobel_peace'];

/** How the title of a trade deal that a rival proposes ends, see rivalDiplomacy.ts. */
const DEAL_OFFER = 'offers you a trade deal';
/** What the report of such a deal says, and no other. */
const RIVAL_PAYS = ' pays the influence.';

/** A turn that moves the player's points by at least this much is one in which something happened. */
const LIVE = 5;

const isAlarm = (level: string): boolean => level === 'defcon2' || level === 'defcon1';

const deedOf = (e: GameEvt): Deeds | null => {
  const id = e.kind === 'zone_action' || e.kind === 'policy' ? e.data.actionId : e.kind;
  if (['battle', 'blockade', 'threat'].includes(id)) return 'military';
  if (['pressure', 'patrol', 'diplomatic_protest', 'naval_patrol', 'military_exercise', 'show_of_force', 'influence_campaign'].includes(id)) return 'pressure';
  if (id === 'support') return e.kind === 'support' && ['started', 'grew', 'answered'].includes(e.data.status) ? 'votes' : null;
  if (['propose_treaty', 'arctic_council_motion', 'negotiate'].includes(id)) return 'talks';
  if (['extract', 'toll', 'explore', 'invest', 'resource_extraction', 'shipping_investment', 'icebreaker_construction'].includes(id)) return 'economy';
  if (id === 'claim' || id === 'move') return 'ground';
  if (['fortify', 'base_expansion', 'defense', 'build'].includes(id)) return 'defence';
  return id === 'project' && e.kind === 'project' && e.data.status !== 'lost' ? 'projects' : null;
};

/** True when an event of the turn is the move the rival had shown. */
const isMove = (e: GameEvt, by: FactionId, intent: Intent): boolean => {
  // A treaty for the player waits as a question among the offers, which belong to nobody.
  if (intent.move?.startsWith('propose_treaty') && e.kind === 'opportunity')
    return e.data.status === 'offered' && e.title.endsWith('offers you a treaty');
  if (e.actor !== by || (intent.zoneId && e.kind !== 'project' && e.zoneId !== intent.zoneId)) return false;
  if (!intent.move) return e.kind === 'battle' && e.data.operation === 'invasion';
  const [key] = intent.move.split('|');
  if (key.startsWith('war_')) return e.kind === 'battle' || (e.kind === 'zone_action' && e.data.actionId === 'blockade');
  if (key === 'grand_project') return e.kind === 'project';
  if (e.kind === 'space') return key === `space_${e.data.act}` && (!intent.target || e.target === intent.target);
  if (key === 'campaign') return e.kind === 'support' && (e.data.status === 'started' || e.data.status === 'grew');
  if (key === 'answer_campaign') return e.kind === 'support' && e.data.status === 'answered';
  if (e.kind === 'zone_action' || e.kind === 'policy') return e.data.actionId === key && (!intent.target || e.target === intent.target);
  return e.kind === key;
};

const runSet = (faction: FactionId, bot: PlayerName): Tally => {
  const t: Tally = {
    faction, bot, wins: 0, winners: {}, endings: {}, battles: 0, captures: 0, unclaimed: 0, reachedTen: 0,
    openings: [], warnings: 0, averted: 0, unwarned: 0, offers: 0, taken: 0, events: 0, earlyAlarms: 0, everDefcon2: 0, turns: 0,
    margin: 0, capped: 0, intents: 0, kept: 0, reactions: 0, rivalTurns: 0, unseenTurns: 0, projects: {}, flashpoints: {}, agendas: {},
    campaigns: 0, ownCampaigns: 0, votes: {}, votesLost: 0, rushedVotes: 0, lateTurns: 0, stillTurns: 0,
    standoffs: 0, longestAlarm: 0, alarmTurns: 0, ownOrders: {}, ventures: 0, answers: 0, boughtAnswers: 0, boughtCampaigns: 0,
    ambitions: { player: 0, rivals: 0 }, earlyWins: {}, winTurns: {}, sessions: { player: 0, rivals: 0 }, treaties: { signed: 0, renewed: 0, expired: 0 },
    rivalOffers: 0, offersSigned: 0, rivalDeals: 0, rivalSanctions: 0, earlyLeads: [], fellBelowFive: 0, unrest: 0, unrestVotes: 0, channels: 0,
    attacks: {}, answersGiven: {}, counters: { raised: 0, answered: 0, ignored: 0 }, said: {}, landmarks: { player: 0, rivals: 0, moved: 0 }, liveTurns: 0, lastTurns: { played: 0, place: 0, leader: 0 }, problems: {},
  };
  const rivals = MAJOR_POWERS.filter(f => f !== faction);
  const openings = new Set<string>();
  const problem = (text: string): void => {
    bump(t.problems, text);
  };
  for (let seed = 1; seed <= matches; seed++) {
    let early = false;
    let alarm = 0;
    let small = false;
    let run: MatchRun;
    const counters = new Set<string>();
    const shown: { turn: number; by: FactionId; intent: Intent }[] = [];
    try {
      const watched = {
        difficulty,
        onTurn: ({ game }: GameSession) => {
          const counter = counterOf(game);
          if (counter) counters.add(counter.offerId);
          // The state at the start of turns 2 and 3 is what turns 1 and 2 produced.
          if (game.turn <= 3 && isAlarm(game.nuclearReadiness)) early = true;
          alarm = isAlarm(game.nuclearReadiness) ? alarm + 1 : 0;
          if (alarm === 1) t.standoffs++;
          if (alarm > 0) t.alarmTurns++;
          t.longestAlarm = Math.max(t.longestAlarm, alarm);
          const res = game.factions[faction].resources;
          if (game.turn === 3) t.earlyLeads.push(game.factions[faction].victoryPoints - Math.max(...rivals.map(f => game.factions[f].victoryPoints)));
          if (game.turn >= 3 && game.turn <= 5 && Object.values(game.zones).filter(z => z.controller === faction).length < 5) small = true;
          t.channels += rivals.reduce((sum, f) => sum + new Set(game.militaryUnits.filter(u => u.owner === f && u.type === 'icebreaker_combat'
            && u.status !== 'destroyed' && breakersNeeded(game, u.location) > icebreakersOf(game, f)).map(u => u.location)).size, 0);
          if (res.economicOutput >= RULES.economyCap || res.influencePoints >= RULES.influenceCap) t.capped++;
          rivals.forEach(by => {
            const intent = game.rivalMinds?.[by]?.intent;
            if (intent) shown.push({ turn: game.turn, by, intent });
          });
          if (game.turn === 10) {
            t.reachedTen++;
            t.unclaimed += Object.values(game.zones).filter(z => !z.controller).length;
          }
        },
      };
      run = isFollower(bot) ? followMatch(faction, seed, bot, watched) : playMatch(faction, seed, bot, watched);
    } catch (error) {
      problem(`crash: ${error instanceof Error ? error.message : String(error)}`);
      continue;
    }
    run.problems.forEach(problem);
    t.boughtAnswers += run.bought.answers;
    t.boughtCampaigns += run.bought.campaigns;
    Object.entries(run.session.game.attackTally ?? {}).forEach(([fate, n]) => bump(t.attacks, fate as AttackFate, n));
    const { outcome, turn, factions, turnHistory = [], rivalMinds = {} } = run.session.game;
    if (!outcome) {
      problem('match did not end');
      continue;
    }
    Object.values(factions).forEach(f => {
      if (Object.values(f.resources).some(v => !Number.isFinite(v) || v < 0)) problem(`bad resources for ${f.id}`);
    });
    if (outcome.result === 'victory') t.wins++;
    const said = (t.said[ambitionOf(run.session.game, faction)?.id ?? 'nothing'] ??= { n: 0, by: 0, won: 0 });
    said.n++;
    if (outcome.winner === faction) {
      said.won++;
      if (outcome.type === ambitionOf(run.session.game, faction)?.id) said.by++;
    }
    bump(t.endings, outcome.type);
    bump(t.winners, outcome.winner ?? 'nobody');
    t.turns += turn;
    t.margin += factions[faction].victoryPoints - Math.max(...rivals.map(f => factions[f].victoryPoints));
    if (early) t.earlyAlarms++;
    if (small) t.fellBelowFive++;
    if (outcome.winner && WINS.includes(outcome.type)) {
      (t.winTurns[outcome.winner] ??= []).push(turn);
      bump(t.earlyWins, `${outcome.type} ${ambitionOf(run.session.game, outcome.winner)?.id === outcome.type ? 'said' : 'unsaid'}`);
    }
    if (run.events.some(e => e.kind === 'nuclear' && isAlarm(e.data.to))) t.everDefcon2++;
    t.battles += run.events.filter(e => e.kind === 'battle').length;
    t.captures += run.events.filter(e => e.kind === 'capture').length;
    const warned = new Set<string>();
    const begun = new Map<string, number>();
    const restless = new Set<string>();
    const by = (e: GameEvt): 'player' | 'rivals' => (e.actor === faction ? 'player' : 'rivals');
    run.events.forEach(e => {
      if (e.kind === 'threat') {
        t.warnings++;
        warned.add(`${e.turn + 1}:${e.data.by}:${e.data.zoneId}`);
      } else if (e.kind === 'opportunity') {
        if (e.data.status === 'offered') t.offers++;
        if (e.data.status === 'offered' && e.title.endsWith(DEAL_OFFER)) t.rivalOffers++;
        if (e.data.status === 'taken') t.taken++;
        if (counters.has(e.data.opportunityId)) {
          if (e.data.status === 'taken') t.counters.answered++;
          if (e.data.status === 'expired') t.counters.ignored++;
        }
        if (e.data.status === 'taken' && e.title.startsWith('Ultimatum from ')) bump(t.answersGiven, e.title.split(': ').pop()!);
      } else if (e.kind === 'world') {
        if (e.data.eventId === 'ambition_declared') t.ambitions[by(e)]++;
        else if (e.data.eventId === 'emergency_session') t.sessions[by(e)]++;
        if (e.data.eventId === 'counter_raised') {
          t.counters.raised++;
          // Support that a rival buys in a zone is announced with the move itself, a turn before it counts.
          if (e.zoneId && !begun.has(`${e.actor}:${e.zoneId}`)) begun.set(`${e.actor}:${e.zoneId}`, e.turn);
        }
        if (e.data.eventId === 'attack_called_off') t.averted++;
        else if (e.data.eventId !== 'nuclear_cost') t.events++;
      } else if (e.kind === 'policy' && OWN_ORDERS.includes(e.data.actionId)) {
        bump(t.ownOrders, e.actor as FactionId);
      } else if (e.kind === 'policy' && e.data.accepted && ['propose_treaty', 'renew_treaty'].includes(e.data.actionId)) {
        t.treaties[e.data.actionId === 'renew_treaty' ? 'renewed' : 'signed']++;
      } else if (e.kind === 'deal' && e.data.status === 'signed' && (e.actor !== faction || e.text.includes(RIVAL_PAYS))) {
        // The player is the one who signs, also when the rival has asked and pays.
        if (e.actor === faction) t.offersSigned++;
        else t.rivalDeals++;
      } else if (e.kind === 'sanction' && e.data.status === 'imposed' && e.actor !== faction) {
        t.rivalSanctions++;
      } else if (e.kind === 'deal' && e.data.status === 'expired' && e.title.endsWith('has ended')) {
        t.treaties.expired++;
      } else if (e.kind === 'zone_action' && e.data.actionId === 'invest' && e.actor === faction) {
        t.ventures++;
      } else if (e.kind === 'support') {
        if (e.data.by === e.data.against && e.zoneId) {
          t.unrest++;
          restless.add(e.zoneId);
        }
        if (e.data.status === 'answered' && e.actor === faction) t.answers++;
        const key = `${e.data.by}:${e.zoneId}`;
        if (e.data.status === 'started') {
          t.campaigns++;
          if (e.data.by === faction) t.ownCampaigns++;
          begun.set(key, e.turn);
        } else if (e.data.status === 'won') {
          bump(t.votes, e.data.by);
          if (restless.has(e.zoneId ?? '')) t.unrestVotes++;
          if (e.data.against === faction) {
            t.votesLost++;
            // A rival begins while a turn resolves. The turns after that, this one included, were there to answer in.
            if (e.turn - (begun.get(key) ?? e.turn) < 2) {
              t.rushedVotes++;
              problem('vote lost with less than two turns of warning');
            }
          }
        }
      } else if (e.kind === 'reaction') {
        t.reactions++;
      } else if (e.kind === 'project' && e.data.status === 'finished') {
        bump(t.projects, e.actor as FactionId);
      } else if (e.kind === 'flashpoint' && e.data.status === 'settled') {
        bump(t.flashpoints, e.data.winner ?? 'nobody');
      } else if (e.kind === 'battle' && e.data.operation === 'invasion' && e.data.defender === faction
        && !warned.has(`${e.turn}:${e.data.attacker}:${e.data.zoneId}`)) {
        t.unwarned++;
        problem('invasion without a warning');
      }
    });

    const held = turnHistory.map(h => ({ turn: h.turn, zones: Object.values(h.owners).filter(o => o === faction).length }));
    held.forEach(({ turn: at, zones }, i) => {
      if (at < 8 || i === 0) return;
      t.lateTurns++;
      if (zones === held[i - 1].zones) t.stillTurns++;
      if (Math.abs(turnHistory[i].points[faction] - turnHistory[i - 1].points[faction]) >= LIVE) t.liveTurns++;
    });
    (run.session.game.landmarks ?? []).forEach(l => {
      t.landmarks[l.by === faction ? 'player' : 'rivals']++;
      const owners = turnHistory.filter(h => h.turn >= l.turn).map(h => h.owners[l.zoneId]);
      owners.forEach((owner, i) => {
        if (owner !== (i === 0 ? l.by : owners[i - 1])) t.landmarks.moved++;
      });
    });
    if (turnHistory.length > 1 && turnHistory[turnHistory.length - 1].turn === RULES.maxTurns) {
      const [before, after] = turnHistory.slice(-2).map(({ points }) => [...MAJOR_POWERS].sort((a, b) => points[b] - points[a]));
      t.lastTurns.played++;
      if (before.indexOf(faction) !== after.indexOf(faction)) t.lastTurns.place++;
      if (before[0] !== after[0]) t.lastTurns.leader++;
    }

    // Only turns that were played to the end. A match can stop in the middle of one.
    const byTurn = new Map<number, GameEvt[]>();
    run.events.forEach(e => byTurn.set(e.turn, [...(byTurn.get(e.turn) ?? []), e]));
    turnHistory.forEach(({ turn: at, owners }) => {
      const events = byTurn.get(at) ?? [];
      const known = knownLog(events, faction, owners);
      rivals.forEach(by => {
        t.rivalTurns++;
        if (!known.some(e => e.actor === by)) t.unseenTurns++;
        const agenda = rivalMinds[by]?.hiddenAgenda.id.split(':')[0];
        if (!agenda) return;
        const tally = (t.agendas[`${by} ${agenda}`] ??= { turns: 0, deeds: {} });
        tally.turns++;
        events.forEach(e => {
          const deed = e.actor === by ? deedOf(e) : null;
          if (deed) bump(tally.deeds, deed);
        });
      });
    });
    shown.filter(s => turnHistory.some(h => h.turn === s.turn)).forEach(({ turn: at, by, intent }) => {
      const events = byTurn.get(at) ?? [];
      t.intents++;
      if (events.some(e => isMove(e, by, intent))) {
        t.kept++;
        return;
      }
      const explained = events.some(e => e.actor === by
        && (e.kind === 'intent' || (e.kind === 'world' && e.data.eventId === 'attack_called_off')));
      // An announced attack on a zone that changed hands first is news of its own.
      const overtaken = !intent.move && events.some(e => e.kind === 'capture' && e.zoneId === intent.zoneId);
      if (!explained && !overtaken) problem(`intent dropped without a word: ${intent.move ?? 'announced attack'}`.split('|')[0]);
    });
    openings.add(
      run.events
        .filter(e => e.turn === 1 && e.scope === 'rival' && ['claim', 'build', 'move', 'battle', 'zone_action', 'policy'].includes(e.kind))
        .map(e => e.title)
        .join('|')
    );
  }
  t.openings = [...openings];
  return t;
};

const percent = (n: number, of = matches): string => (of === 0 ? '-' : `${Math.round((n / of) * 100)}%`);
const share = (counts: Partial<Record<string, number>>): string =>
  Object.entries(counts).sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0)).map(([k, n]) => `${k} ${percent(n ?? 0)}`).join(', ');
const each = (n: number): string => (n / matches).toFixed(1);
const perMatch = (counts: Partial<Record<string, number>>): string =>
  Object.entries(counts).sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0)).map(([k, n]) => `${k} ${each(n ?? 0)}`).join(', ') || 'none';

const row = (cells: (string | number)[]): string => `| ${cells.join(' | ')} |`;
const table = (heads: string[], rows: (string | number)[][]): void => {
  console.log([row(heads), `|${'---|'.repeat(heads.length)}`, ...rows.map(row), ''].join('\n'));
};

const mainRow = (t: Tally): (string | number)[] => [
  t.faction, t.bot, percent(t.wins), share(t.endings), share(t.winners), each(t.turns), each(t.battles), each(t.captures),
  t.reachedTen ? (t.unclaimed / t.reachedTen).toFixed(1) : '-', t.openings.length, t.earlyAlarms, percent(t.everDefcon2),
  each(t.warnings), each(t.averted), t.unwarned, each(t.offers), each(t.taken), each(t.events),
];

const rivalRow = (t: Tally): (string | number)[] => [
  t.faction, t.bot, Math.round(t.margin / matches), percent(t.kept, t.intents), percent(t.unseenTurns, t.rivalTurns), each(t.reactions),
  percent(t.capped, t.turns), perMatch(t.projects), perMatch(t.flashpoints),
];

const supportRow = (t: Tally): (string | number)[] => [
  t.faction, t.bot, each(t.campaigns), each(t.ownCampaigns), perMatch(t.votes), each(t.votes[t.faction] ?? 0), each(t.votesLost), t.rushedVotes,
  percent(t.stillTurns, t.lateTurns),
];

const roundRow = (t: Tally): (string | number)[] => [
  t.faction, t.bot, percent(matches - (t.endings.points ?? 0)), each(t.standoffs), t.longestAlarm, percent(t.alarmTurns, t.turns),
  perMatch(t.ownOrders), each(t.ventures), each(t.answers),
  Math.round(t.boughtAnswers / matches), Math.round(t.boughtCampaigns / matches),
];

const landmarkRow = (t: Tally): (string | number)[] => [
  t.faction, t.bot, each(t.landmarks.player), each(t.landmarks.rivals), each(t.landmarks.moved), percent(t.liveTurns, t.lateTurns),
  percent(t.lastTurns.place, t.lastTurns.played), percent(t.lastTurns.leader, t.lastTurns.played), t.lastTurns.played,
];

const median = (list: number[]): number => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)] ?? 0;

const planRow = (t: Tally): (string | number)[] => [
  t.faction, t.bot, median(t.earlyLeads), percent(t.fellBelowFive), `${each(t.ambitions.player)} / ${each(t.ambitions.rivals)}`,
  Object.entries(t.earlyWins).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${percent(n)}`).join(', ') || 'none',
  `${each(t.sessions.player)} / ${each(t.sessions.rivals)}`, `${each(t.treaties.signed)} / ${each(t.treaties.renewed)} / ${each(t.treaties.expired)}`,
  `${each(t.rivalOffers)} / ${each(t.offersSigned)} / ${each(t.rivalDeals)}`, each(t.rivalSanctions), each(t.unrest), each(t.unrestVotes), each(t.channels),
];

const STAYED: [AttackFate, string][] = [['bluff', 'a bluff'], ['calm', 'relations calmed'], ['defended', 'too well defended'], ['forces', 'forces gone'],
  ['outcry', 'cannot afford the outcry'], ['weather', 'weather'], ['bought', 'talked out of it'], ['overtaken', 'zone changed hands'], ['rule', 'not allowed']];

/** What became of the attacks announced on the player. */
const attackRow = (t: Tally): (string | number)[] => {
  const of = (fate: AttackFate | 'announced'): string => ((t.attacks[fate] ?? 0) / matches).toFixed(2);
  const came = (t.attacks.won ?? 0) + (t.attacks.beaten ?? 0);
  return [t.faction, t.bot, of('announced'), of('paid'), of('caught'), STAYED.filter(([fate]) => t.attacks[fate]).map(([fate, words]) => `${words} ${of(fate)}`).join(', ') || 'none',
    (came / matches).toFixed(2), percent(t.attacks.won ?? 0, came),
    Object.entries(t.answersGiven).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${(n / matches).toFixed(2)}`).join(', ') || 'none',
    `${each(t.counters.raised)} / ${each(t.counters.answered)} / ${each(t.counters.ignored)}`];
};

const saidRow = (t: Tally): (string | number)[] => [
  t.faction, t.bot, ...['hegemonic', 'economic', 'diplomatic', 'military', 'scientific', 'nobel_peace', 'nothing'].map(id => {
    const row = t.said[id];
    return row ? `${row.n}: ${percent(row.by, row.n)} / ${percent(row.won, row.n)}` : '-';
  }),
];

/** Early wins of each power: how many, the earliest turn and the median turn. */
const turnRow = (t: Tally): (string | number)[] => [
  t.faction, t.bot, ...MAJOR_POWERS.map(f => {
    const turns = t.winTurns[f] ?? [];
    return turns.length === 0 ? '-' : `${percent(turns.length)}, from T${Math.min(...turns)}, median T${median(turns)}`;
  }),
];

/** Adds up what each rival did under each agenda, over every kind of player. */
const agendaRows = (tallies: Tally[]): (string | number)[][] => {
  const all: Record<string, AgendaTally> = {};
  tallies.forEach(t => Object.entries(t.agendas).forEach(([key, { turns, deeds }]) => {
    const [rival] = key.split(' ');
    for (const name of [key, `${rival} (all)`]) {
      const sum = (all[name] ??= { turns: 0, deeds: {} });
      sum.turns += turns;
      DEED_NAMES.forEach(d => bump(sum.deeds, d, deeds[d] ?? 0));
    }
  }));
  return Object.entries(all).sort(([a], [b]) => a.localeCompare(b)).map(([key, { turns, deeds }]) =>
    [key, turns, ...DEED_NAMES.map(d => ((deeds[d] ?? 0) / turns).toFixed(2))]);
};

/** Runs one faction and player in its own process, so the table uses every core. */
const runInChild = (faction: FactionId, bot: PlayerName): Promise<Tally> =>
  new Promise((resolve, reject) => {
    const runner = fileURLToPath(new URL('../node_modules/vite-node/vite-node.mjs', import.meta.url));
    const child = spawn(process.execPath, [
      runner, fileURLToPath(import.meta.url), String(matches), `--difficulty=${difficulty}`, `--only=${bot}:${faction}`,
    ], { stdio: ['ignore', 'pipe', 'inherit'] });
    let out = '';
    child.stdout.on('data', chunk => {
      out += chunk;
    });
    child.on('error', reject);
    child.on('close', code => {
      if (code !== 0) reject(new Error(`${faction}/${bot} stopped with code ${code}`));
      else resolve(JSON.parse(out.slice(out.indexOf('{'))) as Tally);
    });
  });

const main = async (): Promise<void> => {
  const started = performance.now();
  const jobs = players.flatMap(bot => MAJOR_POWERS.filter(f => option('powers')?.split(',').includes(f) ?? true).map(faction => ({ faction, bot })));
  const tallies: Tally[] = [];
  let next = 0;
  const worker = async (): Promise<void> => {
    while (next < jobs.length) {
      const index = next++;
      tallies[index] = await runInChild(jobs[index].faction, jobs[index].bot);
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, availableParallelism()) }, worker));

  console.log(`${matches} seeded matches for each faction and player, level ${difficulty}\n`);
  table(['Faction', 'Player', 'Wins', 'Endings', 'Winners', 'Avg turns', 'Battles', 'Captures', 'Unclaimed T10', 'Rival openings',
    'DEFCON 2 on T1-2', 'DEFCON 2 ever', 'Attack warnings', 'Called off', 'Unwarned invasions', 'Offers', 'Taken', 'World events'],
  tallies.map(mainRow));
  console.log('Rivals and goals. "Lead" is the player\'s points less those of the best rival.\n');
  table(['Faction', 'Player', 'Lead', 'Shown intents that came true', 'Rival turns with nothing visible', 'Reactions', 'Turns at a cap',
    'Projects finished', 'Flashpoints won'], tallies.map(rivalRow));
  console.log('Campaigns for local support, per match.\n');
  table(['Faction', 'Player', 'Campaigns started', 'By the player', 'Votes won', 'Won by the player', 'Lost by the player', 'Lost with under two turns of warning',
    'Turns from T8 with no change in zone count'], tallies.map(supportRow));
  console.log('Standoffs, own orders and ventures, per match.\n');
  table(['Faction', 'Player', 'Not decided on points', 'Standoffs', 'Longest, in turns', 'Turns at DEFCON 2 or worse', 'Own orders given', 'Joint ventures of the player',
    'Answers of the player', 'Economy paid for answers', 'Economy paid for campaigns'], tallies.map(roundRow));
  console.log('Landmarks per match, and how much moves late.\n');
  table(['Faction', 'Player', 'Built by the player', 'By rivals', 'Changed hands', `Turns from T8 that move the player's points by ${LIVE} or more`,
    'Last turn changes the place of the player', 'And who is first', 'Matches that reach it'], tallies.map(landmarkRow));
  console.log('The opening, ambitions, treaties and unrest, per match. "Said" is an early win by the goal its winner had declared.\n');
  table(['Faction', 'Player', 'Median lead on T3', 'Below five zones on T3-5', 'Ambitions, player / rivals', 'Early wins, anybody', 'Sessions called, player / rivals',
    'Treaties signed / renewed / run out for the player', 'Deals offered to the player / signed / between rivals', 'Sanctions by rivals', 'Zones that grew restless', 'Votes won there',
    'Frozen zones held open by an armed icebreaker of a rival, in turns'], tallies.map(planRow));
  console.log('Attacks announced on the player, and what became of them, per match.\n');
  table(['Faction', 'Player', 'Announced', 'Paid off', 'Bluff called', 'Stayed at home by themselves', 'Came', 'Of those, took the zone', 'Answers of the player',
    'Countermoves of rivals: raised / answered / ignored'],
    tallies.map(attackRow));
  console.log('Early wins by winner: share of matches, the earliest turn and the median turn.\n');
  table(['Faction', 'Player', ...MAJOR_POWERS], tallies.map(turnRow));
  console.log('What the player declared: how often, matches won by that goal, and won at all.\n');
  table(['Faction', 'Player', 'Hegemonic', 'Economic', 'Diplomatic', 'Military', 'Scientific', 'Arctic Peace', 'Nothing'], tallies.map(saidRow));
  console.log('What a rival does in one turn, by hidden agenda.\n');
  table(['Rival, agenda', 'Turns', ...DEED_NAMES], agendaRows(tallies));

  const problems = tallies.flatMap(t => Object.entries(t.problems).map(([text, n]) => `${t.faction}/${t.bot}: ${text} (x${n})`));
  console.log(`Errors: ${problems.length === 0 ? 'none' : ''}`);
  problems.slice(0, 40).forEach(p => console.log(`  ${p}`));
  if (problems.length > 0) process.exitCode = 1;
  console.log(`Finished in ${((performance.now() - started) / 1000).toFixed(1)} s`);
};

const only = option('only')?.split(':');
if (only) console.log(JSON.stringify(runSet(only[1] as FactionId, only[0] as PlayerName)));
else await main();
