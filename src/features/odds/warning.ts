// A defeat that can be seen coming. Once the odds are hopeless the player is told, plainly, with the one way back there is or the word that
// there is none. Told once, and again only after a comeback that did not last.
import { spokenZone } from '../../app/leaderLines';
import { ambitionChoices, ambitionProgress } from '../../game/ambitions';
import { checkSession, finishLinesOf } from '../../game/finishLine';
import { lateDeeds, quoteFor, quotesOf } from '../../game/odds';
import { RULES } from '../../game/rules';
import type { GameSession } from '../../game/session';
import { campaignOptions } from '../../game/support';
import { standings } from '../../game/victory';
import { nameOf, plural, upper } from '../ending/words';

export interface Warning {
  title: string;
  /** The way back, or what is still worth playing for. */
  text: string;
  /** Where the way back begins, when it has a place. */
  zoneId?: string;
}

const WARN = {
  /** From this turn on, below this chance in percent. */
  fromTurn: 10, below: 8,
  /** At the end of this turn whoever is last on the slate hears it too, unless it is nearly level. */
  byTurn: 12, last: 20,
  /** Told again only after the odds were at least this good in between. */
  comeback: 20,
  most: 2,
} as const;

/** The turns at whose end the player is told, two at most. Read from the slate alone, so it never changes afterwards. */
export const warningTurns = (session: GameSession): number[] => {
  const me = session.game.playerFaction;
  const told: number[] = [];
  let hopeful = true;
  for (const quote of quotesOf(session)) {
    const { percent } = quoteFor(quote, me);
    if (percent >= WARN.comeback) hopeful = true;
    if (quote.turn < WARN.fromTurn || !hopeful || told.length >= WARN.most) continue;
    const last = quote.turn === WARN.byTurn && told.length === 0 && percent < WARN.last && quote.odds[quote.odds.length - 1].faction === me;
    if (percent >= WARN.below && !last) continue;
    told.push(quote.turn);
    hopeful = false;
  }
  return told;
};

const TITLES: readonly ((odds: string) => string)[] = [
  odds => `Plainly: at ${odds} this match is being lost. The press office calls it a late kick-off.`,
  odds => `${odds}. Plainly, you are losing. The office comes with a good chair either way.`,
  odds => `At ${odds} you are on course to lose. The speech for that evening is ready, and has been for weeks.`,
  odds => `Plainly: ${odds} is a losing price. Three committees are looking into whose idea the Arctic was.`,
];

const wayBack = (session: GameSession): Omit<Warning, 'title'> => {
  const { game } = session;
  const me = game.playerFaction;
  const said = ambitionProgress(session, me);
  if (said?.reachable && said.bestTurn !== null)
    return { text: `One way back: ${said.name}, on turn ${said.bestTurn} at the earliest. ${said.detail}. Put everything there.` };
  const [choice] = ambitionChoices(session);
  if (choice?.bestTurn) return { text: `One way back: declare ${choice.name} under Objectives. Turn ${choice.bestTurn} would be the earliest, and nobody expects it, us included.` };
  const [line] = finishLinesOf(session).filter(l => l.running && !l.mine);
  const council = line && checkSession(game, me, line.faction);
  if (line && council?.ok)
    return { text: `First stop ${nameOf(line.faction)}: an emergency session for ${council.cost.ip} influence takes a turn off its clock. After that we can talk about winning.` };
  const [leader] = standings(game);
  const vote = campaignOptions(game, me).filter(o => o.check.ok && o.voteTurn <= RULES.maxTurns)
    .sort((a, b) => Number(b.against === leader.faction) - Number(a.against === leader.faction) || Number(isRestlessZone(session, b.zoneId)) - Number(isRestlessZone(session, a.zoneId)) || a.voteTurn - b.voteTurn)[0];
  if (vote && standings(game).findIndex(row => row.faction === me) > 0)
    return {
      zoneId: vote.zoneId,
      text: `One way back: a campaign in ${spokenZone(game.zones[vote.zoneId].name)}. It could vote on turn ${vote.voteTurn}, and what you gain there ${nameOf(vote.against)} loses.`,
    };
  return { text: `There is no way back to first place. ${consolation(session)}` };
};

const isRestlessZone = ({ game }: GameSession, zoneId: string): boolean =>
  !!game.zones[zoneId].controller && game.restless?.[game.zones[zoneId].controller!]?.zoneId === zoneId;

/** What is left to play for when the first place is gone. */
const consolation = ({ game }: GameSession): string => {
  const table = standings(game);
  const place = table.findIndex(row => row.faction === game.playerFaction);
  const next = table[place - 1];
  if (!next) return 'You can still make it close, and historians love close.';
  const gap = Math.max(1, Math.round(next.points - table[place].points));
  return `${upper(nameOf(next.faction))} is ${plural(gap, 'point')} ahead of you, though, and you still help to decide who wins.`;
};

/** Why the odds are long when hardly any orders came: the first time, and the second. The bookmaker has counted them already. */
const IDLE = ['An order from you has become a rare bird, and a slate can only mark what moves. ', 'Your orders are still few enough to have names. '] as const;

/** What the player is told after the turn that has just ended. Null on nearly every turn. */
export const warningFor = (session: GameSession): Warning | null => {
  const { game } = session;
  if (game.outcome) return null;
  const last = quotesOf(session).pop();
  const told = warningTurns(session);
  if (!last || told[told.length - 1] !== last.turn) return null;
  const { text } = quoteFor(last, game.playerFaction);
  const way = wayBack(session);
  const { orders, turns } = lateDeeds(session);
  // Long odds for a power in second place look like spite, so the reason comes first.
  const idle = turns === 3 && orders <= 3 ? IDLE[told.length - 1] : '';
  return { title: TITLES[((game.rng?.seed ?? 0) + told.length) % TITLES.length](text), ...way, text: idle + way.text };
};
