// The one line that points ahead. Every source reads the match as it stands, so it is always true.
import type { GameState } from '../../types/game';
import type {} from '../../game/opportunities';
import { canContest, flashpointLeader, flashpointTurnsLeft, openFlashpoints } from '../../game/flashpoints';
import { finishLinesOf, priceOf } from '../../game/finishLine';
import type { FinishLine } from '../../game/finishLine';
import { grandProjectName, trayGoals } from '../../game/goals';
import { grandProjectViews } from '../../game/grandProjects';
import { rivalView } from '../../game/rivalMind';
import { RULES, needOf } from '../../game/rules';
import type { GameSession } from '../../game/session';
import { newTreaties } from '../../game/state';
import { SUPPORT, campaignsAgainst, checkAnswer, checkCampaign, earliestVote, openCampaigns } from '../../game/support';
import { getResearchSummary } from '../../game/technology';
import { claimableZones, threatsTo } from '../../game/threats';
import { unspentOrders } from '../../game/unspent';
import { MAJOR_POWERS, dangerLevels, goalProgress, leadingGoal, placeOf, standings } from '../../game/victory';
import type { DangerLevel } from '../../game/victory';
import type { IconName } from '../../ui/Icon';
import { outOfReach } from '../goals/reach';
import { sinking, stallOf } from './why';

export type HookKind =
  | 'over' | 'finish' | 'attack' | 'vote' | 'danger' | 'goal' | 'final' | 'contest' | 'project' | 'opportunity' | 'research' | 'intent'
  | 'deal' | 'tray' | 'claim' | 'gap' | 'aim' | 'stall';

export interface Hook {
  kind: HookKind;
  tone: 'bad' | 'warn' | 'good';
  icon: IconName;
  title: string;
  /** The same in at most eight words or so, for the front of the page. Missing when the title is short already. */
  short?: string;
  text: string;
  /** What the player can do about it, a dozen words at most. Missing where there is nothing to be done, or no hurry. */
  act?: string;
  /** Where to look, when there is a place. */
  zoneId?: string;
}

interface Candidate extends Hook {
  /** What it is about. The same key is never used two turns in a row, unless it is too urgent to leave out. */
  key: string;
  /** Higher is said first. */
  weight: number;
  /** Something that can only be true for one turn, so it cannot repeat. */
  once?: boolean;
  /** The same news in other words, for things that stay urgent turn after turn. */
  again?: string;
}

/** From here on a defeat is close enough to come before everything but an attack. */
const LOSING = 75;
/** Points apart that one good turn can close. */
const CLOSE_GAP = 30;

const count = (n: number, one: string): string => `${n} ${one}${n === 1 ? '' : 's'}`;
const plain = (text: string): string => text.replace(/\.$/, '');
const lower = (text: string): string => text.charAt(0).toLowerCase() + text.slice(1);

const over = ({ game }: GameSession): Candidate[] =>
  game.outcome ? [{
    key: 'over', weight: 1000, once: true,
    kind: 'over', tone: game.outcome.result === 'victory' ? 'good' : 'bad', icon: 'trophy',
    title: 'The match is decided', text: 'Continue to see how it ended.',
  }] : [];

const attacks = ({ game }: GameSession): Candidate[] =>
  threatsTo(game, game.playerFaction).filter(t => t.level === 'danger').map((threat, i) => ({
    key: `attack:${threat.zoneId}`, weight: 100 - i, once: true,
    kind: 'attack', tone: 'bad', icon: 'threat', zoneId: threat.zoneId,
    title: plain(threat.reason), short: `${game.factions[threat.by].shortName} may attack ${game.zones[threat.zoneId].name}`,
    again: `${game.zones[threat.zoneId].name} is in danger: ${game.factions[threat.by].shortName} may attack`,
    text: 'An attack may come when you end this turn. You have this turn to answer.',
    act: `Fortify or reinforce it, or calm ${game.factions[threat.by].shortName} down.`,
  }));

const voteAct = (game: GameState, zoneId: string, support: number, now: boolean): string => {
  if (support >= SUPPORT.needed) return 'Too late to stop. Spend your actions elsewhere.';
  const { ok, cost } = checkAnswer(game, game.playerFaction, zoneId);
  return ok ? `Open the zone and answer: ${priceOf(cost)}.` : now ? 'You cannot pay for an answer today.' : 'Save up for an answer.';
};

