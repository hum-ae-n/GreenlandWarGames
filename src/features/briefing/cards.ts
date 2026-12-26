import { ZONES } from '../../data/zones';
import type { BattleReport, GameEvt } from '../../game/events';
import type { GameSession } from '../../game/session';
import { hasCard, pactParts } from '../../game/acts';
import { ACHIEVEMENTS } from '../../game/drama';
import { TECH_TREE } from '../../game/technology';
import { grandProjectName } from '../../game/goals';
import { campaignsAgainst, describeVote } from '../../game/support';
import { RULES } from '../../game/rules';
import { TIMEOUT_CHOICE } from '../../game/commands/crisis';
import { movedLandmarks } from './moved';
import { isRouteNews } from './quiet';
import type { IconName } from '../../ui/Icon';

export interface BriefingCard {
  id: string;
  tone: 'good' | 'bad' | 'plain';
  icon: IconName;
  label: string;
  title: string;
  text: string;
  battle?: BattleReport;
}

const battleCard = (evt: GameEvt<'battle'>, me: string, nameOf: (id: BattleReport['attacker']) => string): BriefingCard => {
  const battle = evt.data;
  const attacking = battle.attacker === me;
  const won = attacking === battle.success;
  const zone = ZONES[battle.zoneId]?.name ?? 'the High Arctic';
  const other = nameOf(attacking ? battle.defender : battle.attacker);
  const title = battle.captured
    ? attacking ? `You took ${zone}` : `You lost ${zone}`
    : attacking
      ? won ? `Your attack on ${zone} got through` : `Your attack on ${zone} failed`
      : won ? `You held off ${other}` : `${other} got through`;
  const toll = (own: boolean): string => {
    const losses = battle.losses.filter(l => (l.owner === me) === own);
    const destroyed = losses.filter(l => l.destroyed).length;
    const damaged = losses.filter(l => !l.destroyed && l.damage > 0).length;
    // The garrison counts with the side that held the zone.
    const garrison = own !== attacking ? Math.round(battle.garrisonLoss ?? 0) : 0;
    const parts = [
      destroyed > 0 ? `${destroyed} ${destroyed === 1 ? 'unit' : 'units'} destroyed` : '',
      damaged > 0 ? `${damaged} damaged` : '',
      garrison > 0 ? `garrison down ${garrison}` : '',
    ].filter(Boolean);
    return `${own ? 'You' : other}: ${parts.length > 0 ? parts.join(', ') : 'no losses'}.`;
  };
  const unhurt = battle.losses.length === 0 && !battle.garrisonLoss;
  return {
    id: evt.id,
    tone: won ? 'good' : 'bad',
    icon: 'swords',
    label: `Battle, ${zone}`,
    title,
    text: unhurt ? 'Neither side lost anything.' : `${toll(true)} ${toll(false)}`,
    battle,
  };
};

const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

const withoutPrefix = (title: string): string => title.replace(/^(Achievement|Research complete): /, '');

/** Everything that used to stop the game with a dialog of its own. */
export const cardsFor = ({ game }: GameSession, events: GameEvt[]): BriefingCard[] => {
  const me = game.playerFaction;
  const cards: { card: BriefingCard; order: number }[] = [];
  const add = (order: number, card: BriefingCard): void => { cards.push({ order, card }); };
  // A rival at work on the player's own people comes before all but the battles: it can still be answered.
  const landmarks = movedLandmarks(game, events);
  const withIt = (zoneId: string | undefined): string => {
    const gone = landmarks.find(l => l.zoneId === zoneId);
    return gone ? ` The ${gone.name} ${gone.points > 0 ? 'came with it: +' : 'went with it: \u2212'}${Math.abs(gone.points)} points.` : '';
  };
  const moved = new Set(events.filter(e => e.kind === 'support' && e.data.against === me).map(e => e.zoneId));
  for (const campaign of game.outcome ? [] : campaignsAgainst(game, me)) {
    if (!moved.has(campaign.zoneId)) continue;
    const zone = game.zones[campaign.zoneId].name;
    const rival = game.factions[campaign.by].shortName;
    add(0.5, {
      id: `campaign:${campaign.by}:${campaign.zoneId}`, tone: 'bad', icon: 'warning', label: `Campaign, ${zone}`,
      title: campaign.support >= 50 ? `${rival} is winning over ${zone}` : `${rival} campaigns in ${zone}`,
      text: `Support is ${Math.round(campaign.support)} of 100. ${describeVote(game, campaign)}.${game.turn <= RULES.maxTurns ? ' Answer it from the zone.' : ''}`,
    });
  }
  for (const evt of events) {
    switch (evt.kind) {
      case 'battle':
        if (evt.data.attacker === me || evt.data.defender === me)
          {
            const card = battleCard(evt, me, id => game.factions[id].shortName);
            add(0, evt.data.captured ? { ...card, text: `${card.text}${withIt(evt.zoneId ?? evt.data.zoneId)}` } : card);
          }
        break;
      case 'capture': {
        if (!evt.data.peaceful || (evt.actor !== me && evt.data.previousOwner !== me)) break;
        const zone = ZONES[evt.zoneId ?? '']?.name ?? 'the High Arctic';
        const won = evt.actor === me;
        add(0, {
          id: evt.id, tone: won ? 'good' : 'bad', icon: 'flag', label: `Vote, ${zone}`,
          title: won ? `${zone} votes to join you` : `${zone} votes to leave you`, text: `${evt.text}${withIt(evt.zoneId)}`,
        });
        break;
      }
      case 'crisis_resolved':
        if (evt.data.choiceId === TIMEOUT_CHOICE)
          add(0.3, { id: evt.id, tone: 'bad', icon: 'warning', label: 'Nobody answered', title: evt.title, text: evt.text });
        break;
      case 'world':
        if (isRouteNews(evt)) add(0.2, { id: evt.id, tone: 'plain', icon: 'ice', label: 'New sea route', title: evt.title, text: evt.text });
        break;
      case 'discovery':
        if (evt.scope !== 'rival')
          add(1, { id: evt.id, tone: 'good', icon: 'minerals', label: 'Discovery', title: evt.title, text: evt.text });
        break;
      case 'research':
        if (evt.data.status === 'completed')
          add(2, {
            id: evt.id, tone: 'good', icon: 'tech', label: 'Research done',
            title: TECH_TREE[evt.data.techId]?.name ?? withoutPrefix(evt.title), text: evt.text,
          });
        break;
      case 'achievement':
        if (evt.scope !== 'rival')
          add(3, {
            id: evt.id, tone: 'good', icon: 'trophy', label: 'Achievement',
            title: ACHIEVEMENTS[evt.data.achievementId]?.name ?? withoutPrefix(evt.title), text: evt.text,
          });
        break;
      case 'project': {
        const { status, projectId } = evt.data;
        const mine = evt.actor === me;
        // The last stage of a race and its end. Stages in between are told by the rival's row.
        if (status === 'finished' || (status === 'lost' && mine))
          add(1, {
            id: evt.id, tone: status === 'finished' && mine ? 'good' : status === 'lost' || evt.target === me ? 'bad' : 'plain', icon: 'anchor', label: 'Grand project',
            title: status === 'lost' ? `You lost the race for the ${grandProjectName(projectId)}`
              : mine ? `The ${grandProjectName(projectId)} is yours` : evt.title,
            text: evt.text,
          });
        break;
      }
      case 'flashpoint':
        if (evt.data.status !== 'lead')
          add(evt.data.status === 'settled' ? 1 : 2, {
            id: evt.id, icon: 'flag', label: evt.data.status === 'settled' ? 'Contest settled' : 'New contest', title: evt.title, text: evt.text,
            tone: evt.data.winner === me ? 'good' : evt.data.winner && evt.target === me ? 'bad' : 'plain',
          });
        break;
      case 'milestone':
        add(3, {
          id: evt.id, tone: 'good', icon: 'objectives', label: 'Goal reached',
          title: capital(evt.title.replace(/^Goal reached: /, '')), text: evt.text,
        });
        break;
      case 'environment':
        if (evt.importance > 1)
          add(4, { id: evt.id, tone: 'plain', icon: 'ice', label: 'Weather', title: evt.title, text: evt.text });
        break;
      default:
        break;
    }
  }
  return cards.sort((a, b) => a.order - b.order).map(c => c.card);
};

