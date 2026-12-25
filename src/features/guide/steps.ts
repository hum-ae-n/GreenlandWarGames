// What the guide says next. Pure: the match and the progress go in, one card comes out.
import { openFlashpoints } from '../../game/flashpoints';
import { grandProjectViews } from '../../game/grandProjects';
import { openOpportunities } from '../../game/opportunities';
import { rivalView } from '../../game/rivalMind';
import { RULES, apOf, canPay } from '../../game/rules';
import type { GameSession } from '../../game/session';
import { claimableZones, threatsTo } from '../../game/threats';
import { MAJOR_POWERS } from '../../game/victory';
import { rivalMoves } from '../briefing/rivals';
import { lastTurnEvents } from '../briefing/summary';
import { TURNS_UP } from './progress';
import type { GuideProgress, StepId } from './progress';

/** Marked in the interface with data-guide. 'claim' is the order in the bar of an open zone. */
export type GuideTarget = 'end-turn' | 'actions' | 'offers' | 'projects' | 'contest' | 'map' | 'goals' | 'claim' | 'crisis';

export interface GuideCard {
  id: string;
  title: string;
  /** At most 30 words. */
  text: string;
  /** What it points at, the best first. Empty when there is nothing to point at. */
  targets: GuideTarget[];
  zoneId?: string;
  /** A step is finished by doing it. A tip, and a step without anything to do, is read and put away. */
  read: boolean;
  /** 1-based, for steps only. */
  step?: number;
  /** One line about the step that was given up on just now. */
  farewell?: string;
}

export const STEPS: readonly StepId[] = ['claim', 'end', 'move', 'spend', 'crisis', 'goal', 'done'];
/** The farewell is not something to do. */
export const STEP_COUNT = STEPS.length - 1;

type Card = Omit<GuideCard, 'id' | 'step' | 'read' | 'farewell'> & { read?: boolean };

/** Said once, in the card after the one nobody acted on. */
const FAREWELLS: Partial<Record<StepId, string>> = {
  claim: 'The empty zones and I will stop waiting by the phone.',
  move: 'Fine. Your rivals can narrate themselves.',
  crisis: 'The crisis says it can find its own way to you.',
  goal: 'Goals withdrawn. They were going stale on the screen.',
};

/** True once a card has been up on enough earlier turns. */
const wornOut = ({ shown }: GuideProgress, id: string, turn: number): boolean =>
  (shown?.[id]?.filter(t => t < turn).length ?? 0) >= TURNS_UP;

/** The last turn of a step: the claim is bound to the start of the guide, the others to how long they were up. */
const expired = (step: StepId, progress: GuideProgress, turn: number): boolean =>
  wornOut(progress, step, turn) || (step === 'claim' && turn > progress.fromTurn + 1);

const worth = ({ game }: GameSession, zoneId: string): number => {
  const { shipping, oil, gas } = game.zones[zoneId].resources;
  return shipping * 2 + oil + gas;
};

/** The place the last rival move worth seeing happened, or one a rival holds. */
const rivalAct = (session: GameSession): { text: string; zoneId?: string; name?: string } => {
  const { game } = session;
  const moves = rivalMoves(session, lastTurnEvents(session));
  const shown = moves.find(m => m.main?.zoneId && game.zones[m.main.zoneId]);
  const { main, text } = shown ?? moves[0];
  const zoneId = shown ? main!.zoneId : undefined;
  return { text, ...(zoneId ? { zoneId, name: game.zones[zoneId].name } : {}) };
};

/** The card of a step, or null when it is done or cannot be done in this match. */
const stepCard = (step: StepId, session: GameSession, { fromTurn, looked }: GuideProgress, claimOpen: boolean): Card | null => {
  const { game } = session;
  const me = game.playerFaction;
  switch (step) {
    case 'claim': {
      const claimed = (game.log ?? []).some(e => e.kind === 'claim' && e.actor === me && e.turn >= fromTurn);
      const free = claimableZones(game, me).sort((a, b) => worth(session, b) - worth(session, a));
      if (claimed || free.length === 0 || !canPay(game, me, RULES.zoneActionCosts.claim).ok) return null;
      const name = game.zones[free[0]].name;
      return claimOpen ? {
        title: 'Now choose Claim',
        text: `It uses 1 of your ${RULES.actionPoints} actions and ${RULES.zoneActionCosts.claim.ip} influence. Every zone brings points and income.`,
        targets: ['claim'],
      } : {
        title: 'Claim a zone',
        text: `${name} belongs to nobody. Choose it on the map, or let me take you there. A dashed outline marks every zone you can claim.`,
        targets: ['map'], zoneId: free[0],
      };
    }
    case 'end':
      return game.turn > fromTurn ? null : {
        title: 'End the turn',
        text: 'You may spend your other actions first. Then end the turn, and the map shows what your rivals do.',
        targets: ['end-turn'],
      };
    case 'move': {
      if (looked.includes('move')) return null;
      const { text, zoneId, name } = rivalAct(session);
      return {
        title: 'What a rival did',
        text: zoneId ? `${text}. Choose ${name} on the map to see what stands there.` : `${text}. The Log keeps every move you know of.`,
        targets: zoneId ? ['map'] : [], ...(zoneId ? { zoneId } : { read: true }),
      };
    }
    case 'spend':
      return game.turn > fromTurn + 1 ? null : {
        title: 'Your turn again',
        text: `You have ${apOf(game, me)} actions. Spend them on a goal, a free zone or research, then end the turn. Unused actions are lost.`,
        targets: ['end-turn'],
      };
    case 'crisis':
      // A new crisis opens by itself. This is for a player who has put it off.
      return !game.activeCrisis || looked.includes('crisis') ? null : {
        title: 'The crisis is still open',
        text: 'Every answer shows what it costs and what it brings, and waiting costs more each time. Answer now, or when it comes back next turn.',
        targets: ['crisis'], read: true,
      };
    case 'goal':
      return looked.includes('goal') ? null : {
        title: 'Choose a goal',
        text: 'Three goals are always open: for this turn, for the next few and for the match. Choose one, and it takes you there.',
        targets: ['goals'],
      };
    case 'done':
      return looked.includes('done') ? null : {
        title: 'The Arctic is yours to play',
        text: 'New things introduce themselves when they first matter. Everything else is in How to play.',
        targets: [], read: true,
      };
  }
};

