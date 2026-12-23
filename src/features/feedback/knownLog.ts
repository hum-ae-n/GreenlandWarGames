import type { GameEvt } from '../../game/events';
import type { FactionId } from '../../types/game';
import { isUntraced, mayReport } from '../news/newsworthy';
import type { Owners } from '../news/newsworthy';

/** Everybody can see a harbour being built or a contest being won, and a rival's reaction is meant to be noticed. */
const OPEN_KINDS: readonly GameEvt['kind'][] = ['project', 'flashpoint', 'intent', 'reaction'];

/**
 * The part of the match log the player may read. Rivals' private acts appear only if they happened in sight,
 * so the log never gives away what the map keeps in the fog and the briefing leaves out.
 */
export const knownLog = (log: GameEvt[], me: FactionId, owners: Owners): GameEvt[] =>
  log.flatMap((evt): GameEvt[] => {
    if (evt.scope !== 'rival') return [evt];
    if (isUntraced(evt)) return evt.target === me ? [{ ...evt, actor: 'world', scope: 'world' }] : [];
    if (OPEN_KINDS.includes(evt.kind)) return [evt];
    return evt.kind !== 'intel' && (evt.seen || mayReport(evt, me, owners)) ? [evt] : [];
  });
