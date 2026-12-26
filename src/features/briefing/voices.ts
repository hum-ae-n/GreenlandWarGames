// Everybody who has something to say about a finished turn: the newsroom, the bookmaker, the running jokes and a leader.
import type { LeaderLine } from '../../app/moments';
import { shortNameOf } from '../../components/PixelArt';
import type { GameSession } from '../../game/session';
import type { Gag } from '../gags';
import { press } from '../news/edition';
import type { Edition } from '../news/edition';
import { OUTLETS } from '../news/outlets';
import { slate } from '../odds';
import type { Speaker } from './front';

/** The page as it is printed now. Whoever set it may have been quicker than the headlines. */
export const printed = (edition: Edition): Edition => (press.get() && edition.reprint ? edition.reprint() : edition);

export const speakersOf = (session: GameSession, edition: Edition, gag: Gag | null, leaderLine?: LeaderLine): Speaker[] => {
  const { lead } = printed(edition);
  const words = session.game.outcome ? null : slate.get();
  const warning = words?.warningFor(session);
  const remark = warning ? null : words?.remarkFor(session);
  return [
    ...(leaderLine ? [{ kind: 'leader' as const, text: leaderLine.message, caption: shortNameOf(leaderLine.leaderId) }] : []),
    ...(lead ? [{ kind: 'news' as const, text: lead.headline, caption: OUTLETS[lead.outlet].short }] : []),
    ...(warning ? [{ kind: 'odds' as const, text: warning.title, caption: 'Bookmaker', first: true }] : []),
    ...(remark ? [{ kind: 'odds' as const, text: remark, caption: 'Bookmaker' }] : []),
    ...(gag ? [{ kind: 'gag' as const, text: gag.text, caption: 'Meanwhile' }] : []),
  ];
};