/** Votes that could come when this turn or the next one ends: against the player first, then the player's own. */
const votes = ({ game }: GameSession): Candidate[] => {
  const me = game.playerFaction;
  const base = { kind: 'vote', icon: 'flag' } as const;
  const lost = campaignsAgainst(game, me).filter(c => earliestVote(game, c) <= game.turn + 1).map((c, i): Candidate => {
    const zone = game.zones[c.zoneId].name;
    const rival = game.factions[c.by].shortName;
    const now = earliestVote(game, c) === game.turn;
    return {
      ...base, key: `vote:${c.by}:${c.zoneId}`, weight: (now ? 94 : 72) - i / 10, once: now, tone: 'bad', zoneId: c.zoneId,
      title: now ? `${zone} could vote for ${rival} when this turn ends` : `${zone} could vote for ${rival} next turn`,
      again: now ? `${rival} may win ${zone} over this turn` : undefined, short: `${rival} may win ${zone}${now ? ' tonight' : ''}`,
      text: checkAnswer(game, me, c.zoneId).ok ? `Support is ${Math.round(c.support)} of ${SUPPORT.needed}. An answer from the zone takes ${SUPPORT.answer} off.`
        : `Support is ${Math.round(c.support)} of ${SUPPORT.needed}.`,
      act: voteAct(game, c.zoneId, c.support, now),
    };
  });
  const own = openCampaigns(game).filter(c => c.by === me && earliestVote(game, c) === game.turn).map((c, i): Candidate => {
    const zone = game.zones[c.zoneId].name;
    const done = c.support >= SUPPORT.needed;
    return {
      ...base, key: `vote:${c.zoneId}`, weight: 81 - i / 10, once: true, tone: 'good', zoneId: c.zoneId,
      title: done ? `${zone} votes for you when this turn ends` : `One more order, and ${zone} votes for you`,
      short: done ? `${zone} votes for you tonight` : `One more order wins ${zone}`,
      text: done ? 'Support is complete. Nothing can stop the count.'
        : checkCampaign(game, me, c.zoneId).ok ? `Support is ${Math.round(c.support)} of ${SUPPORT.needed}. The zone votes when this turn ends.`
          : `Support is ${Math.round(c.support)} of ${SUPPORT.needed}. It fades without an order.`,
    };
  });
  return [...lost, ...own];
};

const DANGER_TITLES: Record<DangerLevel['type'], [string, string]> = {
  nuclear_apocalypse: ['Nuclear war is close', 'The world is still one mistake from nuclear war'],
  regime_collapse: ['Your government is close to falling', 'Your government is hanging by a thread'],
  total_defeat: ['You are close to being driven out', 'Your foothold in the Arctic is nearly gone'],
  climate_catastrophe: ['The ice is close to gone', 'Very little ice is left'],
};

const DANGER_ACTS: Record<DangerLevel['type'], string> = {
  nuclear_apocalypse: 'Talk to somebody: a treaty, a Council motion, no more threats.',
  regime_collapse: 'Raise legitimacy: listen to locals, keep treaties, start no wars.',
  total_defeat: 'Claim a free zone, or fortify the last one.',
  climate_catastrophe: 'Stop digging and drilling, all of you.',
};

const danger = ({ game }: GameSession): Candidate[] => {
  const worst = dangerLevels(game).reduce((a, b) => (b.danger > a.danger ? b : a));
  if (worst.danger < LOSING) return [];
  const [title, again] = DANGER_TITLES[worst.type];
  return [{
    key: `danger:${worst.type}`, weight: 95, once: true, kind: 'danger', tone: 'bad', icon: 'warning', title, again,
    text: `${worst.detail}. You lose the match this way: ${lower(worst.description)}`,
    act: DANGER_ACTS[worst.type],
  }];
};

const heldZones = (game: GameState, faction: string): number =>
  Object.values(game.zones).filter(z => z.controller === faction).length;

/** Somebody is within three turns of winning early. A clock that runs comes before everything, and a rival's before the player's own. */
const stopAct = ({ help, mine }: FinishLine): string | undefined => {
  const order = help.find(h => h.ok && !h.takes) ?? help.find(h => h.ok);
  if (order) return `${mine ? '' : 'Stop it: '}${mine ? order.label : lower(order.label)}${order.price ? ` (${order.price})` : ''}.`;
  return mine ? undefined : 'No order of yours stops it today.';
};

