// What the walkthrough says next. Pure: the match, the progress and what is on the screen go in, one card comes out.
import { checkPolicy, policiesOf } from '../../game/actions';
import { previewCommand } from '../../game/commands';
import { openFlashpoints } from '../../game/flashpoints';
import { grandProjectViews } from '../../game/grandProjects';
import { landmarkSites } from '../../game/landmarks';
import { openOpportunities } from '../../game/opportunities';
import { rivalView } from '../../game/rivalMind';
import { RULES, apOf } from '../../game/rules';
import type { GameSession } from '../../game/session';
import { campaignsAgainst } from '../../game/support';
import { claimableZones, threatsTo } from '../../game/threats';
import { MAJOR_POWERS } from '../../game/victory';
import { TURNS_UP } from './progress';
import type { GuideProgress, StepId } from './progress';

/** Marked in the interface with data-guide. Guide.tsx knows a second way to find each of them. */
export type GuideTarget =
  | 'standing' | 'resources' | 'tension' | 'points' | 'zone' | 'claim' | 'actions' | 'policy' | 'economy' | 'end-turn'
  | 'film' | 'briefing' | 'continue' | 'goals' | 'offers' | 'projects' | 'contest' | 'crisis';

/** What has the stage. 'none' is a cut scene, a leader, a question or a panel: the walkthrough waits. */
export type GuideScene = 'map' | 'film' | 'briefing' | 'none';

/** What the player can see right now. */
export interface GuideView {
  scene: GuideScene;
  /** The card of a zone offers the claim. */
  claimOpen: boolean;
  /** The zone whose card is open. */
  chosen?: string | null;
  /** The list of policies: out of sight, without an order that can be given, or with one. */
  orders: 'closed' | 'empty' | 'ready';
  /** The short account of a quiet turn lies over the map. */
  slip: boolean;
  /** The sheet that is up on a phone, by its title. It is there to be read, so only the step about it may speak. */
  sheet?: string | null;
}

export const PLAIN_VIEW: GuideView = { scene: 'map', claimOpen: false, orders: 'closed', slip: false };

export interface GuideCard {
  id: string;
  /** One or two short sentences: at most 12 words in a step and 15 in a tip. */
  text: string;
  /** What the light falls on, the best first. Empty when there is nothing to point at. */
  targets: GuideTarget[];
  /** Lit as well, without the arrow. */
  also?: GuideTarget[];
  zoneId?: string;
  /** The zone whose hexagon the card must leave in sight: the one being claimed, or just claimed. */
  holds?: string;
  /** Read and put away with a tap. Everything else is finished by doing it. */
  read: boolean;
  /** 1-based, for steps only. */
  step?: number;
}

export const MAX_WORDS = { step: 12, tip: 15 } as const;

export const STEPS: readonly StepId[] = ['goal', 'claim', 'purse', 'alert', 'policy', 'end', 'film', 'briefing', 'lose', 'next', 'done'];
/** The farewell is not something to do. */
export const STEP_COUNT = STEPS.length - 1;

/** What a player learns before the first End turn. Whoever has ended two turns without it needs no lesson in it. */
const FIRST_EVENING: readonly StepId[] = ['goal', 'claim', 'purse', 'alert', 'policy', 'end'];

type Card = Omit<GuideCard, 'id' | 'step' | 'read'> & { read?: boolean };

const DONE = 'You know everything now. Most governments start with less.';
/** The last word goes to what the player would not do. */
const FAREWELLS: Partial<Record<StepId, string>> = {
  claim: 'The empty zones and I will stop waiting by the phone.',
  policy: 'No policy, then. Historians will call it a doctrine.',
  next: 'Goals withdrawn. They were going stale on the screen.',
};
/** Said for a moment after Skip. */
export const SKIPPED = 'Fine. Your rivals can narrate themselves. How to play calls me back.';

const turnsUp = ({ shown }: GuideProgress, id: string, turn: number): number => shown?.[id]?.filter(t => t < turn).length ?? 0;

/** True once a card has been up on enough earlier turns. */
const wornOut = (progress: GuideProgress, id: string, turn: number): boolean => turnsUp(progress, id, turn) >= TURNS_UP;

const expired = (step: StepId, progress: GuideProgress, turn: number): boolean =>
  wornOut(progress, step, turn) || (FIRST_EVENING.includes(step) && turn > progress.fromTurn + 1);

const worth = ({ game }: GameSession, zoneId: string): number => {
  const { shipping, oil, gas } = game.zones[zoneId].resources;
  return shipping * 2 + oil + gas;
};

