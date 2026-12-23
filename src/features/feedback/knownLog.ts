import type { GameEvt } from '../../game/events';
import type { FactionId } from '../../types/game';
import { isUntraced, mayReport } from '../news/newsworthy';
import type { Owners } from '../news/newsworthy';

/**
 * The part of the match log the player may read. Rivals' private acts appear only if they happened in sight,
 * so the log never gives away what the map keeps in the fog and the briefing leaves out.
 */
export const knownLog = (log: GameEvt[], me: FactionId, owners: Owners): GameEvt[] =>
  log.flatMap((evt): GameEvt[] => {
    if (evt.scope !== 'rival') return [evt];
    if (isUntraced(evt)) return evt.target === me ? [{ ...evt, actor: 'world', scope: 'world' }] : [];
    return evt.kind !== 'intel' && (evt.seen || mayReport(evt, me, owners)) ? [evt] : [];
  });