const finishes = (_: GameSession, lines: FinishLine[]): Candidate[] => lines.map((line, i): Candidate => ({
  key: `finish:${line.faction}:${line.type}`, weight: (line.running ? 120 : line.mine ? 94 : 110) - i - (line.mine ? 5 : 0), once: true,
  kind: 'finish', tone: line.mine ? 'good' : 'bad', icon: 'crown', title: line.title, short: line.title.split(':')[0], text: line.text, act: stopAct(line),
  ...(line.help.find(help => help.zoneId) ? { zoneId: line.help.find(help => help.zoneId)!.zoneId } : {}),
}));

/** A win that needs one more turn, one more zone or one more treaty. Rivals first: they are the urgent ones. */
const nearWins = (session: GameSession, lines: FinishLine[]): Candidate[] => {
  const { game } = session;
  const me = game.playerFaction;
  // What the finish line says already is not said again in other words.
  const told = lines.map(line => `${line.faction}:${line.type}`);
  return [...MAJOR_POWERS.filter(f => f !== me), me].flatMap((faction, order): Candidate[] => {
    const mine = faction === me;
    const name = mine ? 'You' : game.factions[faction].shortName;
    const goals = goalProgress(session, faction).filter(g => g.type !== 'points' && g.reachable && !told.includes(`${faction}:${g.type}`));
    const base = { kind: 'goal', tone: mine ? 'good' : 'bad', icon: 'crown' } as const;
    const last = goals.find(g => g.met && g.held > 0 && g.needed - g.held === 1);
    if (last) return [{
      ...base, key: `last:${faction}:${last.type}`, weight: 93 - order / 10, once: true,
      title: mine ? `One more turn and you win: ${last.name}` : `${name} is one turn from winning: ${last.name}`,
      again: mine ? `Hold on: ${last.name} is yours after this turn` : `Stop ${name} now, or it wins: ${last.name}`,
      short: mine ? 'One more turn and you win' : `${name} is one turn from winning`,
      text: mine ? `${last.detail}. Hold it.` : `${last.detail}. ${last.counter}`,
    }];
    const need = needOf(game, faction);
    const { hegemonicZones, diplomaticTreaties } = need;
    const short = goals.find(g =>
      (g.type === 'hegemonic' && heldZones(game, faction) === hegemonicZones - 1)
      || (g.type === 'diplomatic' && newTreaties(game, faction) === diplomaticTreaties - 1));
    if (!short) return [];
    // Said in full, name and rule, because the first time it is the first the player hears of an early win.
    const zones = short.type === 'hegemonic';
    const wanted = zones ? hegemonicZones : diplomaticTreaties;
    const early = game.turn < RULES.end.fromTurn;
    const rule = `${wanted} ${zones ? 'zones' : 'treaties'} held for ${need.turns[short.type as 'hegemonic' | 'diplomatic']} turns win${early ? ` from turn ${RULES.end.fromTurn}` : ' the match'}.`;
    return [{
      ...base, key: `short:${faction}:${short.type}`,
      // Nothing counts yet, so whatever else presses goes first.
      weight: (early ? 53 : 82) - order / 10, tone: mine ? 'good' : early ? 'warn' : 'bad',
      title: `${name} could win early: ${wanted - 1} of ${wanted} ${zones ? 'zones' : 'treaties'}`,
      act: `${rule} ${mine ? (zones ? 'Get one more.' : 'Sign one more.') : zones ? (claimableZones(game, me).length > 0 ? 'Claim what is free first.' : 'Take or win over one of its own.') : 'Court its friends first.'}`,
      text: mine ? `${short.detail}. ${short.howToWin}` : `${short.detail}. ${short.counter}`,
    }];
  });
};

/** "14 points behind Russia", for the power just ahead or, when leading or alone, the one just behind. */
const gapTo = (game: GameState): { gap: number; ahead: boolean; name: string } => {
  const table = standings(game);
  const i = table.findIndex(row => row.faction === game.playerFaction);
  const describe = (j: number, ahead: boolean) => ({
    gap: Math.abs(table[j].points - table[i].points), ahead, name: game.factions[table[j].faction].shortName,
  });
  const above = i > 0 ? describe(i - 1, false) : null;
  const below = i < table.length - 1 ? describe(i + 1, true) : null;
  return above && (above.gap <= CLOSE_GAP || !below || below.gap > CLOSE_GAP) ? above : below!;
};