/** The free zone worth most, with what it really costs this power. Null when none can be claimed or paid for. */
const freeZone = (session: GameSession): { zoneId: string; ip: number } | null => {
  const zones = claimableZones(session.game, session.game.playerFaction).sort((a, b) => worth(session, b) - worth(session, a));
  for (const zoneId of zones) {
    const { ok, cost } = previewCommand(session, { type: 'zone_action', actionId: 'claim', zoneId });
    if (ok) return { zoneId, ip: cost.ip ?? 0 };
  }
  return null;
};

/** One of the economic orders that need neither a partner nor a zone, so that there is always a button to point at. */
const canGivePolicy = ({ game }: GameSession): boolean => {
  const me = game.playerFaction;
  return policiesOf(me).some(({ id, category, needsTarget, needsOwnZone }) =>
    category === 'economic' && !needsTarget && !needsOwnZone && checkPolicy(game, me, id).ok);
};

const did = ({ game }: GameSession, kind: 'claim' | 'policy', fromTurn: number): boolean =>
  (game.log ?? []).some(e => e.kind === kind && e.actor === game.playerFaction && e.turn >= fromTurn);

/** The first zone claimed since the walkthrough began: the flag the player has just planted. */
const claimedSince = ({ game }: GameSession, fromTurn: number): string | undefined =>
  (game.log ?? []).find(e => e.kind === 'claim' && e.actor === game.playerFaction && e.turn >= fromTurn)?.zoneId;

/** The card of a step, or null when it is done, cannot be done now, or belongs to another moment. */
const stepCard = (step: StepId, session: GameSession, progress: GuideProgress, view: GuideView): Card | null => {
  const { game } = session;
  const me = game.playerFaction;
  const { fromTurn } = progress;
  if (progress.looked.includes(step)) return null;
  // The film and the briefing have one step each. Everything else is about the map.
  if (step === 'film' ? view.scene !== 'film' : step === 'briefing' ? view.scene === 'film' : view.scene !== 'map') return null;
  switch (step) {
    case 'goal':
      return { text: `Most points after ${RULES.maxTurns} turns wins. Or sooner, rudely.`, targets: ['standing'], read: true };
    case 'claim': {
      const free = did(session, 'claim', fromTurn) ? null : freeZone(session);
      if (!free) return null;
      return view.claimOpen
        ? { text: `Press Claim. ${free.ip} influence, flag unrequested.`, targets: ['claim'], holds: view.chosen ?? free.zoneId }
        : { text: `Nobody owns ${game.zones[free.zoneId].name}. Fix that.`, targets: ['zone'], zoneId: free.zoneId };
    }
    case 'purse':
      return { text: 'Influence and money: you spend both. Tap any icon for its excuse.', targets: ['resources'], read: true, holds: claimedSince(session, fromTurn) };
    case 'alert':
      return { text: 'This is the nuclear alert. Annoy everyone at once and it climbs.', targets: ['tension'], read: true };
    case 'policy': {
      if (did(session, 'policy', fromTurn) || !canGivePolicy(session)) return null;
      const left = apOf(game, me);
      switch (view.orders) {
        case 'closed':
          return { text: `${left} ${left === 1 ? 'action' : 'actions'} left. Open Actions. Idle hands write memoirs.`, targets: ['actions'], also: ['points'] };
        case 'empty':
          return { text: 'Now try Economy, where money pretends to be a plan.', targets: ['economy'], also: ['points'] };
        case 'ready':
          return { text: 'Order this. It bombs nobody, which is worth a press conference.', targets: ['policy'], also: ['points'] };
      }
      break;
    }
    case 'end':
      return game.turn > fromTurn ? null
        : { text: 'Press End turn. Your rivals have been patient, which is worrying.', targets: ['end-turn'] };
    case 'film':
      return { text: 'Your rivals move now. Continue goes on. Skip goes to the end.', targets: ['film'] };
    case 'briefing':
      if (game.turn <= fromTurn) return null;
      if (view.scene === 'briefing')
        return { text: "What changed overnight. Green is good, red is somebody else's fault.", targets: ['continue'], also: ['briefing'] };
      return view.slip
        ? { text: 'What changed overnight, on one slip. Governments have run on less.', targets: ['briefing'], read: true }
        : null;
    case 'lose':
      return { text: 'You lose by nuclear war, zero legitimacy or zero zones. Choose none.', targets: ['tension'], also: ['resources'], read: true };
    case 'next':
      return { text: 'Lost? Your goals hold the next good order, acting casual about it.', targets: ['goals'], read: true };
    case 'done': {
      const ignored = STEPS.find(s => FAREWELLS[s] && !progress.looked.includes(s) && turnsUp(progress, s, game.turn) >= TURNS_UP
        && !(s !== 'next' && did(session, s as 'claim' | 'policy', fromTurn)));
      return { text: (ignored && FAREWELLS[ignored]) ?? DONE, targets: [], read: true };
    }
  }
  return null;
};

