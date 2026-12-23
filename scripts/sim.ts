// Plays seeded matches without a browser and prints how the rules behave.
// Run: npx vite-node scripts/sim.ts [matches per faction and player, default 200]
import { spawn } from 'node:child_process';
import { availableParallelism } from 'node:os';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import type { FactionId } from '../src/types/game';
import type { EndType } from '../src/game/events';
import { MAJOR_POWERS } from '../src/game/victory';
import type { BotName, MatchRun } from '../tests/engine/bots';
import { BOT_NAMES, playMatch } from '../tests/engine/bots';

const matches = Math.max(1, Number(process.argv.slice(2).find(a => /^\d+$/.test(a)) ?? 200));

interface Tally {
  faction: FactionId;
  bot: BotName;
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
  problems: Record<string, number>;
}

const bump = <K extends string>(map: Partial<Record<K, number>>, key: K): void => {
  map[key] = (map[key] ?? 0) + 1;
};

const isAlarm = (level: string): boolean => level === 'defcon2' || level === 'defcon1';

const runSet = (faction: FactionId, bot: BotName): Tally => {
  const t: Tally = {
    faction, bot, wins: 0, winners: {}, endings: {}, battles: 0, captures: 0, unclaimed: 0, reachedTen: 0,
    openings: [], warnings: 0, averted: 0, unwarned: 0, offers: 0, taken: 0, events: 0, earlyAlarms: 0, everDefcon2: 0, turns: 0, problems: {},
  };
  const openings = new Set<string>();
  const problem = (text: string): void => {
    bump(t.problems, text);
  };
  for (let seed = 1; seed <= matches; seed++) {
    let early = false;
    let run: MatchRun;
    try {
      run = playMatch(faction, seed, bot, {
        onTurn: ({ game }) => {
          // The state at the start of turns 2 and 3 is what turns 1 and 2 produced.
          if (game.turn <= 3 && isAlarm(game.nuclearReadiness)) early = true;
          if (game.turn === 10) {
            t.reachedTen++;
            t.unclaimed += Object.values(game.zones).filter(z => !z.controller).length;
          }
        },
      });
    } catch (error) {
      problem(`crash: ${error instanceof Error ? error.message : String(error)}`);
      continue;
    }
    run.problems.forEach(problem);
    const { outcome, turn, factions } = run.session.game;
    if (!outcome) {
      problem('match did not end');
      continue;
    }
    Object.values(factions).forEach(f => {
      if (Object.values(f.resources).some(v => !Number.isFinite(v) || v < 0)) problem(`bad resources for ${f.id}`);
    });
    if (outcome.result === 'victory') t.wins++;
    bump(t.endings, outcome.type);
    bump(t.winners, outcome.winner ?? 'nobody');
    t.turns += turn;
    if (early) t.earlyAlarms++;
    if (run.events.some(e => e.kind === 'nuclear' && isAlarm(e.data.to))) t.everDefcon2++;
    t.battles += run.events.filter(e => e.kind === 'battle').length;
    t.captures += run.events.filter(e => e.kind === 'capture').length;
    const warned = new Set<string>();
    run.events.forEach(e => {
      if (e.kind === 'threat') {
        t.warnings++;
        warned.add(`${e.turn + 1}:${e.data.by}:${e.data.zoneId}`);
      } else if (e.kind === 'opportunity') {
        if (e.data.status === 'offered') t.offers++;
        if (e.data.status === 'taken') t.taken++;
      } else if (e.kind === 'world') {
        if (e.data.eventId === 'attack_called_off') t.averted++;
        else if (e.data.eventId !== 'nuclear_cost') t.events++;
      } else if (e.kind === 'battle' && e.data.operation === 'invasion' && e.data.defender === faction
        && !warned.has(`${e.turn}:${e.data.attacker}:${e.data.zoneId}`)) {
        t.unwarned++;
        problem('invasion without a warning');
      }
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

const percent = (n: number): string => `${Math.round((n / matches) * 100)}%`;
const share = (counts: Partial<Record<string, number>>): string =>
  Object.entries(counts).sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0)).map(([k, n]) => `${k} ${percent(n ?? 0)}`).join(', ');

const row = (t: Tally): string => {
  const each = (n: number): string => (n / matches).toFixed(1);
  return `| ${[
    t.faction, t.bot, percent(t.wins), share(t.endings), share(t.winners), each(t.turns), each(t.battles), each(t.captures),
    t.reachedTen ? (t.unclaimed / t.reachedTen).toFixed(1) : '-', t.openings.length, t.earlyAlarms, percent(t.everDefcon2),
    each(t.warnings), each(t.averted), t.unwarned, each(t.offers), each(t.taken), each(t.events),
  ].join(' | ')} |`;
};

/** Runs one faction and player in its own process, so the table uses every core. */
const runInChild = (faction: FactionId, bot: BotName): Promise<Tally> =>
  new Promise((resolve, reject) => {
    const runner = fileURLToPath(new URL('../node_modules/vite-node/vite-node.mjs', import.meta.url));
    const child = spawn(process.execPath, [runner, fileURLToPath(import.meta.url), String(matches), `--only=${bot}:${faction}`], {
      stdio: ['ignore', 'pipe', 'inherit'],
    });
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
  const jobs = BOT_NAMES.flatMap(bot => MAJOR_POWERS.map(faction => ({ faction, bot })));
  const tallies: Tally[] = [];
  let next = 0;
  const worker = async (): Promise<void> => {
    while (next < jobs.length) {
      const index = next++;
      tallies[index] = await runInChild(jobs[index].faction, jobs[index].bot);
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, availableParallelism()) }, worker));

  console.log(`${matches} seeded matches for each faction and player\n`);
  console.log('| Faction | Player | Wins | Endings | Winners | Avg turns | Battles | Captures | Unclaimed T10 | Rival openings | DEFCON 2 on T1-2 | DEFCON 2 ever | Attack warnings | Called off | Unwarned invasions | Offers | Taken | World events |');
  console.log('|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|');
  tallies.forEach(t => console.log(row(t)));

  const problems = tallies.flatMap(t => Object.entries(t.problems).map(([text, n]) => `${t.faction}/${t.bot}: ${text} (x${n})`));
  console.log(`\nErrors: ${problems.length === 0 ? 'none' : ''}`);
  problems.slice(0, 40).forEach(p => console.log(`  ${p}`));
  if (problems.length > 0) process.exitCode = 1;
  console.log(`Finished in ${((performance.now() - started) / 1000).toFixed(1)} s`);
};

const only = process.argv.find(a => a.startsWith('--only='))?.slice('--only='.length).split(':');
if (only) console.log(JSON.stringify(runSet(only[1] as FactionId, only[0] as BotName)));
else await main();
