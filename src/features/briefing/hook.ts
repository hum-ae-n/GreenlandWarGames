// The one line that points ahead. Every branch reads the match as it stands, so it is always true.
import type { GameState } from '../../types/game';
import type {} from '../../game/opportunities';
import { RULES } from '../../game/rules';
import type { GameSession } from '../../game/session';
import { newTreaties } from '../../game/state';
import { getResearchSummary } from '../../game/technology';
import { threatsTo } from '../../game/threats';
import { MAJOR_POWERS, dangerLevels, goalProgress, leadingGoal, placeOf, standings } from '../../game/victory';
import type { DangerLevel } from '../../game/victory';
import type { IconName } from '../../ui/Icon';

export type HookKind = 'over' | 'attack' | 'danger' | 'goal' | 'final' | 'opportunity' | 'research' | 'deal' | 'gap' | 'aim';

export interface Hook {
  kind: HookKind;
  tone: 'bad' | 'warn' | 'good';
  icon: IconName;
  title: string;
  text: string;
  /** Where to look, when there is a place. */
  zoneId?: string;
}

/** From here on a defeat is close enough to come before everything but an attack. */
const LOSING = 75;
/** Points apart that one good turn can close. */
const CLOSE_GAP = 30;

const attack = ({ game }: GameSession): Hook | null => {
  const threat = threatsTo(game, game.playerFaction).find(t => t.level === 'danger');
  return threat ? {
    kind: 'attack', tone: 'bad', icon: 'threat', zoneId: threat.zoneId,
    title: threat.reason.replace(/\.$/, ''),
    text: 'An attack may come when you end this turn. You have this turn to answer.',
  } : null;
};

const DANGER_TITLES: Record<DangerLevel['type'], string> = {
  nuclear_apocalypse: 'Nuclear war is close',
  regime_collapse: 'Your government is close to falling',
  total_defeat: 'You are close to being driven out',
  climate_catastrophe: 'The ice is close to gone',
};

const danger = ({ game }: GameSession): Hook | null => {
  const worst = dangerLevels(game).reduce((a, b) => (b.danger > a.danger ? b : a));
  return worst.danger >= LOSING ? {
    kind: 'danger', tone: 'bad', icon: 'warning',
    title: DANGER_TITLES[worst.type],
    text: `${worst.detail}. You lose the match this way: ${worst.description.charAt(0).toLowerCase()}${worst.description.slice(1)}`,
  } : null;
};

const heldZones = (game: GameState, faction: string): number =>
  Object.values(game.zones).filter(z => z.controller === faction).length;

/** A goal that needs one more turn, one more zone or one more treaty. Rivals first: they are the urgent ones. */
const nearGoal = (session: GameSession): Hook | null => {
  const { game } = session;
  const me = game.playerFaction;
  for (const faction of [...MAJOR_POWERS.filter(f => f !== me), me]) {
    const mine = faction === me;
    const name = mine ? 'You' : game.factions[faction].shortName;
    const goals = goalProgress(session, faction).filter(g => g.type !== 'points');
    const last = goals.find(g => g.met && g.held > 0 && g.needed - g.held === 1);
    const base = { kind: 'goal', tone: mine ? 'good' : 'bad', icon: 'crown' } as const;
    if (last) return {
      ...base,
      title: mine ? `One more turn and you win: ${last.name}` : `${name} is one turn from winning: ${last.name}`,
      text: mine ? `${last.detail}. Hold it.` : `${last.detail}. ${last.counter}`,
    };
    const { hegemonicZones, diplomaticTreaties } = RULES.end;
    const short = goals.find(g =>
      (g.type === 'hegemonic' && heldZones(game, faction) === hegemonicZones - 1)
      || (g.type === 'diplomatic' && newTreaties(game, faction) === diplomaticTreaties - 1));
    if (short) return {
      ...base,
      title: `${name} ${mine ? 'need' : 'needs'} one more ${short.type === 'hegemonic' ? 'zone' : 'treaty'} for ${short.name}`,
      text: mine ? `${short.detail}. ${short.howToWin}` : `${short.detail}. ${short.counter}`,
    };
  }
  return null;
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

const points = (n: number): string => `${n} ${n === 1 ? 'point' : 'points'}`;

const gapTitle = ({ gap, ahead, name }: ReturnType<typeof gapTo>): string =>
  gap === 0 ? `Level on points with ${name}` : `${points(gap)} ${ahead ? 'ahead of' : 'behind'} ${name}`;

const final = ({ game }: GameSession): Hook | null =>
  game.turn === RULES.maxTurns ? {
    kind: 'final', tone: 'warn', icon: 'trophy',
    title: `The last turn. ${gapTitle(gapTo(game))}`,
    text: `You are ${placeOf(game, game.playerFaction)} of ${MAJOR_POWERS.length}. The most points when this turn ends wins the match.`,
  } : null;

const expiring = ({ game }: GameSession): Hook | null => {
  const chance = game.opportunities?.find(o => o.expiresTurn === game.turn);
  return chance ? {
    kind: 'opportunity', tone: 'warn', icon: 'opportunity', zoneId: chance.zoneId,
    title: `Last chance: ${chance.title}`,
    text: 'The offer is gone when you end this turn.',
  } : null;
};

const research = ({ tech }: GameSession): Hook | null => {
  const { currentTech, turnsRemaining } = getResearchSummary(tech);
  return currentTech && turnsRemaining === 1 ? {
    kind: 'research', tone: 'good', icon: 'tech',
    title: `${currentTech.name} is ready next turn`,
    text: `${currentTech.description.replace(/\.$/, '')}. The work finishes when you end this turn.`,
  } : null;
};

const endingDeal = ({ game, economy }: GameSession): Hook | null => {
  const deal = economy.tradeDeals.find(d =>
    d.isActive && d.turnsRemaining === 1 && d.factions.includes(game.playerFaction));
  if (!deal) return null;
  const partner = deal.factions.find(f => f !== game.playerFaction)!;
  return {
    kind: 'deal', tone: 'warn', icon: 'handshake',
    title: `Your ${deal.name} with ${game.factions[partner].shortName} is about to end`,
    text: 'It pays one last time when you end this turn. After that you can propose it again.',
  };
};

const closeRace = ({ game }: GameSession): Hook | null => {
  const race = gapTo(game);
  if (race.gap > CLOSE_GAP) return null;
  return {
    kind: 'gap', tone: race.ahead ? 'warn' : 'good', icon: 'trophy',
    title: gapTitle(race),
    text: race.ahead
      ? `You are ${placeOf(game, game.playerFaction)}. A new zone would widen the lead.`
      : `You are ${placeOf(game, game.playerFaction)}. One new zone could be enough to pass ${race.name}.`,
  };
};

const aim = (session: GameSession): Hook => {
  const goal = leadingGoal(goalProgress(session));
  return {
    kind: 'aim', tone: 'good', icon: 'objectives',
    title: `Your best path: ${goal.name}`,
    text: `${goal.detail}. ${goal.howToWin}`,
  };
};

const over = ({ game }: GameSession): Hook | null =>
  game.outcome ? {
    kind: 'over', tone: game.outcome.result === 'victory' ? 'good' : 'bad', icon: 'trophy',
    title: 'The match is decided', text: 'Continue to see how it ended.',
  } : null;

const IN_ORDER = [over, attack, danger, nearGoal, final, expiring, research, endingDeal, closeRace];

/** Why the next turn matters: the most urgent true thing, or the goal the player is closest to. */
export const forwardHook = (session: GameSession): Hook => {
  for (const find of IN_ORDER) {
    const hook = find(session);
    if (hook) return hook;
  }
  return aim(session);
};