/** Everything a player meets later, each told once, on the first turn it matters. */
const TIPS: { id: string; card(session: GameSession): Card | null }[] = [
  {
    id: 'attack',
    card: ({ game }) => {
      const threat = threatsTo(game, game.playerFaction).find(t => t.level === 'danger');
      return threat ? {
        title: 'An attack is coming',
        text: `${game.zones[threat.zoneId].name} may be attacked when this turn ends. Fortify it, move units there, or calm things down.`,
        targets: ['map'], zoneId: threat.zoneId,
      } : null;
    },
  },
  {
    id: 'nuclear',
    card: ({ game }) => (game.nuclearReadiness === 'peacetime' ? null : {
      title: 'The nuclear alert is up',
      text: 'High tension raises it. If it comes to war, everybody loses. Treaties and talks bring it down again.',
      targets: [],
    }),
  },
  {
    id: 'contest',
    card: ({ game }) => {
      const [contest] = openFlashpoints(game);
      return contest ? {
        title: 'A zone is contested',
        text: `Be strong in ${game.zones[contest.zoneId].name} until turn ${contest.endsTurn}. Holding it, units, patrols and fortresses score. The winner takes the prize.`,
        targets: ['contest', 'map'], zoneId: contest.zoneId,
      } : null;
    },
  },
  {
    id: 'offer',
    card: ({ game }) => (openOpportunities(game).length === 0 ? null : {
      title: 'An offer has come in',
      text: 'Offers wait under Actions for a turn or two. Pick one of the answers, or let the offer pass.',
      targets: ['offers', 'actions'],
    }),
  },
  {
    id: 'project',
    card: ({ game }) => {
      const open = grandProjectViews(game).filter(v => !v.state.owner);
      return open.length === 0 ? null : {
        title: 'Grand projects are open',
        text: 'Pay one stage a turn, under Actions. The first power to pay them all keeps the project. The others get half their money back.',
        targets: ['projects', 'actions'],
      };
    },
  },
  {
    id: 'plan',
    card: ({ game }) => {
      const known = MAJOR_POWERS.filter(f => f !== game.playerFaction).map(f => rivalView(game, f).intent).find(i => i?.detail === 'exact' && i.zoneId);
      return known?.zoneId ? {
        title: 'You know a rival plan',
        text: `${known.text} Your intelligence shows you this much. Without it you know less.`,
        targets: ['map'], zoneId: known.zoneId,
      } : null;
    },
  },
  {
    id: 'research',
    card: ({ game, tech }) => (tech.currentResearch || game.turn > RULES.maxTurns - 5 ? null : {
      title: 'Your laboratories are idle',
      text: 'Research costs no action, and what you learn lasts for the whole match. Open Technology to start.',
      targets: [],
    }),
  },
];

/** What to show now, or null for nothing. `claimOpen` is true while the bar of a zone offers the claim. */
export const nextCard = (
  session: GameSession, progress: GuideProgress, tips: readonly string[], claimOpen: boolean,
): GuideCard | null => {
  if (session.game.outcome || progress.left) return null;
  const { turn } = session.game;
  let farewell: string | undefined;
  for (const [i, step] of STEPS.entries()) {
    const card = stepCard(step, session, progress, claimOpen);
    if (!card) continue;
    if (expired(step, progress, turn)) {
      if (progress.shown?.[step]?.includes(turn - 1)) farewell = FAREWELLS[step] ?? farewell;
      continue;
    }
    return { read: false, ...card, id: step, ...(step === 'done' ? {} : { step: i + 1 }), ...(farewell ? { farewell } : {}) };
  }
  if (progress.tipTurn >= turn) return null;
  for (const { id, card: find } of TIPS) {
    if (tips.includes(id) || wornOut(progress, `tip:${id}`, turn)) continue;
    const card = find(session);
    if (card) return { ...card, id: `tip:${id}`, read: true, ...(farewell ? { farewell } : {}) };
  }
  return null;
};