export interface Note {
  id: string;
  icon: IconName;
  title: string;
  /** A second sentence, where the first does not say enough. */
  text?: string;
}

const NOTE_ICONS: Partial<Record<GameEvt['kind'], IconName>> = {
  nuclear: 'nuclear', tension: 'handshake', goal: 'crown', income: 'coins', deal: 'handshake', opportunity: 'opportunity',
  world: 'world', crisis: 'warning', capture: 'flag', flashpoint: 'flag', reaction: 'influence', intent: 'eye', support: 'influence',
};

/** Other results that touch the player and have no place of their own above: relations, alert level, the race to win, and what the rivals made of it. */
export const notesFor = ({ game }: GameSession, events: GameEvt[]): Note[] => {
  const me = game.playerFaction;
  const fought = new Set(events.filter(e => e.kind === 'battle').map(e => e.zoneId));
  const worthNoting = (evt: GameEvt): boolean => {
    // What became of a plan the player had seen is worth a line however small it is.
    if (evt.kind === 'intent') return true;
    if (evt.importance < 2) return false;
    switch (evt.kind) {
      case 'reaction': return true;
      case 'flashpoint': return evt.data.status === 'lead';
      case 'nuclear': return evt.data.from !== evt.data.to;
      case 'tension':
      case 'goal':
      case 'crisis': return true;
      case 'income': return evt.actor === me;
      case 'deal': return evt.data.status !== 'signed' && (evt.actor === me || evt.target === me);
      case 'opportunity': return evt.data.status === 'offered';
      case 'world':
        // The rule of a new act, when no scene has told it: they can be switched off, and a battle on the same turn goes first.
        if (evt.data.eventId.startsWith('act_')) return !game.cardsSeen?.includes(`scene:${evt.data.eventId}`);
        return evt.target === me && !hasCard(evt.data.eventId) && !isRouteNews(evt);
      // A zone lost or won without a battle, for example in a crisis.
      case 'capture': return (evt.actor === me || evt.target === me) && !fought.has(evt.zoneId) && !evt.data.peaceful;
      case 'support': return evt.data.status === 'answered' && evt.data.by === me;
      default: return false;
    }
  };
  // As long as it lasts: nobody should wonder where the extra support comes from.
  const pact = game.outcome ? null : pactParts(game);
  return [...(pact ? [{ id: 'pact', icon: 'swords' as const, title: pact.who, text: pact.effect }] : []), ...events
    .filter(worthNoting)
    .map((evt, order) => ({ evt, order }))
    .sort((a, b) => b.evt.importance - a.evt.importance || a.order - b.order)
    .map(({ evt }) => ({
      id: evt.id, icon: NOTE_ICONS[evt.kind] ?? 'news',
      title: evt.kind === 'opportunity' ? `New offer: ${evt.title}` : evt.title,
      ...(evt.kind === 'intent' || evt.kind === 'reaction' || (evt.kind === 'world' && evt.data.eventId.startsWith('act_')) ? { text: evt.text } : {}),
    }))];
};