/** Everything a player meets later, each told once, on the first turn it matters. */
const TIPS: { id: string; card(session: GameSession): Card | null }[] = [
  {
    id: 'vote',
    card: ({ game }) => {
      const [campaign] = campaignsAgainst(game, game.playerFaction);
      return campaign ? {
        text: `${game.factions[campaign.by].shortName} is courting ${game.zones[campaign.zoneId].name}. Answer there, before it votes.`,
        targets: ['zone'], zoneId: campaign.zoneId,
      } : null;
    },
  },
  {
    id: 'attack',
    card: ({ game }) => {
      const threat = threatsTo(game, game.playerFaction).find(t => t.level === 'danger');
      return threat ? {
        text: `${game.zones[threat.zoneId].name} may be attacked tonight. Fortify, reinforce or apologise.`,
        targets: ['zone'], zoneId: threat.zoneId,
      } : null;
    },
  },
  {
    id: 'crisis',
    // A new crisis opens by itself. This is for a player who has put it off.
    card: ({ game }) => (game.activeCrisis ? {
      text: 'The crisis is still open. Waiting costs more each turn, like most things.', targets: ['crisis'],
    } : null),
  },
  {
    id: 'nuclear',
    card: ({ game }) => (game.nuclearReadiness === 'peacetime' ? null : {
      text: 'The nuclear alert is up. Treaties and talks calm it. Speeches do not.', targets: ['tension'],
    }),
  },
  {
    id: 'contest',
    card: ({ game }) => {
      const [contest] = openFlashpoints(game);
      return contest ? {
        text: `${game.zones[contest.zoneId].name} carries a prize until turn ${contest.endsTurn}. Be strongest there.`,
        targets: ['zone'], zoneId: contest.zoneId,
      } : null;
    },
  },
  {
    id: 'offer',
    card: ({ game }) => (openOpportunities(game).length === 0 ? null : {
      text: 'An offer waits under Actions. It expires shortly before the goodwill behind it.', targets: ['offers', 'actions'],
    }),
  },
  {
    id: 'project',
    card: ({ game }) => (grandProjectViews(game).every(v => v.state.owner) ? null : {
      text: 'Grand projects are open under Actions. First to pay every stage owns it.', targets: ['projects', 'actions'],
    }),
  },
  {
    id: 'plan',
    card: ({ game }) => {
      const known = MAJOR_POWERS.filter(f => f !== game.playerFaction).map(f => rivalView(game, f).intent).find(i => i?.detail === 'exact' && i.zoneId);
      return known?.zoneId ? {
        text: `Your spies read a rival's diary. The next entry is ${game.zones[known.zoneId].name}.`, targets: ['zone'], zoneId: known.zoneId,
      } : null;
    },
  },
  {
    id: 'landmark',
    // Only when it can be paid for, and can be built today.
    card: session => (landmarkSites(session.game, session.game.playerFaction)
      .some(zoneId => previewCommand(session, { type: 'zone_action', actionId: 'landmark', zoneId }).ok)
      ? { text: 'You can afford a landmark. Useless, dear, and worth points. See Actions.', targets: ['actions'] }
      : null),
  },
  {
    id: 'research',
    card: ({ game, tech }) => (tech.currentResearch || game.turn > RULES.maxTurns - 5 ? null : {
      text: 'Your laboratories are idle. Research costs no action. The coffee is included.', targets: [],
    }),
  },
];

/** What to show now, or null for nothing. */
export const nextCard = (
  session: GameSession, progress: GuideProgress, tips: readonly string[], view: GuideView = PLAIN_VIEW,
): GuideCard | null => {
  if (session.game.outcome || progress.left || view.scene === 'none') return null;
  const { turn } = session.game;
  const { sheet } = view.scene === 'map' ? view : { sheet: null };
  if (sheet && sheet !== 'Actions') return null;
  for (const [i, step] of STEPS.entries()) {
    const card = expired(step, progress, turn) ? null : stepCard(step, session, progress, view);
    // Whatever waits behind the list of orders waits until it is closed.
    // End turn stands under the sheet and stays in reach, so the next step can be said while the list is still open.
    if (card && sheet && step !== 'policy' && step !== 'end') return null;
    if (card) return { read: false, ...card, id: step, ...(step === 'done' ? {} : { step: i + 1 }) };
  }
  if (view.scene !== 'map' || sheet || progress.tipTurn >= turn) return null;
  for (const { id, card: find } of TIPS) {
    if (tips.includes(id) || wornOut(progress, `tip:${id}`, turn)) continue;
    const card = find(session);
    if (card) return { ...card, id: `tip:${id}`, read: true };
  }
  return null;
};