const gapTitle = ({ gap, ahead, name }: ReturnType<typeof gapTo>): string =>
  gap === 0 ? `Level on points with ${name}` : `${count(gap, 'point')} ${ahead ? 'ahead of' : 'behind'} ${name}`;

const final = ({ game }: GameSession): Candidate[] => {
  if (game.turn !== RULES.maxTurns) return [];
  const gone = outOfReach(game);
  const table = standings(game);
  const [first] = table;
  // The neighbour in the table is not who has to be caught.
  const far = table.findIndex(row => row.faction === game.playerFaction) > 1;
  const lead = Math.round(first.points - game.factions[game.playerFaction].victoryPoints);
  return [{
    key: 'final', weight: 90, once: true, kind: 'final', tone: 'warn', icon: 'trophy',
    title: gone ? `The last turn. First is gone: ${game.factions[gone.leader].shortName} ${gone.gap} ahead` : `The last turn. ${far ? `${game.factions[first.faction].shortName} leads you by ${lead}` : gapTitle(gapTo(game))}`,
    text: `You are ${placeOf(game, game.playerFaction)} of ${MAJOR_POWERS.length}. The most points when this turn ends wins the match.`,
    ...(gone ? { act: gone.act } : {}),
  }];
};

/** Nothing has moved for five turns. The one order that would change that comes with it. */
const stall = (session: GameSession): Candidate[] => {
  const { game } = session;
  const still = stallOf(session);
  if (!still || game.turn >= RULES.maxTurns) return [];
  const [order] = unspentOrders(game).filter(o => o.kind !== 'answer');
  const made = `${still.made > 0 ? '+' : ''}${still.made}`;
  return [{
    key: 'stall', weight: 87, once: true, kind: 'stall', tone: 'warn', icon: 'clock',
    title: `You are ${sinking(still) ? 'losing ground' : 'standing still'}: ${made} points in 5 turns`, ...(order?.zoneId ? { zoneId: order.zoneId } : {}),
    text: `${game.factions[still.rival].shortName} made ${still.rivalMade} in the same time. New zones, treaties and landmarks move the table. Waiting does not.`,
    act: order ? `This would move it: ${lower(order.order)}.` : 'Save for a landmark or a claim, then spend it all.',
  }];
};

const contests = ({ game }: GameSession): Candidate[] => openFlashpoints(game).map(contest => {
  const zone = game.zones[contest.zoneId].name;
  const left = flashpointTurnsLeft(game, contest);
  const leader = flashpointLeader(contest);
  const mine = leader === game.playerFaction;
  const stand = !leader ? 'Nobody leads' : mine ? 'You lead' : `${game.factions[leader].shortName} leads`;
  return {
    key: `contest:${contest.id}`, weight: left === 1 ? 86 : 52, once: left === 1,
    kind: 'contest', tone: mine ? 'good' : 'warn', icon: 'flag', zoneId: contest.zoneId,
    title: left === 1 ? `The contest for ${zone} is settled this turn` : `${count(left, 'turn')} left in the contest for ${zone}`,
    ...(left === 1 ? { short: `Last call in ${zone}` } : {}),
    text: `${stand}. The prize: ${contest.prize}.`,
    ...(left === 1 && !mine ? { act: canContest(game, game.playerFaction, contest.zoneId) ? 'Patrol there today, or send a unit.' : 'Too far away for you to matter today.' } : {}),
  };
});

const projects = ({ game }: GameSession): Candidate[] => grandProjectViews(game).flatMap(({ info, state, yours, rival }): Candidate[] => {
  if (state.owner) return [];
  const base = { kind: 'project', icon: 'anchor', zoneId: state.zoneId } as const;
  const rows: Candidate[] = [];
  // Too late to finish is nothing to look forward to.
  const time = RULES.maxTurns - game.turn + 1;
  if (rival && rival.paid === info.stages - 1) rows.push({
    ...base, key: `rival-project:${info.id}`, weight: 79, tone: 'bad',
    title: `${game.factions[rival.faction].shortName} is one stage from the ${grandProjectName(info.id)}`,
    short: `${game.factions[rival.faction].shortName} nearly has the ${grandProjectName(info.id)}`,
    text: yours > 0 ? `You have paid ${yours} of ${info.stages}. Only the first to finish keeps it.` : `The first to finish keeps it, with ${info.points} points.`,
  });
  if (yours > 0 && info.stages - yours <= time) rows.push(yours === info.stages - 1 ? {
    ...base, key: `project:${info.id}`, weight: 77, tone: 'good',
    title: `One more stage and the ${grandProjectName(info.id)} is yours`, short: `One stage to the ${grandProjectName(info.id)}`, text: info.reward,
  } : {
    ...base, key: `project:${info.id}`, weight: 42, tone: 'good',
    title: `${count(info.stages - yours, 'stage')} to go on the ${grandProjectName(info.id)}`, text: info.reward,
  });
  return rows;
});

