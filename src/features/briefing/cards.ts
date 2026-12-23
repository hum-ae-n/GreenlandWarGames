import { ZONES } from '../../data/zones';
import type { BattleReport, GameEvt } from '../../game/events';
import type { GameSession } from '../../game/session';
import { ACHIEVEMENTS } from '../../game/drama';
import { TECH_TREE } from '../../game/technology';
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
  const mine = battle.losses.filter(l => l.owner === me && l.destroyed).length;
  const theirs = battle.losses.filter(l => l.owner !== me && l.destroyed).length;
  const lost = (n: number): string => (n === 0 ? 'no units' : `${n} ${n === 1 ? 'unit' : 'units'}`);
  return {
    id: evt.id,
    tone: won ? 'good' : 'bad',
    icon: 'swords',
    label: `Battle, ${zone}`,
    title,
    text: mine + theirs === 0 ? 'No units were destroyed on either side.' : `You lost ${lost(mine)}, ${other} lost ${lost(theirs)}.`,
    battle,
  };
};

const withoutPrefix = (title: string): string => title.replace(/^(Achievement|Research complete): /, '');

/** Everything that used to stop the game with a dialog of its own. */
export const cardsFor = ({ game }: GameSession, events: GameEvt[]): BriefingCard[] => {
  const me = game.playerFaction;
  const cards: { card: BriefingCard; order: number }[] = [];
  const add = (order: number, card: BriefingCard): void => { cards.push({ order, card }); };
  for (const evt of events) {
    switch (evt.kind) {
      case 'battle':
        if (evt.data.attacker === me || evt.data.defender === me)
          add(0, battleCard(evt, me, id => game.factions[id].shortName));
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
}

const NOTE_ICONS: Partial<Record<GameEvt['kind'], IconName>> = {
  nuclear: 'nuclear', tension: 'handshake', goal: 'crown', income: 'coins', deal: 'handshake', opportunity: 'opportunity',
  world: 'world', crisis: 'warning', capture: 'flag',
};

/** Other results that touch the player and have no place of their own above: relations, alert level, the race to win. */
export const notesFor = ({ game }: GameSession, events: GameEvt[]): Note[] => {
  const me = game.playerFaction;
  const fought = new Set(events.filter(e => e.kind === 'battle').map(e => e.zoneId));
  const worthNoting = (evt: GameEvt): boolean => {
    if (evt.importance < 2) return false;
    switch (evt.kind) {
      case 'nuclear': return evt.data.from !== evt.data.to;
      case 'tension':
      case 'goal':
      case 'crisis': return true;
      case 'income': return evt.actor === me;
      case 'deal': return evt.data.status !== 'signed' && (evt.actor === me || evt.target === me);
      case 'opportunity': return evt.data.status === 'offered';
      case 'world': return evt.target === me;
      // A zone lost or won without a battle, for example in a crisis.
      case 'capture': return (evt.actor === me || evt.target === me) && !fought.has(evt.zoneId);
      default: return false;
    }
  };
  return events
    .filter(worthNoting)
    .map((evt, order) => ({ evt, order }))
    .sort((a, b) => b.evt.importance - a.evt.importance || a.order - b.order)
    .map(({ evt }) => ({ id: evt.id, icon: NOTE_ICONS[evt.kind] ?? 'news', title: evt.kind === 'opportunity' ? `New offer: ${evt.title}` : evt.title }));
};