const offers = ({ game }: GameSession): Candidate[] => (game.opportunities ?? []).flatMap((offer): Candidate[] => {
  if (offer.expiresTurn < game.turn) return [];
  const last = offer.expiresTurn === game.turn;
  return [{
    key: `offer:${offer.id}`, weight: last ? 74 : 46, once: true,
    kind: 'opportunity', tone: last ? 'warn' : 'good', icon: 'opportunity', zoneId: offer.zoneId,
    title: last ? `Last chance: ${offer.title}` : `On your desk: ${offer.title}`, short: offer.title,
    text: last ? 'The offer is gone when you end this turn.' : 'The offer waits under Actions, but not for long.',
    ...(last ? { act: 'It is under Actions, until you end the turn.' } : {}),
  }];
});

const research = ({ tech }: GameSession): Candidate[] => {
  const { currentTech, turnsRemaining } = getResearchSummary(tech);
  if (!currentTech) return [];
  const next = turnsRemaining === 1;
  return [{
    key: `research:${currentTech.id}`, weight: next ? 70 : 30, once: next, kind: 'research', tone: 'good', icon: 'tech',
    title: next ? `${currentTech.name} is ready next turn` : `${currentTech.name} is ${turnsRemaining} turns away`,
    text: `${plain(currentTech.description)}.${next ? ' The work finishes when you end this turn.' : ''}`,
  }];
};

/** What the rivals are about to do, as far as the player may know it. */
const intents = ({ game }: GameSession): Candidate[] => MAJOR_POWERS.filter(f => f !== game.playerFaction).flatMap((faction, order): Candidate[] => {
  const { intent } = rivalView(game, faction);
  if (!intent) return [];
  const atMe = intent.target === game.playerFaction || (!!intent.zoneId && game.zones[intent.zoneId]?.controller === game.playerFaction);
  return [{
    key: `intent:${faction}`, weight: (atMe ? 68 : intent.detail === 'exact' ? 57 : 47) - order / 10,
    kind: 'intent', tone: atMe ? 'bad' : 'warn', icon: 'eye', zoneId: intent.zoneId,
    title: plain(intent.text), short: `${game.factions[faction].shortName} ${intent.zoneId ? `is eyeing ${game.zones[intent.zoneId].name}` : 'is up to something'}`,
    text: intent.detail === 'exact' ? 'It will happen when this turn ends, unless something changes its mind.'
      : `Intelligence on ${game.factions[faction].shortName} would tell you more.`,
    ...(atMe && intent.zoneId ? { act: `Fortify ${game.zones[intent.zoneId].name}, or talk to its people first.` } : {}),
  }];
});

const endingDeals = ({ game, economy }: GameSession): Candidate[] => economy.tradeDeals
  .filter(d => d.isActive && d.turnsRemaining === 1 && d.factions.includes(game.playerFaction))
  .map(deal => {
    const partner = game.factions[deal.factions.find(f => f !== game.playerFaction)!].shortName;
    return {
      key: `deal:${deal.id}`, weight: 62, once: true, kind: 'deal', tone: 'warn', icon: 'handshake',
      // Deals already carry the partner in their name.
      short: `Your deal with ${partner} is running out`,
      title: `Your ${deal.name.includes(partner) ? deal.name : `${deal.name} with ${partner}`} is about to end`,
      text: 'It pays one last time when you end this turn. After that you can propose it again.',
    };
  });

/** The goal for the next turns, when it is nearly done. */
const nearGoal = (session: GameSession): Candidate[] => trayGoals(session)
  .filter(g => g.span === 'soon' && g.status === 'open' && g.need > 1 && g.need - g.have === 1 && ['expand', 'treaties', 'harvest'].includes(g.task.kind))
  .map(goal => ({
    key: `tray:${goal.id}`, weight: 58, kind: 'tray', tone: 'good', icon: 'objectives', zoneId: goal.zoneId,
    title: `One step left: ${lower(goal.title)}`,
    text: `You have ${goal.have} of ${goal.need}. It counts until the end of turn ${goal.dueTurn}.`,
  }));

const openGround = ({ game }: GameSession): Candidate[] => {
  const free = claimableZones(game, game.playerFaction);
  if (free.length === 0) return [];
  const [first] = free;
  return [{
    key: 'claim', weight: 44, kind: 'claim', tone: 'good', icon: 'flag', zoneId: first,
    title: free.length === 1 ? `${game.zones[first].name} is still free` : `${free.length} zones within reach still have no owner`,
    text: `A claim costs ${RULES.zoneActionCosts.claim.ip} influence. Rivals are looking at the same map.`,
  }];
};

const table = ({ game }: GameSession): Candidate[] => {
  const race = gapTo(game);
  const close = race.gap <= CLOSE_GAP;
  const place = placeOf(game, game.playerFaction);
  return [{
    key: 'standing', weight: close ? 49 : 18, kind: 'gap', tone: race.ahead ? 'warn' : 'good', icon: 'trophy',
    title: gapTitle(race),
    text: race.ahead
      ? close ? `You are ${place}. A new zone would widen the lead.` : `You are ${place}. Zones, treaties and projects keep it that way.`
      : close ? `You are ${place}. One new zone could be enough to pass ${race.name}.`
        : `You are ${place}. Contested zones and grand projects close a gap fastest.`,
  }];
};

const aim = (session: GameSession): Candidate[] => {
  const { game } = session;
  const goal = leadingGoal(goalProgress(session));
  const [first, second] = standings(game);
  const mine = game.factions[game.playerFaction].victoryPoints;
  const base = { key: 'aim', weight: 20, kind: 'aim', tone: 'good', icon: 'objectives' } as const;
  if (goal.type !== 'points') return [{
    ...base, title: `Your best path: ${goal.name}`, text: `${goal.detail}. ${goal.howToWin}`,
  }];
  const left = RULES.maxTurns - game.turn + 1;
  return [first.faction === game.playerFaction ? {
    ...base, title: `Stay in front for ${left === 1 ? 'one more turn' : `${left} more turns`}`,
    text: `${goal.name}: you lead ${game.factions[second.faction].shortName} by ${count(first.points - second.points, 'point')}.`,
  } : {
    ...base, title: `${count(first.points - mine, 'point')} to catch ${game.factions[first.faction].shortName} in ${count(left, 'turn')}`,
    text: `${goal.name} is your best path: ${lower(goal.howToWin)}`,
  }];
};

/** An even or odd number for a subject. On turns of the other kind it waits, so nothing is told twice running. */
const PARITY: Record<string, number> = { standing: 0, aim: 1 };
const parityOf = (key: string): number =>
  PARITY[key] ?? [...key].reduce((sum, c) => sum + c.charCodeAt(0), 0) % 2;

const SOURCES: ((session: GameSession, lines: FinishLine[]) => Candidate[])[] = [
  over, finishes, attacks, votes, danger, nearWins, final, stall, contests, projects, offers, research, intents, endingDeals, nearGoal, openGround, table, aim,
];

/**
 * Why the next turn matters: the most urgent true thing that was not said last turn.
 * One of the last two sources is always there, so there is always an answer.
 * `beside` is for the slip, which lies next to the banner of the finish line: it says what comes after that.
 */
export const forwardHook = (session: GameSession, beside = false): Hook => {
  const beat = session.game.turn % 2;
  const lines = finishLinesOf(session);
  const [best] = SOURCES.flatMap(find => find(session, lines))
    .filter(c => !(beside && c.kind === 'finish'))
    .filter(c => c.once || parityOf(c.key) === beat)
    .sort((a, b) => b.weight - a.weight);
  const { kind, tone, icon, title, short, again, text, act, zoneId } = best;
  return { kind, tone, icon, title: again && beat ? again : title, ...(short ? { short } : {}), text, ...(act ? { act } : {}), ...(zoneId ? { zoneId } : {}) };
};
